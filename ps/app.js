'use strict';
/* =====================================================================
 * كاشير البلايستيشن — السيستم كله في الملف ده
 * كل حاجة بتتسجل كـ "عملية" (op) في سجل ما بيتمسحش، والحالة الحالية
 * (الأجهزة، الدرج، المرتبات...) بتتحسب من السجل. ده اللي بيخلي:
 *  - الموبايل والكمبيوتر يشوفوا نفس الحاجة (السجل بيتزامن مع Google Sheet)
 *  - السيستم يشتغل من غير نت، والعمليات تتبعت أول ما النت يرجع
 *  - مفيش حاجة تتمسح من غير ما يبان مين مسحها وامتى (ضد السرقة)
 * ===================================================================== */

const APP_VERSION = '1.0.0';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 9);
const toEn = v => String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const num = v => { const n = Number(toEn(v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const fmt = n => r2(n).toLocaleString('en-US');
const money = n => fmt(n) + ' ' + (S?.settings?.cur || 'ج.م');
const pad2 = n => String(n).padStart(2, '0');
const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const phoneKey = p => toEn(p).replace(/\D/g, '');

function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 3600) + ':' + pad2(Math.floor(s % 3600 / 60)) + ':' + pad2(s % 60);
}
function minsText(mins) {
  mins = Math.round(mins);
  const h = Math.floor(mins / 60), m = mins % 60;
  if (!h) return m + ' دقيقة';
  return h + ' ساعة' + (m ? ' و ' + m + ' د' : '');
}
function hm(t) {
  const d = new Date(t); let h = d.getHours(); const ap = h < 12 ? 'ص' : 'م';
  h = h % 12 || 12; return h + ':' + pad2(d.getMinutes()) + ' ' + ap;
}
const WD = ['الحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
function dm(t) { const d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1); }
function dmy(t) { const d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); }
function when(t) { return dm(t) + ' ' + hm(t); }

/* ---------- اليوم بيبدأ الساعة 6 الصبح (عشان السهر بعد نص الليل يتحسب على نفس اليوم) ---------- */
const dayStartH = () => Number(S?.settings?.dayStart ?? 6);
function bday(t) {
  const d = new Date(t - dayStartH() * 3600000);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
const bmonth = t => bday(t).slice(0, 7);
function dayStartMs(day) { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, dayStartH()).getTime(); }
function dayAdd(day, n) { const [y, m, d] = day.split('-').map(Number); const x = new Date(y, m - 1, d + n, 12); return x.getFullYear() + '-' + pad2(x.getMonth() + 1) + '-' + pad2(x.getDate()); }
function monthDays(month) { const [y, m] = month.split('-').map(Number); return new Date(y, m, 0).getDate(); }
function monthAdd(month, n) { const [y, m] = month.split('-').map(Number); const x = new Date(y, m - 1 + n, 1); return x.getFullYear() + '-' + pad2(x.getMonth() + 1); }
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const monthName = m => MONTHS[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4);

/* ---------- ثوابت ---------- */
const DEV_TYPES = {
  ps5: { n: 'PS5', i: '🎮' }, ps4: { n: 'PS4', i: '🕹️' }, xbox: { n: 'Xbox', i: '🎮' }, pc: { n: 'PC', i: '🖥️' },
  vr: { n: 'VR', i: '🥽' }, billiard: { n: 'بلياردو', i: '🎱' }, pingpong: { n: 'بينج بونج', i: '🏓' }, other: { n: 'تاني', i: '⭐' }
};
const MODES = { 1: 'سنجل', 2: 'مالتي' };
const PAY = {
  cash: { n: 'كاش', i: '💵' }, instapay: { n: 'إنستاباي', i: '🏦' }, vodafone: { n: 'فودافون كاش', i: '📱' },
  card: { n: 'فيزا', i: '💳' }, debt: { n: 'آجل (على الحساب)', i: '📒' }
};
const EXP_CATS = ['إيجار', 'كهربا', 'نت', 'مياه', 'بضاعة', 'صيانة', 'أكل وبوفيه', 'نضافة', 'تاني'];
const ROLES = { owner: 'صاحب المكان', cashier: 'كاشير', worker: 'عامل' };
const DEFAULTS = {
  name: '', cur: 'ج.م', dayStart: 6, round: 1, minCharge: 0, lockMin: 0, blind: true, discMax: 10,
  confirmTransfers: true, receiptNote: 'شكراً لزيارتك 🎮', soonMin: 5, orders: true, booking: true, cancelFree: 3
};

/* ---------- التخزين على الجهاز (IndexedDB، ولو مش متاح localStorage) ---------- */
const IDB = {
  db: null,
  open() {
    if (this.db) return this.db;
    this.db = new Promise((res, rej) => {
      const r = indexedDB.open('ps-cashier', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return this.db;
  },
  async get(k) {
    try {
      const db = await this.open();
      return await new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    } catch (e) { try { return JSON.parse(localStorage.getItem('ps.kv.' + k)); } catch (_) { return undefined; } }
  },
  async set(k, v) {
    try {
      const db = await this.open();
      await new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
    } catch (e) { try { localStorage.setItem('ps.kv.' + k, JSON.stringify(v)); } catch (_) { toast('مساحة الجهاز مليانة', 'bad'); } }
  }
};

/* ---------- الحالة ---------- */
let LOG = [], LOGIDS = new Set(), PENDING = [], CURSOR = 0;
let LINK = null;            // {url, key} لو الجهاز مربوط بالشيت
let S = null;               // الحالة المحسوبة من السجل
let ME = null;              // اللي فاتح دلوقتي
let VIEW = 'home';
let DEVICE = localStorage.getItem('ps.device');
if (!DEVICE) { DEVICE = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem('ps.device', DEVICE); }
const ALERTED = new Set();  // الأجهزة اللي وقتها خلص ورنّينا لها
const SEEN_ORD = new Set();

function fresh() {
  return {
    settings: { ...DEFAULTS }, devices: {}, products: {}, ctypes: {}, codes: {}, staff: {},
    sess: {}, flows: [], shifts: {}, cash: {}, att: [], abs: {}, adv: {}, bon: {}, sal: {},
    debtPays: {}, res: {}, ord: {}, stockLog: [], audit: [], dead: {}
  };
}

function rateOf(st, devId, m) {
  const d = st.devices[devId];
  if (!d) return 0;
  return Number(m === 2 ? (d.rate2 || d.rate1) : d.rate1) || 0;
}
function closeSeg(s, t) {
  const g = s.segs[s.segs.length - 1];
  if (g && g.b == null) g.b = Math.max(g.a, t);
}
function flow(st, t, amt, kind, ref, note) { st.flows.push({ t, amt: r2(amt), kind, ref, note: note || '' }); }

// بيطبّق عملية واحدة على الحالة
function apply(st, op) {
  const d = op.d || {}, t = op.t;
  st.audit.push(op);
  switch (op.k) {
    case 'set': Object.assign(st.settings, d); break;
    case 'dev': st.devices[d.id] = { ...(st.devices[d.id] || { on: true }), ...d }; break;
    case 'prd': { const old = st.products[d.id]; st.products[d.id] = { on: true, ...(old || {}), ...d, stock: old ? old.stock : 0 }; break; }
    case 'stock': {
      const p = st.products[d.id];
      if (p) p.stock = r2((p.stock || 0) + num(d.q));
      st.stockLog.push({ t, by: op.by, ...d });
      break;
    }
    case 'ctype': st.ctypes[d.id] = { on: true, ...(st.ctypes[d.id] || {}), ...d }; break;
    case 'codes': (d.codes || []).forEach(c => { if (!st.codes[c]) st.codes[c] = { code: c, type: d.type, at: t, used: null }; }); break;
    case 'codes.del': (d.codes || []).forEach(c => { const x = st.codes[c]; if (x && !x.used) delete st.codes[c]; }); break;
    case 'stf': st.staff[d.id] = { on: true, ...(st.staff[d.id] || {}), ...d }; break;

    case 's.open': {
      if (st.sess[d.id]) break;
      const m = d.m || 1, r = d.r ?? rateOf(st, d.dev, m);
      st.sess[d.id] = { id: d.id, dev: d.dev, open: t, by: op.by, mode: m, r, segs: [{ a: t, b: null, m, r, dev: d.dev }],
        target: d.target || 0, cust: d.cust || null, items: [], st: 'open', paused: false, res: d.res || '' };
      if (d.res && st.res[d.res]) st.res[d.res].st = 'done';
      break;
    }
    case 's.mode': {
      const s = st.sess[d.id]; if (!s || s.st !== 'open') break;
      s.mode = d.m; s.r = d.r ?? rateOf(st, s.dev, d.m);
      if (!s.paused) { closeSeg(s, t); s.segs.push({ a: t, b: null, m: s.mode, r: s.r, dev: s.dev }); }
      break;
    }
    case 's.move': {
      const s = st.sess[d.id]; if (!s || s.st !== 'open') break;
      s.dev = d.dev; s.r = d.r ?? rateOf(st, d.dev, s.mode);
      if (!s.paused) { closeSeg(s, t); s.segs.push({ a: t, b: null, m: s.mode, r: s.r, dev: s.dev }); }
      break;
    }
    case 's.pause': (d.ids || []).forEach(id => {
      const s = st.sess[id];
      if (s && s.st === 'open' && !s.paused) { closeSeg(s, t); s.paused = true; s.pauseWhy = d.why || ''; }
    }); break;
    case 's.resume': (d.ids || []).forEach(id => {
      const s = st.sess[id];
      if (s && s.st === 'open' && s.paused) { s.paused = false; s.pauseWhy = ''; s.segs.push({ a: t, b: null, m: s.mode, r: s.r, dev: s.dev }); }
    }); break;
    case 's.target': { const s = st.sess[d.id]; if (s) s.target = num(d.target); break; }
    case 's.items': { const s = st.sess[d.id]; if (s && s.st === 'open') s.items = d.items || []; break; }
    case 's.cust': { const s = st.sess[d.id]; if (s) s.cust = d.cust || null; break; }
    case 's.cancel': {
      const s = st.sess[d.id]; if (!s || s.st !== 'open') break;
      closeSeg(s, t); Object.assign(s, { st: 'cancel', endAt: t, why: d.why || '', cancelBy: op.by, okBy: d.okBy || '' });
      break;
    }
    case 'pay': {
      let s = st.sess[d.id];
      if (!s) s = st.sess[d.id] = { id: d.id, dev: null, open: t, by: op.by, mode: 1, r: 0, segs: [], items: [], st: 'open' };
      if (s.st !== 'open') break;
      closeSeg(s, d.end || t);
      const pays = (d.pays || []).map(p => ({ m: p.m, a: r2(p.a), ref: p.ref || '', ok: ['cash', 'debt'].includes(p.m) || !st.settings.confirmTransfers }));
      Object.assign(s, {
        st: 'paid', paidAt: t, paidBy: op.by, endAt: d.end || t, items: d.items || s.items || [], cards: d.cards || [],
        mins: num(d.mins), timeCost: num(d.timeCost), itemsCost: num(d.itemsCost), cardsCost: num(d.cardsCost),
        sub: num(d.sub), disc: num(d.disc), discWhy: d.discWhy || '', okBy: d.okBy || '', total: num(d.total), pays,
        cust: d.cust || s.cust || null, paused: false
      });
      pays.forEach(p => { if (p.m === 'cash') flow(st, t, p.a, 'sale', s.id); });
      s.items.forEach(it => { const p = st.products[it.pid]; if (p && p.track !== false) p.stock = r2((p.stock || 0) - num(it.qty)); });
      s.cards.forEach(c => { const x = st.codes[c.code]; if (x) { x.used = s.id; x.usedAt = t; } });
      break;
    }
    case 'pay.ok': { const s = st.sess[d.id]; const p = s?.pays?.[d.i]; if (p) { p.ok = true; p.okBy = op.by; p.okAt = t; } break; }
    case 'void': {
      const s = st.sess[d.id]; if (!s || s.st !== 'paid') break;
      Object.assign(s, { st: 'void', voidAt: t, voidBy: op.by, why: d.why || '', okBy: d.okBy || '' });
      s.pays.forEach(p => { if (p.m === 'cash') flow(st, t, -p.a, 'void', s.id); });
      s.items.forEach(it => { const p = st.products[it.pid]; if (p && p.track !== false) p.stock = r2((p.stock || 0) + num(it.qty)); });
      break;
    }
    case 'sh.open': st.shifts[d.id] = { id: d.id, open: t, by: op.by, float: num(d.float), close: null }; break;
    case 'sh.close': {
      const sh = st.shifts[d.id]; if (!sh || sh.close) break;
      sh.expected = drawerOf(st, sh, t); sh.close = t; sh.closeBy = op.by; sh.counted = num(d.counted);
      sh.diff = r2(sh.counted - sh.expected); sh.note = d.note || '';
      break;
    }
    case 'cash': {
      st.cash[d.id] = { ...d, t, by: op.by };
      flow(st, t, d.type === 'in' ? num(d.amt) : -num(d.amt), d.type, d.id, d.note);
      break;
    }
    case 'att.in': {
      if (!st.att.some(a => a.staff === d.staff && a.out == null)) st.att.push({ staff: d.staff, in: t, out: null, by: op.by });
      break;
    }
    case 'att.out': {
      const a = [...st.att].reverse().find(x => x.staff === d.staff && x.out == null);
      if (a) a.out = t;
      break;
    }
    case 'att.abs': st.abs[d.staff + '|' + d.day] = !!d.on; break;
    case 'adv': st.adv[d.id] = { ...d, t, by: op.by }; if (d.drawer) flow(st, t, -num(d.amt), 'adv', d.id); break;
    case 'bon': st.bon[d.id] = { ...d, t, by: op.by }; break;
    case 'sal': st.sal[d.id] = { ...d, t, by: op.by }; if (d.drawer) flow(st, t, -num(d.amt), 'sal', d.id); break;
    case 'debt.pay': st.debtPays[d.id] = { ...d, t, by: op.by }; if (d.m === 'cash') flow(st, t, num(d.amt), 'debt', d.id); break;
    case 'x.del': {
      if (st.dead[d.ref]) break;
      st.dead[d.ref] = { t, by: op.by, why: d.why || '' };
      const c = st.cash[d.ref], a = st.adv[d.ref], s = st.sal[d.ref], p = st.debtPays[d.ref];
      if (c) flow(st, t, c.type === 'in' ? -num(c.amt) : num(c.amt), 'undo', d.ref);
      if (a && a.drawer) flow(st, t, num(a.amt), 'undo', d.ref);
      if (s && s.drawer) flow(st, t, num(s.amt), 'undo', d.ref);
      if (p && p.m === 'cash') flow(st, t, -num(p.amt), 'undo', d.ref);
      break;
    }
    case 'res.add': st.res[d.id] = { st: 'ok', ...d, t, by: op.by }; break;
    case 'res.st': if (st.res[d.id]) st.res[d.id].st = d.st; break;
    case 'ord.add': st.ord[d.id] = { ...d, t, st: 'new' }; break;
    case 'ord.st': if (st.ord[d.id]) { st.ord[d.id].st = d.st; st.ord[d.id].stBy = op.by; } break;
  }
}

function rebuild() {
  const st = fresh();
  for (const op of LOG) apply(st, op);
  for (const op of PENDING) apply(st, op);
  S = st;
}

/* ---------- حسابات ---------- */
function roundCost(c) {
  const step = Number(S.settings.round) || 0;
  if (step > 0) c = Math.ceil(c / step - 1e-9) * step;
  const min = Number(S.settings.minCharge) || 0;
  if (c > 0 && c < min) c = min;
  return r2(c);
}
function sessMs(s, now = Date.now()) { return sum(s.segs, g => Math.max(0, (g.b ?? now) - g.a)); }
function sessTimeCost(s, now = Date.now()) { return roundCost(sum(s.segs, g => Math.max(0, (g.b ?? now) - g.a) / 3600000 * (g.r || 0))); }
function itemsCost(items) { return r2(sum(items || [], it => num(it.price) * num(it.qty))); }
function sessTotal(s, now) { return r2(sessTimeCost(s, now) + itemsCost(s.items)); }
function openSessions() { return Object.values(S.sess).filter(s => s.st === 'open'); }
function sessOnDev(devId) { return openSessions().filter(s => s.dev === devId).sort((a, b) => a.open - b.open)[0] || null; }
function remainMs(s, now = Date.now()) { return s.target ? s.target * 60000 - sessMs(s, now) : null; }
function devList(all) { return Object.values(S.devices).filter(d => all || d.on !== false).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(b.name, 'ar', { numeric: true })); }
function prodList(all) { return Object.values(S.products).filter(p => all || p.on !== false).sort((a, b) => String(a.cat || '').localeCompare(b.cat || '', 'ar') || String(a.name).localeCompare(b.name, 'ar')); }
function staffList(all) { return Object.values(S.staff).filter(x => all || x.on !== false).sort((a, b) => ['owner', 'cashier', 'worker'].indexOf(a.role) - ['owner', 'cashier', 'worker'].indexOf(b.role)); }
const staffName = id => id === 'qr' ? 'طلب QR' : id === 'web' ? 'من الموقع' : (S.staff[id]?.name || '—');
const devName = id => id ? (S.devices[id]?.name || 'جهاز اتشال') : 'بيع سريع';

function curShift() {
  return Object.values(S.shifts).filter(x => !x.close).sort((a, b) => b.open - a.open)[0] || null;
}
function shiftFlows(st, sh, to) {
  const end = to ?? sh.close ?? Infinity;
  return st.flows.filter(f => f.t >= sh.open && f.t < end);
}
function drawerOf(st, sh, to) { return r2(sh.float + sum(shiftFlows(st, sh, to), f => f.amt)); }

function freeCodes(type) { return Object.values(S.codes).filter(c => c.type === type && !c.used); }

function paidBetween(from, to) { return Object.values(S.sess).filter(s => s.st === 'paid' && s.paidAt >= from && s.paidAt < to); }
function alive(obj) { return Object.values(obj).filter(x => !S.dead[x.id]); }

function salaryOf(id, month) {
  const st = S.staff[id]; if (!st) return null;
  const pay = st.pay || { type: 'none', amt: 0 };
  const present = new Set(S.att.filter(a => a.staff === id && bmonth(a.in) === month).map(a => bday(a.in)));
  const absent = Object.keys(S.abs).filter(k => S.abs[k] && k.startsWith(id + '|') && k.split('|')[1].startsWith(month)).length;
  const amt = num(pay.amt);
  let base = 0;
  if (pay.type === 'month') base = Math.max(0, amt - amt / 30 * absent);
  if (pay.type === 'day') base = amt * present.size;
  const bonus = sum(alive(S.bon).filter(b => b.staff === id && bmonth(b.t) === month), b => b.amt);
  const adv = sum(alive(S.adv).filter(b => b.staff === id && bmonth(b.t) === month), b => b.amt);
  const paid = sum(alive(S.sal).filter(b => b.staff === id && b.month === month), b => b.amt);
  const due = r2(base + bonus);
  const hours = sum(S.att.filter(a => a.staff === id && bmonth(a.in) === month), a => ((a.out ?? Date.now()) - a.in) / 3600000);
  return { base: r2(base), bonus: r2(bonus), adv: r2(adv), paid: r2(paid), due, remain: r2(due - adv - paid), present: present.size, absent, hours: r2(hours), pay };
}

function custKey(c) { if (!c) return ''; const p = phoneKey(c.phone); return p || (c.name ? 'n:' + c.name.trim().toLowerCase() : ''); }
function customers() {
  const map = {};
  const get = c => { const k = custKey(c); if (!k) return null; return map[k] || (map[k] = { key: k, name: c.name || '', phone: c.phone || '', visits: 0, spent: 0, last: 0, debt: 0, sess: [], pays: [] }); };
  Object.values(S.sess).forEach(s => {
    if (s.st !== 'paid' || !s.cust) return;
    const c = get(s.cust); if (!c) return;
    if (s.cust.name) c.name = s.cust.name; if (s.cust.phone) c.phone = s.cust.phone;
    c.visits++; c.spent += s.total; c.last = Math.max(c.last, s.paidAt); c.sess.push(s);
    c.debt += sum(s.pays.filter(p => p.m === 'debt'), p => p.a);
  });
  alive(S.debtPays).forEach(p => { const c = map[p.cust]; if (c) { c.debt -= num(p.amt); c.pays.push(p); } });
  Object.values(map).forEach(c => { c.debt = r2(c.debt); c.spent = r2(c.spent); });
  return map;
}

function pendingTransfers() {
  const out = [];
  Object.values(S.sess).forEach(s => { if (s.st === 'paid') s.pays.forEach((p, i) => { if (!p.ok) out.push({ s, p, i }); }); });
  return out.sort((a, b) => b.s.paidAt - a.s.paidAt);
}
function newOrders() { return Object.values(S.ord).filter(o => o.st === 'new').sort((a, b) => a.t - b.t); }
function newBookings() { return Object.values(S.res).filter(r => r.st === 'new'); }
function upcomingRes(hours = 48) {
  const now = Date.now();
  return Object.values(S.res).filter(r => ['ok', 'new'].includes(r.st) && r.at > now - 3600000 && r.at < now + hours * 3600000).sort((a, b) => a.at - b.at);
}

/* =====================================================================
 * الحفظ والمزامنة
 * ===================================================================== */
async function loadLocal() {
  LOG = (await IDB.get('log')) || [];
  PENDING = (await IDB.get('pending')) || [];
  CURSOR = (await IDB.get('cursor')) || 0;
  LOGIDS = new Set(LOG.map(o => o.id));
  try { LINK = JSON.parse(localStorage.getItem('ps.link') || 'null'); } catch (e) { LINK = null; }
}
const savePending = () => IDB.set('pending', PENDING);
async function saveAll() { await IDB.set('log', LOG); await IDB.set('pending', PENDING); await IDB.set('cursor', CURSOR); }

function commitMany(list) {
  const ops = list.map(([k, d]) => ({ id: uid(), t: Date.now(), dev: DEVICE, by: ME || '', k, d }));
  ops.forEach(op => { PENDING.push(op); apply(S, op); });
  savePending(); touch(); render(); syncSoon();
  return ops;
}
const commit = (k, d) => commitMany([[k, d]])[0];

let SYNC = { busy: false, err: '', last: 0, timer: null };
function syncSoon(ms = 300) { if (!LINK) return; clearTimeout(SYNC.timer); SYNC.timer = setTimeout(sync, ms); }

async function api(params, body) {
  if (!LINK) throw new Error('nolink');
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 25000);
  try {
    let r;
    if (body) r = await fetch(LINK.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal });
    else { const u = new URL(LINK.url); Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v)); r = await fetch(u, { cache: 'no-store', signal: ctl.signal }); }
    return await r.json();
  } finally { clearTimeout(to); }
}

