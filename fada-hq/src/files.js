// Media library: photos and videos the CEO sends, designs and edited videos the team makes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpegPath from 'ffmpeg-static';
import { FILES_DIR } from './config.js';
import { get, all, run, kvGet, kvSet, settings } from './db.js';

const exec = promisify(execFile);
export const FFMPEG = process.env.FFMPEG_PATH || ffmpegPath;

const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
  mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac',
  pdf: 'application/pdf', svg: 'image/svg+xml',
};
export const mimeOf = name => MIME[String(name).split('.').pop().toLowerCase()] || 'application/octet-stream';
const kindOf = mime => mime.split('/')[0] === 'application' ? 'doc' : mime.split('/')[0];

export function newFileTarget(name) {
  const id = crypto.randomBytes(8).toString('hex');
  const ext = (String(name).match(/\.([a-z0-9]{2,5})$/i)?.[1] || 'bin').toLowerCase();
  const month = new Date().toISOString().slice(0, 7);
  const dir = path.join(FILES_DIR, month);
  fs.mkdirSync(dir, { recursive: true });
  return { id, abs: path.join(dir, `${id}.${ext}`), rel: `${month}/${id}.${ext}` };
}

export function registerFile({ id, rel, name, origin = 'ceo', note = '' }) {
  const abs = path.join(FILES_DIR, rel);
  const mime = mimeOf(rel);
  run('INSERT INTO files(id,name,path,mime,size,kind,origin,note) VALUES(?,?,?,?,?,?,?,?)',
    id, String(name || path.basename(rel)).slice(0, 200), rel, mime, fs.statSync(abs).size, kindOf(mime), origin, String(note).slice(0, 500));
  return file(id);
}

export function saveBuffer(buf, name, origin, note) {
  const t = newFileTarget(name);
  fs.writeFileSync(t.abs, buf);
  return registerFile({ id: t.id, rel: t.rel, name, origin, note });
}

export const file = id => {
  const f = get('SELECT * FROM files WHERE id=?', String(id || '').replace(/^file:/, ''));
  return f ? { ...f, abs: path.join(FILES_DIR, f.path), url: `/files/${f.id}` } : null;
};
export const listFiles = ({ kind, limit = 60 } = {}) =>
  all(`SELECT id,name,mime,size,kind,origin,note,created_at FROM files ${kind ? 'WHERE kind=?' : ''} ORDER BY created_at DESC LIMIT ?`, ...(kind ? [kind, limit] : [limit]))
    .map(f => ({ ...f, url: `/files/${f.id}` }));

/** An image block Claude can look at (downscaled to ≤1568px JPEG when large or not a supported type). */
export async function imageBlock(f) {
  const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.mime);
  let buf = fs.readFileSync(f.abs), media = f.mime;
  if (!ok || buf.length > 3.5e6) {
    const { stdout } = await exec(FFMPEG, ['-v', 'error', '-i', f.abs, '-vf', "scale='min(1568,iw)':-2", '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-q:v', '4', '-'],
      { encoding: 'buffer', maxBuffer: 50e6 });
    buf = stdout; media = 'image/jpeg';
  }
  return { type: 'image', source: { type: 'base64', media_type: media, data: buf.toString('base64') } };
}

/* ───── signed public links (Instagram/Facebook fetch media from the laptop through the public URL) ───── */
function linkKey() {
  let k = kvGet('linkKey');
  if (!k) { k = crypto.randomBytes(32).toString('hex'); kvSet('linkKey', k); }
  return k;
}
const sign = (id, exp) => crypto.createHmac('sha256', linkKey()).update(`${id}.${exp}`).digest('base64url');
export function signedUrl(id, ttlSec = 3600) {
  const base = settings().publicUrl;
  if (!base) throw new Error('اللينك العام بتاع اللابتوب مش متحط في الإعدادات (محتاجينه عشان إنستجرام يشوف الصور)');
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const f = file(id);
  const ext = f ? path.extname(f.path) : '';
  return `${base.replace(/\/$/, '')}/pub/${id}${ext}?exp=${exp}&sig=${sign(id, exp)}`;
}
export function checkSigned(id, exp, sig) {
  if (!exp || Number(exp) < Date.now() / 1000) return false;
  const a = Buffer.from(String(sig || '')), b = Buffer.from(sign(id, Number(exp)));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
