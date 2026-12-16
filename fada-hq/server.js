// Fada HQ — the AI company that runs Fada. One process on the CEO's laptop.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { PORT, HOST, PUBLIC_DIR, ACTION_LABELS } from './src/config.js';
import { all, get, run, j, settings, saveSettings, onEvent, logEvent, kvGet, kvSet } from './src/db.js';
import { SECRET_FIELDS, secretStatus, setSecret, secret } from './src/secrets.js';
import * as auth from './src/auth.js';
import { seedAgents, agents, agent, updateAgent } from './src/agents/store.js';
import { IMPORTANCE, DEPTS, personaFor } from './src/agents/roster.js';
import { getGuide, setGuide } from './src/agents/guide.js';
import { createTask, task as getTask, steps, onChat, chatLines } from './src/tasks.js';
import { approval, approvals, decide } from './src/approvals.js';
import { startQueue, queueState, cancelTask, retryTask, resume, kick } from './src/queue.js';
import { startScheduler, JOBS } from './src/scheduler.js';
import { usageSummary, MODELS, spentMonth, spentToday } from './src/budget.js';
import { vapidPublicKey, saveSubscription, subscriptionCount, sendPush } from './src/push.js';
import { newFileTarget, registerFile, file as getFile, listFiles, checkSigned, mimeOf } from './src/files.js';
import { customerMessage, ceoMessage, ceoReply } from './src/inbox.js';
import * as meta from './src/integrations/meta.js';
import * as site from './src/integrations/site.js';
import * as orders from './src/integrations/orders.js';
import { clip } from './src/util.js';

seedAgents();

/* ───────── tiny router ───────── */
const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ method, re, keys, handler, ...opts });
};
const send = (res, status, body, headers = {}) => {
  const isJson = typeof body !== 'string' && !Buffer.isBuffer(body);
  res.writeHead(status, { 'Content-Type': isJson ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isJson ? JSON.stringify(body) : body);
};
async function readBody(req, limit = 2e6) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('الطلب كبير قوي'), { status: 413 }); chunks.push(c); }
  return Buffer.concat(chunks);
}
const json = async req => { const b = await readBody(req); return b.length ? JSON.parse(b.toString('utf8')) : {}; };
const clientIp = req => String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
const isSecure = req => req.headers['x-forwarded-proto'] === 'https' || !/^(localhost|127\.|\[::1\])/.test(String(req.headers.host || ''));

/* ───────── static app ───────── */
const STATIC_TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const abs = path.resolve(PUBLIC_DIR, rel);
  if (!abs.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(abs) || fs.statSync(abs).isDirectory()) return false;
  const ext = path.extname(abs);
  res.writeHead(200, {
    'Content-Type': STATIC_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || rel === 'sw.js' ? 'no-cache' : 'public, max-age=300',
    'X-Content-Type-Options': 'nosniff',
    ...(ext === '.html' ? { 'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'", 'Referrer-Policy': 'no-referrer' } : {}),
  });
  fs.createReadStream(abs).pipe(res);
  return true;
}

/** files with Range support (iPhone needs it for video) */
function streamFile(req, res, f, extraHeaders = {}) {
  const stat = fs.statSync(f.abs);
  const range = String(req.headers.range || '').match(/bytes=(\d*)-(\d*)/);
  const base = { 'Content-Type': f.mime || mimeOf(f.abs), 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `inline; filename="${encodeURIComponent(f.name || path.basename(f.abs))}"`, ...extraHeaders };
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : stat.size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : stat.size - 1;
    start = Math.max(0, start); end = Math.min(stat.size - 1, end);
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end(); }
    res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(f.abs, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...base, 'Content-Length': stat.size });
  fs.createReadStream(f.abs).pipe(res);
}

