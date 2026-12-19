
// =====================================================================
//  الطابور الأونلاين — Live queue
//  الزبون بياخد دوره من الموقع، والحلاق بيتحكم من صفحة الحلاق بكود سري.
//  الحالة متخزنة في Script Properties (سريعة)، وكل تذكرة بتخلص بتتسجل في ورقة "الطابور".
// =====================================================================
const SITE_URL = 'https://eldob-eg.github.io/';
const QUEUE_SHEET = 'الطابور';
const QUEUE_HEADERS = ['اليوم', 'رقم الدور', 'الاسم', 'الموبايل', 'الحلاق', 'الخدمات', 'من فين', 'الحالة',
  'خد الدور', 'اتنادى', 'قعد على الكرسي', 'خلص', 'الانتظار (دقيقة)', 'مدة الخدمة (دقيقة)'];
const Q_STATUS_AR = { done: 'خلص', noshow: 'غياب', cancel: 'لغى', gone: 'اتشال', expired: 'اليوم خلص' };
const Q_SOURCE_AR = { web: 'الموقع', walk: 'من المحل', sched: 'حجز على ساعة' };
const Q_CHUNK = 3500;            // characters per stored piece (Script Properties hold ~9 KB per value)
const Q_TOKEN_DAYS = 30;         // a barber stays signed in this long
const Q_PIN_TRIES = 8;           // wrong codes allowed per 15 minutes

// ---------- clock (Cairo) ----------
function qClock_(ms) {
  ms = ms || Date.now();
  const d = new Date(ms);
  const f = function (x, fmt) { return Utilities.formatDate(x, TZ, fmt); };
  return {
    ms: ms, min: Number(f(d, 'H')) * 60 + Number(f(d, 'm')), wd: Number(f(d, 'u')) % 7,
    ymd: f(d, 'yyyy-MM-dd'), ymdPrev: f(new Date(ms - 864e5), 'yyyy-MM-dd')
  };
}

// ---------- the shop's settings come from the site's data.json ----------
function qData_(force) {
  const cache = CacheService.getScriptCache();
  if (!force) { const c = cache.get('Q_DATA'); if (c) return JSON.parse(c); }
  const props = PropertiesService.getScriptProperties();
  let slim = null;
  try {
    const r = UrlFetchApp.fetch(SITE_URL + 'data.json?t=' + Date.now(), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      const d = JSON.parse(r.getContentText());
      slim = {
        name: d.name, openAt: d.openAt, closeAt: d.closeAt, tempClosed: d.tempClosed, queue: d.queue || {},
        barbers: (d.barbers || []).map(function (b) { return { id: b.id, name: b.name, status: b.status, days: b.days }; })
      };
      props.setProperty('Q_DATA_LAST', JSON.stringify(slim));
    }
  } catch (e) { }
  if (!slim) { const last = props.getProperty('Q_DATA_LAST'); slim = last ? JSON.parse(last) : {}; }
  cache.put('Q_DATA', JSON.stringify(slim), 90);
  return slim;
}

// ---------- state: one JSON split over a few properties ----------
function qLoad_(all) {
  all = all || PropertiesService.getScriptProperties().getProperties();
  const n = Number(all.QS_N || 0);
  let s = '';
  for (let i = 0; i < n; i++) s += all['QS_' + i] || '';
  try { if (s) return JSON.parse(s); } catch (e) { }
  return QCore.emptyState('');
}
function qSave_(state) {
  const props = PropertiesService.getScriptProperties();
  const oldN = Number(props.getProperty('QS_N') || 0);
  const s = JSON.stringify(state), obj = {};
  let n = 0;
  for (let i = 0; i < s.length; i += Q_CHUNK) obj['QS_' + (n++)] = s.slice(i, i + Q_CHUNK);
  obj.QS_N = String(n);
  props.setProperties(obj);
  for (let i = n; i < oldN; i++) props.deleteProperty('QS_' + i);
  CacheService.getScriptCache().remove('Q_PUB');
}

