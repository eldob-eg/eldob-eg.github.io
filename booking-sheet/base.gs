/**
 * El-Dob — شيت الحجوزات
 * ---------------------------------------------
 * الكود ده بيستقبل الحجوزات من الموقع ويكتب كل حجز في سطر جديد.
 * الصقه في: Extensions ← Apps Script ← Code.gs ، وبعدين Deploy ← Web app.
 * ⚠️ الملف ده بيتعمل لوحده من base.gs + queue.gs + queue/core.js (booking-sheet/build.js) — عدّل الملفات دي مش ده.
 */

// لو الكود مش جوه الشيت نفسه، حط هنا الـ ID بتاع الشيت (الجزء اللي بين /d/ و /edit في اللينك)
const SPREADSHEET_ID = '1crQZbPEI0M5xB8YjiOOfjwTQR5kqbmUB-JiBleiioac';
const SHEET_NAME = 'الحجوزات';
const HEADERS = ['وقت التسجيل', 'الاسم', 'الموبايل', 'يوم الحجز', 'الساعة', 'عدد الأفراد', 'الحلاق', 'الحالة', 'ملاحظات'];
const STATUSES = ['جديد', 'اتأكد', 'حضر', 'ما جاش', 'اتلغى'];

// عداد الزيارات: أرقام بس، من غير أي بيانات عن الناس
const STATS_NAME = 'الإحصائيات';
const EVENTS = ['visit', 'whatsapp', 'instapay', 'vodafone', 'location', 'booking', 'proof', 'instagram', 'facebook', 'tiktok', 'review', 'share', 'install', 'groom', 'product', 'offer', 'feedback', 'queue', 'qdone'];
const EVENT_LABELS = ['التاريخ', 'زيارات', 'واتساب', 'إنستاباي', 'فودافون كاش', 'لوكيشن', 'حجوزات', 'Screenshot الدفع', 'إنستجرام', 'فيسبوك', 'تيك توك', 'تقييم جوجل', 'مشاركة', 'تثبيت', 'طلبات العرسان', 'طلبات منتجات', 'دوسات العرض', 'آراء من الموقع', 'خدوا دور أونلاين', 'حلقوا من الطابور'];

// آراء العملاء اللي بيكتبوها من الموقع: بتستنى موافقتك من لوحة الأدمن قبل ما تظهر
const REVIEWS_NAME = 'آراء العملاء';
const REVIEW_HEADERS = ['وقت التسجيل', 'الاسم', 'التقييم', 'الرأي', 'ID'];

const GROOM_NAME = 'طلبات العرسان';
const GROOM_HEADERS = ['وقت التسجيل', 'الاسم', 'الموبايل', 'المناسبة', 'التاريخ', 'عدد الأفراد', 'المكان', 'ملاحظات', 'Deposit', 'الحالة'];
const GROOM_STATUSES = ['جديد', 'مستني الـ Deposit', 'الـ Deposit اتدفع', 'اتكلمنا', 'اتأكد', 'اتلغى'];
const TZ = 'Africa/Cairo';

function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return reply_({ ok: false, error: 'json' }); }
  if (d.kind === 'q' || d.kind === 'qb' || d.kind === 'qa') return reply_(qPost_(d));   // الطابور الأونلاين
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (d.kind === 'event') { count_(d.event); return reply_({ ok: true }); }
    if (d.kind === 'review') {
      if (d.hp) return reply_({ ok: true });            // اتملت الخانة المخفية = روبوت
      const name = clean_(d.name, 40), text = clean_(d.text, 300);
      const stars = Math.max(1, Math.min(5, Math.round(Number(d.stars) || 0)));
      if (!name || text.length < 3 || !Number(d.stars)) return reply_({ ok: false, error: 'missing' });
      const id = Utilities.getUuid().slice(0, 12);
      reviews_().appendRow([new Date(), name, stars, text, id]);
      count_('feedback');
      return reply_({ ok: true });
    }
    if (d.kind === 'groom') {
      if (!d.name || !d.phone) return reply_({ ok: false, error: 'missing' });
      groom_().appendRow([new Date(), clean_(d.name), "'" + clean_(d.phone).replace(/^'/, ''), clean_(d.type), clean_(d.date),
        clean_(d.count), clean_(d.place), clean_(d.notes), clean_(d.deposit), d.deposit ? 'مستني الـ Deposit' : 'جديد']);
      count_('groom');
      return reply_({ ok: true });
    }
    if (!d.name || !d.phone) return reply_({ ok: false, error: 'missing' });
    count_('booking');

    const sh = sheet_();
    sh.appendRow([
      new Date(),
      clean_(d.name),
      "'" + clean_(d.phone).replace(/^'/, ''),   // يفضل نص عشان الصفر اللي في الأول ما يضيعش
      clean_(d.day),
      clean_(d.time),
      clean_(d.count),
      clean_(d.barber || 'أي حد'),
      'جديد',
      ''
    ]);
    return reply_({ ok: true });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// فتح اللينك في المتصفح بيقول إن الشيت شغال
function doGet(e) {
  if (e && e.parameter && e.parameter.q) return reply_(qGet_(e.parameter));   // الطابور الأونلاين
  if (e && e.parameter && e.parameter.stats) return reply_({ ok: true, days: statsDays_(Number(e.parameter.days) || 60) });
  if (e && e.parameter && e.parameter.reviews) return reply_({ ok: true, reviews: reviewsList_(100) });
  return reply_({ ok: true, service: 'El-Dob bookings' });
}

// شغّل الدالة دي مرة واحدة من جوه Apps Script عشان تجهّز الشيت وتدّي الإذن
function setup() {
  sheet_();
  stats_();
  groom_();
  reviews_();
  qSetup_();
}

function sheet_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
    sh.setRightToLeft(true);
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold').setBackground('#1b1a18').setFontColor('#c9a46a');
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.setColumnWidths(1, HEADERS.length, 140);
    // قايمة الحالة: جديد / اتأكد / حضر / ما جاش / اتلغى
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
    sh.getRange(2, 8, 999, 1).setDataValidation(rule);
  }
  return sh;
}

