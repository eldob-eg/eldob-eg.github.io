// Orders come from the Google Sheet the site already writes to (fada/backend/Code.gs).
import { settings } from '../db.js';
import { secret } from '../secrets.js';

export const STATUS_AR = { new: 'جديد', confirmed: 'اتأكد', crafting: 'بيتصنع', shipped: 'اتشحن', delivered: 'اتسلم', cancelled: 'اتلغى' };
const url = () => settings().orders.url;
export const ordersReady = () => !!(url() && secret('ordersKey'));

export async function listOrders(limit = 100) {
  if (!ordersReady()) throw new Error('شيت الطلبات مش متوصل: حط لينك الشيت وكلمة السر في الإعدادات');
  const r = await fetch(`${url()}?action=orders&limit=${limit}&key=${encodeURIComponent(secret('ordersKey'))}`, { redirect: 'follow' });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error === 'key' ? 'كلمة سر شيت الطلبات غلط' : 'الشيت رجّع خطأ: ' + j.error);
  return j.orders;
}

export async function getOrder(id) {
  const all = await listOrders(300);
  return all.find(o => String(o.id).toLowerCase() === String(id).toLowerCase()) || null;
}

export async function setOrderStatus(id, status) {
  if (!STATUS_AR[status]) throw new Error('حالة غير معروفة');
  const r = await fetch(url(), { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ kind: 'status', key: secret('ordersKey'), id, status }) });
  const j = await r.json();
  if (!j.ok) throw new Error('ما اتغيرتش الحالة: ' + (j.error || ''));
  return j;
}

/** public tracking, same check the site's track page does (order id + phone) */
export async function trackOrder(id, phone) {
  if (!url()) throw new Error('شيت الطلبات مش متوصل');
  const r = await fetch(`${url()}?action=track&id=${encodeURIComponent(id)}&phone=${encodeURIComponent(phone)}`, { redirect: 'follow' });
  return r.json();
}
