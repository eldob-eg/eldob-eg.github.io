// Notifications to the CEO's iPhone and laptop (Web Push from the installed Fada app).
import * as webpush from 'web-push';
import { all, run, kvGet, kvSet, settings, logEvent } from './db.js';
import { TZ } from './config.js';

function vapid() {
  let v = kvGet('vapid');
  if (!v) { v = webpush.generateVAPIDKeys(); kvSet('vapid', v); }
  return v;
}
export const vapidPublicKey = () => vapid().publicKey;

export function saveSubscription(sub, ua) {
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint)) throw new Error('اشتراك غير صالح');
  run('INSERT INTO push_subs(endpoint,sub,ua) VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET sub=excluded.sub, ua=excluded.ua',
    sub.endpoint, JSON.stringify(sub), String(ua || '').slice(0, 200));
}
export const removeSubscription = endpoint => run('DELETE FROM push_subs WHERE endpoint=?', endpoint);
export const subscriptionCount = () => all('SELECT endpoint FROM push_subs').length;

function cairoHHMM() {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
}
export function inQuietHours() {
  const { from, to } = settings().quietHours || {};
  if (!from || !to || from === to) return false;
  const now = cairoHHMM();
  return from < to ? now >= from && now < to : now >= from || now < to;
}

/**
 * Tell the CEO something. Always lands in the activity feed; also pushed to the phone
 * unless it is quiet hours (urgent ones always push).
 */
export async function notifyCEO({ title, body, url = '/', tag, urgent = false, agent = 'system', type = 'notify' }) {
  logEvent(agent, type, `${title}${body ? ' — ' + body : ''}`, url);
  if (!urgent && inQuietHours()) { kvSet('quietQueue', [...kvGet('quietQueue', []), { title, body, url }].slice(-30)); return 0; }
  return sendPush({ title, body, url, tag });
}

/** after quiet hours: one summary push for everything that waited */
export async function flushQuietQueue() {
  const q = kvGet('quietQueue', []);
  if (!q.length || inQuietHours()) return;
  kvSet('quietQueue', []);
  await sendPush({ title: `فضة: ${q.length} حاجة مستنياك`, body: q.slice(-3).map(x => x.title).join(' · '), url: '/#/approvals', tag: 'morning' });
}

export async function sendPush(payload) {
  const v = vapid();
  webpush.setVapidDetails('mailto:noreply@fada.local', v.publicKey, v.privateKey);
  let sent = 0;
  for (const row of all('SELECT endpoint, sub FROM push_subs')) {
    try {
      await webpush.sendNotification(JSON.parse(row.sub), JSON.stringify(payload), { TTL: 3600 * 12, urgency: 'high' });
      sent++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) removeSubscription(row.endpoint);
      else console.error('[push]', e.statusCode || '', e.body || e.message);
    }
  }
  return sent;
}
