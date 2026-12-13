/**
 * سيستم الكاشير للبلايستيشن — الربط بين الأجهزة
 * ------------------------------------------------------------------
 * الكود ده بيخلي الكمبيوتر والموبايل يشوفوا نفس البيانات.
 * كل عملية (جلسة، فاتورة، مصروف، حضور، سلفة...) بتتكتب سطر في ورقة
 * "السجل" جوه شيت Google بتاعك. السطور ما بتتمسحش، وأي إلغاء بيتسجل هو كمان.
 *
 * الإعداد (مرة واحدة):
 *  1. اعمل Google Sheet جديد فاضي.
 *  2. Extensions ← Apps Script، امسح اللي موجود والصق الكود ده كله، و Save.
 *  3. Deploy ← New deployment ← Web app
 *       Execute as: Me      Who has access: Anyone
 *     وانسخ لينك الـ Web app (بيخلص بـ /exec).
 *  4. افتح السيستم ← الإعدادات ← الربط، والصق اللينك، ودوس "اربط".
 */

const LOG_NAME = 'السجل';
const LOG_HEADERS = ['وقت الوصول', 'ID', 'وقت العملية', 'الجهاز', 'مين', 'نوع العملية', 'البيانات'];
const TZ = 'Africa/Cairo';

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.kind === 'init') return reply_(init_(d));
    if (d.kind === 'sync') return reply_(push_(d));
    if (d.kind === 'menu') return reply_(saveMenu_(d));
    if (d.kind === 'order') return reply_(order_(d));
    if (d.kind === 'book') return reply_(book_(d));
    return reply_({ ok: false, error: 'kind' });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.sync) return reply_(pull_(p));
    if (p.menu) return reply_(menu_());
    if (p.order) return reply_(orderStatus_(String(p.order)));
    return reply_({ ok: true, service: 'ps-cashier', ready: !!key_() });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  }
}

// شغّلها مرة من جوه Apps Script لو عايز تجهّز الورقة وتدّي الإذن قبل أول ربط
function setup() {
  log_();
}

/* ---------------- السجل ---------------- */

function log_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(LOG_NAME);
  if (!sh) {
    sh = ss.insertSheet(LOG_NAME, 0);
    sh.setRightToLeft(true);
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(LOG_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, LOG_HEADERS.length).setFontWeight('bold').setBackground('#15131c').setFontColor('#f5b82e');
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
    // نص عادي، عشان الشيت ما يحوّلش أي ID لرقم أو تاريخ
    ['B:B', 'D:D', 'E:E', 'F:F', 'G:G'].forEach(function (c) { sh.getRange(c).setNumberFormat('@'); });
    sh.setColumnWidth(7, 460);
  }
  return sh;
}

function key_() {
  return PropertiesService.getScriptProperties().getProperty('SHOP_KEY') || '';
}

function id_(v, max) {
  return String(v == null ? '' : v).replace(/[^\w.\-]/g, '').slice(0, max || 40);
}

function clean_(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 120);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function append_(sh, ops) {
  if (!ops.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, ops.length, LOG_HEADERS.length).setValues(ops.map(function (op) {
    return [new Date(), op.id, op.t, op.dev, op.by, op.k, JSON.stringify(op.d == null ? {} : op.d)];
  }));
}

// IDs آخر العمليات، عشان لو جهاز بعت نفس العملية مرتين ما تتكررش
function recentIds_(sh, n) {
  const last = sh.getLastRow(), seen = {};
  if (last < 2) return seen;
  const from = Math.max(2, last - n + 1);
  sh.getRange(from, 2, last - from + 1, 1).getValues().forEach(function (r) { seen[String(r[0])] = 1; });
  return seen;
}