async function sync() {
  if (!LINK || SYNC.busy) return;
  SYNC.busy = true; syncUI();
  try {
    for (let i = 0; i < PENDING.length; i += 150) {
      const res = await api(null, { kind: 'sync', key: LINK.key, ops: PENDING.slice(i, i + 150) });
      if (!res.ok) throw new Error(res.error || 'push');
    }
    let more = true, got = false;
    while (more) {
      const res = await api({ sync: 1, key: LINK.key, since: CURSOR });
      if (!res.ok) throw new Error(res.error || 'pull');
      for (const o of res.ops) if (!LOGIDS.has(o.id)) { LOG.push(o); LOGIDS.add(o.id); got = true; }
      CURSOR = res.last;
      more = res.ops.length > 0 && res.last < res.total;
    }
    const before = PENDING.length;
    PENDING = PENDING.filter(o => !LOGIDS.has(o.id));
    if (got || PENDING.length !== before) { await saveAll(); rebuild(); render(); notifyNew(); }
    else await IDB.set('cursor', CURSOR);
    SYNC.err = ''; SYNC.last = Date.now();
    publishMenu();
  } catch (e) {
    SYNC.err = ['key', 'nokey'].includes(e.message) ? 'key' : 'off';
  }
  SYNC.busy = false; syncUI();
}

function menuData() {
  return {
    name: S.settings.name, orders: S.settings.orders !== false, booking: S.settings.booking !== false,
    items: prodList().map(p => ({ id: p.id, name: p.name, price: p.price, cat: p.cat || '', out: p.track !== false && (p.stock || 0) <= 0 })),
    devices: devList().map(d => ({ id: d.id, name: d.name, type: d.type }))
  };
}
async function publishMenu(force) {
  if (!LINK || !ME || !['owner', 'cashier'].includes(role())) return;
  const m = JSON.stringify(menuData());
  if (!force && localStorage.getItem('ps.menu') === m) return;
  try { const r = await api(null, { kind: 'menu', key: LINK.key, menu: JSON.parse(m) }); if (r.ok) localStorage.setItem('ps.menu', m); } catch (e) { /* هيتبعت المرة الجاية */ }
}

function notifyNew() {
  const fresh = newOrders().filter(o => !SEEN_ORD.has(o.id));
  if (fresh.length && ME && role() !== 'worker') { beep(3); toast('🧾 طلب جديد من ' + esc(fresh[0].devName || devName(fresh[0].dev)), 'ok'); }
  fresh.forEach(o => SEEN_ORD.add(o.id));
}

function syncUI() {
  const els = ['#sync', '#sync2'].map(x => $(x)).filter(Boolean); if (!els.length) return;
  let dot = 'g', txt = 'متزامن';
  if (!LINK) { dot = ''; txt = 'على الجهاز ده بس'; }
  else if (SYNC.err === 'key') { dot = 'r'; txt = 'المفتاح غلط'; }
  else if (SYNC.err === 'off' || !navigator.onLine) { dot = 'a'; txt = 'أوفلاين' + (PENDING.length ? ' · ' + PENDING.length + ' مستني' : ''); }
  else if (SYNC.busy) { dot = 'b'; txt = 'بيتزامن…'; }
  else if (PENDING.length) { dot = 'a'; txt = PENDING.length + ' مستني'; }
  els.forEach(el => { el.innerHTML = `<i class="dot ${dot}"></i><span class="stx">${txt}</span>`; el.title = txt; });
}

/* =====================================================================
 * الدخول بالـ PIN والصلاحيات
 * ===================================================================== */
async function hashPin(pin) {
  const data = new TextEncoder().encode('ps-cashier|' + toEn(pin));
  if (window.crypto?.subtle) {
    const b = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  }
  let h = 2166136261; for (const c of data) { h ^= c; h = Math.imul(h, 16777619); }
  return 'f' + (h >>> 0).toString(16);
}
async function staffByPin(pin, roles) {
  const h = await hashPin(pin);
  return staffList().find(s => s.pin === h && (!roles || roles.includes(s.role))) || null;
}
const role = () => S.staff[ME]?.role || '';
const isOwner = () => role() === 'owner';
const isCash = () => ['owner', 'cashier'].includes(role());

function touch() { if (ME) localStorage.setItem('ps.me', JSON.stringify({ id: ME, at: Date.now() })); }
function restoreLogin() {
  try {
    const m = JSON.parse(localStorage.getItem('ps.me') || 'null');
    const lockMin = Number(S.settings.lockMin) || 0;
    if (m && S.staff[m.id] && S.staff[m.id].on !== false && (!lockMin || Date.now() - m.at < lockMin * 60000)) { ME = m.id; return true; }
  } catch (e) { /* */ }
  return false;
}
function logout() { ME = null; localStorage.removeItem('ps.me'); closeModal(); showLock(); }

// لما الكاشير يعمل حاجة حساسة (خصم كبير، إلغاء فاتورة…) لازم PIN صاحب المكان
async function ownerOk(reason) {
  if (isOwner()) return ME;
  const id = await pinPrompt('موافقة صاحب المكان', reason, ['owner']);
  return id;
}

function pinPrompt(title, sub, roles) {
  return new Promise(resolve => {
    const ov = document.createElement('div'); ov.className = 'pinov';
    ov.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(5,4,8,.85);display:flex;align-items:center;justify-content:center;padding:20px';
    let pin = '';
    ov.innerHTML = `<div class="lockbox card" style="padding:22px"><h1 style="margin:0">${esc(title)}</h1><p class="muted small">${esc(sub || '')}</p>
      <div class="pins">${'<i></i>'.repeat(4)}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="x">✕</button><button data-n="0">0</button><button data-n="b">⌫</button></div></div>`;
    document.body.appendChild(ov);
    const dots = () => $$('.pins i', ov).forEach((i, k) => i.classList.toggle('f', k < pin.length));
    const done = v => { ov.remove(); document.removeEventListener('keydown', key); resolve(v); };
    const press = async n => {
      if (n === 'x') return done(null);
      if (n === 'b') { pin = pin.slice(0, -1); return dots(); }
      if (pin.length >= 4) return;
      pin += n; dots();
      if (pin.length === 4) {
        const st = await staffByPin(pin, roles);
        if (st) done(st.id);
        else { const p = $('.pins', ov); p.classList.add('shake'); setTimeout(() => { p.classList.remove('shake'); pin = ''; dots(); }, 380); }
      }
    };
    const key = e => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('b'); else if (e.key === 'Escape') press('x'); };
    document.addEventListener('keydown', key);
    ov.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) press(b.dataset.n); });
  });
}

/* =====================================================================
 * أدوات الواجهة
 * ===================================================================== */
function toast(html, kind) {
  const d = document.createElement('div'); d.className = kind || ''; d.innerHTML = html;
  $('#toast').appendChild(d); setTimeout(() => d.remove(), 3400);
}
let AC = null;
function beep(times = 1) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    for (let i = 0; i < times; i++) {
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + i * 0.28;
      o.type = 'square'; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + 0.24);
    }
  } catch (e) { /* مفيش صوت */ }
  if (navigator.vibrate) navigator.vibrate(200);
}

let MODAL = null;
function openModal(title, body, foot, handlers = {}, opts = {}) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet ${opts.wide ? 'wide' : ''}"><div class="mh"><h2>${title}</h2><button class="x" data-m="close" aria-label="قفل">✕</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
  m.classList.remove('hide');
  MODAL = { handlers, opts };
  m.onclick = e => {
    if (e.target === m) return opts.sticky ? null : closeModal();
    const b = e.target.closest('[data-m]'); if (!b) return;
    if (b.dataset.m === 'close') return closeModal();
    handlers[b.dataset.m]?.(b, e);
  };
  m.oninput = e => handlers._input?.(e);
  m.onchange = e => handlers._change?.(e);
  const f = m.querySelector('[autofocus]'); if (f && matchMedia('(min-width:861px)').matches) setTimeout(() => f.focus(), 50);
  return m;
}
function setModal(body, foot) {
  const m = $('#modal'); if (!MODAL) return;
  if (body != null) $('.mb', m).innerHTML = body;
  if (foot != null) { const f = $('.mf', m); if (f) f.innerHTML = foot; }
}
function closeModal() {
  const m = $('#modal'); const cb = MODAL?.opts?.onClose;
  m.classList.add('hide'); m.innerHTML = ''; MODAL = null;
  if (cb) cb();
}
const val = (sel, root = document) => ($(sel, root)?.value ?? '').trim();

function confirmBox(title, text, okText = 'تمام', bad) {
  return new Promise(res => {
    let done = false;
    openModal(title, `<p>${text}</p>`, `<button class="btn ${bad ? 'bad' : 'pri'}" data-m="ok">${okText}</button><button class="btn" data-m="close">رجوع</button>`,
      { ok: () => { done = true; closeModal(); res(true); } }, { onClose: () => { if (!done) res(false); } });
  });
}
function askText(title, label, ph, okText = 'تمام') {
  return new Promise(res => {
    let done = false;
    openModal(title, `<label class="field"><span>${label}</span><input id="ask" placeholder="${esc(ph || '')}" autofocus></label>`,
      `<button class="btn pri" data-m="ok">${okText}</button><button class="btn" data-m="close">رجوع</button>`,
      { ok: () => { const v = val('#ask'); if (!v) return toast('اكتب السبب', 'bad'); done = true; closeModal(); res(v); } },
      { onClose: () => { if (!done) res(null); } });
  });
}

function qrSvg(text, size = 200) {
  try {
    const q = qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: Math.max(2, Math.floor(size / (q.getModuleCount() + 8))), margin: 4, scalable: true });
  } catch (e) { return '<div class="alert bad">مقدرتش أعمل QR</div>'; }
}
function waLink(phone, text) {
  let p = phoneKey(phone); if (p.startsWith('0')) p = '2' + p; if (p && !p.startsWith('20') && p.length === 10) p = '20' + p;
  return 'https://wa.me/' + p + '?text=' + encodeURIComponent(text);
}
function csv(name, rows) {
  const s = '﻿' + rows.map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' }));
  a.download = name + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* =====================================================================
 * الهيكل: القايمة الجانبية (كمبيوتر) والتابات تحت (موبايل)
 * ===================================================================== */
const VIEWS = {
  home: { t: 'الأجهزة', i: '🎮', r: ['owner', 'cashier'] },
  orders: { t: 'الطلبات والحجز', i: '🧾', r: ['owner', 'cashier'] },
  drawer: { t: 'الدرج', i: '💰', r: ['owner', 'cashier'] },
  reports: { t: 'التقارير', i: '📊', r: ['owner'] },
  team: { t: 'الفريق والمرتبات', i: '👥', r: ['owner', 'cashier'] },
  customers: { t: 'الزباين والآجل', i: '🙋', r: ['owner', 'cashier'] },
  stock: { t: 'المخزن وكروت النت', i: '📦', r: ['owner', 'cashier'] },
  log: { t: 'سجل الأمان', i: '🛡️', r: ['owner'] },
  settings: { t: 'الإعدادات', i: '⚙️', r: ['owner'] },
  me: { t: 'حسابي', i: '🙍', r: ['cashier', 'worker'] }
};
const canView = v => VIEWS[v]?.r.includes(role());
function badgeOf(v) {
  if (v === 'orders') return newOrders().length + newBookings().length;
  if (v === 'drawer' && isOwner()) return pendingTransfers().length;
  return 0;
}
function tabsFor() {
  const r = role();
  if (r === 'owner') return ['home', 'orders', 'drawer', 'reports', 'more'];
  if (r === 'cashier') return ['home', 'orders', 'drawer', 'customers', 'more'];
  return ['me'];
}
function go(v) { if (!canView(v)) return; VIEW = v; closeModal(); render(); $('#main').scrollTop = 0; }

function renderShell() {
  const st = S.staff[ME];
  const views = Object.keys(VIEWS).filter(canView);
  $('#side').innerHTML = `<div class="brand"><img src="icons/icon-192.png" alt=""><div><b>${esc(S.settings.name || 'المحل')}</b><span>كاشير البلايستيشن</span></div></div>
    ${views.map(v => { const b = badgeOf(v); return `<button class="nav ${VIEW === v ? 'on' : ''}" data-a="go" data-v="${v}"><span class="ico">${VIEWS[v].i}</span>${VIEWS[v].t}${b ? `<span class="badge">${b}</span>` : ''}</button>`; }).join('')}
    <div style="margin-top:auto"></div>
    <button class="nav" data-a="lock"><span class="ico">🔒</span>قفل (${esc(st?.name || '')})</button>`;
  const tabs = tabsFor();
  $('#tabs').style.gridTemplateColumns = `repeat(${tabs.length},1fr)`;
  $('#tabs').innerHTML = tabs.map(v => {
    if (v === 'more') { const on = !['home', 'orders', 'drawer', 'reports', 'customers'].includes(VIEW); return `<button class="${on ? 'on' : ''}" data-a="more"><span class="ico">☰</span>المزيد</button>`; }
    const b = badgeOf(v);
    return `<button class="${VIEW === v ? 'on' : ''}" data-a="go" data-v="${v}"><span class="ico">${VIEWS[v].i}</span>${VIEWS[v].t.split(' ')[0]}${b ? `<span class="badge">${b}</span>` : ''}</button>`;
  }).join('');
  if (role() === 'worker') $('#tabs').innerHTML += '';
  const powered = openSessions().some(s => s.paused && s.pauseWhy === 'power');
  $('#top').innerHTML = `<h1 class="grow"><span class="tico">${VIEWS[VIEW]?.i || ''}</span> ${VIEWS[VIEW]?.t || ''}</h1>
    ${isCash() && VIEW === 'home' ? `<button class="btn sm ${powered ? 'power-on' : ''}" data-a="power">${powered ? '💡 رجع النور' : '⚡ النور قطع'}</button>` : ''}
    ${isCash() ? `<button class="btn sm pri" data-a="quick">＋ بيع</button>` : ''}
    <span class="sync" id="sync"></span><span class="clock num" id="clk"></span>
    <button class="btn sm ghost" data-a="lock" title="قفل" style="padding:0 8px">🔒</button>`;
  syncUI(); clockUI();
}
function clockUI() { const c = $('#clk'); if (c) c.textContent = hm(Date.now()); }

function render() {
  if (!S || !ME) return;
  if (!canView(VIEW)) VIEW = role() === 'worker' ? 'me' : 'home';
  renderShell();
  const fn = { home: vHome, orders: vOrders, drawer: vDrawer, reports: vReports, team: vTeam, customers: vCustomers, stock: vStock, log: vLog, settings: vSettings, me: vMe }[VIEW];
  const main = $('#main'); const y = main.scrollTop;
  main.innerHTML = fn ? fn() : '';
  main.scrollTop = y;
  syncUI();
  tick();
}

function moreMenu() {
  const views = Object.keys(VIEWS).filter(canView);
  openModal('المزيد', `<div class="list">${views.map(v => { const b = badgeOf(v); return `<button class="li" data-m="go" data-v="${v}" style="text-align:start"><span style="font-size:20px">${VIEWS[v].i}</span><b class="grow">${VIEWS[v].t}</b>${b ? `<span class="badge">${b}</span>` : ''}<span class="dim">‹</span></button>`; }).join('')}
    <button class="li" data-m="lock" style="text-align:start"><span style="font-size:20px">🔒</span><b class="grow">قفل الشاشة</b></button></div>`, '',
  { go: b => go(b.dataset.v), lock: logout });
}

/* =====================================================================
 * شاشة القفل، وأول تشغيل
 * ===================================================================== */
function showApp() { $('#lock').classList.add('hide'); $('#app').classList.remove('hide'); render(); }
function showLock() {
  $('#app').classList.add('hide');
  const L = $('#lock'); L.classList.remove('hide');
  if (!staffList().length) return setupWelcome();
  let pin = '';
  L.innerHTML = `<div class="lockbox"><img src="icons/icon-192.png" alt=""><h1>${esc(S.settings.name || 'كاشير البلايستيشن')}</h1>
    <p class="muted small" style="margin:0">اكتب الـ PIN بتاعك</p>
    <div class="pins">${'<i></i>'.repeat(4)}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="" disabled style="opacity:0"></button><button data-n="0">0</button><button data-n="b">⌫</button></div>
    <p class="small dim" style="margin-top:22px"><span id="sync" class="sync"></span></p></div>`;
  syncUI();
  const dots = () => $$('.pins i', L).forEach((i, k) => i.classList.toggle('f', k < pin.length));
  const press = async n => {
    if (n === 'b') { pin = pin.slice(0, -1); return dots(); }
    if (!/^\d$/.test(n) || pin.length >= 4) return;
    pin += n; dots();
    if (pin.length === 4) {
      const st = await staffByPin(pin);
      if (st) { ME = st.id; touch(); VIEW = st.role === 'worker' ? 'me' : 'home'; document.removeEventListener('keydown', LOCKKEY); showApp(); }
      else { const p = $('.pins', L); p.classList.add('shake'); setTimeout(() => { p.classList.remove('shake'); pin = ''; dots(); }, 380); }
    }
  };
  L.onclick = e => { const b = e.target.closest('[data-n]'); if (b) press(b.dataset.n); };
  document.removeEventListener('keydown', LOCKKEY);
  LOCKKEY = e => { if ($('#lock').classList.contains('hide')) return; if (/^[0-9]$/.test(toEn(e.key))) press(toEn(e.key)); else if (e.key === 'Backspace') press('b'); };
  document.addEventListener('keydown', LOCKKEY);
}
let LOCKKEY = () => {};

function setupWelcome() {
  const L = $('#lock');
  L.onclick = null;
  L.innerHTML = `<div class="setup"><div class="lockbox" style="margin:0 auto 18px"><img src="icons/icon-192.png" alt=""><h1>كاشير البلايستيشن</h1>
    <p class="muted">سيستم كامل للمحل: الأجهزة والوقت، البوفيه، الدرج، الفريق والمرتبات، والتقارير — على الكمبيوتر والموبايل</p></div>
    <div class="grid" style="grid-template-columns:1fr 1fr">
      <button class="card" data-s="new" style="text-align:center;padding:24px"><div style="font-size:34px">🆕</div><b>أول مرة: اعمل محلك</b><p class="small muted" style="margin:4px 0 0">على الجهاز ده (الكمبيوتر غالباً)</p></button>
      <button class="card" data-s="join" style="text-align:center;padding:24px"><div style="font-size:34px">🔗</div><b>اربط بمحل موجود</b><p class="small muted" style="margin:4px 0 0">موبايل صاحب المكان أو جهاز كاشير تاني</p></button>
    </div></div>`;
  L.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; b.dataset.s === 'new' ? setupNew() : setupJoin(); };
}

