// End-to-end: real code paths, with a scripted Claude and fake GitHub/Meta/Sheets servers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'fada-e2e-'));
process.env.FADA_DATA_DIR = DATA;
process.env.FADA_ANTHROPICKEY = 'test-key';
process.env.FADA_GITHUBTOKEN = 'gh-test';
process.env.FADA_WHATSAPPTOKEN = 'wa-test';
process.env.FADA_ORDERSKEY = 'orders-test';
process.env.FADA_METAAPPSECRET = 'app-secret';

/* ── fake outside world ── */
const siteData = JSON.parse(fs.readFileSync(new URL('../../fada/data.json', import.meta.url)));
let siteSha = 'sha1';
const sent = { wa: [], gh: [], sheet: [] };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.startsWith('https://api.github.com/')) {
    if (u.includes('/contents/fada/data.json')) {
      if ((opts.method || 'GET') === 'GET') return ok({ sha: siteSha, content: Buffer.from(JSON.stringify(siteData)).toString('base64') });
      const b = JSON.parse(opts.body);
      if (b.sha !== siteSha) return new Response('{}', { status: 409 });
      Object.assign(siteData, JSON.parse(Buffer.from(b.content, 'base64').toString())); siteSha = 'sha' + Date.now();
      sent.gh.push('data.json'); return ok({});
    }
    if ((opts.method || 'GET') === 'GET') return new Response('{}', { status: 404 });
    sent.gh.push(u.split('/contents/')[1]); return ok({});
  }
  if (u.startsWith('https://graph.facebook.com/')) { sent.wa.push(JSON.parse(opts.body || '{}')); return ok({ messages: [{ id: 'wamid.1' }] }); }
  if (u.startsWith('https://script.google.com/')) {
    if (opts.method === 'POST') { sent.sheet.push(JSON.parse(opts.body)); return ok({ ok: true }); }
    return ok({ ok: true, orders: [{ id: 'FD-261216-0001', status: 'new', name: 'منى', phone: '01012345678', gov: 'القاهرة', total: 1450, items: '1 × كل الطرق تؤدي إليك' }] });
  }
  return realFetch(url, opts);
};

/* ── scripted Claude ── */
const use = (name, input, id = name + Math.random().toString(36).slice(2, 7)) => ({ type: 'tool_use', id, name, input });
const say = text => ({ type: 'text', text });
const calls = [];
let imageId = null;
const SCRIPTS = {
  chief: turn => turn === 0 ? [use('hand_off', { to: 'catalog', title: 'منتج جديد: انسيال', brief: 'الـ CEO عايز انسيال قلب بـ 950 ج. الصور مرفقة.', attachments: [imageId] })]
    : [say('تمام، اديت الانسيال لموظف الكتالوج، وهيوصلك للموافقة.')],
  catalog: turn => turn === 0 ? [use('catalog_categories', {})]
    : turn === 1 ? [use('propose_product', { product: { id: 'heart-bracelet', category: 'necklaces', name: { ar: 'انسيال القلب', en: 'Heart Bracelet' }, short: { ar: 'قلب صغير على إيدك', en: 'A small heart' }, desc: { ar: 'وصف', en: 'desc' }, price: 950, images: [imageId], engrave: { type: 'text', max: 10 } }, note_to_ceo: 'انسيال جديد بالسعر اللي قلته' })]
    : [say('جهزت الانسيال وبعته للموافقة.')],
  reviewer: (turn, params) => {
    const id = Number(JSON.stringify(params.messages[0].content).match(/الموافقة رقم (\d+)/)[1]);
    return turn === 0 ? [use('review_pass', { id, note: 'السعر والصور تمام' })] : [say('عدّى.')];
  },
  customer_service: turn => turn === 0 ? [use('send_product', { id: 'kol-eltorok-toaady-eilayk-necklace', message: 'دي أكتر قطعة بيحبوها 🤍' })]
    : [say('رديت وبعت المنتج.')],
};
const fakeClient = { beta: { messages: { create: async params => {
  const id = params.system[1].text.match(/employee id is "(\w+)"/)[1];
  const turn = params.messages.filter(m => m.role === 'assistant').length;
  calls.push({ id, turn, tools: params.tools.map(t => t.name), effort: params.output_config.effort, fallbacks: params.fallbacks });
  const content = SCRIPTS[id](turn, params);
  return { model: params.model, stop_reason: content.some(c => c.type === 'tool_use') ? 'tool_use' : 'end_turn', content, usage: { input_tokens: 3000, output_tokens: 200, cache_read_input_tokens: 2000 } };
} } } };

const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 50)); } throw new Error('timeout'); };

const db = await import('../src/db.js');
const { seedAgents, updateAgent } = await import('../src/agents/store.js');
const { setClientFactory } = await import('../src/agents/runtime.js');
const { startQueue, stopQueue } = await import('../src/queue.js');
const { ceoMessage, customerMessage } = await import('../src/inbox.js');
const { approvals, decide } = await import('../src/approvals.js');
const { saveBuffer } = await import('../src/files.js');
const meta = await import('../src/integrations/meta.js');
const scheduler = await import('../src/scheduler.js');
seedAgents();
setClientFactory(() => fakeClient);
startQueue();