// آخر عمليات من نوع معيّن (للطلبات والحجوزات اللي من برّه)
function recent_(n, prefix) {
  const sh = log_(), last = sh.getLastRow(), out = [];
  if (last < 2) return out;
  const from = Math.max(2, last - n + 1);
  sh.getRange(from, 3, last - from + 1, 5).getValues().forEach(function (r) {
    const k = String(r[3]);
    if (k.indexOf(prefix) !== 0) return;
    try { out.push({ t: Number(r[0]) || 0, k: k, d: JSON.parse(String(r[4] || '{}')) }); } catch (err) { /* سطر بايظ */ }
  });
  return out;
}

/* ---------------- الربط ---------------- */

// أول جهاز بيربط بيسجّل مفتاح المحل. بعد كده المفتاح ما يتغيرش من برّه.
function init_(d) {
  const key = key_(), k = String(d.key || '');
  if (key) return { ok: key === k, claimed: true, error: key === k ? '' : 'key' };
  if (!/^[A-Za-z0-9]{16,64}$/.test(k)) return { ok: false, error: 'badkey' };
  PropertiesService.getScriptProperties().setProperty('SHOP_KEY', k);
  log_();
  return { ok: true, created: true };
}

function push_(d) {
  const key = key_();
  if (!key) return { ok: false, error: 'nokey' };
  if (String(d.key || '') !== key) return { ok: false, error: 'key' };
  const sh = log_(), seen = recentIds_(sh, 4000), add = [], skipped = [];
  (Array.isArray(d.ops) ? d.ops.slice(0, 200) : []).forEach(function (op) {
    if (!op || !op.id) return;
    const id = id_(op.id);
    if (!id || seen[id]) return;
    if (JSON.stringify(op.d == null ? {} : op.d).length > 45000) { skipped.push(id); return; }
    seen[id] = 1;
    add.push({ id: id, t: Number(op.t) || Date.now(), dev: id_(op.dev), by: id_(op.by), k: id_(op.k, 20), d: op.d });
  });
  append_(sh, add);
  return { ok: true, added: add.length, skipped: skipped, total: sh.getLastRow() - 1 };
}

function pull_(p) {
  const key = key_();
  if (!key) return { ok: false, error: 'nokey' };
  if (String(p.key || '') !== key) return { ok: false, error: 'key' };
  const sh = log_();
  const total = Math.max(0, sh.getLastRow() - 1);
  const since = Math.max(0, Math.min(total, Number(p.since) || 0));
  let ops = [];
  if (total > since) {
    const n = Math.min(total - since, 1500);
    ops = sh.getRange(since + 2, 1, n, LOG_HEADERS.length).getValues().map(function (r, i) {
      let data = {};
      try { data = JSON.parse(String(r[6] || '{}')); } catch (err) { data = {}; }
      return { seq: since + 1 + i, id: String(r[1]), t: Number(r[2]) || 0, dev: String(r[3]), by: String(r[4]), k: String(r[5]), d: data };
    });
  }
  return { ok: true, ops: ops, last: since + ops.length, total: total, now: Date.now() };
}

/* ---------------- المنيو والطلب بالـ QR ---------------- */

// السيستم بيبعت المنيو هنا كل ما تعدّل المنتجات، عشان صفحة الطلب تقراه
function saveMenu_(d) {
  const key = key_();
  if (!key || String(d.key || '') !== key) return { ok: false, error: 'key' };
  const m = d.menu || {};
  const menu = {
    name: clean_(m.name, 60),
    items: (m.items || []).slice(0, 150).map(function (x) {
      return { id: id_(x.id), name: clean_(x.name, 50), price: Math.max(0, Number(x.price) || 0), cat: clean_(x.cat, 30), out: !!x.out };
    }),
    devices: (m.devices || []).slice(0, 80).map(function (x) {
      return { id: id_(x.id), name: clean_(x.name, 40), type: id_(x.type, 15) };
    }),
    orders: m.orders !== false,
    booking: m.booking !== false
  };
  PropertiesService.getScriptProperties().setProperty('MENU', JSON.stringify(menu));
  return { ok: true };
}