/* ───────── live updates (Server-Sent Events) ───────── */
const streams = new Set();
const broadcast = (type, data) => { const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`; for (const s of streams) s.write(msg); };
onEvent(ev => broadcast('event', ev));
onChat(line => broadcast('chat', line));
setInterval(() => { for (const s of streams) s.write(': ping\n\n'); }, 25e3);

/* ═════════ public routes ═════════ */
route('GET', '/health', () => ({ ok: true, at: new Date().toISOString() }), { public: true });

route('GET', '/api/session', req => ({ authed: !!auth.sessionFrom(req), setup: auth.needsSetup(), company: settings().company }), { public: true });
route('POST', '/api/setup', () => {}, { public: true, raw: true }); // handled in the server below
route('POST', '/api/login', async (req, res) => {
  const body = await json(req);
  const token = auth.login(body, clientIp(req), req.headers['user-agent']);
  const ua = String(req.headers['user-agent'] || '');
  logEvent('ceo', 'login', `دخول جديد من ${/iPhone/.test(ua) ? 'آيفون' : /iPad/.test(ua) ? 'آيباد' : /Android/.test(ua) ? 'أندرويد' : /Windows/.test(ua) ? 'ويندوز' : /Mac/.test(ua) ? 'ماك' : 'جهاز'}`);
  send(res, 200, { ok: true }, { 'Set-Cookie': auth.cookie(token, isSecure(req)) });
}, { public: true, raw: true });
route('POST', '/api/logout', (req, res) => { auth.logout(req); send(res, 200, { ok: true }, { 'Set-Cookie': auth.cookie('', isSecure(req)) }); }, { public: true, raw: true });

// Meta webhooks (WhatsApp, Instagram, Messenger)
route('GET', '/webhooks/meta', (req, res, p, url) => {
  const q = url.searchParams;
  const vt = settings().whatsapp.verifyToken;
  if (q.get('hub.mode') === 'subscribe' && vt && q.get('hub.verify_token') === vt) return send(res, 200, q.get('hub.challenge') || '');
  send(res, 403, 'forbidden');
}, { public: true, raw: true });
route('POST', '/webhooks/meta', async (req, res) => {
  const raw = await readBody(req, 5e6);
  if (!meta.verifySignature(raw, req.headers['x-hub-signature-256'])) { console.warn('[webhook] bad signature'); return send(res, 401, 'bad signature'); }
  send(res, 200, 'ok'); // answer Meta fast, work after
  try {
    const body = JSON.parse(raw.toString('utf8'));
    for (const m of meta.parseWebhook(body)) {
      if (m.mid && kvGet('mid:' + m.mid)) continue; // Meta retries; handle each message once
      if (m.mid) kvSet('mid:' + m.mid, 1);
      await customerMessage(m);
    }
  } catch (e) { console.error('[webhook]', e); }
}, { public: true, raw: true });

// signed links for Instagram/Facebook to fetch media
route('GET', '/pub/:id', (req, res, p, url) => {
  const id = p.id.replace(/\.\w+$/, '');
  if (!checkSigned(id, url.searchParams.get('exp'), url.searchParams.get('sig'))) return send(res, 403, 'expired');
  const f = getFile(id);
  if (!f) return send(res, 404, 'not found');
  streamFile(req, res, f, { 'Cache-Control': 'private, max-age=3600' });
}, { public: true, raw: true });

/* ═════════ CEO routes ═════════ */
route('GET', '/api/stream', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write(': hi\n\n');
  streams.add(res);
  req.on('close', () => streams.delete(res));
}, { raw: true });

function setupChecklist() {
  const s = settings(), sec = secretStatus();
  return [
    { id: 'anthropic', done: sec.anthropicKey.set, label: 'مفتاح Anthropic (عشان الموظفين يشتغلوا)' },
    { id: 'push', done: subscriptionCount() > 0, label: 'تشغيل الإشعارات على الآيفون' },
    { id: 'github', done: sec.githubToken.set, label: 'مفتاح GitHub (رفع المنتجات على الموقع)' },
    { id: 'orders', done: !!(s.orders.url && sec.ordersKey.set), label: 'ربط شيت الطلبات' },
    { id: 'publicUrl', done: !!s.publicUrl, label: 'اللينك العام للابتوب (Tailscale)' },
    { id: 'whatsapp', done: meta.channelReady('whatsapp'), label: 'ربط رقم الواتساب' },
    { id: 'meta', done: meta.channelReady('instagram'), label: 'ربط إنستجرام وفيسبوك' },
  ];
}

route('GET', '/api/overview', () => {
  const evs = all(`SELECT * FROM events ORDER BY id DESC LIMIT 40`);
  return {
    company: settings().company, queue: queueState(), checklist: setupChecklist(),
    counts: {
      approvals: get(`SELECT COUNT(*) n FROM approvals WHERE status='pending'`).n,
      inReview: get(`SELECT COUNT(*) n FROM approvals WHERE status='review'`).n,
      openTasks: get(`SELECT COUNT(*) n FROM tasks WHERE status IN ('queued','running')`).n,
      doneToday: get(`SELECT COUNT(*) n FROM tasks WHERE status='done' AND finished_at >= date('now')`).n,
      unread: get(`SELECT COALESCE(SUM(unread),0) n FROM contacts`).n,
      scheduledPosts: get(`SELECT COUNT(*) n FROM content WHERE status='scheduled'`).n,
      ordersToday: get(`SELECT COUNT(*) n FROM orders_seen WHERE seen_at >= date('now')`).n,
    },
    spend: { month: spentMonth(), today: spentToday(), budget: settings().budget },
    working: all(`SELECT t.id, t.agent_id, t.title FROM tasks t WHERE t.status='running'`),
    agents: agents().map(a => ({ id: a.id, name: a.name, dept: a.dept, enabled: a.enabled })),
    events: evs,
  };
});

route('GET', '/api/events', (req, res, p, url) => all(`SELECT * FROM events WHERE id < ? ORDER BY id DESC LIMIT 60`, Number(url.searchParams.get('before')) || 1e12));

/* the 3D office: who is where and doing what */
route('GET', '/api/office', () => {
  const running = Object.fromEntries(all(`SELECT agent_id, title, id FROM tasks WHERE status='running'`).map(t => [t.agent_id, t]));
  const queued = Object.fromEntries(all(`SELECT agent_id, COUNT(*) n FROM tasks WHERE status='queued' GROUP BY agent_id`).map(r => [r.agent_id, r.n]));
  const pend = {};
  for (const a of all(`SELECT id, agent_id, title, status FROM approvals WHERE status IN ('pending','review') ORDER BY id DESC`)) (pend[a.agent_id] ||= []).push(a);
  const done = Object.fromEntries(all(`SELECT agent_id, COUNT(*) n FROM tasks WHERE status='done' AND finished_at >= date('now') GROUP BY agent_id`).map(r => [r.agent_id, r.n]));
  return {
    company: settings().company, queue: queueState(),
    agents: agents().map(a => ({
      id: a.id, role: a.name, dept: a.dept, custom: a.custom, enabled: a.enabled, importance: a.importance, tasks: a.tasks, persona: personaFor(a.id),
      state: !a.enabled ? 'off' : running[a.id] ? 'working' : queued[a.id] ? 'queued' : 'idle',
      current: running[a.id] ? { id: running[a.id].id, title: running[a.id].title } : null,
      queued: queued[a.id] || 0, doneToday: done[a.id] || 0, approvals: (pend[a.id] || []).slice(0, 5),
    })),
  };
});

/* approvals */
route('GET', '/api/approvals', (req, res, p, url) => approvals(url.searchParams.get('status') || 'pending,review', 100).map(a => ({ ...a, kindLabel: ACTION_LABELS[a.kind] || a.kind, agentName: agent(a.agent_id)?.name })));
route('GET', '/api/approvals/:id', (req, res, p) => { const a = approval(Number(p.id)); return a ? { ...a, kindLabel: ACTION_LABELS[a.kind] || a.kind, agentName: agent(a.agent_id)?.name } : { error: 'مش موجود' }; });
route('POST', '/api/approvals/:id', async (req, res, p) => { const b = await json(req); return decide(Number(p.id), b.decision, { note: clip(b.note || '', 2000), edits: b.edits || null }); });

/* chat with the chief (or any employee) */
route('GET', '/api/chat', (req, res, p, url) => chatLines('ceo', '', 60, Number(url.searchParams.get('before')) || null).map(l => ({ ...l, agentName: agent(l.agent_id)?.name })));
route('POST', '/api/chat', async req => { const b = await json(req); if (!String(b.text || '').trim() && !b.attachments?.length) throw new Error('اكتب حاجة'); return { task: ceoMessage({ text: clip(b.text || '', 8000), attachments: b.attachments || [], to: b.to || 'chief' }) }; });

/* employees */
route('GET', '/api/agents', () => agents().map(a => ({
  id: a.id, name: a.name, persona: personaFor(a.id), title_en: a.title_en, dept: a.dept, importance: a.importance, importanceLabel: IMPORTANCE[a.importance], phase: a.phase,
  enabled: a.enabled, model: a.model, effort: a.effort, custom: a.custom, tasks: a.tasks, tools: a.tools, extra: a.extra,
  working: get(`SELECT COUNT(*) n FROM tasks WHERE agent_id=? AND status='running'`, a.id).n,
  queued: get(`SELECT COUNT(*) n FROM tasks WHERE agent_id=? AND status='queued'`, a.id).n,
  doneWeek: get(`SELECT COUNT(*) n FROM tasks WHERE agent_id=? AND status='done' AND finished_at >= datetime('now','-7 days')`, a.id).n,
  costMonth: get(`SELECT COALESCE(SUM(cost),0) c FROM usage WHERE agent_id=? AND ts >= date('now','start of month')`, a.id).c,
})));
route('GET', '/api/agents/:id', (req, res, p) => {
  const a = agent(p.id);
  if (!a) return { error: 'مش موجود' };
  return { ...a, importanceLabel: IMPORTANCE[a.importance], schedule: Object.entries(JOBS).filter(([, d]) => d.agent === a.id).map(([k, d]) => ({ job: k, title: d.title, at: settings().schedule[k] })), tasksList: all(`SELECT id,title,status,created_by,created_at,finished_at,cost FROM tasks WHERE agent_id=? ORDER BY id DESC LIMIT 40`, a.id) };
});
route('PATCH', '/api/agents/:id', async (req, res, p) => {
  const b = await json(req);
  const a = updateAgent(p.id, b);
  logEvent('ceo', 'agent', `${a.name}: ${'enabled' in b ? (b.enabled ? 'اشتغل' : 'وقف') : 'اتعدّل'}`);
  kick();
  return a;
});

/* tasks */
route('GET', '/api/tasks', (req, res, p, url) => {
  const st = url.searchParams.get('status'), ag = url.searchParams.get('agent');
  const where = [], args = [];
  if (st) { where.push(`status IN (${st.split(',').map(() => '?').join(',')})`); args.push(...st.split(',')); }
  if (ag) { where.push('agent_id=?'); args.push(ag); }
  return all(`SELECT id,agent_id,title,status,created_by,priority,created_at,started_at,finished_at,cost,substr(result,1,300) result,error FROM tasks ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 150`, ...args)
    .map(t => ({ ...t, agentName: agent(t.agent_id)?.name }));
});
route('GET', '/api/tasks/:id', (req, res, p) => { const t = getTask(Number(p.id)); return t ? { ...t, agentName: agent(t.agent_id)?.name, steps: steps(t.id), children: all('SELECT id,agent_id,title,status FROM tasks WHERE parent_id=?', t.id) } : { error: 'مش موجودة' }; });
route('POST', '/api/tasks', async req => { const b = await json(req); return { id: createTask({ agent_id: b.agent_id, title: clip(b.title || b.input || 'مهمة', 150), input: clip(b.input || '', 20000), attachments: b.attachments || [], priority: 2, created_by: 'ceo', thread: 'ceo' }) }; });
route('POST', '/api/tasks/:id/cancel', (req, res, p) => { cancelTask(Number(p.id)); return { ok: true }; });
route('POST', '/api/tasks/:id/retry', (req, res, p) => { retryTask(Number(p.id)); return { ok: true }; });
route('POST', '/api/queue/resume', () => { resume(); return queueState(); });

/* files */
route('POST', '/api/files', async (req, res) => {
  const name = decodeURIComponent(String(req.headers['x-name'] || 'file')).slice(0, 120);
  const note = decodeURIComponent(String(req.headers['x-note'] || '')).slice(0, 300);
  const t = newFileTarget(name);
  let size = 0;
  req.on('data', c => { size += c.length; if (size > 1.5e9) req.destroy(); });
  await pipeline(req, fs.createWriteStream(t.abs));
  const f = registerFile({ id: t.id, rel: t.rel, name, origin: 'ceo', note });
  logEvent('ceo', 'file', `رفعت ${f.name}`, `file:${f.id}`);
  send(res, 200, { id: f.id, name: f.name, kind: f.kind, url: `/files/${f.id}` });
}, { raw: true });
route('GET', '/api/files', (req, res, p, url) => listFiles({ kind: url.searchParams.get('kind') || undefined, limit: 200 }));
route('GET', '/files/:id', (req, res, p) => { const f = getFile(p.id); if (!f || !fs.existsSync(f.abs)) return send(res, 404, 'not found'); streamFile(req, res, f, { 'Cache-Control': 'private, max-age=86400' }); }, { raw: true });
route('DELETE', '/api/files/:id', (req, res, p) => { const f = getFile(p.id); if (f) { fs.rmSync(f.abs, { force: true }); run('DELETE FROM files WHERE id=?', f.id); } return { ok: true }; });

/* products: the CEO sends a new product to the catalog employee */
route('GET', '/api/products', async () => { const { data } = await site.readSite(); return { products: data.products, categories: data.categories, base: site.siteUrl('') }; });
route('POST', '/api/products/new', async req => {
  const b = await json(req);
  if (!b.files?.length) throw new Error('ابعت صورة واحدة على الأقل');
  const input = `الـ CEO عايز يضيف منتج جديد على الموقع.\nكلامه: ${b.text || '(مفيش)'}\nالسعر: ${b.price || 'مش مكتوب — اسأله'}${b.compare ? `\nالسعر قبل الخصم: ${b.compare}` : ''}${b.category ? `\nالقسم: ${b.category}` : ''}\nالصور مرفقة بالترتيب اللي بعته.`;
  return { id: createTask({ agent_id: 'catalog', title: `منتج جديد: ${clip(b.text || 'من الصور', 60)}`, input, attachments: b.files, priority: 2, created_by: 'ceo' }) };
});

/* orders */
route('GET', '/api/orders', async () => ({ ready: orders.ordersReady(), orders: orders.ordersReady() ? await orders.listOrders(100) : [], statuses: orders.STATUS_AR }));
route('POST', '/api/orders/:id/status', async (req, res, p) => { const b = await json(req); await orders.setOrderStatus(decodeURIComponent(p.id), b.status); logEvent('ceo', 'order', `الطلب ${decodeURIComponent(p.id)}: ${orders.STATUS_AR[b.status]}`); return { ok: true }; });

/* content calendar */
route('GET', '/api/content', () => all(`SELECT * FROM content ORDER BY COALESCE(scheduled_at, created_at) DESC LIMIT 120`).map(c => ({ ...c, platforms: j(c.platforms, []), media: j(c.media, []).map(id => ({ id, url: `/files/${id}`, kind: getFile(id)?.kind })), result: j(c.result) })));
route('POST', '/api/content/:id/cancel', (req, res, p) => { run(`UPDATE content SET status='cancelled' WHERE id=? AND status IN ('scheduled','pending')`, Number(p.id)); return { ok: true }; });

/* customer inbox */
route('GET', '/api/inbox', () => all(`SELECT c.*, (SELECT text FROM chat WHERE chat.channel=c.channel AND chat.peer=c.peer ORDER BY id DESC LIMIT 1) last_text FROM contacts c ORDER BY COALESCE(c.last_in, c.last_out) DESC LIMIT 200`));
route('GET', '/api/inbox/:channel/:peer', (req, res, p) => {
  run('UPDATE contacts SET unread=0 WHERE channel=? AND peer=?', p.channel, p.peer);
  return { contact: get('SELECT * FROM contacts WHERE channel=? AND peer=?', p.channel, p.peer), messages: chatLines(p.channel, p.peer, 200).map(l => ({ ...l, agentName: agent(l.agent_id)?.name })) };
});
route('POST', '/api/inbox/:channel/:peer', async (req, res, p) => {
  const b = await json(req);
  if ('takeover' in b) { run('UPDATE contacts SET takeover=? WHERE channel=? AND peer=?', b.takeover ? 1 : 0, p.channel, p.peer); logEvent('ceo', 'inbox', `${b.takeover ? 'مسكت' : 'سبت'} محادثة ${p.peer}`); }
  if (b.text) await ceoReply({ channel: p.channel, peer: p.peer, text: clip(b.text, 4000), file: b.file || null });
  if (b.note !== undefined) run('UPDATE contacts SET notes=? WHERE channel=? AND peer=?', clip(b.note, 4000), p.channel, p.peer);
  return { ok: true };
});

/* money */
route('GET', '/api/usage', (req, res, p, url) => ({ ...usageSummary(Number(url.searchParams.get('days')) || 30), models: MODELS }));
route('GET', '/api/ledger', () => ({
  last: all('SELECT * FROM ledger ORDER BY id DESC LIMIT 200'),
  month: all(`SELECT kind, ROUND(SUM(amount)) total FROM ledger WHERE ts >= date('now','start of month') GROUP BY kind`),
}));
route('POST', '/api/ledger', async req => { const b = await json(req); if (!['sale', 'expense'].includes(b.kind) || !(Number(b.amount) > 0)) throw new Error('بيانات ناقصة'); run('INSERT INTO ledger(kind,amount,category,note) VALUES(?,?,?,?)', b.kind, Number(b.amount), clip(b.category || 'other', 40), clip(b.note || '', 300)); return { ok: true }; });
route('GET', '/api/inventory', () => all('SELECT *, qty <= low_at AS low FROM inventory ORDER BY name'));
route('PUT', '/api/inventory/:sku', async (req, res, p) => { const b = await json(req); run(`INSERT INTO inventory(sku,name,qty,low_at,note) VALUES(?,?,?,?,?) ON CONFLICT(sku) DO UPDATE SET name=excluded.name, qty=excluded.qty, low_at=excluded.low_at, note=excluded.note, updated_at=datetime('now')`, decodeURIComponent(p.sku), clip(b.name || p.sku, 80), Number(b.qty) || 0, Number(b.low_at ?? 2), clip(b.note || '', 300)); return { ok: true }; });

/* knowledge */
route('GET', '/api/guide', () => ({ text: getGuide(), notes: all('SELECT * FROM notes ORDER BY id DESC LIMIT 300') }));
route('PUT', '/api/guide', async req => { setGuide((await json(req)).text); logEvent('ceo', 'guide', 'عدّلت دليل الشركة'); return { ok: true }; });
route('DELETE', '/api/notes/:id', (req, res, p) => { run('DELETE FROM notes WHERE id=?', Number(p.id)); return { ok: true }; });

/* settings */
route('GET', '/api/settings', () => ({
  settings: settings(), secrets: secretStatus(), secretLabels: SECRET_FIELDS, actionLabels: ACTION_LABELS,
  models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, v.label])), jobs: Object.fromEntries(Object.entries(JOBS).map(([k, d]) => [k, { title: d.title, agent: d.agent, agentName: agent(d.agent)?.name }])),
  vapidPublicKey: vapidPublicKey(), pushDevices: subscriptionCount(), webhookUrl: settings().publicUrl ? settings().publicUrl.replace(/\/$/, '') + '/webhooks/meta' : '',
}));
route('PUT', '/api/settings', async req => {
  const b = await json(req);
  const allowed = ['company', 'budget', 'models', 'reviewerGate', 'schedule', 'site', 'orders', 'whatsapp', 'meta', 'publicUrl', 'quietHours', 'policy'];
  const patch = Object.fromEntries(Object.entries(b).filter(([k]) => allowed.includes(k)));
  if (patch.publicUrl) patch.publicUrl = String(patch.publicUrl).trim().replace(/\/$/, '');
  if (patch.publicUrl && !/^https:\/\//.test(patch.publicUrl)) throw new Error('اللينك العام لازم يبدأ بـ https://');
  const s = saveSettings(patch);
  logEvent('ceo', 'settings', 'عدّلت الإعدادات');
  kick();
  return s;
});
route('PUT', '/api/secrets', async req => {
  const b = await json(req);
  setSecret(b.key, b.value);
  logEvent('ceo', 'settings', `${b.value ? 'حطيت' : 'شلت'} ${SECRET_FIELDS[b.key]}`);
  if (b.key === 'anthropicKey') kick();
  return secretStatus();
});
route('POST', '/api/password', async req => { auth.changePassword(await json(req)); return { ok: true }; });

/* notifications */
route('POST', '/api/push/subscribe', async req => { saveSubscription((await json(req)).subscription, req.headers['user-agent']); return { ok: true, devices: subscriptionCount() }; });
route('POST', '/api/push/test', async () => ({ sent: await sendPush({ title: 'فضة', body: 'الإشعارات شغالة ✓', url: '/' }) }));

/* ───────── server ───────── */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const pathname = decodeURIComponent(url.pathname);
  try {
    const r = routes.find(x => x.method === req.method && x.re.test(pathname));
    if (!r) {
      if (req.method === 'GET' && serveStatic(req, res, pathname)) return;
      if (req.method === 'GET' && !pathname.startsWith('/api/')) return serveStatic(req, res, '/') || send(res, 404, 'not found');
      return send(res, 404, { error: 'مش موجود' });
    }
    if (!r.public) {
      if (!auth.sessionFrom(req)) return send(res, 401, { error: 'لازم تسجّل دخول' });
      // only our app can call the API (blocks cross-site form posts)
      if (req.method !== 'GET' && req.headers['x-fada'] !== '1') return send(res, 403, { error: 'forbidden' });
    }
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(pathname.match(r.re)[i + 1])]));
    if (r.method === 'POST' && pathname === '/api/setup') {
      const body = await json(req);
      auth.setup(body);
      const token = auth.login({ user: body.user, pass: body.pass }, clientIp(req), req.headers['user-agent']);
      logEvent('ceo', 'login', 'اتعمل حساب الـ CEO');
      return send(res, 200, { ok: true }, { 'Set-Cookie': auth.cookie(token, isSecure(req)) });
    }
    const out = await r.handler(req, res, params, url);
    if (!r.raw && !res.headersSent) send(res, out?.error ? 404 : 200, out ?? { ok: true });
  } catch (e) {
    if (!res.headersSent) send(res, e.status || 400, { error: e.message || 'خطأ' });
    if (!e.status || e.status >= 500) console.error(`[${req.method} ${pathname}]`, e.message);
  }
});
server.requestTimeout = 0; // big video uploads
server.headersTimeout = 60e3;

server.listen(PORT, HOST, () => {
  console.log(`\n  فضة HQ شغال على  http://localhost:${PORT}\n`);
  const code = auth.setupCode();
  if (code) console.log(`  أول مرة؟ افتح اللينك واعمل حسابك. كود الإعداد:  ${code}\n`);
  startQueue();
  startScheduler();
  logEvent('system', 'start', 'السيستم اشتغل');
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { console.log('\n  بيقفل…'); server.close(); process.exit(0); });
process.on('unhandledRejection', e => console.error('[unhandled]', e));