function stats_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(STATS_NAME);
  if (!sh) {
    sh = ss.insertSheet(STATS_NAME);
    sh.setRightToLeft(true);
    sh.appendRow(EVENT_LABELS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, EVENT_LABELS.length).setFontWeight('bold').setBackground('#1b1a18').setFontColor('#c9a46a');
    sh.getRange('A:A').setNumberFormat('@');
  }
  // لو اتضافت أعمدة جديدة للعداد، حدّث العناوين
  if (sh.getLastColumn() < EVENT_LABELS.length) {
    sh.getRange(1, 1, 1, EVENT_LABELS.length).setValues([EVENT_LABELS])
      .setFontWeight('bold').setBackground('#1b1a18').setFontColor('#c9a46a');
  }
  return sh;
}

function groom_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(GROOM_NAME);
  if (!sh) {
    sh = ss.insertSheet(GROOM_NAME, 1);
    sh.setRightToLeft(true);
    sh.appendRow(GROOM_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, GROOM_HEADERS.length).setFontWeight('bold').setBackground('#1b1a18').setFontColor('#c9a46a');
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.setColumnWidths(1, GROOM_HEADERS.length, 140);
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(GROOM_STATUSES, true).build();
    sh.getRange(2, GROOM_HEADERS.length, 999, 1).setDataValidation(rule);
  }
  return sh;
}

function reviews_() {
  const ss = SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(REVIEWS_NAME);
  if (!sh) {
    sh = ss.insertSheet(REVIEWS_NAME);
    sh.setRightToLeft(true);
    sh.appendRow(REVIEW_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, REVIEW_HEADERS.length).setFontWeight('bold').setBackground('#1b1a18').setFontColor('#c9a46a');
    sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm');
    sh.setColumnWidth(4, 420);
  }
  return sh;
}

// آخر الآراء (الأحدث الأول) عشان لوحة الأدمن تعرضها وإنت توافق أو تخفي
function reviewsList_(n) {
  const sh = reviews_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - n + 1);
  return sh.getRange(from, 1, last - from + 1, REVIEW_HEADERS.length).getValues().map(function (r) {
    return { date: r[0] instanceof Date ? Utilities.formatDate(r[0], TZ, 'yyyy-MM-dd HH:mm') : String(r[0]), name: String(r[1]), stars: Number(r[2]) || 5, text: String(r[3]), id: String(r[4]) };
  }).filter(function (r) { return r.id; }).reverse();
}

// بيزوّد العدد في سطر النهارده (سطر لكل يوم)
function count_(ev) {
  const col = EVENTS.indexOf(ev);
  if (col < 0) return;
  const sh = stats_();
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  let row = sh.getLastRow();
  if (row < 2 || String(sh.getRange(row, 1).getDisplayValue()) !== today) {
    const blank = [today].concat(EVENTS.map(function () { return 0; }));
    sh.appendRow(blank);
    row = sh.getLastRow();
  }
  const cell = sh.getRange(row, col + 2);
  cell.setValue((Number(cell.getValue()) || 0) + 1);
}

function statsDays_(n) {
  const sh = stats_();
  const last = sh.getLastRow();
  if (last < 2) return [];
  const from = Math.max(2, last - Math.min(n, 400) + 1);
  return sh.getRange(from, 1, last - from + 1, EVENTS.length + 1).getDisplayValues().map(function (r) {
    const o = { date: r[0] };
    EVENTS.forEach(function (k, i) { o[k] = Number(r[i + 1]) || 0; });
    return o;
  });
}

// يمنع أي حد يكتب معادلات في الشيت، ويقصّر النص الطويل
function clean_(v, max) {
  let s = String(v == null ? '' : v).trim().slice(0, max || 120);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