function menu_() {
  const raw = PropertiesService.getScriptProperties().getProperty('MENU');
  if (!raw) return { ok: false, error: 'nomenu' };
  return { ok: true, menu: JSON.parse(raw) };
}

function limit_(name, max, seconds) {
  const cache = CacheService.getScriptCache();
  const n = Number(cache.get(name) || 0);
  if (n >= max) return false;
  cache.put(name, String(n + 1), seconds);
  return true;
}

function order_(d) {
  if (d.hp) return { ok: true, id: '' };                      // الخانة المخفية اتملت = روبوت
  const raw = PropertiesService.getScriptProperties().getProperty('MENU');
  if (!raw || !key_()) return { ok: false, error: 'off' };
  const menu = JSON.parse(raw);
  if (!menu.orders) return { ok: false, error: 'closed' };
  const dev = (menu.devices || []).filter(function (x) { return x.id === id_(d.dev); })[0];
  if (!dev) return { ok: false, error: 'device' };
  const byId = {};
  (menu.items || []).forEach(function (x) { byId[x.id] = x; });
  const items = [];
  (Array.isArray(d.items) ? d.items.slice(0, 30) : []).forEach(function (x) {
    const it = byId[id_(x.id)], q = Math.max(0, Math.min(20, Math.round(Number(x.q) || 0)));
    if (it && q && !it.out) items.push({ pid: it.id, name: it.name, price: it.price, qty: q });
  });
  if (!items.length) return { ok: false, error: 'empty' };
  if (!limit_('ord:' + dev.id, 4, 60)) return { ok: false, error: 'wait' };
  if (!limit_('ord:all', 300, 3600)) return { ok: false, error: 'busy' };
  const id = 'o' + Utilities.getUuid().replace(/-/g, '').slice(0, 11);
  append_(log_(), [{ id: id, t: Date.now(), dev: 'qr', by: 'qr', k: 'ord.add',
    d: { id: id, dev: dev.id, devName: dev.name, items: items, note: clean_(d.note, 120), src: 'qr' } }]);
  return { ok: true, id: id };
}

function orderStatus_(id) {
  let st = '';
  recent_(1500, 'ord.').forEach(function (r) {
    if (r.d.id !== id) return;
    if (r.k === 'ord.add') st = 'new';
    if (r.k === 'ord.st') st = r.d.st;
  });
  return { ok: true, id: id, st: st || 'gone' };
}

// طلب حجز من صفحة الزباين: بيظهر في السيستم ويستنى موافقتك
function book_(d) {
  if (d.hp) return { ok: true };
  const raw = PropertiesService.getScriptProperties().getProperty('MENU');
  if (!raw || !key_()) return { ok: false, error: 'off' };
  const menu = JSON.parse(raw);
  if (!menu.booking) return { ok: false, error: 'closed' };
  const name = clean_(d.name, 40), phone = String(d.phone || '').replace(/\D/g, '').slice(0, 15);
  const at = Number(d.at) || 0;
  if (!name || phone.length < 10 || !at) return { ok: false, error: 'missing' };
  if (at < Date.now() - 3600000 || at > Date.now() + 14 * 86400000) return { ok: false, error: 'date' };
  if (!limit_('book:' + phone, 3, 3600)) return { ok: false, error: 'wait' };
  if (!limit_('book:all', 100, 3600)) return { ok: false, error: 'busy' };
  const id = 'r' + Utilities.getUuid().replace(/-/g, '').slice(0, 11);
  append_(log_(), [{ id: id, t: Date.now(), dev: 'web', by: 'web', k: 'res.add',
    d: { id: id, name: name, phone: phone, at: at, mins: Math.max(30, Math.min(600, Number(d.mins) || 60)),
      type: id_(d.type, 15), people: Math.max(1, Math.min(8, Number(d.people) || 1)), note: clean_(d.note, 120), src: 'web', st: 'new' } }]);
  return { ok: true, id: id };
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