test('CEO → chief → catalog → reviewer → CEO approves → product is on the site', async () => {
  imageId = saveBuffer(fs.readFileSync(new URL('../assets/logo.png', import.meta.url)), 'bracelet.png', 'ceo').id;
  ceoMessage({ text: 'عايز أنزّل انسيال قلب بـ 950', attachments: [imageId] });
  const ap = await until(() => approvals('pending').find(a => a.kind === 'publish_product')).catch(e => { console.log(JSON.stringify(db.all('SELECT id,agent_id,status,error,result FROM tasks'), null, 1), JSON.stringify(db.all('SELECT task_id,kind,name,substr(text,1,300) t FROM steps'), null, 1), JSON.stringify(db.all('SELECT id,kind,status,result FROM approvals'))); throw e; });
  assert.equal(ap.review_note, 'السعر والصور تمام');
  assert.equal(ap.payload.product.price, 950);
  // the chief answered in the CEO chat
  assert.ok(db.all(`SELECT text FROM chat WHERE channel='ceo' AND role='agent'`).some(r => r.text.includes('الكتالوج')));
  const r = await decide(ap.id, 'approve');
  assert.equal(r.ok, true, r.text);
  const p = siteData.products.find(x => x.id === 'heart-bracelet');
  assert.ok(p, 'product written to data.json');
  assert.match(p.images[0].src, /^img\/p\/heart-bracelet-/);
  assert.ok(sent.gh.some(x => x.startsWith('fada/img/p/')), 'image uploaded');
  // the right tools and settings were sent to Claude
  const cat = calls.find(c => c.id === 'catalog');
  assert.ok(cat.tools.includes('propose_product') && !cat.tools.includes('send_message'));
  assert.equal(cat.fallbacks, 'default');
  assert.ok(db.get('SELECT SUM(cost) c FROM usage').c > 0, 'costs recorded');
});

test('WhatsApp message → customer service replies through the Cloud API', async () => {
  db.saveSettings({ whatsapp: { phoneNumberId: '123' } });
  updateAgent('customer_service', { enabled: true });
  const body = { object: 'whatsapp_business_account', entry: [{ changes: [{ value: { contacts: [{ wa_id: '201012345678', profile: { name: 'منى' } }], messages: [{ id: 'm1', from: '201012345678', type: 'text', text: { body: 'بكام السلسلة؟' } }] } }] }] };
  const parsed = meta.parseWebhook(body);
  assert.equal(parsed[0].text, 'بكام السلسلة؟');
  await customerMessage(parsed[0]);
  const out = await until(() => sent.wa.find(m => m.to === '201012345678'));
  assert.equal(out.type, 'image');
  assert.match(out.image.caption, /1,400 ج/);
  const lines = db.all(`SELECT role FROM chat WHERE channel='whatsapp' AND peer='201012345678'`).map(r => r.role);
  assert.deepEqual(lines, ['customer', 'agent']);
});

test('webhook signatures are checked', () => {
  const crypto = globalThis.crypto;
  const raw = Buffer.from('{"a":1}');
  assert.equal(meta.verifySignature(raw, 'sha256=bad'), false);
  const good = 'sha256=' + require_('crypto').createHmac('sha256', 'app-secret').update(raw).digest('hex');
  assert.equal(meta.verifySignature(raw, good), true);
});

test('new website orders notify and go to the orders employee', async () => {
  db.saveSettings({ orders: { url: 'https://script.google.com/macros/s/x/exec' } });
  db.run('INSERT INTO orders_seen(id,status) VALUES(?,?)', 'FD-OLD', 'new'); // not the first poll
  updateAgent('orders', { enabled: true });
  SCRIPTS.orders = turn => turn === 0 ? [use('set_order_status', { id: 'FD-261216-0001', status: 'confirmed' })] : [say('أكدت الطلب.')];
  await scheduler.pollOrders();
  await until(() => sent.sheet.find(s => s.id === 'FD-261216-0001' && s.status === 'confirmed'));
});

test('budget cap stops the employees', async () => {
  const { budgetBlock } = await import('../src/budget.js');
  db.saveSettings({ budget: { monthlyUsd: 0.0001 } });
  assert.match(budgetBlock(), /الأقصى/);
  db.saveSettings({ budget: { monthlyUsd: 50 } });
  assert.equal(budgetBlock(), null);
});

test('scheduler time specs', () => {
  const at = new Date('2026-12-20T07:00:00Z'); // Sunday 09:00 Cairo (UTC+2)
  assert.equal(scheduler.due('09:00', at), true);
  assert.equal(scheduler.due('sun 09:00', at), true);
  assert.equal(scheduler.due('mon 09:00', at), false);
  assert.equal(scheduler.due('20 09:00', at), true);
});

test.after(() => { stopQueue(); setTimeout(() => process.exit(0), 100); });

import { createRequire } from 'node:module';
const require_ = createRequire(import.meta.url);