// tickets that finished go to the "الطابور" sheet (and the daily counters)
function qArchive_(events, cfg) {
  const finals = (events || []).filter(function (e) { return e.type === 'final'; });
  if (!finals.length) return;
  const names = {};
  cfg.barbers.forEach(function (b) { names[b.id] = b.name; });
  const svc = {};
  cfg.services.forEach(function (s) { svc[s.id] = s.name; });
  const fmt = function (ms) { return ms ? Utilities.formatDate(new Date(ms), TZ, 'HH:mm') : ''; };
  const rows = finals.map(function (e) {
    const t = e.t;
    const start = t.j2 || t.j;
    return [
      Utilities.formatDate(new Date(t.j), TZ, 'yyyy-MM-dd'), t.n, clean_(t.nm, 30), t.ph ? "'" + t.ph : '', names[t.b] || t.b,
      (t.s || []).map(function (s) { return svc[s] || s; }).join(' + '), Q_SOURCE_AR[t.o] || t.o, Q_STATUS_AR[t.st] || t.st,
      fmt(t.j), fmt(t.c), fmt(t.a), fmt(t.f),
      t.a ? Math.round((t.a - start) / 60000) : '', t.a && t.st === 'done' ? Math.round((t.f - t.a) / 60000) : ''
    ];
  });
  try {
    const sh = qSheet_();
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, QUEUE_HEADERS.length).setValues(rows);
    finals.forEach(function (e) { if (e.t.st === 'done') count_('qdone'); });
  } catch (err) { }
}
function qSheet_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(QUEUE_SHEET);
  if (!sh) {
    sh = ss.insertSheet(QUEUE_SHEET, 1);
    sh.setRightToLeft(true);
    sh.appendRow(QUEUE_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, QUEUE_HEADERS.length).setFontWeight('bold').setBackground('#1b1a18').setFontColor('#c9a46a');
    sh.setColumnWidths(1, QUEUE_HEADERS.length, 110);
  }
  return sh;
}

// ---------- barber codes ----------
function qSalt_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('Q_SALT');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('Q_SALT', s); }
  return s;
}
function qHex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function qSha_(s) { return qHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
function qHmac_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, qSalt_())).replace(/=+$/, ''); }
function qPinHash_(bid, pin) { return qSha_(bid + ':' + pin + ':' + qSalt_()); }
function qToken_(bid, pinHash) {
  const exp = Date.now() + Q_TOKEN_DAYS * 864e5;
  return bid + '.' + exp + '.' + qHmac_(bid + '.' + exp + '.' + pinHash);
}
function qCheckToken_(tok) {
  const m = String(tok || '').match(/^([^.]+)\.(\d+)\.([\w-]+)$/);
  if (!m || Number(m[2]) < Date.now()) return null;
  const pinHash = PropertiesService.getScriptProperties().getProperty('PIN_' + m[1]);
  if (!pinHash) return null;
  return qHmac_(m[1] + '.' + m[2] + '.' + pinHash) === m[3] ? m[1] : null;
}
// the admin panel proves itself with a key whose fingerprint is saved in data.json (only the admin can change that file)
function qIsAdmin_(key) {
  if (!key || String(key).length < 20) return false;
  const h = qSha_(String(key));
  if ((qData_().queue || {}).adminHash === h) return true;
  return (qData_(true).queue || {}).adminHash === h;
}

// ---------- reading ----------
function qGet_(p) {
  const data = qData_(), cfg = QCore.config(data), clk = qClock_();
  if (p.q === 'pub') {
    const cache = CacheService.getScriptCache();
    const c = cache.get('Q_PUB');
    if (c) return JSON.parse(c);
    const state = qLoad_();
    QCore.tick(state, cfg, clk);     // a fresh look without saving (saving happens on every action)
    const out = { ok: true, pub: QCore.publicView(state, cfg, clk) };
    cache.put('Q_PUB', JSON.stringify(out), 4);
    return out;
  }
  if (p.q === 'tk') {
    const state = qLoad_();
    QCore.tick(state, cfg, clk);
    const t = QCore.findT(state, String(p.i || ''));
    if (!t || t.k !== String(p.k || '')) return { ok: false, error: 'ticket', pub: QCore.publicView(state, cfg, clk) };
    return { ok: true, tk: QCore.ticketView(state, cfg, clk, t), pub: QCore.publicView(state, cfg, clk) };
  }
  if (p.q === 'team') {   // which barbers have a code set (for the barber sign-in page)
    const all = PropertiesService.getScriptProperties().getProperties();
    return { ok: true, barbers: cfg.barbers.map(function (b) { return { id: b.id, hasPin: !!all['PIN_' + b.id] }; }) };
  }
  return { ok: false, error: 'q' };
}