function setupNew() {
  const L = $('#lock');
  L.innerHTML = `<div class="setup"><div class="card stack">
    <h2 style="margin:0">بيانات المحل</h2>
    <label class="field"><span>اسم المحل</span><input id="w-name" placeholder="مثلاً: Game Zone"></label>
    <div class="two m1"><label class="field"><span>اسمك (صاحب المكان)</span><input id="w-owner" placeholder="اسمك"></label>
    <label class="field"><span>PIN من 4 أرقام (هتفتح بيه)</span><input id="w-pin" inputmode="numeric" maxlength="4" class="ltr" placeholder="••••" type="password"></label></div>
    <hr><h3 style="margin:0">الأجهزة <span class="small muted">(تقدر تزوّد أو تعدّل بعدين)</span></h3>
    <div class="tbl-wrap"><table><thead><tr><th>النوع</th><th>العدد</th><th>الساعة سنجل</th><th>الساعة مالتي</th></tr></thead><tbody>
      ${[['ps5', 4, 50, 70], ['ps4', 4, 30, 45], ['pc', 0, 20, 20], ['billiard', 0, 40, 40]].map(([t, n, a, b]) => `<tr data-t="${t}"><td>${DEV_TYPES[t].i} ${DEV_TYPES[t].n}</td>
        <td><input class="w-n ltr" inputmode="numeric" value="${n}" style="width:58px;padding:8px"></td><td><input class="w-a ltr" inputmode="decimal" value="${a}" style="width:72px;padding:8px"></td><td><input class="w-b ltr" inputmode="decimal" value="${b}" style="width:72px;padding:8px"></td></tr>`).join('')}
    </tbody></table></div>
    <label class="row small"><input type="checkbox" id="w-menu" checked> حط منيو مبدئي للبوفيه (شاي، قهوة، حاجة ساقعة…) وأنا أعدّل الأسعار</label>
    <div class="row"><button class="btn" data-s="back">رجوع</button><button class="btn pri grow" data-s="go">يلا نبدأ 🚀</button></div>
  </div></div>`;
  L.onclick = async e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    if (b.dataset.s === 'back') return setupWelcome();
    const name = val('#w-name'), owner = val('#w-owner'), pin = toEn(val('#w-pin'));
    if (!name || !owner) return toast('اكتب اسم المحل واسمك', 'bad');
    if (!/^\d{4}$/.test(pin)) return toast('الـ PIN لازم 4 أرقام', 'bad');
    const ops = [['set', { name }]];
    const oid = uid('u');
    ops.push(['stf', { id: oid, name: owner, role: 'owner', pin: await hashPin(pin), pay: { type: 'none', amt: 0 }, on: true }]);
    let order = 0;
    $$('tr[data-t]', L).forEach(tr => {
      const t = tr.dataset.t, n = Math.min(60, num($('.w-n', tr).value)), a = num($('.w-a', tr).value), bb = num($('.w-b', tr).value);
      for (let i = 1; i <= n; i++) ops.push(['dev', { id: uid('v'), name: DEV_TYPES[t].n + ' ' + i, type: t, rate1: a, rate2: bb || a, on: true, order: order++ }]);
    });
    if ($('#w-menu').checked) {
      [['شاي', 10, 'مشروبات سخنة'], ['قهوة', 20, 'مشروبات سخنة'], ['نسكافيه', 20, 'مشروبات سخنة'], ['حاجة ساقعة', 20, 'مشروبات ساقعة'], ['مياه', 10, 'مشروبات ساقعة'],
        ['ريد بُل', 60, 'مشروبات ساقعة'], ['شيبسي', 10, 'سناكس'], ['إندومي', 25, 'أكل']].forEach(([n, p, c]) => ops.push(['prd', { id: uid('p'), name: n, price: p, cost: 0, cat: c, track: false, min: 0, on: true }]));
    }
    ME = oid;
    commitMany(ops);
    touch(); VIEW = 'home'; showApp();
    toast('المحل جاهز ✅ — اربط الموبايل من الإعدادات ← الربط', 'ok');
  };
}

