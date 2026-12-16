import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Data lives outside the code folder on the laptop (the installer writes its place into .datadir),
// so downloading a new version never touches the company's data.
const DATADIR_FILE = path.join(ROOT, '.datadir');
export const DATA_DIR = process.env.FADA_DATA_DIR ? path.resolve(process.env.FADA_DATA_DIR)
  : fs.existsSync(DATADIR_FILE) ? fs.readFileSync(DATADIR_FILE, 'utf8').trim()
  : path.join(ROOT, 'data');
export const FILES_DIR = path.join(DATA_DIR, 'files');
export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const ASSETS_DIR = path.join(ROOT, 'assets');
export const PORT = Number(process.env.PORT || 8787);
export const HOST = process.env.HOST || '127.0.0.1';
export const TZ = 'Africa/Cairo';

for (const d of [DATA_DIR, FILES_DIR, BACKUP_DIR]) fs.mkdirSync(d, { recursive: true });

/** Defaults for settings the CEO can change from the panel. */
export const DEFAULT_SETTINGS = {
  company: { name: 'فضة', nameEn: 'Fada', ceoName: 'الـ CEO' },
  budget: { monthlyUsd: 50, dailyUsd: 5, warnAt: 0.8 },
  models: { default: 'claude-opus-5-5' },
  reviewerGate: true,
  schedule: {
    morningReport: '09:00', eveningReport: '23:00', silverCheck: '10:30', salesFollowup: '13:00',
    inventoryCheck: '11:00', reviewsCheck: '18:00', weeklyFinance: 'sun 10:00', monthlyPlan: '25 12:00',
  },
  site: { owner: 'eldob-eg', repo: 'eldob-eg.github.io', branch: 'main', folder: 'fada/', url: 'https://eldob-eg.github.io/fada/' },
  orders: { url: '', pollMinutes: 10 },
  whatsapp: { phoneNumberId: '', businessId: '', verifyToken: '' },
  meta: { pageId: '', igUserId: '' },
  publicUrl: '',
  quietHours: { from: '01:00', to: '08:00' },
  // what each action needs: 'ask' = waits for the CEO, 'auto' = runs on its own
  policy: {
    publish_product: 'ask', update_prices: 'ask', product_visibility: 'ask', publish_post: 'ask', reply_comment: 'ask',
    customer_reply: 'auto', customer_discount: 'ask', refund: 'ask', cancel_order: 'ask', order_status: 'auto',
    broadcast: 'ask', purchase: 'ask', ad_spend: 'ask', hire_agent: 'ask', change_agent: 'ask', publish_review: 'ask',
    inventory_update: 'auto', ledger_entry: 'auto',
  },
};

export const ACTION_LABELS = {
  publish_product: 'نشر منتج على الموقع', update_prices: 'تغيير أسعار', product_visibility: 'إظهار أو إخفاء منتج',
  publish_post: 'نشر بوست أو فيديو', reply_comment: 'الرد على كومنت قدام الناس', customer_reply: 'الرد على رسايل العملاء',
  customer_discount: 'خصم أو استثناء لعميل', refund: 'استرجاع فلوس', cancel_order: 'إلغاء طلب', order_status: 'تحديث حالة طلب',
  broadcast: 'رسايل عروض جماعية', purchase: 'طلب شرا', ad_spend: 'صرف على إعلانات', hire_agent: 'تعيين موظف جديد',
  change_agent: 'تعديل أو وقف موظف', publish_review: 'نشر ريفيو', inventory_update: 'تحديث المخزون', ledger_entry: 'تسجيل في الحسابات',
};
