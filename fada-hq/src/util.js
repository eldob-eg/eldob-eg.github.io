import { TZ } from './config.js';

const parts = (d, opts) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour12: false, ...opts }).formatToParts(d).map(p => [p.type, p.value]));

/** "2026-12-16 14:05" in Cairo */
export function cairoStamp(d = new Date()) {
  const p = parts(d, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${p.year}-${p.month}-${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}`;
}
export const cairoDate = (d = new Date()) => cairoStamp(d).slice(0, 10);
export const cairoHM = (d = new Date()) => cairoStamp(d).slice(11);
export function cairoWeekday(d = new Date()) {
  return new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short' }).format(d).toLowerCase(); // sun, mon...
}
export function cairoLong(d = new Date()) {
  return new Intl.DateTimeFormat('ar-EG', { timeZone: TZ, weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
}

/** Cairo local "YYYY-MM-DD HH:MM" → Date (handles Egypt's summer time) */
export function fromCairo(local) {
  const m = String(local).trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let guess = asUtc - 2 * 3600e3;
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(guess), { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +(p.hour === '24' ? 0 : p.hour), +p.minute);
    guess += asUtc - shown;
  }
  return new Date(guess);
}

/** SQLite datetime('now') strings are UTC without a zone */
export const sqlToDate = s => (s ? new Date(String(s).replace(' ', 'T') + (String(s).endsWith('Z') ? '' : 'Z')) : null);
export const sqlNow = (offsetMs = 0) => new Date(Date.now() + offsetMs).toISOString().replace('T', ' ').slice(0, 19);

export const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
export const egp = n => `${Number(n || 0).toLocaleString('en-US')} ج`;
