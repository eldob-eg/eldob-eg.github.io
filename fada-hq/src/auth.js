// The CEO's login. One account. The first setup needs a one-time code shown on the laptop.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { get, run, kvGet, kvSet } from './db.js';
import { DATA_DIR } from './config.js';

const SESSION_DAYS = 60;
const COOKIE = 'fada_s';
const scrypt = (pass, salt) => crypto.scryptSync(String(pass).normalize('NFKC'), Buffer.from(salt, 'hex'), 64, { N: 16384, r: 8, p: 1 }).toString('hex');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

export const needsSetup = () => !kvGet('admin');
const CODE_FILE = path.join(DATA_DIR, 'setup-code.txt');
export function setupCode() {
  if (!needsSetup()) { fs.rmSync(CODE_FILE, { force: true }); return null; }
  if (!fs.existsSync(CODE_FILE)) fs.writeFileSync(CODE_FILE, crypto.randomInt(100000, 999999).toString());
  return fs.readFileSync(CODE_FILE, 'utf8').trim();
}

export function setup({ code, user, pass }) {
  if (!needsSetup()) throw new Error('الحساب متعمل قبل كده');
  if (String(code || '').trim() !== setupCode()) throw new Error('كود الإعداد غلط. هتلاقيه في شاشة التشغيل على اللابتوب.');
  checkPassword(pass);
  if (!String(user || '').trim()) throw new Error('اكتب اسم مستخدم');
  const salt = crypto.randomBytes(16).toString('hex');
  kvSet('admin', { user: String(user).trim().toLowerCase(), salt, hash: scrypt(pass, salt) });
  fs.rmSync(CODE_FILE, { force: true });
}

function checkPassword(p) {
  if (String(p || '').length < 10) throw new Error('الباسورد لازم 10 حروف أو أكتر');
}

/* ── brute-force protection: per client and overall ── */
const fails = new Map();
function limited(ip) {
  const now = Date.now();
  const f = fails.get(ip) || [];
  const recent = f.filter(t => now - t < 15 * 60e3);
  fails.set(ip, recent);
  const all = [...fails.values()].flat().filter(t => now - t < 3600e3).length;
  return recent.length >= 5 || all >= 30;
}

export function login({ user, pass }, ip, ua) {
  if (limited(ip)) throw Object.assign(new Error('محاولات كتير غلط. استنى ربع ساعة.'), { status: 429 });
  const a = kvGet('admin');
  const ok = a && String(user || '').trim().toLowerCase() === a.user &&
    crypto.timingSafeEqual(Buffer.from(scrypt(pass || '', a.salt), 'hex'), Buffer.from(a.hash, 'hex'));
  if (!ok) { fails.set(ip, [...(fails.get(ip) || []), Date.now()]); throw Object.assign(new Error('اسم المستخدم أو الباسورد غلط'), { status: 401 }); }
  fails.delete(ip);
  const token = crypto.randomBytes(32).toString('base64url');
  run(`INSERT INTO sessions(token_hash,expires_at,ua,ip) VALUES(?, datetime('now', ?), ?, ?)`, sha(token), `+${SESSION_DAYS} days`, String(ua || '').slice(0, 200), ip);
  return token;
}

export function changePassword({ old, pass }) {
  const a = kvGet('admin');
  if (!crypto.timingSafeEqual(Buffer.from(scrypt(old || '', a.salt), 'hex'), Buffer.from(a.hash, 'hex'))) throw new Error('الباسورد القديم غلط');
  checkPassword(pass);
  const salt = crypto.randomBytes(16).toString('hex');
  kvSet('admin', { ...a, salt, hash: scrypt(pass, salt) });
  run('DELETE FROM sessions'); // sign out everywhere
}

export function sessionFrom(req) {
  const m = String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return null;
  return get(`SELECT * FROM sessions WHERE token_hash=? AND expires_at > datetime('now')`, sha(m[1])) || null;
}
export function logout(req) {
  const m = String(req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (m) run('DELETE FROM sessions WHERE token_hash=?', sha(m[1]));
}
export function cookie(token, secure) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${token ? SESSION_DAYS * 86400 : 0}${secure ? '; Secure' : ''}`;
}