function setupJoin() {
  const L = $('#lock');
  L.innerHTML = `<div class="setup"><div class="card stack">
    <h2 style="margin:0">اربط الجهاز ده بالمحل</h2>
    <div class="alert info">الأسهل: من الجهاز الأساسي افتح <b>الإعدادات ← الربط</b>، وصوّر الـ QR بكاميرا الموبايل ده. أو الصق لينك الربط هنا:</div>
    <label class="field"><span>لينك الربط</span><textarea id="j-link" rows="3" class="ltr" placeholder="https://…#pair=…"></textarea></label>
    <div class="row"><button class="btn" data-s="back">رجوع</button><button class="btn pri grow" data-s="go">اربط</button></div></div></div>`;
  L.onclick = async e => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    if (b.dataset.s === 'back') return setupWelcome();
    const p = parsePair(val('#j-link'));
    if (!p) return toast('اللينك ده مش لينك ربط', 'bad');
    await joinShop(p.u, p.k);
  };
}
function parsePair(text) {
  try {
    const m = String(text).match(/pair=([A-Za-z0-9_\-+/=%]+)/); if (!m) return null;
    const j = JSON.parse(decodeURIComponent(escape(atob(decodeURIComponent(m[1]).replace(/-/g, '+').replace(/_/g, '/')))));
    return j.u && j.k ? j : null;
  } catch (e) { return null; }
}
function pairLink() {
  const b = btoa(unescape(encodeURIComponent(JSON.stringify({ u: LINK.url, k: LINK.key })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + '#pair=' + b;
}
async function joinShop(url, key) {
  if ((LOG.length || PENDING.length) && !(await confirmBox('ربط الجهاز', 'الجهاز ده عليه بيانات قديمة، هتتشال ويتحط مكانها بيانات المحل. موافق؟', 'موافق', true))) return;
  const old = LINK;
  LINK = { url, key };
  try {
    toast('بيتصل بالمحل…');
    const r = await api({ sync: 1, key, since: 0 });
    if (!r.ok) throw new Error(r.error);
  } catch (e) {
    LINK = old;
    return toast(e.message === 'key' ? 'المفتاح غلط' : e.message === 'nokey' ? 'المحل لسه ما اترابطش من الجهاز الأساسي' : 'مقدرتش أوصل للشيت، اتأكد من النت', 'bad');
  }
  localStorage.setItem('ps.link', JSON.stringify(LINK));
  LOG = []; LOGIDS = new Set(); PENDING = []; CURSOR = 0; ME = null; localStorage.removeItem('ps.me');
  await saveAll(); rebuild();
  await sync();
  history.replaceState(null, '', location.pathname);
  toast('اترابط ✅ اكتب الـ PIN بتاعك', 'ok');
  showLock();
}

/* =====================================================================
 * الأجهزة (الشاشة الرئيسية)
 * ===================================================================== */
function vHome() {
  const now = Date.now(), today = bday(now);
  const devs = devList();
  const open = openSessions();
  const busy = devs.filter(d => sessOnDev(d.id)).length;
  const paidToday = Object.values(S.sess).filter(s => s.st === 'paid' && bday(s.paidAt) === today);
  const sh = curShift();
  const powered = open.filter(s => s.paused && s.pauseWhy === 'power');
  const orders = newOrders(), books = newBookings();
  const soonRes = upcomingRes(3).filter(r => r.st === 'ok');
  let h = '<div class="kpis">';
  if (isOwner()) {
    h += `<div class="kpi gold"><span>دخل النهارده</span><b class="num">${money(sum(paidToday, s => s.total))}</b></div>
      <div class="kpi"><span>رصيد الدرج</span><b class="num">${sh ? money(drawerOf(S, sh)) : '<span class="muted small">الوردية مقفولة</span>'}</b></div>`;
  } else {
    h += `<div class="kpi"><span>جلسات النهارده</span><b class="num">${paidToday.length}</b></div>`;
  }
  h += `<div class="kpi"><span>الأجهزة الشغالة</span><b class="num">${busy} <span class="muted small">من ${devs.length}</span></b></div>
    <div class="kpi"><span>شغّال دلوقتي</span><b class="num" id="k-live">—</b></div></div>`;
  if (isOwner()) {
    const last = Object.values(S.shifts).filter(x => x.close && now - x.close < 36 * 3600000 && x.diff < 0).sort((a, b) => b.close - a.close)[0];
    if (last) h += `<button class="alert bad" data-a="go" data-v="drawer" style="display:block;width:100%;text-align:start;margin-bottom:12px">⚠️ وردية ${esc(staffName(last.closeBy))} اتقفلت ${hm(last.close)} بعجز <b>${money(-last.diff)}</b></button>`;
    const pend = pendingTransfers().length;
    if (pend) h += `<button class="alert info" data-a="go" data-v="drawer" style="display:block;width:100%;text-align:start;margin-bottom:12px">🏦 ${pend} تحويل مستني تتأكد إنه وصل</button>`;
  }
  if (powered.length) h += `<div class="alert info" style="margin-bottom:12px">💡 الوقت واقف لـ ${powered.length} جهاز بسبب قطع النور. أول ما يرجع دوس <b>رجع النور</b> فوق.</div>`;
  if (orders.length) h += `<button class="alert warn" data-a="go" data-v="orders" style="display:block;width:100%;text-align:start;margin-bottom:12px">🧾 فيه ${orders.length} طلب جديد من الـ QR مستني — دوس هنا</button>`;
  if (books.length) h += `<button class="alert info" data-a="go" data-v="orders" style="display:block;width:100%;text-align:start;margin-bottom:12px">📅 فيه ${books.length} طلب حجز جديد مستني موافقتك</button>`;
  if (soonRes.length) h += `<div class="row wrap" style="margin-bottom:12px">${soonRes.map(r => `<span class="chip">📅 ${hm(r.at)} · ${esc(r.name)} · ${r.dev ? esc(devName(r.dev)) : esc(DEV_TYPES[r.type]?.n || '')}</span>`).join('')}</div>`;
  if (!devs.length) return h + `<div class="card empty">مفيش أجهزة لسه. ${isOwner() ? '<button class="btn pri sm" data-a="go" data-v="settings">ضيف الأجهزة من الإعدادات</button>' : ''}</div>`;
  h += `<div class="board">${devs.map(d => devCard(d, now)).join('')}</div>`;
  return h;
}

function devState(s, now) {
  if (!s) return 'free';
  if (s.paused) return 'paused';
  const rem = remainMs(s, now);
  if (rem != null && rem <= 0) return 'busy over';
  if (rem != null && rem <= (Number(S.settings.soonMin) || 5) * 60000) return 'busy soon';
  return 'busy';
}
function devCard(d, now) {
  const ty = DEV_TYPES[d.type] || DEV_TYPES.other;
  const s = sessOnDev(d.id);
  if (!s) {
    const nx = upcomingRes(2).find(r => r.dev === d.id && r.st === 'ok');
    return `<button class="dev free" data-a="start" data-id="${d.id}"><span class="art">${ty.i}</span>
      <div class="hd"><span class="nm">${esc(d.name)}</span><span class="ty">${ty.n}</span></div>
      <div class="st"><i class="dot g"></i> متاح</div>
      <div class="small muted num">${MODES[1]} ${fmt(d.rate1)}${d.rate2 && d.rate2 !== d.rate1 ? ` · ${MODES[2]} ${fmt(d.rate2)}` : ''} / ساعة</div>
      ${nx ? `<div class="small amber">📅 محجوز ${hm(nx.at)} · ${esc(nx.name)}</div>` : ''}
      <div class="ft"><span class="btn sm pri">▶ ابدأ</span></div></button>`;
  }
  const items = sum(s.items, i => i.qty);
  return `<button class="dev ${devState(s, now)}" data-a="sess" data-id="${s.id}" data-card="${s.id}"><span class="art">${ty.i}</span>
    <div class="hd"><span class="nm">${esc(d.name)}</span><span class="ty">${ty.n}</span></div>
    <div class="tm num" data-live="main" data-sid="${s.id}"></div>
    <div class="row between"><span class="cost num" data-live="total" data-sid="${s.id}"></span><span class="small muted">من ${hm(s.open)}</span></div>
    <div class="meta"><span class="chip">${MODES[s.mode]}</span>${s.target ? `<span class="chip">⏱ ${minsText(s.target)}</span>` : ''}${items ? `<span class="chip">🥤 ${items}</span>` : ''}${s.paused ? '<span class="chip blue">⏸ واقف</span>' : ''}${s.cust?.name ? `<span class="chip">🙋 ${esc(s.cust.name)}</span>` : ''}</div>
    </button>`;
}

// كل ثانية: العدادات والحساب والتنبيهات
function tick() {
  if (!S) return;
  const now = Date.now();
  // الوقت خلص؟ رنّة وتنبيه (حتى لو الشاشة مقفولة)
  openSessions().forEach(s => {
    const rem = remainMs(s, now);
    if (rem != null && rem <= 0 && !s.paused && !ALERTED.has(s.id + ':' + s.target)) {
      ALERTED.add(s.id + ':' + s.target);
      if (!ME || isCash()) { beep(4); toast('⏰ وقت ' + esc(devName(s.dev)) + ' خلص', 'bad'); }
    }
  });
  if (!ME) return;
  clockUI();
  $$('[data-live]').forEach(el => {
    const s = S.sess[el.dataset.sid]; if (!s || s.st !== 'open') return;
    const k = el.dataset.live, rem = remainMs(s, now);
    if (k === 'main') el.textContent = rem != null ? (rem >= 0 ? clock(rem) : '+' + clock(-rem)) : clock(sessMs(s, now));
    else if (k === 'played') el.textContent = clock(sessMs(s, now));
    else if (k === 'rem') el.textContent = rem == null ? '—' : rem >= 0 ? clock(rem) : 'خلص من ' + clock(-rem);
    else if (k === 'tcost') el.textContent = money(sessTimeCost(s, now));
    else if (k === 'total') el.textContent = money(sessTotal(s, now));
  });
  $$('[data-card]').forEach(el => {
    const s = S.sess[el.dataset.card]; if (!s || s.st !== 'open') return;
    const want = 'dev ' + devState(s, now);
    if (el.className !== want) el.className = want;
  });
  const live = $('#k-live');
  if (live) live.textContent = money(sum(openSessions(), s => sessTotal(s, now)));
  // قفل تلقائي
  const lockMin = Number(S.settings.lockMin) || 0;
  try { const m = JSON.parse(localStorage.getItem('ps.me') || 'null'); if (lockMin && m && now - m.at > lockMin * 60000) logout(); } catch (e) { /* */ }
}

/* ---------- بدء جلسة ---------- */
function startModal(devId, preset = {}) {
  const d = S.devices[devId]; if (!d) return;
  if (sessOnDev(devId)) return sessModal(sessOnDev(devId).id);
  let m = preset.m || 1, target = preset.target || 0;
  const draw = () => {
    setModal(`
      <label class="field"><span>نوع اللعب</span></label>
      <div class="pick" style="grid-template-columns:1fr 1fr;margin-bottom:14px">${[1, 2].map(k => `<button class="${m === k ? 'on' : ''}" data-m="mode" data-v="${k}">${MODES[k]}<small class="num">${fmt(rateOf(S, devId, k))} / ساعة</small></button>`).join('')}</div>
      <label class="field"><span>الوقت</span></label>
      <div class="pick" style="margin-bottom:8px">${[[0, 'مفتوح'], [30, 'نص ساعة'], [60, 'ساعة'], [90, 'ساعة ونص'], [120, 'ساعتين'], [180, '3 ساعات']].map(([v, t]) => `<button class="${target === v ? 'on' : ''}" data-m="time" data-v="${v}">${t}</button>`).join('')}</div>
      <label class="field"><span>أو اكتب عدد الدقايق</span><input id="st-min" inputmode="numeric" class="ltr" value="${target && ![30, 60, 90, 120, 180].includes(target) ? target : ''}" placeholder="مثلاً 45"></label>
      <div class="two"><label class="field"><span>اسم الزبون (اختياري)</span><input id="st-name" value="${esc(preset.cust?.name || '')}"></label>
      <label class="field"><span>موبايل (اختياري)</span><input id="st-phone" inputmode="tel" class="ltr" value="${esc(preset.cust?.phone || '')}"></label></div>`);
  };
  openModal(`▶ ${esc(d.name)}`, '', `<button class="btn pri" data-m="go">ابدأ الوقت ▶</button><button class="btn" data-m="close">رجوع</button>`, {
    mode: b => { m = Number(b.dataset.v); draw(); },
    time: b => { target = Number(b.dataset.v); draw(); },
    _input: e => { if (e.target.id === 'st-min') { target = num(e.target.value); $$('[data-m=time]').forEach(x => x.classList.toggle('on', Number(x.dataset.v) === target)); } },
    go: () => {
      if (sessOnDev(devId)) return toast('الجهاز ده اشتغل خلاص من جهاز تاني', 'bad');
      const name = val('#st-name'), phone = val('#st-phone');
      const id = uid('s');
      commit('s.open', { id, dev: devId, m, r: rateOf(S, devId, m), target, cust: name || phone ? { name, phone } : null, res: preset.res || '' });
      closeModal(); toast('▶ ' + esc(d.name) + ' اشتغل', 'ok');
    }
  });
  draw();
}

/* ---------- جلسة شغالة ---------- */
function sessModal(id) {
  const s0 = S.sess[id]; if (!s0) return;
  const draw = () => {
    const s = S.sess[id];
    if (!s || s.st !== 'open') return closeModal();
    const d = S.devices[s.dev] || {}, other = s.mode === 1 ? 2 : 1;
    setModal(`
      <div style="text-align:center;margin-bottom:12px"><div class="tm num big" style="font-size:44px;direction:ltr" data-live="played" data-sid="${s.id}"></div>
        <div class="small muted">بدأ ${hm(s.open)} · ${esc(staffName(s.by))} · ${MODES[s.mode]} ${fmt(s.r)}/ساعة ${s.paused ? '· <b class="blue">⏸ واقف</b>' : ''}</div></div>
      ${s.target ? `<div class="alert ${remainMs(s) <= 0 ? 'bad' : 'warn'}" style="margin-bottom:12px;text-align:center">⏱ وقت محدد ${minsText(s.target)} · فاضل <b class="num" data-live="rem" data-sid="${s.id}"></b></div>` : ''}
      <div class="line"><span>وقت اللعب</span><b class="num" data-live="tcost" data-sid="${s.id}"></b></div>
      ${s.items.map(it => `<div class="line"><span>${esc(it.name)} × ${it.qty}</span><span class="num">${money(it.price * it.qty)}</span></div>`).join('')}
      <div class="total" style="margin:10px 0 14px"><span>لحد دلوقتي</span><b class="num" data-live="total" data-sid="${s.id}"></b></div>
      ${s.cust ? `<p class="small muted">🙋 ${esc(s.cust.name || '')} ${esc(s.cust.phone || '')}</p>` : ''}
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">
        <button class="btn" data-m="mode">🔄 حوّل لـ ${MODES[other]} (${fmt(rateOf(S, s.dev, other))})</button>
        <button class="btn" data-m="items">🥤 طلبات البوفيه</button>
        <button class="btn" data-m="time">⏱ وقت محدد / تمديد</button>
        <button class="btn" data-m="move">🔁 نقل لجهاز تاني</button>
        <button class="btn" data-m="${s.paused ? 'resume' : 'pause'}">${s.paused ? '▶ كمّل الوقت' : '⏸ وقّف الوقت'}</button>
        <button class="btn" data-m="cust">🙋 بيانات الزبون</button>
        <button class="btn bad" data-m="cancel">✖ إلغاء الجلسة</button>
      </div>`);
    tick();
    void d;
  };
  const back = () => sessModal(id);
  openModal(`${esc(devName(s0.dev))}`, '', `<button class="btn pri" data-m="pay">💰 الحساب</button><button class="btn" data-m="close">رجوع</button>`, {
    mode: () => { const s = S.sess[id]; const m = s.mode === 1 ? 2 : 1; commit('s.mode', { id, m, r: rateOf(S, s.dev, m) }); draw(); toast('اتحوّل لـ ' + MODES[m]); },
    items: () => itemsPicker(S.sess[id].items, items => { commit('s.items', { id, items }); back(); }, back),
    time: () => timeModal(id),
    move: () => moveModal(id),
    pause: () => { commit('s.pause', { ids: [id], why: 'manual' }); draw(); },
    resume: () => { commit('s.resume', { ids: [id] }); draw(); },
    cust: () => custModal(S.sess[id].cust, c => { commit('s.cust', { id, cust: c }); back(); }, back),
    cancel: async () => {
      const s = S.sess[id];
      const free = sessMs(s) < (Number(S.settings.cancelFree) || 3) * 60000 && !s.items.length;
      let okBy = '';
      if (!free) { okBy = await ownerOk('إلغاء جلسة شغالة بقالها ' + minsText(sessMs(s) / 60000)); if (!okBy) return back(); }
      const why = await askText('إلغاء الجلسة', 'ليه هتلغيها؟ (بيتسجل في سجل الأمان)', 'مثلاً: الزبون غيّر الجهاز');
      if (!why) return back();
      commit('s.cancel', { id, why, okBy });
      toast('الجلسة اتلغت');
    },
    pay: () => checkout(id)
  });
  draw();
}

function timeModal(id) {
  const s = S.sess[id]; const played = Math.ceil(sessMs(s) / 60000);
  const base = s.target || played;
  openModal('⏱ الوقت', `<p class="muted small">لعب لحد دلوقتي ${minsText(played)}${s.target ? ' · الوقت المحدد ' + minsText(s.target) : ''}</p>
    <div class="pick">${[[15, '+ ربع ساعة'], [30, '+ نص ساعة'], [60, '+ ساعة'], [120, '+ ساعتين']].map(([v, t]) => `<button data-m="add" data-v="${v}">${t}</button>`).join('')}</div>
    <label class="field" style="margin-top:12px"><span>أو حدد الوقت الكلي بالدقايق</span><input id="tm-total" inputmode="numeric" class="ltr" value="${s.target || ''}"></label>`,
  `<button class="btn pri" data-m="set">حفظ</button>${s.target ? '<button class="btn" data-m="open">خليه مفتوح</button>' : ''}<button class="btn" data-m="back">رجوع</button>`, {
    add: b => { commit('s.target', { id, target: base + Number(b.dataset.v) }); sessModal(id); },
    set: () => { const v = num(val('#tm-total')); commit('s.target', { id, target: v }); sessModal(id); },
    open: () => { commit('s.target', { id, target: 0 }); sessModal(id); },
    back: () => sessModal(id)
  });
}

function moveModal(id) {
  const s = S.sess[id];
  const free = devList().filter(d => !sessOnDev(d.id));
  openModal('🔁 نقل لجهاز تاني', free.length ? `<p class="small muted">الوقت اللي فات بيتحسب بسعر ${esc(devName(s.dev))}، واللي جاي بسعر الجهاز الجديد.</p>
    <div class="pick">${free.map(d => `<button data-m="to" data-id="${d.id}">${esc(d.name)}<small>${fmt(rateOf(S, d.id, s.mode))}/ساعة</small></button>`).join('')}</div>` : '<div class="empty">كل الأجهزة شغالة</div>',
  '<button class="btn" data-m="back">رجوع</button>', {
    to: b => { const dv = b.dataset.id; commit('s.move', { id, dev: dv, r: rateOf(S, dv, s.mode) }); toast('اتنقل لـ ' + esc(devName(dv)), 'ok'); sessModal(id); },
    back: () => sessModal(id)
  });
}

function custModal(c, onSave, onBack) {
  c = c || { name: '', phone: '' };
  const list = Object.values(customers()).sort((a, b) => b.last - a.last).slice(0, 300);
  openModal('🙋 الزبون', `<div class="two"><label class="field"><span>الاسم</span><input id="c-name" value="${esc(c.name)}" list="c-list" autofocus></label>
    <label class="field"><span>الموبايل</span><input id="c-phone" inputmode="tel" class="ltr" value="${esc(c.phone)}"></label></div>
    <datalist id="c-list">${list.map(x => `<option value="${esc(x.name)}">${esc(x.phone)}</option>`).join('')}</datalist>
    <p class="small muted">لو الزبون اتسجل قبل كده، اكتب اسمه وهيكمّل الرقم لوحده.</p>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="back">رجوع</button>`, {
    _input: e => { if (e.target.id === 'c-name') { const x = list.find(q => q.name === e.target.value); if (x && !val('#c-phone')) $('#c-phone').value = x.phone; } },
    ok: () => { const name = val('#c-name'), phone = val('#c-phone'); onSave(name || phone ? { name, phone } : null); },
    back: () => onBack ? onBack() : closeModal()
  });
}

/* ---------- البوفيه ---------- */
function itemsPicker(initial, onSave, onBack, title = '🥤 طلبات البوفيه') {
  let items = (initial || []).map(x => ({ ...x }));
  const prods = prodList();
  const cats = [...new Set(prods.map(p => p.cat || 'تاني'))];
  let cat = '';
  const draw = () => {
    const shown = prods.filter(p => !cat || (p.cat || 'تاني') === cat);
    setModal(`${cats.length > 1 ? `<div class="seg" style="margin-bottom:12px"><button class="${!cat ? 'on' : ''}" data-m="cat" data-v="">الكل</button>${cats.map(c => `<button class="${cat === c ? 'on' : ''}" data-m="cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      ${prods.length ? `<div class="pick">${shown.map(p => { const q = items.find(i => i.pid === p.id)?.qty || 0; const out = p.track !== false && (p.stock || 0) <= 0; return `<button data-m="add" data-id="${p.id}" class="${q ? 'on' : ''}">${q ? `<span class="q">${q}</span>` : ''}${esc(p.name)}<small class="num">${fmt(p.price)}${out ? ' · <span class="red">خلص</span>' : p.track !== false ? ' · ' + fmt(p.stock) : ''}</small></button>`; }).join('')}</div>`
        : '<div class="empty">مفيش منتجات. ضيفها من المخزن.</div>'}
      ${items.length ? `<hr>${items.map((it, i) => `<div class="line"><span class="grow">${esc(it.name)}</span><span class="qty"><button data-m="dec" data-i="${i}">−</button><b class="num">${it.qty}</b><button data-m="inc" data-i="${i}">+</button></span><span class="num" style="min-width:80px;text-align:end">${money(it.price * it.qty)}</span></div>`).join('')}
        <div class="total" style="margin-top:10px"><span>الطلبات</span><b class="num">${money(itemsCost(items))}</b></div>` : ''}`);
  };
  openModal(title, '', `<button class="btn pri" data-m="save">حفظ</button><button class="btn" data-m="back">رجوع</button>`, {
    cat: b => { cat = b.dataset.v; draw(); },
    add: b => { const p = S.products[b.dataset.id]; const it = items.find(i => i.pid === p.id); if (it) it.qty++; else items.push({ pid: p.id, name: p.name, price: num(p.price), qty: 1 }); draw(); },
    inc: b => { items[b.dataset.i].qty++; draw(); },
    dec: b => { const it = items[b.dataset.i]; it.qty--; if (it.qty <= 0) items.splice(b.dataset.i, 1); draw(); },
    save: () => onSave(items),
    back: () => onBack ? onBack() : closeModal()
  }, { wide: true });
  draw();
}

/* =====================================================================
 * الحساب (الفاتورة)
 * ===================================================================== */
function checkout(sessId, opts = {}) {
  const s = sessId ? S.sess[sessId] : null;
  if (s && s.st !== 'open') return closeModal();
  const end = Date.now();
  const st = {
    items: s ? s.items.map(x => ({ ...x })) : (opts.items || []).map(x => ({ ...x })),
    cards: [], disc: 0, discWhy: '', method: 'cash', split: false, parts: {}, received: '', ref: '',
    cust: s?.cust ? { ...s.cust } : (opts.cust || { name: '', phone: '' }), float: ''
  };
  const mins = s ? sessMs(s, end) / 60000 : 0;
  const timeCost = s ? sessTimeCost(s, end) : 0;
  const calc = () => {
    const ic = itemsCost(st.items), cc = r2(sum(st.cards, c => c.price));
    const sub = r2(timeCost + ic + cc), total = r2(Math.max(0, sub - st.disc));
    return { ic, cc, sub, total };
  };
  const types = Object.values(S.ctypes).filter(c => c.on !== false);
  const draw = () => {
    const { sub, total } = calc();
    const sh = curShift();
    const needCash = st.split || st.method === 'cash';
    setModal(`
      ${s ? `<div class="line"><span>⏱ وقت اللعب ${clock(mins * 60000)} <span class="muted small">(${MODES[s.mode]})</span></span><b class="num">${money(timeCost)}</b></div>` : ''}
      ${st.items.map((it, i) => `<div class="line"><span class="grow">${esc(it.name)}</span><span class="qty"><button data-m="dec" data-i="${i}">−</button><b class="num">${it.qty}</b><button data-m="inc" data-i="${i}">+</button></span><span class="num" style="min-width:80px;text-align:end">${money(it.price * it.qty)}</span></div>`).join('')}
      ${st.cards.map((c, i) => `<div class="line"><span class="grow">📶 ${esc(c.name)}</span><button class="btn sm ghost" data-m="uncard" data-i="${i}">✕</button><span class="num" style="min-width:80px;text-align:end">${money(c.price)}</span></div>`).join('')}
      <div class="row wrap" style="margin:8px 0 12px"><button class="btn sm" data-m="items">🥤 ${st.items.length ? 'عدّل' : 'ضيف'} طلبات</button>
        ${types.map(t => `<button class="btn sm" data-m="card" data-id="${t.id}">📶 ${esc(t.name)} <span class="muted small">(${freeCodes(t.id).length - st.cards.filter(c => c.type === t.id).length})</span></button>`).join('')}</div>
      <div class="two"><label class="field"><span>خصم (${S.settings.cur})</span><input id="co-disc" inputmode="decimal" class="ltr" value="${st.disc || ''}" placeholder="0"></label>
        <label class="field"><span>سبب الخصم</span><input id="co-why" value="${esc(st.discWhy)}" placeholder="${st.disc ? 'لازم تكتب السبب' : 'اختياري'}"></label></div>
      <div class="total"><span>الإجمالي</span><b class="num" id="co-total">${money(total)}</b></div>
      <p class="small muted ${st.disc ? '' : 'hide'}" id="co-sub">قبل الخصم ${money(sub)}</p>
      <label class="field" style="margin-top:14px"><span>الدفع</span></label>
      <div class="pick">${Object.entries(PAY).map(([k, p]) => `<button class="${!st.split && st.method === k ? 'on' : ''}" data-m="method" data-v="${k}">${p.i} ${p.n}</button>`).join('')}<button class="${st.split ? 'on' : ''}" data-m="split">➗ تقسيم</button></div>
      ${st.split ? `<div class="two" style="margin-top:10px">${Object.entries(PAY).map(([k, p]) => `<label class="field"><span>${p.i} ${p.n}</span><input class="co-part ltr" data-k="${k}" inputmode="decimal" value="${st.parts[k] || ''}"></label>`).join('')}</div><p class="small" id="co-left"></p>` : ''}
      ${!st.split && st.method === 'cash' ? `<div class="two" style="margin-top:10px"><label class="field"><span>استلمت كام؟</span><input id="co-rec" inputmode="decimal" class="ltr" value="${st.received}"></label><div class="field"><span class="small muted">الباقي للزبون</span><div class="big num" id="co-change">—</div></div></div>` : ''}
      ${(st.split || ['instapay', 'vodafone', 'card'].includes(st.method)) ? `<label class="field" style="margin-top:10px"><span>رقم التحويل / آخر 4 أرقام (اختياري)</span><input id="co-ref" class="ltr" value="${esc(st.ref)}"></label>` : ''}
      ${(st.split || st.method === 'debt') ? `<div class="alert warn small" style="margin-top:8px">الآجل محتاج اسم الزبون (وموبايله أحسن)</div>` : ''}
      <div class="two" style="margin-top:10px"><label class="field"><span>اسم الزبون</span><input id="co-name" value="${esc(st.cust.name)}"></label><label class="field"><span>موبايل</span><input id="co-phone" inputmode="tel" class="ltr" value="${esc(st.cust.phone)}"></label></div>
      ${needCash && !sh ? `<div class="alert warn" style="margin-top:6px">الوردية مقفولة. هتتفتح دلوقتي.<label class="field" style="margin:8px 0 0"><span>الفلوس اللي في الدرج دلوقتي (بداية الوردية)</span><input id="co-float" inputmode="decimal" class="ltr" value="${st.float}" placeholder="0"></label></div>` : ''}`);
    live();
  };
  const live = () => {
    const { sub, total } = calc();
    const t = $('#co-total'); if (t) t.textContent = money(total);
    const sb = $('#co-sub'); if (sb) { sb.textContent = 'قبل الخصم ' + money(sub); sb.classList.toggle('hide', !st.disc); }
    const why = $('#co-why'); if (why) why.placeholder = st.disc ? 'لازم تكتب السبب' : 'اختياري';
    const ch = $('#co-change'); if (ch) { const r = num(st.received); ch.textContent = r ? (r >= total ? money(r - total) : 'ناقص ' + money(total - r)) : '—'; ch.className = 'big num ' + (r && r < total ? 'red' : 'green'); }
    const left = $('#co-left'); if (left) { const p = r2(sum(Object.values(st.parts), num)); left.innerHTML = p === total ? '<span class="green">✓ المبلغ مظبوط</span>' : `<span class="red">مجموع التقسيم ${money(p)} والمطلوب ${money(total)}</span>`; }
  };
  const back = () => { openCo(); draw(); };
  const openCo = () => openModal(`💰 الحساب — ${esc(s ? devName(s.dev) : 'بيع سريع')}`, '', `<button class="btn ok" data-m="pay">✓ اتدفع</button><button class="btn" data-m="back">رجوع</button>`, {
    _input: e => {
      const el = e.target;
      if (el.id === 'co-disc') { st.disc = Math.max(0, num(el.value)); live(); }
      if (el.id === 'co-why') st.discWhy = el.value;
      if (el.id === 'co-rec') { st.received = el.value; live(); }
      if (el.id === 'co-ref') st.ref = el.value;
      if (el.id === 'co-name') st.cust.name = el.value;
      if (el.id === 'co-phone') st.cust.phone = el.value;
      if (el.id === 'co-float') st.float = el.value;
      if (el.classList.contains('co-part')) { st.parts[el.dataset.k] = el.value; live(); }
    },
    inc: b => { st.items[b.dataset.i].qty++; draw(); },
    dec: b => { const it = st.items[b.dataset.i]; it.qty--; if (it.qty <= 0) st.items.splice(b.dataset.i, 1); draw(); },
    items: () => itemsPicker(st.items, items => { st.items = items; back(); }, back),
    card: b => {
      const t = S.ctypes[b.dataset.id];
      if (freeCodes(t.id).length - st.cards.filter(c => c.type === t.id).length <= 0) return toast('مفيش كروت ' + esc(t.name) + ' متاحة — ضيف أكواد من المخزن', 'bad');
      st.cards.push({ type: t.id, name: t.name, price: num(t.price) }); draw();
    },
    uncard: b => { st.cards.splice(b.dataset.i, 1); draw(); },
    method: b => { st.split = false; st.method = b.dataset.v; draw(); },
    split: () => { st.split = !st.split; draw(); },
    back: () => s ? sessModal(sessId) : closeModal(),
    pay: async () => {
      const { ic, cc, sub, total } = calc();
      if (!s && !st.items.length && !st.cards.length) return toast('ضيف حاجة الأول', 'bad');
      if (s && S.sess[sessId]?.st !== 'open') { closeModal(); return toast('الجلسة دي اتقفلت من جهاز تاني', 'bad'); }
      let pays;
      if (st.split) {
        pays = Object.entries(st.parts).map(([m, a]) => ({ m, a: r2(num(a)) })).filter(p => p.a > 0);
        if (r2(sum(pays, p => p.a)) !== total) return toast('مجموع التقسيم لازم يساوي الإجمالي', 'bad');
      } else pays = total > 0 ? [{ m: st.method, a: total }] : [];
      pays.forEach(p => { if (p.m !== 'cash' && p.m !== 'debt' && st.ref) p.ref = st.ref; });
      if (pays.some(p => p.m === 'debt') && !st.cust.name.trim()) return toast('الآجل محتاج اسم الزبون', 'bad');
      if (!st.split && st.method === 'cash' && st.received && num(st.received) < total) return toast('المبلغ اللي استلمته أقل من الإجمالي', 'bad');
      let okBy = '';
      if (st.disc > sub) return toast('الخصم أكبر من الحساب', 'bad');
      if (st.disc > 0) {
        if (!st.discWhy.trim()) return toast('اكتب سبب الخصم', 'bad');
        const pct = sub ? st.disc / sub * 100 : 100;
        if (!isOwner() && pct > (Number(S.settings.discMax) || 0)) {
          okBy = await ownerOk(`خصم ${money(st.disc)} (${Math.round(pct)}%)`);
          if (!okBy) return;
        }
      }
      // كروت النت: الكود بيتحدد دلوقتي وبيظهر بعد الدفع بس
      const used = new Set();
      const cards = [];
      for (const c of st.cards) {
        const code = freeCodes(c.type).find(x => !used.has(x.code));
        if (!code) return toast('الكروت خلصت', 'bad');
        used.add(code.code); cards.push({ ...c, code: code.code });
      }
      const ops = [];
      if (pays.some(p => p.m === 'cash') && !curShift()) ops.push(['sh.open', { id: uid('h'), float: num(st.float) }]);
      const id = s ? s.id : uid('q');
      const cust = st.cust.name.trim() || st.cust.phone.trim() ? { name: st.cust.name.trim(), phone: st.cust.phone.trim() } : null;
      ops.push(['pay', { id, end, items: st.items, cards, mins: r2(mins), timeCost, itemsCost: ic, cardsCost: cc, sub, disc: st.disc, discWhy: st.discWhy.trim(), okBy, total, pays, cust }]);
      commitMany(ops);
      receipt(id, { received: num(st.received) });
      if (pays.some(p => p.m === 'cash')) beep(1);
    }
  }, { sticky: true });
  openCo(); draw();
}

function receiptHtml(s, extra = {}) {
  const st = S.settings;
  return `<h2>${esc(st.name)}</h2><div class="c">${dmy(s.paidAt)} ${hm(s.paidAt)} · فاتورة #${s.id.slice(-5).toUpperCase()}</div>
    <div class="c">${esc(devName(s.dev))}${s.mins ? ' · ' + clock(s.mins * 60000) : ''} · ${esc(staffName(s.paidBy))}</div>
    <table style="margin-top:6px"><tbody>
      ${s.timeCost ? `<tr><td>وقت اللعب</td><td style="text-align:left">${fmt(s.timeCost)}</td></tr>` : ''}
      ${s.items.map(i => `<tr><td>${esc(i.name)} × ${i.qty}</td><td style="text-align:left">${fmt(i.price * i.qty)}</td></tr>`).join('')}
      ${s.cards.map(c => `<tr><td>كارت ${esc(c.name)}</td><td style="text-align:left">${fmt(c.price)}</td></tr>`).join('')}
      ${s.disc ? `<tr><td>خصم</td><td style="text-align:left">-${fmt(s.disc)}</td></tr>` : ''}
    </tbody></table>
    <div class="tot"><span>الإجمالي</span><span>${money(s.total)}</span></div>
    <div class="c">${s.pays.map(p => PAY[p.m]?.n + ' ' + fmt(p.a)).join(' + ')}${extra.received ? ` · استلم ${fmt(extra.received)} · باقي ${fmt(extra.received - s.total)}` : ''}</div>
    ${s.cards.map(c => `<p class="c" style="margin:8px 0 2px">كارت ${esc(c.name)}</p><div class="code">${esc(c.code)}</div>`).join('')}
    <p class="c">${esc(st.receiptNote || '')}</p>`;
}
function printReceipt(s, extra) { $('#print').innerHTML = receiptHtml(s, extra); setTimeout(() => window.print(), 60); }

function receipt(id, extra = {}) {
  const s = S.sess[id]; if (!s) return closeModal();
  const text = `${S.settings.name}\nفاتورة #${s.id.slice(-5).toUpperCase()} — ${dmy(s.paidAt)} ${hm(s.paidAt)}\n` +
    (s.timeCost ? `وقت اللعب (${clock(s.mins * 60000)}): ${fmt(s.timeCost)}\n` : '') +
    s.items.map(i => `${i.name} × ${i.qty}: ${fmt(i.price * i.qty)}`).join('\n') + (s.items.length ? '\n' : '') +
    s.cards.map(c => `كارت ${c.name}: ${c.code}`).join('\n') + (s.cards.length ? '\n' : '') +
    (s.disc ? `خصم: -${fmt(s.disc)}\n` : '') + `الإجمالي: ${money(s.total)}\n${S.settings.receiptNote || ''}`;
  openModal('✅ اتدفع', `<div style="text-align:center"><div style="font-size:46px">✅</div><div class="big num gold">${money(s.total)}</div>
    ${extra.received && extra.received > s.total ? `<div class="alert ok" style="margin:10px 0">الباقي للزبون <b class="num">${money(extra.received - s.total)}</b></div>` : ''}
    <p class="muted small">${s.pays.map(p => PAY[p.m]?.i + ' ' + PAY[p.m]?.n + ' ' + fmt(p.a) + (p.ok ? '' : ' (مستني تأكيد)')).join(' + ')}</p></div>
    ${s.cards.map(c => `<p class="small muted" style="margin:14px 0 6px;text-align:center">📶 كارت ${esc(c.name)} — اديه للزبون</p><div class="code">${esc(c.code)}</div>`).join('')}`,
  `<button class="btn pri" data-m="done">تمام</button><button class="btn" data-m="print">🖨 طباعة</button>${s.cust?.phone ? '<button class="btn" data-m="wa">واتساب</button>' : ''}`, {
    done: closeModal,
    print: () => printReceipt(s, extra),
    wa: () => window.open(waLink(s.cust.phone, text), '_blank')
  });
}

/* =====================================================================
 * الطلبات (QR) والحجوزات
 * ===================================================================== */
function vOrders() {
  const orders = newOrders(), books = newBookings(), up = upcomingRes(24 * 14).filter(r => r.st === 'ok');
  let h = `<div class="toolbar"><button class="btn pri" data-a="resNew">＋ حجز جديد</button>${isOwner() ? '<button class="btn" data-a="qrs">🔳 أكواد الـ QR للأجهزة</button>' : ''}</div>`;
  h += `<div class="sec-title"><h2>🧾 طلبات من الـ QR ${orders.length ? `<span class="badge">${orders.length}</span>` : ''}</h2></div>`;
  h += orders.length ? `<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${orders.map(o => `<div class="card">
      <div class="row between"><b>${esc(o.devName || devName(o.dev))}</b><span class="small muted">${hm(o.t)}</span></div>
      <div style="margin:8px 0">${o.items.map(i => `<div class="line"><span>${esc(i.name)} × ${i.qty}</span><span class="num">${fmt(i.price * i.qty)}</span></div>`).join('')}</div>
      ${o.note ? `<p class="small amber">📝 ${esc(o.note)}</p>` : ''}
      <div class="row"><button class="btn ok sm grow" data-a="ordOk" data-id="${o.id}">✓ ضيفه للجهاز</button><button class="btn bad sm" data-a="ordNo" data-id="${o.id}">رفض</button></div></div>`).join('')}</div>`
    : `<div class="card empty">مفيش طلبات جديدة. ${LINK ? 'الزبون بيطلب بالـ QR اللي على الجهاز.' : 'الطلب بالـ QR محتاج ربط الشيت (الإعدادات ← الربط).'}</div>`;
  if (books.length) {
    h += `<div class="sec-title"><h2>📩 طلبات حجز من الزباين <span class="badge">${books.length}</span></h2></div><div class="card list">${books.map(r => resRow(r, true)).join('')}</div>`;
  }
  h += `<div class="sec-title"><h2>📅 الحجوزات الجاية</h2></div>`;
  h += up.length ? `<div class="card list">${up.map(r => resRow(r)).join('')}</div>` : '<div class="card empty">مفيش حجوزات</div>';
  const done = Object.values(S.ord).filter(o => o.st !== 'new').sort((a, b) => b.t - a.t).slice(0, 15);
  if (done.length) h += `<div class="sec-title"><h2 class="muted">آخر الطلبات</h2></div><div class="card list">${done.map(o => `<div class="li small"><span class="grow">${esc(o.devName || devName(o.dev))} · ${o.items.map(i => esc(i.name) + '×' + i.qty).join('، ')}</span><span class="${o.st === 'ok' ? 'green' : 'red'}">${o.st === 'ok' ? 'اتضاف' : 'اترفض'}</span><span class="dim">${hm(o.t)}</span></div>`).join('')}</div>`;
  return h;
}
function resRow(r, isNew) {
  const late = r.at < Date.now() - 15 * 60000;
  return `<div class="li"><div class="grow"><b>${esc(r.name)}</b> <span class="small muted ltr">${esc(r.phone || '')}</span>
      <div class="small ${late ? 'red' : 'muted'}">${WD[new Date(r.at).getDay()]} ${dm(r.at)} · ${hm(r.at)} · ${minsText(r.mins || 60)} · ${r.dev ? esc(devName(r.dev)) : esc(DEV_TYPES[r.type]?.n || 'أي جهاز')}${r.people > 1 ? ' · ' + r.people + ' أفراد' : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div>
    ${isNew ? `<button class="btn ok sm" data-a="resSt" data-id="${r.id}" data-st="ok">تأكيد</button><button class="btn bad sm" data-a="resSt" data-id="${r.id}" data-st="cancel">رفض</button>`
      : `<button class="btn pri sm" data-a="resGo" data-id="${r.id}">▶ وصل</button><button class="btn sm" data-a="resSt" data-id="${r.id}" data-st="noshow">ما جاش</button><button class="btn sm ghost" data-a="resSt" data-id="${r.id}" data-st="cancel">إلغاء</button>`}
    ${r.phone ? `<a class="btn sm ghost" target="_blank" href="${waLink(r.phone, `أهلاً ${r.name}، بخصوص حجزك في ${S.settings.name} يوم ${dm(r.at)} الساعة ${hm(r.at)}`)}">💬</a>` : ''}</div>`;
}
function resModal() {
  const d = new Date(Date.now() + 3600000);
  openModal('📅 حجز جديد', `<div class="two"><label class="field"><span>الاسم</span><input id="r-name" autofocus></label><label class="field"><span>الموبايل</span><input id="r-phone" class="ltr" inputmode="tel"></label></div>
    <div class="two"><label class="field"><span>اليوم</span><input id="r-day" type="date" value="${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}"></label><label class="field"><span>الساعة</span><input id="r-time" type="time" value="${pad2(d.getHours())}:00"></label></div>
    <div class="two"><label class="field"><span>الجهاز</span><select id="r-dev"><option value="">أي جهاز</option>${devList().map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
    <label class="field"><span>المدة (دقايق)</span><input id="r-mins" class="ltr" inputmode="numeric" value="60"></label></div>
    <label class="field"><span>ملاحظة</span><input id="r-note" placeholder="مثلاً: دفع عربون 50"></label>`,
  `<button class="btn pri" data-m="ok">حفظ الحجز</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const name = val('#r-name'), day = val('#r-day'), time = val('#r-time');
      if (!name || !day || !time) return toast('اكتب الاسم واليوم والساعة', 'bad');
      const [y, m, dd] = day.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
      const at = new Date(y, m - 1, dd, hh, mm).getTime(), mins = num(val('#r-mins')) || 60, dev = val('#r-dev');
      const clash = dev && Object.values(S.res).find(r => r.st === 'ok' && r.dev === dev && r.at < at + mins * 60000 && at < r.at + (r.mins || 60) * 60000);
      commit('res.add', { id: uid('r'), name, phone: val('#r-phone'), at, mins, dev, type: dev ? S.devices[dev]?.type : '', note: val('#r-note'), src: 'desk', st: 'ok' });
      closeModal(); toast(clash ? '⚠️ اتسجل، بس فيه حجز تاني على نفس الجهاز في نفس الوقت' : 'الحجز اتسجل ✅', clash ? 'bad' : 'ok');
    }
  });
}

/* =====================================================================
 * الدرج والوردية
 * ===================================================================== */
const FLOW_N = { sale: 'مبيعات كاش', debt: 'تحصيل آجل', in: 'دخل للدرج', out: 'سحب من الدرج', exp: 'مصاريف', adv: 'سلف', sal: 'مرتبات', void: 'فواتير اتلغت', undo: 'تراجع عن حركات' };
function vDrawer() {
  const sh = curShift();
  const blind = !isOwner() && S.settings.blind !== false;
  let h = '';
  if (!sh) {
    h += `<div class="card" style="max-width:520px"><h3>🔒 الوردية مقفولة</h3><p class="muted small">افتح وردية جديدة بالفلوس اللي في الدرج دلوقتي. (لو نسيت، هتتفتح لوحدها مع أول دفع كاش.)</p>
      <div class="row"><input id="sh-float" class="ltr" inputmode="decimal" placeholder="الفلوس اللي في الدرج"><button class="btn pri" data-a="shOpen">افتح الوردية</button></div></div>`;
  } else {
    const flows = shiftFlows(S, sh);
    const byKind = {}; flows.forEach(f => byKind[f.kind] = r2((byKind[f.kind] || 0) + f.amt));
    h += `<div class="kpis">${blind ? `<div class="kpi"><span>الوردية</span><b>مفتوحة من ${hm(sh.open)}</b></div><div class="kpi"><span>الرصيد</span><b class="small muted">بيظهر لصاحب المكان بس</b></div>`
      : `<div class="kpi gold"><span>المفروض في الدرج دلوقتي</span><b class="num">${money(drawerOf(S, sh))}</b></div><div class="kpi"><span>بداية الوردية</span><b class="num">${money(sh.float)}</b></div>
         ${Object.entries(byKind).map(([k, v]) => `<div class="kpi"><span>${FLOW_N[k] || k}</span><b class="num ${v < 0 ? 'red' : ''}">${money(v)}</b></div>`).join('')}`}</div>
      <p class="small muted">الوردية فتحها ${esc(staffName(sh.by))} ${when(sh.open)}</p>
      <div class="toolbar"><button class="btn" data-a="cashNew" data-type="exp">＋ مصروف</button><button class="btn" data-a="cashNew" data-type="in">＋ دخل للدرج</button><button class="btn" data-a="cashNew" data-type="out">− سحب من الدرج</button><button class="btn pri" data-a="shClose">🔒 قفل الوردية وعدّ الدرج</button></div>`;
    const moves = [...alive(S.cash), ...alive(S.adv).filter(a => a.drawer), ...alive(S.sal).filter(a => a.drawer)].filter(x => x.t >= sh.open).sort((a, b) => b.t - a.t);
    h += `<div class="sec-title"><h2>حركات الوردية</h2></div>` + (moves.length ? `<div class="card list">${moves.map(x => moveRow(x)).join('')}</div>` : '<div class="card empty">مفيش مصاريف أو حركات لسه</div>');
    const nonCash = Object.values(S.sess).filter(s => s.st === 'paid' && s.paidAt >= sh.open).flatMap(s => s.pays.map((p, i) => ({ s, p, i }))).filter(x => !['cash'].includes(x.p.m));
    if (nonCash.length && !blind) h += `<div class="sec-title"><h2>مدفوعات مش كاش في الوردية</h2></div><div class="card list">${nonCash.map(x => payRow(x)).join('')}</div>`;
  }
  if (isOwner()) {
    const pend = pendingTransfers();
    if (pend.length) h += `<div class="sec-title"><h2>🏦 تحويلات مستنية تأكيدك <span class="badge">${pend.length}</span></h2></div><div class="alert info small" style="margin-bottom:8px">افتح تطبيق البنك أو المحفظة، ولو الفلوس وصلت دوس "وصلت".</div><div class="card list">${pend.map(x => payRow(x)).join('')}</div>`;
    const past = Object.values(S.shifts).filter(x => x.close).sort((a, b) => b.close - a.close).slice(0, 30);
    if (past.length) h += `<div class="sec-title"><h2>الورديات اللي فاتت</h2></div><div class="card tbl-wrap"><table><thead><tr><th>من</th><th>لحد</th><th>قفلها</th><th>المفروض</th><th>اتعدّ</th><th>الفرق</th><th></th></tr></thead><tbody>
      ${past.map(x => `<tr><td>${when(x.open)}</td><td>${when(x.close)}</td><td>${esc(staffName(x.closeBy))}</td><td class="num">${fmt(x.expected)}</td><td class="num">${fmt(x.counted)}</td>
        <td class="num ${x.diff < 0 ? 'red' : x.diff > 0 ? 'amber' : 'green'}"><b>${x.diff === 0 ? '✓ مظبوط' : (x.diff < 0 ? 'عجز ' : 'زيادة ') + fmt(Math.abs(x.diff))}</b></td><td class="small muted">${esc(x.note || '')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  return h;
}
function moveRow(x) {
  const kind = x.type ? { exp: 'مصروف', in: 'دخل', out: 'سحب' }[x.type] : x.month ? 'مرتب' : 'سلفة';
  const sign = x.type === 'in' ? '+' : '−';
  return `<div class="li"><div class="grow"><b>${kind}${x.cat ? ' · ' + esc(x.cat) : ''}${x.staff ? ' · ' + esc(staffName(x.staff)) : ''}</b><div class="small muted">${hm(x.t)} · ${esc(staffName(x.by))}${x.note ? ' · ' + esc(x.note) : ''}</div></div>
    <b class="num ${sign === '+' ? 'green' : 'red'}">${sign}${fmt(x.amt)}</b>${isOwner() ? `<button class="btn sm ghost" data-a="del" data-id="${x.id}">🗑</button>` : ''}</div>`;
}
function payRow({ s, p, i }) {
  return `<div class="li"><div class="grow"><b>${PAY[p.m]?.i} ${PAY[p.m]?.n} · <span class="num">${money(p.a)}</span></b><div class="small muted">${when(s.paidAt)} · ${esc(devName(s.dev))} · ${esc(staffName(s.paidBy))}${p.ref ? ' · مرجع ' + esc(p.ref) : ''}${s.cust?.name ? ' · ' + esc(s.cust.name) : ''}</div></div>
    ${p.m === 'debt' ? '<span class="chip">آجل</span>' : p.ok ? '<span class="green small">✓ وصلت</span>' : isOwner() ? `<button class="btn ok sm" data-a="payOk" data-id="${s.id}" data-i="${i}">وصلت ✓</button>` : '<span class="amber small">مستني تأكيد</span>'}</div>`;
}
function cashModal(type) {
  const t = { exp: 'مصروف', in: 'دخل للدرج', out: 'سحب من الدرج' }[type];
  openModal('＋ ' + t, `<label class="field"><span>المبلغ</span><input id="cm-amt" class="ltr" inputmode="decimal" autofocus></label>
    ${type === 'exp' ? `<label class="field"><span>النوع</span><div class="pick">${EXP_CATS.map((c, i) => `<button data-m="cat" data-v="${c}" class="${i === 0 ? 'on' : ''}">${c}</button>`).join('')}</div></label>` : ''}
    <label class="field"><span>ملاحظة</span><input id="cm-note" placeholder="${type === 'out' ? 'مثلاً: صاحب المكان خد' : ''}"></label>
    ${type === 'out' && !isOwner() ? '<div class="alert warn small">السحب محتاج موافقة صاحب المكان</div>' : ''}`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    cat: b => { $$('[data-m=cat]').forEach(x => x.classList.toggle('on', x === b)); },
    ok: async () => {
      const amt = num(val('#cm-amt')); if (amt <= 0) return toast('اكتب المبلغ', 'bad');
      const cat = $('[data-m=cat].on')?.dataset.v || '';
      let okBy = '';
      if (type === 'out' && !isOwner()) { okBy = await ownerOk('سحب ' + money(amt) + ' من الدرج'); if (!okBy) return; }
      const ops = [];
      if (!curShift()) ops.push(['sh.open', { id: uid('h'), float: 0 }]);
      ops.push(['cash', { id: uid('c'), type, amt, cat, note: val('#cm-note'), okBy }]);
      commitMany(ops); closeModal(); toast('اتسجل ✅', 'ok');
    }
  });
}
function shCloseModal() {
  const sh = curShift(); if (!sh) return;
  openModal('🔒 قفل الوردية', `<p class="muted small">عِدّ الفلوس اللي في الدرج بالظبط واكتبها. ${!isOwner() && S.settings.blind !== false ? 'السيستم هيقارنها باللي المفروض يكون، والنتيجة بتروح لصاحب المكان.' : ''}</p>
    <label class="field"><span>الفلوس اللي في الدرج</span><input id="sc-c" class="ltr big" inputmode="decimal" autofocus></label>
    <label class="field"><span>ملاحظة (اختياري)</span><input id="sc-n"></label>`,
  `<button class="btn pri" data-m="ok">اقفل الوردية</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const v = val('#sc-c'); if (v === '') return toast('اكتب المبلغ', 'bad');
      commit('sh.close', { id: sh.id, counted: num(v), note: val('#sc-n') });
      const x = S.shifts[sh.id];
      if (isOwner() || S.settings.blind === false) {
        openModal('الوردية اتقفلت', `<div style="text-align:center"><p>المفروض <b class="num">${money(x.expected)}</b> · اتعدّ <b class="num">${money(x.counted)}</b></p>
          <div class="big num ${x.diff < 0 ? 'red' : x.diff > 0 ? 'amber' : 'green'}">${x.diff === 0 ? '✓ الدرج مظبوط' : (x.diff < 0 ? 'عجز ' : 'زيادة ') + money(Math.abs(x.diff))}</div></div>`, '<button class="btn pri" data-m="close">تمام</button>');
      } else { closeModal(); toast('الوردية اتقفلت ✅', 'ok'); }
    }
  });
}

/* =====================================================================
 * الفريق: الحضور والغياب والسلف والمرتبات
 * ===================================================================== */
let TEAM_M = null;
function attToday(id) {
  const today = bday(Date.now());
  const rec = S.att.filter(a => a.staff === id && bday(a.in) === today);
  const open = S.att.find(a => a.staff === id && a.out == null);
  return { rec, open, abs: S.abs[id + '|' + today] };
}
function attLabel(id) {
  const { rec, open, abs } = attToday(id);
  if (open) return `<span class="green">● حاضر من ${hm(open.in)}</span>`;
  if (rec.length) return `<span class="muted">انصرف ${hm(rec[rec.length - 1].out)}</span>`;
  if (abs) return '<span class="red">غايب</span>';
  return '<span class="dim">لسه ما جاش</span>';
}
function vTeam() {
  const month = TEAM_M || bmonth(Date.now());
  const list = staffList();
  let h = `<div class="sec-title" style="margin-top:0"><h2>الحضور النهارده</h2><span class="small muted">الحضور والانصراف بالـ PIN بتاع كل واحد</span></div>
    <div class="card list">${list.map(x => { const a = attToday(x.id); return `<div class="li"><div class="grow"><b>${esc(x.name)}</b> <span class="small muted">${ROLES[x.role]}</span><div class="small">${attLabel(x.id)}</div></div>
      ${a.open ? `<button class="btn sm" data-a="attOut" data-id="${x.id}">انصراف</button>` : `<button class="btn ok sm" data-a="attIn" data-id="${x.id}">حضور</button>`}
      ${isOwner() && !a.open ? `<button class="btn sm ghost" data-a="abs" data-id="${x.id}">${a.abs ? 'شيل الغياب' : 'غايب'}</button>` : ''}</div>`; }).join('')}</div>`;
  if (!isOwner()) return h + `<div class="toolbar" style="margin-top:14px"><button class="btn" data-a="advNew">＋ سلفة (بموافقة صاحب المكان)</button></div>`;
  h += `<div class="sec-title"><h2>المرتبات</h2><div class="row"><button class="btn sm" data-a="teamM" data-n="-1">‹</button><b>${monthName(month)}</b><button class="btn sm" data-a="teamM" data-n="1">›</button></div></div>
    <div class="toolbar"><button class="btn" data-a="advNew">＋ سلفة</button><button class="btn" data-a="bonNew">＋ مكافأة / خصم</button><button class="btn" data-a="go" data-v="settings" data-tab="team">＋ موظف جديد</button></div>
    <div class="card tbl-wrap"><table><thead><tr><th>الاسم</th><th>المرتب</th><th>حضور</th><th>غياب</th><th>المستحق</th><th>مكافآت/خصم</th><th>سلف</th><th>اتصرف</th><th>المتبقي</th><th></th></tr></thead><tbody>
    ${list.filter(x => x.pay?.type && x.pay.type !== 'none').map(x => { const s = salaryOf(x.id, month); return `<tr><td><b>${esc(x.name)}</b></td><td class="small">${s.pay.type === 'month' ? fmt(s.pay.amt) + ' شهري' : fmt(s.pay.amt) + ' يومي'}</td>
      <td class="num">${s.present} يوم <span class="small muted">(${fmt(s.hours)} س)</span></td><td class="num ${s.absent ? 'red' : ''}">${s.absent}</td><td class="num">${fmt(s.base)}</td><td class="num">${fmt(s.bonus)}</td><td class="num red">${fmt(s.adv)}</td><td class="num">${fmt(s.paid)}</td>
      <td class="num"><b class="${s.remain < 0 ? 'red' : 'gold'}">${fmt(s.remain)}</b></td><td>${s.remain > 0 ? `<button class="btn sm pri" data-a="salPay" data-id="${x.id}" data-m="${month}">اصرف</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">حدد مرتب لكل موظف من الإعدادات ← الفريق</td></tr>'}
    </tbody></table></div>`;
  const items = [...alive(S.adv).map(x => ({ ...x, kind: 'سلفة' })), ...alive(S.bon).map(x => ({ ...x, kind: num(x.amt) < 0 ? 'خصم' : 'مكافأة' })), ...alive(S.sal).map(x => ({ ...x, kind: 'مرتب' }))]
    .filter(x => bmonth(x.t) === month || x.month === month).sort((a, b) => b.t - a.t);
  if (items.length) h += `<div class="sec-title"><h2>حركات ${monthName(month)}</h2></div><div class="card list">${items.map(x => `<div class="li"><div class="grow"><b>${x.kind} · ${esc(staffName(x.staff))}</b><div class="small muted">${when(x.t)} · سجّلها ${esc(staffName(x.by))}${x.drawer ? ' · من الدرج' : ''}${x.note ? ' · ' + esc(x.note) : ''}</div></div><b class="num">${fmt(x.amt)}</b><button class="btn sm ghost" data-a="del" data-id="${x.id}">🗑</button></div>`).join('')}</div>`;
  return h;
}
async function attendance(id, out) {
  let who = ME;
  if (id !== ME && !isOwner()) {
    who = await pinPrompt((out ? 'انصراف ' : 'حضور ') + S.staff[id].name, 'اكتب الـ PIN بتاعه');
    if (!who) return;
    if (who !== id) return toast('ده مش الـ PIN بتاعه', 'bad');
  }
  commit(out ? 'att.out' : 'att.in', { staff: id });
  toast((out ? 'انصراف ' : 'حضور ') + esc(S.staff[id].name) + ' ' + hm(Date.now()) + ' ✅', 'ok');
}
function staffPick(sel) { return `<select id="${sel}">${staffList().map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>`; }
function advModal() {
  openModal('＋ سلفة', `<label class="field"><span>لمين</span>${staffPick('a-st')}</label><label class="field"><span>المبلغ</span><input id="a-amt" class="ltr" inputmode="decimal"></label>
    <label class="row small" style="margin-bottom:10px"><input type="checkbox" id="a-dr" checked> اتاخدت من الدرج</label><label class="field"><span>ملاحظة</span><input id="a-note"></label>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: async () => {
      const amt = num(val('#a-amt')); if (amt <= 0) return toast('اكتب المبلغ', 'bad');
      const staff = val('#a-st'), drawer = $('#a-dr').checked, note = val('#a-note');
      let okBy = ''; if (!isOwner()) { okBy = await ownerOk('سلفة ' + money(amt) + ' لـ ' + S.staff[staff].name); if (!okBy) return; }
      const ops = []; if (drawer && !curShift()) ops.push(['sh.open', { id: uid('h'), float: 0 }]);
      ops.push(['adv', { id: uid('a'), staff, amt, drawer, note, okBy }]); commitMany(ops); closeModal(); toast('السلفة اتسجلت', 'ok');
    }
  });
}
function bonModal() {
  let sign = 1;
  openModal('＋ مكافأة / خصم', `<label class="field"><span>لمين</span>${staffPick('b-st')}</label>
    <div class="seg" style="margin-bottom:12px"><button class="on" data-m="sg" data-v="1">مكافأة</button><button data-m="sg" data-v="-1">خصم</button></div>
    <label class="field"><span>المبلغ</span><input id="b-amt" class="ltr" inputmode="decimal"></label><label class="field"><span>السبب</span><input id="b-note"></label>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    sg: b => { sign = Number(b.dataset.v); $$('[data-m=sg]').forEach(x => x.classList.toggle('on', x === b)); },
    ok: () => { const amt = num(val('#b-amt')); if (amt <= 0) return toast('اكتب المبلغ', 'bad'); commit('bon', { id: uid('b'), staff: val('#b-st'), amt: amt * sign, note: val('#b-note') }); closeModal(); }
  });
}
function salModal(staff, month) {
  const s = salaryOf(staff, month);
  openModal('اصرف مرتب ' + esc(S.staff[staff].name), `<p class="muted small">${monthName(month)} · المستحق ${money(s.due)} − سلف ${money(s.adv)} − اتصرف ${money(s.paid)}</p>
    <label class="field"><span>المبلغ</span><input id="s-amt" class="ltr big" inputmode="decimal" value="${s.remain}"></label>
    <label class="row small"><input type="checkbox" id="s-dr" checked> من الدرج</label>`,
  `<button class="btn pri" data-m="ok">اصرف</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const amt = num(val('#s-amt')); if (amt <= 0) return; const drawer = $('#s-dr').checked;
      const ops = []; if (drawer && !curShift()) ops.push(['sh.open', { id: uid('h'), float: 0 }]);
      ops.push(['sal', { id: uid('m'), staff, month, amt, drawer }]); commitMany(ops); closeModal(); toast('اتصرف ✅', 'ok');
    }
  });
}

function vMe() {
  const me = S.staff[ME]; const a = attToday(ME); const month = bmonth(Date.now()); const s = salaryOf(ME, month);
  let h = `<div class="card" style="text-align:center;max-width:480px;margin:0 auto 14px"><h2 style="margin:0">أهلاً ${esc(me.name)} 👋</h2><p>${attLabel(ME)}</p>
    ${a.open ? '<button class="btn block" data-a="attOut" data-id="' + ME + '">تسجيل انصراف</button>' : '<button class="btn ok block" data-a="attIn" data-id="' + ME + '">تسجيل حضور</button>'}</div>`;
  if (s && s.pay.type !== 'none') h += `<div class="kpis" style="max-width:480px;margin:0 auto 14px"><div class="kpi"><span>أيام الحضور (${monthName(month)})</span><b class="num">${s.present}</b></div><div class="kpi"><span>الساعات</span><b class="num">${fmt(s.hours)}</b></div>
    <div class="kpi"><span>السلف</span><b class="num red">${money(s.adv)}</b></div><div class="kpi gold"><span>المتبقي من المرتب</span><b class="num">${money(s.remain)}</b></div></div>`;
  const recent = S.att.filter(x => x.staff === ME).slice(-10).reverse();
  h += `<div class="card list" style="max-width:480px;margin:0 auto">${recent.map(x => `<div class="li small"><span class="grow">${WD[new Date(x.in).getDay()]} ${dm(x.in)}</span><span>${hm(x.in)} ← ${x.out ? hm(x.out) : '…'}</span></div>`).join('') || '<div class="empty">مفيش حضور لسه</div>'}</div>`;
  return h;
}

/* =====================================================================
 * التقارير
 * ===================================================================== */
let REP = { p: 'today', from: '', to: '' };
function repRange() {
  const today = bday(Date.now());
  let a = today, b = today;
  if (REP.p === 'yest') a = b = dayAdd(today, -1);
  if (REP.p === 'week') a = dayAdd(today, -6);
  if (REP.p === 'month') a = today.slice(0, 8) + '01';
  if (REP.p === 'last') { const m = monthAdd(today.slice(0, 7), -1); a = m + '-01'; b = m + '-' + pad2(monthDays(m)); }
  if (REP.p === 'custom' && REP.from && REP.to) { a = REP.from; b = REP.to; }
  return { a, b, from: dayStartMs(a), to: dayStartMs(dayAdd(b, 1)) };
}
function repData() {
  const { a, b, from, to } = repRange();
  const paid = paidBetween(from, to);
  const inR = x => x.t >= from && x.t < to;
  const exp = alive(S.cash).filter(x => x.type === 'exp' && inR(x));
  const staffPaid = [...alive(S.sal), ...alive(S.adv)].filter(inR);
  const cogs = sum(paid, s => sum(s.items, it => num(S.products[it.pid]?.cost) * num(it.qty)));
  const rev = sum(paid, s => s.total);
  const byMethod = {}; paid.forEach(s => s.pays.forEach(p => byMethod[p.m] = r2((byMethod[p.m] || 0) + p.a)));
  const byDev = {}; paid.forEach(s => { const k = s.dev || ''; const o = byDev[k] || (byDev[k] = { n: 0, mins: 0, time: 0, total: 0 }); o.n++; o.mins += s.mins; o.time += s.timeCost; o.total += s.total; });
  const byProd = {}; paid.forEach(s => s.items.forEach(it => { const o = byProd[it.name] || (byProd[it.name] = { q: 0, total: 0 }); o.q += it.qty; o.total += it.price * it.qty; }));
  const byDay = {}; for (let d = a; d <= b; d = dayAdd(d, 1)) byDay[d] = 0; paid.forEach(s => { const d = bday(s.paidAt); byDay[d] = (byDay[d] || 0) + s.total; });
  const byCat = {}; exp.forEach(x => byCat[x.cat || 'تاني'] = (byCat[x.cat || 'تاني'] || 0) + num(x.amt));
  const byHour = Array(24).fill(0); paid.forEach(s => { if (s.dev) byHour[new Date(s.open).getHours()]++; });
  const voids = Object.values(S.sess).filter(s => s.st === 'void' && s.voidAt >= from && s.voidAt < to);
  const cancels = Object.values(S.sess).filter(s => s.st === 'cancel' && s.endAt >= from && s.endAt < to);
  const expT = sum(exp, x => x.amt), staffT = sum(staffPaid, x => x.amt);
  return { a, b, paid, rev, time: sum(paid, s => s.timeCost), items: sum(paid, s => s.itemsCost), cards: sum(paid, s => s.cardsCost), disc: sum(paid, s => s.disc),
    mins: sum(paid, s => s.mins), exp, expT, staffT, cogs, net: r2(rev - expT - staffT - cogs), byMethod, byDev, byProd, byDay, byCat, byHour, voids, cancels };
}
function vReports() {
  const R = repData();
  const maxDay = Math.max(1, ...Object.values(R.byDay)), maxH = Math.max(1, ...R.byHour);
  let h = `<div class="toolbar"><div class="seg">${[['today', 'النهارده'], ['yest', 'امبارح'], ['week', '7 أيام'], ['month', 'الشهر ده'], ['last', 'الشهر اللي فات'], ['custom', 'من… لحد…']].map(([k, t]) => `<button class="${REP.p === k ? 'on' : ''}" data-a="rep" data-p="${k}">${t}</button>`).join('')}</div>
    ${REP.p === 'custom' ? `<input type="date" id="rp-a" value="${R.a}" style="width:auto"><input type="date" id="rp-b" value="${R.b}" style="width:auto"><button class="btn sm" data-a="repGo">عرض</button>` : ''}
    <button class="btn sm" data-a="repCsv">⬇ Excel</button></div>
    <div class="kpis"><div class="kpi gold"><span>الدخل</span><b class="num">${money(R.rev)}</b></div><div class="kpi"><span>وقت اللعب</span><b class="num">${money(R.time)}</b></div>
      <div class="kpi"><span>البوفيه</span><b class="num">${money(R.items)}</b></div><div class="kpi"><span>كروت النت</span><b class="num">${money(R.cards)}</b></div>
      <div class="kpi"><span>الخصومات</span><b class="num amber">${money(R.disc)}</b></div><div class="kpi"><span>المصاريف</span><b class="num red">${money(R.expT)}</b></div>
      <div class="kpi"><span>مرتبات وسلف</span><b class="num red">${money(R.staffT)}</b></div><div class="kpi"><span>تكلفة البضاعة</span><b class="num red">${money(R.cogs)}</b></div>
      <div class="kpi ${R.net >= 0 ? 'gold' : ''}"><span>صافي الربح</span><b class="num ${R.net < 0 ? 'red' : ''}">${money(R.net)}</b></div>
      <div class="kpi"><span>الجلسات</span><b class="num">${R.paid.filter(s => s.dev).length} <span class="small muted">· ${fmt(R.mins / 60)} ساعة</span></b></div></div>`;
  if (Object.keys(R.byDay).length > 1) h += `<div class="card"><h3>الدخل يوم بيوم</h3><div class="bars">${Object.entries(R.byDay).map(([d, v]) => `<div style="height:${v / maxDay * 100}%" data-tip="${d.slice(5)}: ${fmt(v)}"></div>`).join('')}</div></div>`;
  h += `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:12px">
    <div class="card"><h3>طرق الدفع</h3>${Object.entries(R.byMethod).map(([k, v]) => `<div class="line"><span>${PAY[k]?.i} ${PAY[k]?.n}</span><b class="num">${money(v)}</b></div>`).join('') || '<div class="empty">—</div>'}</div>
    <div class="card"><h3>المصاريف</h3>${Object.entries(R.byCat).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div class="line"><span>${esc(k)}</span><b class="num">${money(v)}</b></div>`).join('') || '<div class="empty">—</div>'}</div>
    <div class="card"><h3>ساعات الزحمة <span class="small muted">(بداية الجلسات)</span></h3><div class="bars" style="height:90px">${R.byHour.map((v, i) => `<div style="height:${v / maxH * 100}%" data-tip="${i}:00 — ${v}"></div>`).join('')}</div><div class="row between small dim"><span>12ص</span><span>6ص</span><span>12م</span><span>6م</span><span>11م</span></div></div>
  </div>
  <div class="card tbl-wrap" style="margin-top:12px"><h3>الأجهزة</h3><table><thead><tr><th>الجهاز</th><th>جلسات</th><th>ساعات</th><th>وقت</th><th>الإجمالي</th></tr></thead><tbody>
    ${Object.entries(R.byDev).sort((x, y) => y[1].total - x[1].total).map(([k, o]) => `<tr><td>${esc(devName(k))}</td><td class="num">${o.n}</td><td class="num">${fmt(o.mins / 60)}</td><td class="num">${fmt(o.time)}</td><td class="num"><b>${fmt(o.total)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="empty">—</td></tr>'}</tbody></table></div>
  <div class="card tbl-wrap" style="margin-top:12px"><h3>البوفيه</h3><table><thead><tr><th>الصنف</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>
    ${Object.entries(R.byProd).sort((x, y) => y[1].total - x[1].total).map(([k, o]) => `<tr><td>${esc(k)}</td><td class="num">${o.q}</td><td class="num">${fmt(o.total)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">—</td></tr>'}</tbody></table></div>`;
  if (R.voids.length || R.cancels.length) h += `<div class="card" style="margin-top:12px;border-color:#6a2329"><h3 class="red">⚠️ فواتير اتلغت وجلسات اتلغت</h3>${[...R.voids.map(s => `<div class="li small"><span class="grow">فاتورة ${money(s.total)} · ${esc(devName(s.dev))} · لغاها ${esc(staffName(s.voidBy))} · ${esc(s.why)}</span><span>${when(s.voidAt)}</span></div>`), ...R.cancels.map(s => `<div class="li small"><span class="grow">جلسة ${esc(devName(s.dev))} (${clock(sessMs(s, s.endAt))}) · لغاها ${esc(staffName(s.cancelBy))} · ${esc(s.why)}</span><span>${when(s.endAt)}</span></div>`)].join('')}</div>`;
  const inv = [...R.paid].sort((x, y) => y.paidAt - x.paidAt).slice(0, 300);
  h += `<div class="card tbl-wrap" style="margin-top:12px"><h3>الفواتير (${R.paid.length})</h3><table><thead><tr><th>#</th><th>الوقت</th><th>الجهاز</th><th>المدة</th><th>الإجمالي</th><th>الدفع</th><th>الكاشير</th><th></th></tr></thead><tbody>
    ${inv.map(s => `<tr><td class="small dim">${s.id.slice(-5).toUpperCase()}</td><td>${when(s.paidAt)}</td><td>${esc(devName(s.dev))}</td><td class="num">${s.mins ? clock(s.mins * 60000) : '—'}</td><td class="num"><b>${fmt(s.total)}</b>${s.disc ? ` <span class="small amber">(خصم ${fmt(s.disc)})</span>` : ''}</td><td class="small">${s.pays.map(p => PAY[p.m]?.n).join(' + ')}</td><td class="small">${esc(staffName(s.paidBy))}</td>
      <td><button class="btn sm ghost" data-a="inv" data-id="${s.id}">عرض</button></td></tr>`).join('') || '<tr><td colspan="8" class="empty">مفيش فواتير</td></tr>'}</tbody></table></div>`;
  return h;
}
function invModal(id) {
  const s = S.sess[id];
  openModal('فاتورة #' + id.slice(-5).toUpperCase(), `<div class="card" style="background:#fff;color:#111">${receiptHtml(s).replace(/class="code"/g, 'class="code" style="background:#fff;color:#000"')}</div>
    ${s.st === 'void' ? `<div class="alert bad" style="margin-top:10px">اتلغت ${when(s.voidAt)} · ${esc(staffName(s.voidBy))} · ${esc(s.why)}</div>` : ''}`,
  `<button class="btn" data-m="print">🖨 طباعة</button>${s.st === 'paid' ? '<button class="btn bad" data-m="void">إلغاء الفاتورة</button>' : ''}<button class="btn" data-m="close">قفل</button>`, {
    print: () => printReceipt(s),
    void: async () => {
      const okBy = await ownerOk('إلغاء فاتورة ' + money(s.total)); if (!okBy) return;
      const why = await askText('إلغاء الفاتورة', 'السبب (بيتسجل في سجل الأمان)', ''); if (!why) return;
      commit('void', { id, why, okBy }); toast('الفاتورة اتلغت' + (s.pays.some(p => p.m === 'cash') ? ' — الكاش اتخصم من الدرج' : ''));
    }
  });
}

/* =====================================================================
 * الزباين والآجل
 * ===================================================================== */
let CQ = '';
function vCustomers() {
  const all = Object.values(customers());
  const debt = all.filter(c => c.debt > 0).sort((a, b) => b.debt - a.debt);
  return `<div class="kpis"><div class="kpi"><span>الزباين</span><b class="num">${all.length}</b></div><div class="kpi gold"><span>إجمالي الآجل برّه</span><b class="num">${money(sum(debt, c => c.debt))}</b></div><div class="kpi"><span>عليهم آجل</span><b class="num">${debt.length}</b></div></div>
    <input id="cq" placeholder="🔎 دوّر باسم أو رقم" value="${esc(CQ)}" style="margin-bottom:12px"><div id="clist">${custListHtml(all)}</div>`;
}
function custListHtml(all) {
  const q = CQ.trim().toLowerCase();
  const list = all.filter(c => !q || c.name.toLowerCase().includes(q) || phoneKey(c.phone).includes(phoneKey(q) || '¤')).sort((a, b) => b.debt - a.debt || b.last - a.last).slice(0, 200);
  return list.length ? `<div class="card list">${list.map(c => `<button class="li" data-a="cust" data-k="${esc(c.key)}" style="text-align:start;width:100%"><div class="grow"><b>${esc(c.name || c.phone)}</b> <span class="small muted ltr">${esc(c.phone)}</span>
      <div class="small muted">${c.visits} زيارة · ${money(c.spent)} · آخر مرة ${dm(c.last)}</div></div>${c.debt > 0 ? `<b class="red num">آجل ${fmt(c.debt)}</b>` : ''}</button>`).join('')}</div>`
    : '<div class="card empty">مفيش زباين لسه. اكتب اسم الزبون في الحساب وهيتسجل هنا.</div>';
}
function custDetail(key) {
  const c = customers()[key]; if (!c) return;
  openModal('🙋 ' + esc(c.name || c.phone), `<div class="kpis"><div class="kpi"><span>زيارات</span><b class="num">${c.visits}</b></div><div class="kpi"><span>صرف</span><b class="num">${money(c.spent)}</b></div><div class="kpi ${c.debt > 0 ? 'gold' : ''}"><span>عليه آجل</span><b class="num ${c.debt > 0 ? 'red' : ''}">${money(c.debt)}</b></div></div>
    ${c.debt > 0 ? `<div class="card" style="margin-bottom:12px"><h3>تحصيل آجل</h3><div class="row"><input id="dp-amt" class="ltr" inputmode="decimal" value="${c.debt}"><select id="dp-m" style="width:auto">${['cash', 'instapay', 'vodafone', 'card'].map(k => `<option value="${k}">${PAY[k].n}</option>`).join('')}</select><button class="btn ok" data-m="collect">حصّل</button></div></div>` : ''}
    <div class="list">${[...c.sess.map(s => ({ t: s.paidAt, h: `${esc(devName(s.dev))} · ${money(s.total)}${s.pays.some(p => p.m === 'debt') ? ' <span class="red">(آجل ' + fmt(sum(s.pays.filter(p => p.m === 'debt'), p => p.a)) + ')</span>' : ''}` })),
      ...c.pays.map(p => ({ t: p.t, h: `<span class="green">دفع آجل ${money(p.amt)} (${PAY[p.m]?.n})</span>` }))].sort((a, b) => b.t - a.t).map(x => `<div class="li small"><span class="grow">${x.h}</span><span class="dim">${when(x.t)}</span></div>`).join('')}</div>`,
  `${c.phone ? `<a class="btn" target="_blank" href="${waLink(c.phone, c.debt > 0 ? `أهلاً ${c.name}، حسابك عندنا في ${S.settings.name}: ${money(c.debt)}` : `أهلاً ${c.name} 👋`)}">💬 واتساب</a>` : ''}<button class="btn" data-m="close">قفل</button>`, {
    collect: () => {
      const amt = num(val('#dp-amt')), m = val('#dp-m'); if (amt <= 0) return;
      const ops = []; if (m === 'cash' && !curShift()) ops.push(['sh.open', { id: uid('h'), float: 0 }]);
      ops.push(['debt.pay', { id: uid('d'), cust: key, name: c.name, amt, m }]); commitMany(ops); toast('اتحصّل ✅', 'ok'); custDetail(key);
    }
  }, { wide: true });
}

/* =====================================================================
 * المخزن وكروت النت
 * ===================================================================== */
function vStock() {
  const prods = prodList(true), types = Object.values(S.ctypes);
  const low = prods.filter(p => p.on !== false && p.track !== false && (p.stock || 0) <= (p.min || 0));
  let h = '';
  if (low.length) h += `<div class="alert warn" style="margin-bottom:12px">⚠️ قرب يخلص: ${low.map(p => esc(p.name) + ' (' + fmt(p.stock) + ')').join('، ')}</div>`;
  h += `<div class="sec-title" style="margin-top:0"><h2>🥤 البوفيه</h2>${isOwner() ? '<button class="btn sm pri" data-a="prd">＋ صنف جديد</button>' : ''}</div>
    <div class="card tbl-wrap"><table><thead><tr><th>الصنف</th><th>القسم</th><th>السعر</th>${isOwner() ? '<th>التكلفة</th>' : ''}<th>المخزون</th><th></th></tr></thead><tbody>
    ${prods.map(p => `<tr class="${p.on === false ? 'dim' : ''}"><td><b>${esc(p.name)}</b></td><td class="small muted">${esc(p.cat || '')}</td><td class="num">${fmt(p.price)}</td>${isOwner() ? `<td class="num">${fmt(p.cost || 0)}</td>` : ''}
      <td class="num ${p.track !== false && (p.stock || 0) <= (p.min || 0) ? 'red' : ''}">${p.track === false ? '<span class="dim">مش متتبع</span>' : fmt(p.stock || 0)}</td>
      <td>${p.track !== false ? `<button class="btn sm" data-a="stockIn" data-id="${p.id}">＋ توريد / جرد</button>` : ''}${isOwner() ? ` <button class="btn sm ghost" data-a="prd" data-id="${p.id}">تعديل</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">مفيش أصناف</td></tr>'}</tbody></table></div>`;
  h += `<div class="sec-title"><h2>📶 كروت النت</h2>${isOwner() ? '<button class="btn sm pri" data-a="ctype">＋ نوع كارت</button>' : ''}</div>
    <div class="alert info small" style="margin-bottom:10px">ضيف أكواد الكروت هنا مرة واحدة. الكاشير ما يشوفش الكود غير بعد ما الفاتورة تتدفع، فكل كارت بيطلع لازم يكون اتدفع تمنه.</div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">${types.map(t => { const free = freeCodes(t.id).length, used = Object.values(S.codes).filter(c => c.type === t.id && c.used).length; return `<div class="card"><div class="row between"><b>${esc(t.name)}</b><span class="gold num">${fmt(t.price)}</span></div>
      <p class="small ${free < 5 ? 'red' : 'muted'}">متاح ${free} · اتباع ${used}</p>${isOwner() ? `<div class="row"><button class="btn sm grow" data-a="codes" data-id="${t.id}">＋ أكواد</button><button class="btn sm ghost" data-a="ctype" data-id="${t.id}">تعديل</button></div>` : ''}</div>`; }).join('') || '<div class="card empty">مفيش كروت نت. لو بتبيع كروت، ضيف النوع وأكواده.</div>'}</div>`;
  const log = S.stockLog.slice(-30).reverse();
  if (log.length && isOwner()) h += `<div class="sec-title"><h2 class="muted">آخر حركات المخزن</h2></div><div class="card list">${log.map(x => `<div class="li small"><span class="grow">${esc(S.products[x.id]?.name || '—')} · ${num(x.q) > 0 ? '+' : ''}${fmt(x.q)} · ${esc(x.why || '')}</span><span class="dim">${esc(staffName(x.by))} · ${when(x.t)}</span></div>`).join('')}</div>`;
  return h;
}
function prdModal(id) {
  const p = id ? S.products[id] : { name: '', price: '', cost: '', cat: '', track: true, min: 0, on: true };
  const cats = [...new Set(prodList(true).map(x => x.cat).filter(Boolean))];
  openModal(id ? 'تعديل صنف' : 'صنف جديد', `<div class="two"><label class="field"><span>الاسم</span><input id="p-n" value="${esc(p.name)}" autofocus></label><label class="field"><span>القسم</span><input id="p-c" value="${esc(p.cat || '')}" list="p-cats" placeholder="مشروبات، سناكس…"></label></div>
    <datalist id="p-cats">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="three"><label class="field"><span>سعر البيع</span><input id="p-p" class="ltr" inputmode="decimal" value="${p.price}"></label><label class="field"><span>التكلفة عليك</span><input id="p-co" class="ltr" inputmode="decimal" value="${p.cost || ''}"></label><label class="field"><span>نبّهني لما يوصل</span><input id="p-mi" class="ltr" inputmode="numeric" value="${p.min || 0}"></label></div>
    <label class="row small" style="margin-bottom:8px"><input type="checkbox" id="p-t" ${p.track !== false ? 'checked' : ''}> تتبّع المخزون (للحاجات المعلّبة. الشاي والقهوة مثلاً ما تتتبعش)</label>
    ${!id ? '<label class="field"><span>الكمية اللي عندك دلوقتي</span><input id="p-s" class="ltr" inputmode="numeric" value="0"></label>' : ''}
    <label class="row small"><input type="checkbox" id="p-on" ${p.on !== false ? 'checked' : ''}> ظاهر في المنيو</label>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const name = val('#p-n'); if (!name) return toast('اكتب الاسم', 'bad');
      const nid = id || uid('p');
      const ops = [['prd', { id: nid, name, cat: val('#p-c'), price: num(val('#p-p')), cost: num(val('#p-co')), min: num(val('#p-mi')), track: $('#p-t').checked, on: $('#p-on').checked }]];
      if (!id && num(val('#p-s'))) ops.push(['stock', { id: nid, q: num(val('#p-s')), why: 'رصيد أول' }]);
      commitMany(ops); closeModal();
    }
  });
}
function stockModal(id) {
  const p = S.products[id]; let mode = 'in';
  openModal('📦 ' + esc(p.name), `<p class="muted small">المخزون دلوقتي: <b class="num">${fmt(p.stock || 0)}</b></p>
    <div class="seg" style="margin-bottom:12px"><button class="on" data-m="md" data-v="in">توريد (زيادة)</button><button data-m="md" data-v="out">هالك / تالف</button><button data-m="md" data-v="count">جرد (العدد الفعلي)</button></div>
    <label class="field"><span id="sm-l">الكمية اللي وصلت</span><input id="sm-q" class="ltr" inputmode="numeric" autofocus></label>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    md: b => { mode = b.dataset.v; $$('[data-m=md]').forEach(x => x.classList.toggle('on', x === b)); $('#sm-l').textContent = { in: 'الكمية اللي وصلت', out: 'الكمية التالفة', count: 'العدد اللي على الرف فعلاً' }[mode]; },
    ok: () => {
      const q = num(val('#sm-q'));
      let delta = mode === 'in' ? q : mode === 'out' ? -q : q - (p.stock || 0);
      if (!delta) return closeModal();
      commit('stock', { id, q: delta, why: { in: 'توريد', out: 'هالك', count: 'جرد' }[mode] }); closeModal();
      if (mode === 'count' && delta < 0) toast('⚠️ الجرد ناقص ' + fmt(-delta) + ' — اتسجل في سجل الأمان', 'bad');
    }
  });
}
function ctypeModal(id) {
  const t = id ? S.ctypes[id] : { name: '', price: '', on: true };
  openModal(id ? 'تعديل كارت' : 'نوع كارت نت جديد', `<div class="two"><label class="field"><span>الاسم</span><input id="t-n" value="${esc(t.name)}" placeholder="مثلاً: ساعة نت"></label><label class="field"><span>السعر</span><input id="t-p" class="ltr" inputmode="decimal" value="${t.price}"></label></div>
    <label class="row small"><input type="checkbox" id="t-on" ${t.on !== false ? 'checked' : ''}> شغال</label>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => { const name = val('#t-n'); if (!name) return; commit('ctype', { id: id || uid('t'), name, price: num(val('#t-p')), on: $('#t-on').checked }); closeModal(); }
  });
}
function codesModal(type) {
  const free = freeCodes(type);
  openModal('أكواد ' + esc(S.ctypes[type].name), `<label class="field"><span>الصق الأكواد، كل كود في سطر</span><textarea id="cd" rows="8" class="ltr" placeholder="12345678&#10;87654321"></textarea></label>
    <details><summary class="small muted">الأكواد المتاحة (${free.length})</summary><div class="small ltr" style="max-height:180px;overflow:auto;margin-top:8px">${free.map(c => esc(c.code)).join('<br>')}</div></details>`,
  `<button class="btn pri" data-m="ok">ضيف</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const codes = [...new Set(val('#cd').split(/[\s,،]+/).map(x => toEn(x).trim()).filter(x => x.length >= 3))].filter(c => !S.codes[c]);
      if (!codes.length) return toast('مفيش أكواد جديدة', 'bad');
      for (let i = 0; i < codes.length; i += 300) commit('codes', { type, codes: codes.slice(i, i + 300) });
      closeModal(); toast('اتضاف ' + codes.length + ' كود ✅', 'ok');
    }
  });
}

/* =====================================================================
 * سجل الأمان
 * ===================================================================== */
let LOGF = 'risk';
function describe(op) {
  const d = op.d || {};
  const sess = S.sess[d.id];
  switch (op.k) {
    case 'set': return 'غيّر إعدادات المحل';
    case 'dev': return `جهاز ${esc(d.name)} · ${fmt(d.rate1)}/${fmt(d.rate2)} ${d.on === false ? '(اتقفل)' : ''}`;
    case 'prd': return `صنف ${esc(d.name)} بسعر ${fmt(d.price)}`;
    case 'stock': return `مخزون ${esc(S.products[d.id]?.name || '')}: ${num(d.q) > 0 ? '+' : ''}${fmt(d.q)} (${esc(d.why || '')})`;
    case 'ctype': return `نوع كارت ${esc(d.name)} ${fmt(d.price)}`;
    case 'codes': return `ضاف ${d.codes?.length || 0} كود كارت`;
    case 'stf': return `موظف ${esc(d.name || S.staff[d.id]?.name || '')}${d.pin ? ' (PIN جديد)' : ''}${d.on === false ? ' (اتقفل)' : ''}`;
    case 's.open': return `فتح ${esc(devName(d.dev))} ${MODES[d.m]}${d.target ? ' · ' + minsText(d.target) : ''}`;
    case 's.mode': return `${esc(devName(sess?.dev))} اتحوّل ${MODES[d.m]}`;
    case 's.move': return `نقل جلسة لـ ${esc(devName(d.dev))}`;
    case 's.pause': return `وقّف الوقت (${d.ids?.length || 0} جهاز)${d.why === 'power' ? ' — قطع نور' : ''}`;
    case 's.resume': return `كمّل الوقت (${d.ids?.length || 0} جهاز)`;
    case 's.target': return `${esc(devName(sess?.dev))} وقت محدد ${d.target ? minsText(d.target) : 'مفتوح'}`;
    case 's.items': return `${esc(devName(sess?.dev))} طلبات: ${(d.items || []).map(i => esc(i.name) + '×' + i.qty).join('، ') || 'ولا حاجة'}`;
    case 's.cancel': return `<b class="red">ألغى جلسة ${esc(devName(sess?.dev))}</b> · ${esc(d.why)}${d.okBy ? ' · وافق ' + esc(staffName(d.okBy)) : ''}`;
    case 'pay': return `فاتورة ${money(d.total)} · ${esc(devName(sess?.dev))}${d.disc ? ` · <b class="amber">خصم ${fmt(d.disc)} (${esc(d.discWhy)})${d.okBy ? ' وافق ' + esc(staffName(d.okBy)) : ''}</b>` : ''}`;
    case 'pay.ok': return `أكّد وصول تحويل ${money(sess?.pays?.[d.i]?.a || 0)}`;
    case 'void': return `<b class="red">ألغى فاتورة ${money(sess?.total || 0)}</b> · ${esc(d.why)}`;
    case 'sh.open': return `فتح وردية برصيد ${money(d.float)}`;
    case 'sh.close': { const x = S.shifts[d.id]; return `قفل الوردية · اتعدّ ${money(d.counted)}${x ? ` · <b class="${x.diff < 0 ? 'red' : x.diff > 0 ? 'amber' : 'green'}">${x.diff === 0 ? 'مظبوط' : (x.diff < 0 ? 'عجز ' : 'زيادة ') + fmt(Math.abs(x.diff))}</b>` : ''}`; }
    case 'cash': return `${{ exp: 'مصروف', in: 'دخل للدرج', out: '<b class="amber">سحب من الدرج</b>' }[d.type]} ${money(d.amt)} ${esc(d.cat || '')} ${esc(d.note || '')}`;
    case 'att.in': return `حضور ${esc(staffName(d.staff))}`;
    case 'att.out': return `انصراف ${esc(staffName(d.staff))}`;
    case 'att.abs': return `${d.on ? 'غياب' : 'شال غياب'} ${esc(staffName(d.staff))} ${d.day}`;
    case 'adv': return `سلفة ${money(d.amt)} لـ ${esc(staffName(d.staff))}`;
    case 'bon': return `${num(d.amt) < 0 ? 'خصم' : 'مكافأة'} ${money(Math.abs(d.amt))} لـ ${esc(staffName(d.staff))}`;
    case 'sal': return `صرف مرتب ${money(d.amt)} لـ ${esc(staffName(d.staff))}`;
    case 'debt.pay': return `تحصيل آجل ${money(d.amt)} من ${esc(d.name || '')}`;
    case 'x.del': return `<b class="red">مسح حركة</b> · ${esc(d.why || '')}`;
    case 'res.add': return `حجز ${esc(d.name)} ${when(d.at)}`;
    case 'res.st': return `حجز → ${{ ok: 'اتأكد', cancel: 'اتلغى', noshow: 'ما جاش', done: 'وصل' }[d.st] || d.st}`;
    case 'ord.add': return `طلب QR من ${esc(d.devName || '')}`;
    case 'ord.st': return `طلب QR ${d.st === 'ok' ? 'اتضاف' : 'اترفض'}`;
    default: return op.k;
  }
}
function risky(op) {
  const d = op.d || {};
  if (['s.cancel', 'void', 'x.del', 'set', 'dev', 'prd', 'stf', 'ctype', 'codes.del'].includes(op.k)) return true;
  if (op.k === 'pay' && num(d.disc) > 0) return true;
  if (op.k === 'cash' && d.type === 'out') return true;
  if (op.k === 'sh.close') return S.shifts[d.id]?.diff !== 0;
  if (op.k === 'stock' && num(d.q) < 0) return true;
  if (op.k === 's.pause') return true;
  return false;
}
function vLog() {
  let ops = S.audit.slice().reverse();
  if (LOGF === 'risk') ops = ops.filter(risky);
  ops = ops.slice(0, 400);
  return `<div class="toolbar"><div class="seg"><button class="${LOGF === 'risk' ? 'on' : ''}" data-a="logf" data-v="risk">الحاجات الحساسة</button><button class="${LOGF === 'all' ? 'on' : ''}" data-a="logf" data-v="all">كل حاجة</button></div></div>
    <div class="alert info small" style="margin-bottom:12px">كل عملية بتتسجل باسم اللي عملها والجهاز والوقت، وما ينفعش تتمسح من السيستم ولا من الشيت.</div>
    <div class="card list">${ops.map(op => `<div class="li small"><span class="dim" style="min-width:92px">${when(op.t)}</span><b style="min-width:80px">${esc(staffName(op.by))}</b><span class="grow">${describe(op)}</span>${PENDING.includes(op) ? '<span class="amber" title="لسه ما اتبعتش">⏳</span>' : ''}</div>`).join('') || '<div class="empty">مفيش حاجة</div>'}</div>`;
}

/* =====================================================================
 * الإعدادات
 * ===================================================================== */
let SET_TAB = 'shop';
const SET_TABS = { shop: '🏪 المحل', devices: '🎮 الأجهزة', team: '👥 الفريق', link: '🔗 الربط والموبايل', qr: '🔳 QR', app: '💻 التطبيق والنسخ' };
function vSettings() {
  let h = `<div class="seg" style="margin-bottom:16px">${Object.entries(SET_TABS).map(([k, t]) => `<button class="${SET_TAB === k ? 'on' : ''}" data-a="stab" data-v="${k}">${t}</button>`).join('')}</div>`;
  return h + ({ shop: setShop, devices: setDevices, team: setTeam, link: setLink, qr: setQr, app: setApp }[SET_TAB] || setShop)();
}
function setShop() {
  const s = S.settings;
  const chk = (k, t) => `<label class="row small" style="margin-bottom:10px"><input type="checkbox" data-set="${k}" ${s[k] !== false ? 'checked' : ''}> ${t}</label>`;
  const inp = (k, t, hint, cls = 'ltr') => `<label class="field"><span>${t}</span><input data-set="${k}" class="${cls}" value="${esc(s[k] ?? '')}">${hint ? `<span class="small dim">${hint}</span>` : ''}</label>`;
  return `<div class="card" style="max-width:720px"><div class="two m1">${inp('name', 'اسم المحل', '', '')}${inp('cur', 'العملة', '', '')}</div>
    <div class="two m1"><label class="field"><span>تقريب حساب الوقت</span><select data-set="round">${[[0, 'من غير تقريب (بالقرش)'], [0.5, 'لأقرب نص جنيه'], [1, 'لأقرب جنيه'], [5, 'لأقرب 5 جنيه'], [10, 'لأقرب 10 جنيه']].map(([v, t]) => `<option value="${v}" ${Number(s.round) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${inp('minCharge', 'أقل حساب للجلسة', 'لو الجلسة أقل من كده تتحسب بالمبلغ ده (0 = مفيش)')}</div>
    <div class="two m1">${inp('dayStart', 'اليوم بيقفل الساعة كام الصبح؟', 'عشان السهر بعد نص الليل يتحسب على نفس اليوم (مثلاً 6)')}${inp('lockMin', 'قفل الشاشة بعد كام دقيقة من غير استخدام', '0 = ما تقفلش (الأحسن للكمبيوتر اللي على الكاشير)')}</div>
    <div class="two m1">${inp('discMax', 'أقصى خصم للكاشير من غير موافقتك (%)', '')}${inp('cancelFree', 'الكاشير يلغي جلسة من غير موافقتك لو أقل من (دقايق)', '')}</div>
    <div class="two m1">${inp('soonMin', 'نبّه قبل ما الوقت يخلص بـ (دقايق)', '')}${inp('receiptNote', 'كلمة في آخر الفاتورة', '', '')}</div>
    <hr>${chk('blind', 'الكاشير ما يشوفش رصيد الدرج (بيعد الفلوس وانت بس اللي تشوف العجز) — <b>ننصح بيها</b>')}
    ${chk('confirmTransfers', 'التحويلات (إنستاباي وفودافون كاش) تستنى تأكيدك إنها وصلت')}
    ${chk('orders', 'الزباين يطلبوا من البوفيه بالـ QR اللي على الجهاز')}
    ${chk('booking', 'الزباين يبعتوا طلب حجز من صفحة الحجز')}
    <button class="btn pri" data-a="saveShop">حفظ</button></div>`;
}
function setDevices() {
  const list = devList(true);
  return `<div class="toolbar"><button class="btn pri" data-a="devEdit">＋ جهاز</button><button class="btn" data-a="devBulk">＋ كذا جهاز مرة واحدة</button><button class="btn" data-a="devRates">تغيير الأسعار لنوع كامل</button></div>
    <div class="card tbl-wrap"><table><thead><tr><th>الترتيب</th><th>الجهاز</th><th>النوع</th><th>سنجل / ساعة</th><th>مالتي / ساعة</th><th></th></tr></thead><tbody>
    ${list.map(d => `<tr class="${d.on === false ? 'dim' : ''}"><td class="num">${d.order ?? 0}</td><td><b>${esc(d.name)}</b>${d.on === false ? ' <span class="small">(مقفول)</span>' : ''}</td><td>${DEV_TYPES[d.type]?.i} ${DEV_TYPES[d.type]?.n}</td><td class="num">${fmt(d.rate1)}</td><td class="num">${fmt(d.rate2)}</td><td><button class="btn sm ghost" data-a="devEdit" data-id="${d.id}">تعديل</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">مفيش أجهزة</td></tr>'}</tbody></table></div>`;
}
function devEdit(id) {
  const d = id ? S.devices[id] : { name: '', type: 'ps5', rate1: '', rate2: '', on: true, order: devList(true).length };
  openModal(id ? 'تعديل ' + esc(d.name) : 'جهاز جديد', `<div class="two"><label class="field"><span>الاسم</span><input id="d-n" value="${esc(d.name)}" placeholder="مثلاً: PS5 رقم 1 / الأوضة VIP"></label>
    <label class="field"><span>النوع</span><select id="d-t">${Object.entries(DEV_TYPES).map(([k, t]) => `<option value="${k}" ${d.type === k ? 'selected' : ''}>${t.i} ${t.n}</option>`).join('')}</select></label></div>
    <div class="three"><label class="field"><span>سعر الساعة سنجل</span><input id="d-a" class="ltr" inputmode="decimal" value="${d.rate1}"></label><label class="field"><span>سعر الساعة مالتي</span><input id="d-b" class="ltr" inputmode="decimal" value="${d.rate2}"></label><label class="field"><span>الترتيب</span><input id="d-o" class="ltr" inputmode="numeric" value="${d.order ?? 0}"></label></div>
    <label class="row small"><input type="checkbox" id="d-on" ${d.on !== false ? 'checked' : ''}> شغال (شيل العلامة لو الجهاز عطلان أو اتشال)</label>
    <p class="small dim">تغيير السعر بيأثر على الجلسات الجديدة بس.</p>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const name = val('#d-n'); if (!name) return toast('اكتب اسم الجهاز', 'bad');
      const a = num(val('#d-a'));
      if (id && $('#d-on').checked === false && sessOnDev(id)) return toast('الجهاز عليه جلسة شغالة', 'bad');
      commit('dev', { id: id || uid('v'), name, type: val('#d-t'), rate1: a, rate2: num(val('#d-b')) || a, order: num(val('#d-o')), on: $('#d-on').checked }); closeModal();
    }
  });
}
function devBulk() {
  openModal('＋ كذا جهاز', `<div class="two"><label class="field"><span>النوع</span><select id="db-t">${Object.entries(DEV_TYPES).map(([k, t]) => `<option value="${k}">${t.i} ${t.n}</option>`).join('')}</select></label><label class="field"><span>العدد</span><input id="db-n" class="ltr" inputmode="numeric" value="4"></label></div>
    <div class="two"><label class="field"><span>سنجل / ساعة</span><input id="db-a" class="ltr" inputmode="decimal"></label><label class="field"><span>مالتي / ساعة</span><input id="db-b" class="ltr" inputmode="decimal"></label></div>`,
  `<button class="btn pri" data-m="ok">ضيف</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const t = val('#db-t'), n = Math.min(60, num(val('#db-n'))), a = num(val('#db-a')), b = num(val('#db-b')) || a;
      if (!n || !a) return toast('اكتب العدد والسعر', 'bad');
      const have = devList(true).filter(d => d.type === t).length, start = devList(true).length;
      commitMany(Array.from({ length: n }, (_, i) => ['dev', { id: uid('v'), name: DEV_TYPES[t].n + ' ' + (have + i + 1), type: t, rate1: a, rate2: b, on: true, order: start + i }])); closeModal();
    }
  });
}
function devRates() {
  openModal('تغيير الأسعار لنوع كامل', `<label class="field"><span>النوع</span><select id="dr-t">${Object.entries(DEV_TYPES).map(([k, t]) => `<option value="${k}">${t.i} ${t.n}</option>`).join('')}</select></label>
    <div class="two"><label class="field"><span>سنجل / ساعة</span><input id="dr-a" class="ltr" inputmode="decimal"></label><label class="field"><span>مالتي / ساعة</span><input id="dr-b" class="ltr" inputmode="decimal"></label></div>`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: () => {
      const t = val('#dr-t'), a = num(val('#dr-a')), b = num(val('#dr-b')) || a; if (!a) return;
      const list = devList(true).filter(d => d.type === t); if (!list.length) return toast('مفيش أجهزة من النوع ده', 'bad');
      commitMany(list.map(d => ['dev', { id: d.id, rate1: a, rate2: b }])); closeModal(); toast('اتغيّر سعر ' + list.length + ' جهاز', 'ok');
    }
  });
}
function setTeam() {
  return `<div class="toolbar"><button class="btn pri" data-a="stfEdit">＋ موظف</button></div>
    <div class="card list">${staffList(true).map(x => `<div class="li ${x.on === false ? 'dim' : ''}"><div class="grow"><b>${esc(x.name)}</b> <span class="chip">${ROLES[x.role]}</span>${x.on === false ? ' <span class="small">(مقفول)</span>' : ''}
      <div class="small muted">${x.pay?.type === 'month' ? 'مرتب شهري ' + fmt(x.pay.amt) : x.pay?.type === 'day' ? 'يومية ' + fmt(x.pay.amt) : 'من غير مرتب'}</div></div><button class="btn sm ghost" data-a="stfEdit" data-id="${x.id}">تعديل</button></div>`).join('')}</div>
    <div class="alert info small" style="margin-top:12px"><b>الصلاحيات:</b> صاحب المكان يشوف كل حاجة. الكاشير يشغّل الأجهزة ويحاسب ويسجل مصاريف، بس ما يشوفش التقارير ولا رصيد الدرج، والخصم الكبير والإلغاء محتاجين الـ PIN بتاعك. العامل يسجل حضوره ويشوف حسابه بس.</div>`;
}
function stfEdit(id) {
  const x = id ? S.staff[id] : { name: '', role: 'cashier', pay: { type: 'month', amt: '' }, on: true };
  openModal(id ? 'تعديل ' + esc(x.name) : 'موظف جديد', `<div class="two"><label class="field"><span>الاسم</span><input id="u-n" value="${esc(x.name)}" autofocus></label>
    <label class="field"><span>الوظيفة</span><select id="u-r">${Object.entries(ROLES).map(([k, t]) => `<option value="${k}" ${x.role === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="two"><label class="field"><span>نوع المرتب</span><select id="u-pt">${[['month', 'شهري'], ['day', 'يومية (بالحضور)'], ['none', 'من غير مرتب']].map(([k, t]) => `<option value="${k}" ${x.pay?.type === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field"><span>المبلغ</span><input id="u-pa" class="ltr" inputmode="decimal" value="${x.pay?.amt ?? ''}"></label></div>
    <label class="field"><span>${id ? 'PIN جديد (سيبه فاضي لو مش هتغيّره)' : 'PIN من 4 أرقام'}</span><input id="u-p" class="ltr" inputmode="numeric" maxlength="4" type="password"></label>
    ${id ? `<label class="row small"><input type="checkbox" id="u-on" ${x.on !== false ? 'checked' : ''}> شغال (شيل العلامة لو ساب الشغل)</label>` : ''}`,
  `<button class="btn pri" data-m="ok">حفظ</button><button class="btn" data-m="close">رجوع</button>`, {
    ok: async () => {
      const name = val('#u-n'), pin = toEn(val('#u-p')), r = val('#u-r');
      if (!name) return toast('اكتب الاسم', 'bad');
      if (!id && !/^\d{4}$/.test(pin)) return toast('الـ PIN لازم 4 أرقام', 'bad');
      if (pin && !/^\d{4}$/.test(pin)) return toast('الـ PIN لازم 4 أرقام', 'bad');
      const d = { id: id || uid('u'), name, role: r, pay: { type: val('#u-pt'), amt: num(val('#u-pa')) }, on: id ? $('#u-on').checked : true };
      if (pin) { const h = await hashPin(pin); if (staffList(true).some(s => s.pin === h && s.id !== d.id)) return toast('الـ PIN ده مع حد تاني، اختار غيره', 'bad'); d.pin = h; }
      if (id === ME && r !== 'owner' && !staffList().some(s => s.role === 'owner' && s.id !== ME)) return toast('لازم يفضل فيه صاحب مكان واحد على الأقل', 'bad');
      commit('stf', d); closeModal();
    }
  });
}

function setLink() {
  if (!LINK) {
    return `<div class="card" style="max-width:760px"><h3>اربط الكمبيوتر والموبايل ببعض</h3>
      <p class="muted">من غير ربط، السيستم شغال على الجهاز ده بس. لما تربطه بشيت Google (مجاناً)، تقدر تتابع المحل من موبايلك لحظة بلحظة، وتشغّل أكتر من جهاز كاشير، والزباين يطلبوا بالـ QR، وبياناتك تبقى متأمنة لو الجهاز باظ.</p>
      <ol class="small" style="line-height:2">
        <li>ادخل <b class="ltr">sheets.new</b> من حساب Google بتاعك واعمل شيت جديد فاضي، وسمّيه مثلاً «السيستم».</li>
        <li>من فوق: <b>Extensions ← Apps Script</b>. امسح اللي مكتوب، والصق الكود اللي تحت (دوس "انسخ الكود")، وبعدين <b>Save</b>.</li>
        <li><b>Deploy ← New deployment</b> ← اختار النوع <b>Web app</b> ← Execute as: <b>Me</b> ← Who has access: <b>Anyone</b> ← <b>Deploy</b>، ووافق على الصلاحيات.</li>
        <li>انسخ لينك الـ <b>Web app</b> (آخره <span class="ltr">/exec</span>) والصقه هنا ودوس <b>اربط</b>.</li>
      </ol>
      <div class="row" style="margin:12px 0"><button class="btn" data-a="copyCode">📋 انسخ الكود</button><a class="btn ghost" href="backend/Code.gs" target="_blank">افتح الكود</a></div>
      <label class="field"><span>لينك الـ Web app</span><input id="lk-url" class="ltr" placeholder="https://script.google.com/macros/s/…/exec"></label>
      <button class="btn pri" data-a="link">🔗 اربط</button>
      <hr><p class="small muted">عندك لينك ربط من جهاز تاني؟ <button class="btn sm" data-a="joinOther">اربط بمحل موجود</button></p></div>`;
  }
  const pl = pairLink();
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card"><h3>📱 ضيف موبايل أو جهاز تاني</h3><p class="small muted">افتح كاميرا الموبايل وصوّر الكود ده، هيفتح السيستم ويتربط لوحده. بعدها افتح بالـ PIN بتاعك.</p>
      <div style="background:#fff;padding:12px;border-radius:14px;max-width:260px;margin:0 auto">${qrSvg(pl, 240)}</div>
      <div class="row" style="margin-top:12px"><button class="btn sm grow" data-a="copyPair">📋 انسخ لينك الربط</button></div>
      <div class="alert warn small" style="margin-top:10px">لينك الربط فيه مفتاح المحل. ما تبعتهوش غير لأجهزتك وموظفينك.</div></div>
    <div class="card"><h3>حالة الربط</h3><p><span class="sync" id="sync2"></span></p>
      <p class="small muted">آخر مزامنة: ${SYNC.last ? hm(SYNC.last) : '—'} · عمليات مستنية: ${PENDING.length} · عمليات في الشيت: ${LOG.length}</p>
      <p class="small muted ltr" style="word-break:break-all">${esc(LINK.url)}</p>
      <div class="row wrap"><button class="btn sm" data-a="syncNow">🔄 زامن دلوقتي</button><button class="btn sm bad" data-a="unlink">فك الربط من الجهاز ده</button></div>
      <hr><p class="small muted">لما تعدّل كود الشيت: Deploy ← Manage deployments ← ✏️ ← Version: New version ← Deploy (اللينك بيفضل زي ما هو).</p></div></div>`;
}
function orderUrl(params) {
  const u = new URL('order.html', location.href);
  u.search = ''; u.hash = '';
  u.searchParams.set('u', LINK.url);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.href;
}
function setQr() {
  if (!LINK) return '<div class="card empty">الـ QR محتاج ربط الشيت الأول (الإعدادات ← الربط).</div>';
  return `<div class="toolbar"><button class="btn pri" data-a="qrs">🖨 اطبع الأكواد كلها</button><button class="btn" data-a="pubMenu">🔄 حدّث المنيو عند الزباين</button></div>
    <div class="alert info small" style="margin-bottom:12px">الزق كل كود على الجهاز بتاعه. الزبون يصوّره ويطلب من البوفيه، والطلب يوصلك هنا بصوت. وكود الحجز علّقه على الباب أو حطه على الفيسبوك.</div>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">
      <div class="card" style="text-align:center"><b>📅 الحجز</b><div style="background:#fff;padding:8px;border-radius:10px;margin-top:8px">${qrSvg(orderUrl({ v: 'book' }), 160)}</div><a class="small" target="_blank" href="${esc(orderUrl({ v: 'book' }))}">افتح الصفحة</a></div>
      ${devList().map(d => `<div class="card" style="text-align:center"><b>${esc(d.name)}</b><div style="background:#fff;padding:8px;border-radius:10px;margin-top:8px">${qrSvg(orderUrl({ d: d.id }), 160)}</div><a class="small" target="_blank" href="${esc(orderUrl({ d: d.id }))}">افتح الصفحة</a></div>`).join('')}</div>`;
}
function printQrs() {
  if (!LINK) return toast('اربط الشيت الأول', 'bad');
  $('#print').innerHTML = `<style>@media print{@page{size:A4;margin:10mm}} .qg{display:grid;grid-template-columns:repeat(3,1fr);gap:8mm} .qg div{border:1px dashed #999;padding:4mm;text-align:center;break-inside:avoid} .qg svg{width:45mm;height:45mm}</style>
    <div class="qg"><div><b>${esc(S.settings.name)}</b><br>احجز جهازك 📅${qrSvg(orderUrl({ v: 'book' }), 180)}</div>
    ${devList().map(d => `<div><b>${esc(d.name)}</b><br>اطلب من مكانك 🥤${qrSvg(orderUrl({ d: d.id }), 180)}</div>`).join('')}</div>`;
  setTimeout(() => window.print(), 80);
}

let INSTALL = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); INSTALL = e; });
function setApp() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card"><h3>💻 نزّله كبرنامج على الكمبيوتر</h3>${standalone ? '<div class="alert ok small">✓ انت فاتحه كبرنامج دلوقتي</div>' : `
      <p class="small muted">افتح الصفحة دي بـ <b>Chrome</b> أو <b>Edge</b> على الكمبيوتر، ودوس الزرار ده (أو علامة التثبيت ⊕ في آخر شريط العنوان). هيبقاله أيقونة على سطح المكتب ويفتح في شباك لوحده، ويشتغل من غير نت.</p>
      <button class="btn pri" data-a="install" ${INSTALL ? '' : 'disabled'}>⬇ نزّل البرنامج</button>${INSTALL ? '' : '<p class="small dim">لو الزرار مقفول: من قايمة المتصفح ⋮ اختار «Install app» أو «Apps ← Install this site as an app».</p>'}`}</div>
    <div class="card"><h3>📱 نزّله على الموبايل</h3><p class="small muted"><b>أندرويد:</b> افتحه بـ Chrome ← ⋮ ← «Install app» أو «Add to Home screen».<br><b>آيفون:</b> افتحه بـ Safari ← زرار المشاركة ⬆ ← «Add to Home Screen».</p>
      <p class="small muted">وبعدين اربطه بالمحل بالـ QR اللي في «الربط والموبايل».</p></div>
    <div class="card"><h3>💾 نسخة احتياطية</h3><p class="small muted">${LINK ? 'بياناتك متأمنة في شيت Google. ' : '<b class="amber">الجهاز ده مش مربوط، فلو اتمسح هتضيع البيانات.</b> '}تقدر تنزّل نسخة كاملة كمان.</p>
      <div class="row wrap"><button class="btn sm" data-a="backup">⬇ نزّل نسخة</button>${!LINK ? '<label class="btn sm">⬆ رجّع نسخة<input type="file" id="restore" accept=".json" hidden></label>' : ''}</div></div>
    <div class="card"><h3>الجهاز ده</h3><p class="small muted">الإصدار ${APP_VERSION} · رقم الجهاز <span class="ltr">${DEVICE}</span></p><button class="btn sm bad" data-a="wipe">امسح بيانات السيستم من الجهاز ده</button></div></div>`;
}

/* =====================================================================
 * الأزرار
 * ===================================================================== */
async function linkShop() {
  const url = val('#lk-url');
  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url)) return toast('ده مش لينك Web app (لازم يبدأ بـ https://script.google.com)', 'bad');
  const key = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 57]).join('');
  LINK = { url, key };
  let r;
  try { toast('بيتصل…'); r = await api(null, { kind: 'init', key }); }
  catch (e) { LINK = null; return toast('مقدرتش أوصل للينك. اتأكد إنك اخترت Anyone في Who has access', 'bad'); }
  if (!r.ok) { LINK = null; return toast(r.claimed ? 'الشيت ده متربط قبل كده بمحل تاني. لو ده محلك، اربط من «اربط بمحل موجود» بلينك الربط من جهازك الأساسي' : 'حصلت مشكلة: ' + esc(r.error || ''), 'bad'); }
  localStorage.setItem('ps.link', JSON.stringify(LINK));
  await sync(); publishMenu(true);
  toast('اترابط ✅ دلوقتي صوّر الـ QR بالموبايل', 'ok'); render();
}

const ACT = {
  go: d => { if (d.tab) SET_TAB = d.tab; go(d.v); },
  more: moreMenu,
  lock: logout,
  start: d => startModal(d.id),
  sess: d => sessModal(d.id),
  quick: () => checkout(null),
  power: async () => {
    const paused = openSessions().filter(s => s.paused && s.pauseWhy === 'power');
    if (paused.length) { commit('s.resume', { ids: paused.map(s => s.id) }); return toast('💡 الوقت رجع يمشي لـ ' + paused.length + ' جهاز', 'ok'); }
    const run = openSessions().filter(s => !s.paused && s.dev);
    if (!run.length) return toast('مفيش أجهزة شغالة');
    if (!(await confirmBox('⚡ النور قطع؟', `هيقف الوقت لـ ${run.length} جهاز شغال، ومحدش هيتحاسب على وقت النور القاطع. أول ما النور يرجع دوس «رجع النور».`, 'وقّف الوقت'))) return;
    commit('s.pause', { ids: run.map(s => s.id), why: 'power' }); toast('⏸ الوقت واقف', 'ok');
  },
  ordOk: d => {
    const o = S.ord[d.id]; if (!o) return;
    const s = sessOnDev(o.dev);
    if (s) {
      const items = s.items.map(x => ({ ...x }));
      o.items.forEach(it => { const x = items.find(i => i.pid === it.pid); if (x) x.qty += it.qty; else items.push({ ...it }); });
      commitMany([['ord.st', { id: o.id, st: 'ok' }], ['s.items', { id: s.id, items }]]);
      toast('اتضاف لـ ' + esc(devName(o.dev)) + ' ✅', 'ok');
    } else { commit('ord.st', { id: o.id, st: 'ok' }); checkout(null, { items: o.items }); toast('الجهاز مش شغال، فاتفتح كبيع سريع'); }
  },
  ordNo: d => commit('ord.st', { id: d.id, st: 'no' }),
  resNew: resModal,
  resSt: d => commit('res.st', { id: d.id, st: d.st }),
  resGo: d => {
    const r = S.res[d.id]; if (!r) return;
    const cust = { name: r.name, phone: r.phone || '' };
    if (r.dev && !sessOnDev(r.dev)) return startModal(r.dev, { cust, res: r.id, target: r.mins || 0 });
    const free = devList().filter(x => !sessOnDev(x.id) && (!r.type || x.type === r.type));
    if (!free.length) return toast('مفيش جهاز فاضي ' + (r.type ? 'من النوع ده' : ''), 'bad');
    openModal('اختار الجهاز لـ ' + esc(r.name), `<div class="pick">${free.map(x => `<button data-m="d" data-id="${x.id}">${esc(x.name)}</button>`).join('')}</div>`, '', { d: b => startModal(b.dataset.id, { cust, res: r.id, target: r.mins || 0 }) });
  },
  qrs: printQrs,
  pubMenu: async () => { await publishMenu(true); toast('المنيو اتحدّث ✅', 'ok'); },
  shOpen: () => { commit('sh.open', { id: uid('h'), float: num(val('#sh-float')) }); toast('الوردية اتفتحت ✅', 'ok'); },
  shClose: shCloseModal,
  cashNew: d => cashModal(d.type),
  payOk: d => { commit('pay.ok', { id: d.id, i: Number(d.i) }); toast('اتأكد ✅', 'ok'); },
  del: async d => {
    if (!isOwner()) return;
    const why = await askText('مسح الحركة', 'ليه؟ (الحركة بتفضل ظاهرة في سجل الأمان)', ''); if (!why) return;
    commit('x.del', { ref: d.id, why });
  },
  attIn: d => attendance(d.id, false),
  attOut: d => attendance(d.id, true),
  abs: d => { const day = bday(Date.now()); commit('att.abs', { staff: d.id, day, on: !S.abs[d.id + '|' + day] }); },
  teamM: d => { TEAM_M = monthAdd(TEAM_M || bmonth(Date.now()), Number(d.n)); render(); },
  advNew: advModal, bonNew: bonModal,
  salPay: (d, b) => salModal(d.id, b.dataset.m),
  rep: d => { REP.p = d.p; render(); },
  repGo: () => { REP.from = val('#rp-a'); REP.to = val('#rp-b'); render(); },
  repCsv: () => {
    const R = repData();
    csv('فواتير ' + R.a + ' - ' + R.b, [['رقم', 'التاريخ', 'الساعة', 'الجهاز', 'الدقايق', 'الوقت', 'البوفيه', 'الكروت', 'الخصم', 'الإجمالي', 'الدفع', 'الكاشير', 'الزبون'],
      ...R.paid.sort((a, b) => a.paidAt - b.paidAt).map(s => [s.id.slice(-5).toUpperCase(), dmy(s.paidAt), hm(s.paidAt), devName(s.dev), Math.round(s.mins), s.timeCost, s.itemsCost, s.cardsCost, s.disc, s.total,
        s.pays.map(p => PAY[p.m]?.n + ' ' + p.a).join(' + '), staffName(s.paidBy), s.cust ? (s.cust.name + ' ' + s.cust.phone) : ''])]);
  },
  inv: d => invModal(d.id),
  cust: d => custDetail(d.k),
  prd: d => prdModal(d.id), stockIn: d => stockModal(d.id), ctype: d => ctypeModal(d.id), codes: d => codesModal(d.id),
  logf: d => { LOGF = d.v; render(); },
  stab: d => { SET_TAB = d.v; render(); },
  saveShop: () => {
    const d = {};
    $$('[data-set]').forEach(el => {
      const k = el.dataset.set;
      if (el.type === 'checkbox') d[k] = el.checked;
      else if (['name', 'cur', 'receiptNote'].includes(k)) d[k] = el.value.trim();
      else d[k] = num(el.value);
    });
    if (!d.name) return toast('اكتب اسم المحل', 'bad');
    commit('set', d); toast('اتحفظ ✅', 'ok');
  },
  devEdit: d => devEdit(d.id), devBulk, devRates,
  stfEdit: d => stfEdit(d.id),
  copyCode: async () => { try { const t = await (await fetch('backend/Code.gs', { cache: 'no-store' })).text(); await navigator.clipboard.writeText(t); toast('الكود اتنسخ ✅ الصقه في Apps Script', 'ok'); } catch (e) { toast('افتح الكود وانسخه بإيدك', 'bad'); } },
  link: linkShop,
  joinOther: () => { $('#app').classList.add('hide'); $('#lock').classList.remove('hide'); setupJoin(); },
  copyPair: async () => { try { await navigator.clipboard.writeText(pairLink()); toast('اتنسخ ✅', 'ok'); } catch (e) { prompt('انسخ اللينك:', pairLink()); } },
  syncNow: async () => { await sync(); toast(SYNC.err ? 'مقدرتش أزامن' : 'اتزامن ✅', SYNC.err ? 'bad' : 'ok'); render(); },
  unlink: async () => {
    if (!(await confirmBox('فك الربط', 'الجهاز ده هيبطل يتزامن مع الشيت. البيانات اللي في الشيت مش هتتمسح.', 'فك الربط', true))) return;
    if (PENDING.length) await sync();
    LINK = null; localStorage.removeItem('ps.link'); render();
  },
  install: async () => { if (!INSTALL) return; INSTALL.prompt(); await INSTALL.userChoice; INSTALL = null; render(); },
  backup: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'ps-cashier', v: APP_VERSION, at: Date.now(), ops: [...LOG, ...PENDING] })], { type: 'application/json' }));
    a.download = 'نسخة ' + (S.settings.name || 'المحل') + ' ' + bday(Date.now()) + '.json'; a.click();
  },
  wipe: async () => {
    if (!(await confirmBox('مسح الجهاز', LINK ? 'هيتمسح من الجهاز ده بس، والبيانات هتفضل في الشيت.' : '<b class="red">الجهاز مش مربوط، فكل البيانات هتضيع.</b> نزّل نسخة الأول.', 'امسح', true))) return;
    if (LINK && PENDING.length) await sync();
    LOG = []; PENDING = []; CURSOR = 0; LOGIDS = new Set(); await saveAll();
    localStorage.removeItem('ps.link'); localStorage.removeItem('ps.me'); localStorage.removeItem('ps.menu'); location.reload();
  }
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b || b.closest('#modal') || b.closest('#lock')) return;
  const fn = ACT[b.dataset.a]; if (fn) { e.preventDefault(); fn(b.dataset, b); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'cq') { CQ = e.target.value; const l = $('#clist'); if (l) l.innerHTML = custListHtml(Object.values(customers())); }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'restore') return;
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'ps-cashier' || !Array.isArray(j.ops)) throw new Error();
    if (!(await confirmBox('رجّع النسخة', `فيها ${j.ops.length} عملية من ${dmy(j.at)}. البيانات اللي على الجهاز دلوقتي هتتشال.`, 'رجّعها', true))) return;
    LOG = []; LOGIDS = new Set(); CURSOR = 0; PENDING = j.ops; await saveAll(); rebuild(); ME = null; showLock(); toast('النسخة رجعت ✅', 'ok');
  } catch (err) { toast('الملف ده مش نسخة من السيستم', 'bad'); }
});
['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (ME) touch(); }, { passive: true }));

/* =====================================================================
 * التشغيل
 * ===================================================================== */
async function init() {
  await loadLocal();
  rebuild();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  Object.values(S.ord).forEach(o => SEEN_ORD.add(o.id));
  openSessions().forEach(s => { if (s.target && remainMs(s) <= 0) ALERTED.add(s.id + ':' + s.target); });
  const pair = location.hash.includes('pair=') ? parsePair(location.hash) : null;
  if (restoreLogin()) { VIEW = role() === 'worker' ? 'me' : 'home'; showApp(); } else showLock();
  if (pair) {
    if (LINK && LINK.key === pair.k && LINK.url === pair.u) { history.replaceState(null, '', location.pathname); toast('الجهاز ده مربوط بالفعل ✅'); }
    else if (await confirmBox('ربط الجهاز', 'عايز تربط الجهاز ده بالمحل؟ هيشوف نفس الأجهزة والحسابات اللي على الجهاز الأساسي.', 'اربط')) await joinShop(pair.u, pair.k);
  }
  setInterval(tick, 1000);
  setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 10000);
  setInterval(() => { if (document.visibilityState !== 'visible') sync(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  addEventListener('online', () => sync());
  addEventListener('offline', syncUI);
  sync();
}
init();