// ---------- writing ----------
function qPost_(d) {
  const clk0 = qClock_();
  // barber sign-in (no queue change)
  if (d.kind === 'qb' && d.op === 'login') {
    const bid = String(d.b || ''), cache = CacheService.getScriptCache(), key = 'PINFAIL_' + bid;
    const fails = Number(cache.get(key) || 0);
    if (fails >= Q_PIN_TRIES) return { ok: false, error: 'locked' };
    const stored = PropertiesService.getScriptProperties().getProperty('PIN_' + bid);
    if (!stored) return { ok: false, error: 'nopin' };
    if (qPinHash_(bid, String(d.pin || '')) !== stored) { cache.put(key, String(fails + 1), 900); return { ok: false, error: 'pin', left: Q_PIN_TRIES - fails - 1 }; }
    cache.remove(key);
    return { ok: true, token: qToken_(bid, stored), b: bid };
  }

  let who = null, admin = false;
  if (d.kind === 'qb') { who = qCheckToken_(d.token); if (!who) return { ok: false, error: 'auth' }; }
  if (d.kind === 'qa') {
    if (!qIsAdmin_(d.key)) return { ok: false, error: 'auth' };
    admin = true;
    if (d.op === 'setpin') {
      const pin = String(d.pin || '');
      const props = PropertiesService.getScriptProperties();
      if (!d.b) return { ok: false, error: 'b' };
      if (pin === '') { props.deleteProperty('PIN_' + d.b); return { ok: true }; }
      if (!/^\d{4,8}$/.test(pin)) return { ok: false, error: 'pinfmt' };
      props.setProperty('PIN_' + d.b, qPinHash_(String(d.b), pin));
      CacheService.getScriptCache().remove('PINFAIL_' + d.b);
      return { ok: true };
    }
    if (d.op === 'pins') {
      const all = PropertiesService.getScriptProperties().getProperties();
      return { ok: true, pins: Object.keys(all).filter(function (k) { return k.indexOf('PIN_') === 0; }).map(function (k) { return k.slice(4); }) };
    }
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return { ok: false, error: 'busy' };
  try {
    const data = qData_(), cfg = QCore.config(data), clk = qClock_();
    const state = qLoad_();
    const a = d.a || {};
    let res;
    const readOnly = d.op === 'view' || d.op === 'overview';
    if (d.kind === 'q') {
      if (['join', 'onway', 'here', 'leave'].indexOf(a.op) < 0) return { ok: false, error: 'op' };
      if (a.op === 'join' && a.hp) return { ok: false, error: 'svc' };   // the hidden field was filled = a robot
      res = QCore.act(state, cfg, clk, a, { uid: qUid_ });
    } else if (readOnly) {
      res = { ok: true, ev: QCore.tick(state, cfg, clk) };
    } else {
      if (d.kind === 'qa' && d.op === 'reset') {
        const ev = [];
        state.t.forEach(function (t) { if (QCore.ACTIVE[t.st] || t.st === 'chair' || t.st === 'sched') { t.st = 'expired'; t.f = clk.ms; ev.push({ type: 'final', t: t }); } });
        state.t = [];
        res = { ok: true, ev: ev };
      } else {
        a.b = who || String(a.b || '');
        if (['join', 'onway', 'here', 'leave'].indexOf(a.op) >= 0) return { ok: false, error: 'op' };
        res = QCore.act(state, cfg, clk, a, { uid: qUid_ });
      }
    }
    const changed = !readOnly || (res.ev && res.ev.length);
    if (changed) qSave_(state);
    if (res.ev && res.ev.length) qArchive_(res.ev, cfg);
    if (d.kind === 'q' && a.op === 'join' && res.ok) count_('queue');

    const out = { ok: res.ok, error: res.err || undefined, called: res.called || undefined };
    if (d.kind === 'q') {
      if (res.t) out.tk = QCore.ticketView(state, cfg, clk, res.t);
      if (res.t && a.op === 'join') out.k = res.t.k;
      out.pub = QCore.publicView(state, cfg, clk);
    } else if (d.kind === 'qb') {
      out.view = QCore.barberView(state, cfg, clk, who);
    } else {
      out.views = cfg.barbers.map(function (b) { return QCore.barberView(state, cfg, clk, b.id); });
      out.pub = QCore.publicView(state, cfg, clk);
    }
    return out;
  } catch (err) {
    return { ok: false, error: String(err) };
  } finally {
    lock.releaseLock();
  }
}
function qUid_(n) { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, n); }

// every 5 minutes: calls that ran out become no-shows, timed bookings join the line, a new day starts clean
function qCron_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const cfg = QCore.config(qData_()), clk = qClock_(), state = qLoad_();
    const day = state.day, n = state.t.length;
    const ev = QCore.tick(state, cfg, clk);
    if (ev.length || state.day !== day || state.t.length !== n) { qSave_(state); qArchive_(ev, cfg); }
  } finally { lock.releaseLock(); }
}

function qSetup_() {
  qSheet_();
  qSalt_();
  const has = ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'qCron_'; });
  if (!has) ScriptApp.newTrigger('qCron_').timeBased().everyMinutes(5).create();
}
