// WhatsApp Cloud API, Messenger, Instagram: messages in and out, posting, comments.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { settings } from '../db.js';
import { secret } from '../secrets.js';
import { file as getFile, signedUrl } from '../files.js';

const GRAPH = () => `https://graph.facebook.com/${settings().meta.graphVersion || 'v23.0'}`;

async function graph(path, { method = 'GET', token, body, form } = {}) {
  const r = await fetch(GRAPH() + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = new Error(`Meta: ${j.error?.message || r.status}`);
    e.code = j.error?.code; e.status = r.status; throw e;
  }
  return j;
}

/* ───── webhook security ───── */
export function verifySignature(raw, header) {
  const appSecret = secret('metaAppSecret');
  if (!appSecret) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(raw).digest('hex');
  const a = Buffer.from(String(header || '')), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Normalise any Meta webhook into [{channel, peer, name, text, media:[{id,mime}], mid}] */
export function parseWebhook(body) {
  const out = [];
  if (body?.object === 'whatsapp_business_account') {
    for (const e of body.entry || []) for (const ch of e.changes || []) {
      const v = ch.value || {};
      const names = Object.fromEntries((v.contacts || []).map(c => [c.wa_id, c.profile?.name]));
      for (const m of v.messages || []) {
        const media = ['image', 'video', 'audio', 'document', 'sticker'].filter(k => m[k]).map(k => ({ waId: m[k].id, mime: m[k].mime_type, kind: k }));
        const text = m.text?.body || m.image?.caption || m.video?.caption || m.button?.text || m.interactive?.button_reply?.title || m.interactive?.list_reply?.title
          || (m.location ? `📍 ${m.location.latitude},${m.location.longitude}` : '') || (media.length ? `[${media.map(x => x.kind).join(', ')}]` : `[${m.type}]`);
        out.push({ channel: 'whatsapp', peer: m.from, name: names[m.from] || '', text, media, mid: m.id });
      }
    }
  } else if (body?.object === 'page' || body?.object === 'instagram') {
    const channel = body.object === 'page' ? 'messenger' : 'instagram';
    for (const e of body.entry || []) for (const m of e.messaging || []) {
      if (!m.message || m.message.is_echo) continue;
      const media = (m.message.attachments || []).filter(a => a.payload?.url).map(a => ({ url: a.payload.url, kind: a.type }));
      out.push({ channel, peer: m.sender.id, name: '', text: m.message.text || (media.length ? `[${media.map(x => x.kind).join(', ')}]` : ''), media, mid: m.message.mid });
    }
  }
  return out;
}

/* ───── sending ───── */
export function channelReady(channel) {
  if (channel === 'whatsapp') return !!(secret('whatsappToken') && settings().whatsapp.phoneNumberId);
  return !!(secret('metaPageToken') && settings().meta.pageId);
}

async function waUpload(f) {
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', f.mime);
  form.append('file', new Blob([fs.readFileSync(f.abs)], { type: f.mime }), f.name);
  const j = await graph(`/${settings().whatsapp.phoneNumberId}/media`, { method: 'POST', token: secret('whatsappToken'), form });
  return j.id;
}

/** send text (and optionally one image/video from the media library) to a customer */
export async function sendMessage(channel, peer, text, fileId, imageUrl) {
  if (!channelReady(channel)) throw new Error(`${channel} مش متوصل لسه (الإعدادات)`);
  const f = fileId ? getFile(fileId) : null;
  if (channel === 'whatsapp') {
    const pid = settings().whatsapp.phoneNumberId, token = secret('whatsappToken');
    if (imageUrl) return graph(`/${pid}/messages`, { method: 'POST', token, body: { messaging_product: 'whatsapp', to: peer, type: 'image', image: { link: imageUrl, caption: text || undefined } } });
    if (f) {
      const kind = f.kind === 'video' ? 'video' : 'image';
      const id = await waUpload(f);
      return graph(`/${pid}/messages`, { method: 'POST', token, body: { messaging_product: 'whatsapp', to: peer, type: kind, [kind]: { id, caption: text || undefined } } });
    }
    return graph(`/${pid}/messages`, { method: 'POST', token, body: { messaging_product: 'whatsapp', to: peer, type: 'text', text: { body: text, preview_url: true } } });
  }
  const token = secret('metaPageToken');
  const send = message => graph(`/me/messages`, { method: 'POST', token, body: { recipient: { id: peer }, messaging_type: 'RESPONSE', message } });
  if (imageUrl) await send({ attachment: { type: 'image', payload: { url: imageUrl, is_reusable: true } } });
  else if (f) await send({ attachment: { type: f.kind === 'video' ? 'video' : 'image', payload: { url: signedUrl(f.id), is_reusable: false } } });
  return text ? send({ text }) : { ok: true };
}

/** download a WhatsApp media item a customer sent */
export async function waDownload(waId) {
  const token = secret('whatsappToken');
  const meta = await graph(`/${waId}`, { token });
  const r = await fetch(meta.url, { headers: { Authorization: 'Bearer ' + token } });
  return { buf: Buffer.from(await r.arrayBuffer()), mime: meta.mime_type };
}

/* ───── posting ───── */
export async function publishInstagram({ caption, media }) {
  const ig = settings().meta.igUserId, token = secret('metaPageToken');
  if (!ig || !token) throw new Error('إنستجرام مش متوصل (الإعدادات)');
  const files = media.map(getFile).filter(Boolean);
  if (!files.length) throw new Error('البوست محتاج صورة أو فيديو');
  const item = async (f, carousel) => {
    const isVid = f.kind === 'video';
    const body = { ...(isVid ? { media_type: carousel ? 'VIDEO' : 'REELS', video_url: signedUrl(f.id, 86400) } : { image_url: signedUrl(f.id, 86400) }), ...(carousel ? { is_carousel_item: true } : { caption }) };
    const c = await graph(`/${ig}/media`, { method: 'POST', token, body });
    if (isVid) await waitReady(c.id, token);
    return c.id;
  };
  let creation;
  if (files.length === 1) creation = await item(files[0], false);
  else {
    const children = [];
    for (const f of files.slice(0, 10)) children.push(await item(f, true));
    creation = (await graph(`/${ig}/media`, { method: 'POST', token, body: { media_type: 'CAROUSEL', children, caption } })).id;
  }
  const pub = await graph(`/${ig}/media_publish`, { method: 'POST', token, body: { creation_id: creation } });
  const info = await graph(`/${pub.id}?fields=permalink`, { token }).catch(() => ({}));
  return { id: pub.id, url: info.permalink || '' };
}
async function waitReady(id, token) {
  for (let i = 0; i < 40; i++) {
    const s = await graph(`/${id}?fields=status_code`, { token });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR') throw new Error('إنستجرام ما قبلش الفيديو');
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error('الفيديو أخد وقت طويل في إنستجرام');
}

export async function publishFacebook({ caption, media }) {
  const page = settings().meta.pageId, token = secret('metaPageToken');
  if (!page || !token) throw new Error('صفحة الفيسبوك مش متوصلة (الإعدادات)');
  const files = media.map(getFile).filter(Boolean);
  if (!files.length) return graph(`/${page}/feed`, { method: 'POST', token, body: { message: caption } });
  if (files[0].kind === 'video') return graph(`/${page}/videos`, { method: 'POST', token, body: { file_url: signedUrl(files[0].id, 86400), description: caption } });
  if (files.length === 1) return graph(`/${page}/photos`, { method: 'POST', token, body: { url: signedUrl(files[0].id, 86400), caption } });
  const ids = [];
  for (const f of files.slice(0, 10)) ids.push((await graph(`/${page}/photos`, { method: 'POST', token, body: { url: signedUrl(f.id, 86400), published: false } })).id);
  return graph(`/${page}/feed`, { method: 'POST', token, body: { message: caption, attached_media: ids.map(media_fbid => ({ media_fbid })) } });
}

/* ───── comments & insights ───── */
export async function recentComments(limit = 10) {
  const { igUserId, pageId } = settings().meta, token = secret('metaPageToken');
  if (!token) throw new Error('إنستجرام والفيسبوك مش متوصلين (الإعدادات)');
  const out = [];
  if (igUserId) {
    const j = await graph(`/${igUserId}/media?fields=id,caption,permalink,timestamp,comments.limit(20){id,text,username,timestamp,replies{id}}&limit=${limit}`, { token });
    for (const m of j.data || []) for (const c of m.comments?.data || []) out.push({ platform: 'instagram', id: c.id, post: (m.caption || '').slice(0, 80), permalink: m.permalink, user: c.username, text: c.text, ts: c.timestamp, replied: !!c.replies?.data?.length });
  }
  if (pageId) {
    const j = await graph(`/${pageId}/posts?fields=id,message,permalink_url,comments.limit(20){id,message,from,created_time,comment_count}&limit=${limit}`, { token });
    for (const p of j.data || []) for (const c of p.comments?.data || []) out.push({ platform: 'facebook', id: c.id, post: (p.message || '').slice(0, 80), permalink: p.permalink_url, user: c.from?.name || '', text: c.message, ts: c.created_time, replied: c.comment_count > 0 });
  }
  return out.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
}

export async function replyComment(platform, commentId, message) {
  const token = secret('metaPageToken');
  return platform === 'instagram'
    ? graph(`/${commentId}/replies`, { method: 'POST', token, body: { message } })
    : graph(`/${commentId}/comments`, { method: 'POST', token, body: { message } });
}

export async function igInsights(limit = 12) {
  const ig = settings().meta.igUserId, token = secret('metaPageToken');
  if (!ig || !token) throw new Error('إنستجرام مش متوصل (الإعدادات)');
  const j = await graph(`/${ig}/media?fields=id,caption,media_type,timestamp,like_count,comments_count,permalink&limit=${limit}`, { token });
  return (j.data || []).map(m => ({ id: m.id, type: m.media_type, ts: m.timestamp, likes: m.like_count, comments: m.comments_count, caption: (m.caption || '').slice(0, 100), url: m.permalink }));
}
