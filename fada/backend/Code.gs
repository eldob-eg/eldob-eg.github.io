/**
 * FADA — شيت الطلبات
 * ---------------------------------------------
 * الكود ده بيستقبل الطلبات من الموقع، ويديها رقم، ويكتبها في الشيت،
 * ويبعتلك إيميل بكل طلب جديد، ويرد على صفحة "تابع طلبك".
 *
 * الإعداد (مرة واحدة):
 * 1) اعمل Google Sheet جديد، وادخل Extensions ← Apps Script، وامسح اللي هناك والصق الكود ده.
 * 2) غيّر NOTIFY_EMAIL و ADMIN_KEY اللي تحت.
 * 3) من فوق اختار الدالة setup ودوس Run، ووافق على الصلاحيات.
 * 4) Deploy ← New deployment ← Web app:
 *      Execute as: Me    ·    Who has access: Anyone
 *    وانسخ لينك الـ Web app وحطه في لوحة التحكم ← الإعدادات ← لينك شيت الطلبات.
 * 5) لو عدّلت الكود بعد كده: Deploy ← Manage deployments ← Edit ← Version: New version.
 */

const NOTIFY_EMAIL = 'Fada.crafted.for.you@gmail.com';   // الإيميل اللي بيوصله كل طلب جديد
const ADMIN_KEY = 'غيّر-الكلمة-دي';                       // كلمة سر لوحة التحكم عشان تشوف الطلبات وتغيّر حالتها
const SITE_URL = 'https://eldob-eg.github.io/fada/';      // لينك الموقع (بيتحط في الإيميل)
const SPREADSHEET_ID = '';                                 // سيبه فاضي لو الكود جوه الشيت نفسه
const SHEET_NAME = 'الطلبات';
const TZ = 'Africa/Cairo';

const HEADERS = ['التاريخ', 'رقم الطلب', 'الحالة', 'الاسم', 'الموبايل', 'المحافظة', 'العنوان', 'المنتجات', 'النقش', 'الهدية',
  'المجموع', 'الشحن', 'الإجمالي', 'الدفع', 'ملاحظات', 'السجل', 'JSON'];
const COL = Object.fromEntries(HEADERS.map((h, i) => [h, i + 1]));
const STATUS = { new: 'جديد', confirmed: 'اتأكد', crafting: 'بيتصنع', shipped: 'اتشحن', delivered: 'اتسلم', cancelled: 'اتلغى' };
const STATUS_KEY = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [v, k]));

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.kind === 'order') return reply_(newOrder_(d));
    if (d.kind === 'status') {
      if (d.key !== ADMIN_KEY) return reply_({ ok: false, error: 'key' });
      return reply_(setStatus_(String(d.id || ''), String(d.status || '')));
    }
    return reply_({ ok: false, error: 'kind' });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'track') return reply_(track_(String(p.id || ''), String(p.phone || '')));
  if (p.action === 'orders') {
    if (p.key !== ADMIN_KEY) return reply_({ ok: false, error: 'key' });
    return reply_({ ok: true, orders: list_(Number(p.limit) || 200) });
  }
  return reply_({ ok: true, service: 'FADA orders' });
}

// شغّلها مرة واحدة من جوه Apps Script عشان تجهّز الشيت وتدّي الإذن بالإيميل
function setup() {
  sheet_();
  MailApp.getRemainingDailyQuota();
}

/* ───────── orders ───────── */
function newOrder_(d) {
  if (d.hp) return { ok: true, id: 'FD-000000-0000' };                  // اتملت الخانة المخفية = روبوت
  const c = d.customer || {};
  if (!c.name || !c.phone || !c.address || !Array.isArray(d.items) || !d.items.length) return { ok: false, error: 'missing' };
  const sh = sheet_();
  const id = newId_(sh);
  const now = new Date();
  const items = d.items.slice(0, 30).map(i => {
    const opts = (i.opts || []).map(o => `${o.group_ar || o.group}: ${o.value_ar || o.value}`).join(' · ');
    return `${i.qty} × ${i.name_ar || i.name}${opts ? ' (' + opts + ')' : ''} — ${i.total} ج`;
  }).join('\n');
  const engr = d.items.map(i => i.engr_text ? `${i.name_ar || i.name}: ${i.engr_text}` : '').filter(String).join('\n');
  const g = d.gift;
  const gift = g ? [
    g.occasion ? 'المناسبة: ' + g.occasion : '',
    g.date ? 'التسليم: ' + g.date : '',
    g.message ? 'الكارت: ' + g.message : '',
    g.hidePrice ? 'خبّي الأسعار' : '',
    g.recipient ? `يتبعت لـ: ${g.recipient.name} — ${g.recipient.phone} — ${g.recipient.gov} — ${g.recipient.address}` : '',
  ].filter(String).join('\n') : '';
  const history = [{ status: 'new', at: now.toISOString() }];
  sh.appendRow([now, id, STATUS.new, clean_(c.name, 80), "'" + clean_(c.phone, 20), clean_(c.gov, 40), clean_(c.address, 300),
    items, engr, gift, num_(d.subtotal), num_(d.shipping), num_(d.total), clean_(d.payment, 40), clean_(d.notes, 300),
    JSON.stringify(history), JSON.stringify(d).slice(0, 45000)]);
  try {
    if (NOTIFY_EMAIL) MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: `طلب جديد ${id} — ${c.name} — ${d.total} ج`,
      body: [`طلب جديد من الموقع: ${id}`, '', items, engr ? '\nالنقش:\n' + engr : '', gift ? '\n🎁 هدية:\n' + gift : '', '',
        `المجموع: ${d.subtotal} ج · الشحن: ${d.shipping} ج · الإجمالي: ${d.total} ج`, `الدفع: ${d.payment}`, '',
        `الاسم: ${c.name}`, `الموبايل: ${c.phone}`, `المحافظة: ${c.gov}`, `العنوان: ${c.address}`, d.notes ? 'ملاحظات: ' + d.notes : '',
        '', `واتساب العميل: https://wa.me/${waNum_(c.phone)}`, `متابعة الطلب: ${SITE_URL}track.html?id=${id}&phone=${encodeURIComponent(c.phone)}`].join('\n'),
    });
  } catch (_) {}
  return { ok: true, id };
}

