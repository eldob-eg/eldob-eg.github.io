// Keys (Anthropic, GitHub, WhatsApp, Meta...) live only on this laptop, encrypted at rest.
// They are never sent back to the browser: the panel only sees whether each one is set.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';

const KEY_FILE = path.join(DATA_DIR, '.master-key');
const FILE = path.join(DATA_DIR, 'secrets.enc');

export const SECRET_FIELDS = {
  anthropicKey: 'مفتاح Anthropic (الموظفين)',
  githubToken: 'مفتاح GitHub (رفع المنتجات على الموقع)',
  ordersKey: 'كلمة سر شيت الطلبات (ADMIN_KEY)',
  whatsappToken: 'توكن واتساب (Meta)',
  metaAppSecret: 'App Secret بتاع تطبيق Meta',
  metaPageToken: 'توكن صفحة الفيسبوك والإنستجرام',
};

function masterKey() {
  if (!fs.existsSync(KEY_FILE)) fs.writeFileSync(KEY_FILE, crypto.randomBytes(32).toString('base64'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'base64');
}

let cache = null;
function load() {
  if (cache) return cache;
  if (!fs.existsSync(FILE)) return (cache = {});
  const [iv, tag, ct] = fs.readFileSync(FILE, 'utf8').split('.').map(s => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', masterKey(), iv);
  d.setAuthTag(tag);
  cache = JSON.parse(Buffer.concat([d.update(ct), d.final()]).toString('utf8'));
  return cache;
}
function save(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', masterKey(), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, [iv, c.getAuthTag(), ct].map(b => b.toString('base64')).join('.'), { mode: 0o600 });
  fs.renameSync(tmp, FILE);
  cache = obj;
}

export const secret = k => process.env['FADA_' + k.toUpperCase()] || load()[k] || '';
export function setSecret(k, v) {
  if (!(k in SECRET_FIELDS)) throw new Error('unknown secret');
  const s = { ...load() };
  if (v) s[k] = String(v).trim(); else delete s[k];
  save(s);
}
/** what the panel may see: set or not, plus the last 4 characters */
export function secretStatus() {
  const s = load();
  return Object.fromEntries(Object.keys(SECRET_FIELDS).map(k => [k, s[k] ? { set: true, hint: '…' + s[k].slice(-4) } : { set: !!secret(k), hint: secret(k) ? 'من الإعدادات' : '' }]));
}