function newId_(sh) {
  const day = Utilities.formatDate(new Date(), TZ, 'yyMMdd');
  const taken = new Set(sh.getLastRow() > 1 ? sh.getRange(2, COL['رقم الطلب'], sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : []);
  let id;
  do { id = `FD-${day}-${Math.floor(1000 + Math.random() * 9000)}`; } while (taken.has(id));
  return id;
}

function findRow_(sh, id) {
  if (sh.getLastRow() < 2) return 0;
  const ids = sh.getRange(2, COL['رقم الطلب'], sh.getLastRow() - 1, 1).getValues();
  for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]).toUpperCase() === id.toUpperCase()) return i + 2;
  return 0;
}

function track_(id, phone) {
  if (!id || !phone) return { ok: false };
  const sh = sheet_(), row = findRow_(sh, id);
  if (!row) return { ok: false };
  const r = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
  if (last10_(r[COL['الموبايل'] - 1]) !== last10_(phone)) return { ok: false };
  let history = [];
  try { history = JSON.parse(r[COL['السجل'] - 1] || '[]'); } catch (_) {}
  return { ok: true, id: r[1], status: STATUS_KEY[r[2]] || 'new', created: new Date(r[0]).toISOString(), items: String(r[COL['المنتجات'] - 1]), total: r[COL['الإجمالي'] - 1], history };
}

function setStatus_(id, status) {
  if (!STATUS[status]) return { ok: false, error: 'status' };
  const sh = sheet_(), row = findRow_(sh, id);
  if (!row) return { ok: false, error: 'not found' };
  sh.getRange(row, COL['الحالة']).setValue(STATUS[status]);
  logHistory_(sh, row, status);
  return { ok: true };
}

function logHistory_(sh, row, status) {
  const cell = sh.getRange(row, COL['السجل']);
  let h = [];
  try { h = JSON.parse(cell.getValue() || '[]'); } catch (_) {}
  if (!h.length || h[h.length - 1].status !== status) h.push({ status, at: new Date().toISOString() });
  cell.setValue(JSON.stringify(h));
}

// لما تغيّر الحالة بإيدك من الشيت، بيتسجل وقتها عشان يبان للعميل في "تابع طلبك"
function onEdit(e) {
  try {
    const sh = e.range.getSheet();
    if (sh.getName() !== SHEET_NAME || e.range.getColumn() !== COL['الحالة'] || e.range.getRow() < 2) return;
    const key = STATUS_KEY[e.range.getValue()];
    if (key) logHistory_(sh, e.range.getRow(), key);
  } catch (_) {}
}

function list_(limit) {
  const sh = sheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  const start = Math.max(2, sh.getLastRow() - limit + 1);
  const rows = sh.getRange(start, 1, sh.getLastRow() - start + 1, HEADERS.length).getValues();
  return rows.reverse().map(r => ({
    created: new Date(r[0]).toISOString(), id: r[1], status: STATUS_KEY[r[2]] || 'new', name: r[3], phone: String(r[4]).replace(/^'/, ''),
    gov: r[5], address: r[6], items: r[7], engraving: r[8], gift: r[9], subtotal: r[10], shipping: r[11], total: r[12], payment: r[13], notes: r[14],
  }));
}

/* ───────── helpers ───────── */
function sheet_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) { sh = ss.insertSheet(SHEET_NAME, 0); sh.setRightToLeft(true); }
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#111111').setFontColor('#f3f1ec');
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.setColumnWidths(1, HEADERS.length, 150);
    sh.setColumnWidth(COL['المنتجات'], 300);
    sh.getRange(2, 1, 999, HEADERS.length).setWrap(true).setVerticalAlignment('top');
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(Object.values(STATUS), true).build();
    sh.getRange(2, COL['الحالة'], 999, 1).setDataValidation(rule);
    sh.hideColumns(COL['السجل'], 2);
  }
  return sh;
}
const clean_ = (s, n) => String(s == null ? '' : s).replace(/^[=+\-@]/, "'$&").slice(0, n || 200);
const num_ = v => Number(v) || 0;
const last10_ = p => String(p).replace(/\D/g, '').slice(-10);
const waNum_ = p => '20' + last10_(p);
function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
