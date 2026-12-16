// The company's clock (Cairo time): daily reports, checks, publishing posts on time, new orders.
import { all, get, run, settings, kvGet, kvSet, logEvent, backup } from './db.js';
import { agent } from './agents/store.js';
import { createTask } from './tasks.js';
import { notifyCEO, flushQuietQueue } from './push.js';
import { file as getFile } from './files.js';
import * as meta from './integrations/meta.js';
import * as orders from './integrations/orders.js';
import { cairoDate, cairoHM, cairoWeekday, clip, egp } from './util.js';

// what each scheduled job asks of its employee
const JOBS = {
  morningReport: { agent: 'chief', title: 'تقرير الصبح', input: 'اعمل تقرير الصبح للـ CEO: الطلبات الجديدة، اللي مستني موافقته، اللي هيتعمل النهارده (مواعيد النشر، الطلبات اللي بتتصنع)، وأي مشكلة. ابعته بـ report_to_ceo. قصير ومرتب.' },
  eveningReport: { agent: 'chief', title: 'تقرير آخر اليوم', input: 'اعمل تقرير آخر اليوم للـ CEO: اتعمل إيه النهارده، اتباع كام، كام رسالة عملاء، اتصرف كام على الموظفين، وإيه اللي مستنيه. ابعته بـ report_to_ceo. قصير.' },
  silverCheck: { agent: 'pricer', title: 'سعر الفضة النهارده', input: 'شوف سعر جرام الفضة النهارده في مصر وسجّله، وقارنه بآخر مرة اتحطت فيها الأسعار. لو محتاجين نغيّر أسعار، اقترح التغيير.' },
  salesFollowup: { agent: 'sales', title: 'متابعة العملاء', input: 'راجع العملاء اللي سألوا في آخر 3 أيام وما طلبوش، والعملاء القدام اللي عندهم مناسبة قريبة، واقترح رسايل متابعة.' },
  inventoryCheck: { agent: 'inventory', title: 'مراجعة المخزون والورشة', input: 'راجع المخزون مقابل الطلبات المفتوحة، ونبّه على أي حاجة قربت تخلص أو أي طلب متأخر في الورشة.' },
  reviewsCheck: { agent: 'reputation', title: 'الكومنتات والريفيوهات', input: 'راجع الكومنتات الجديدة واقترح ردود، واقترح طلب ريفيو من العملاء اللي طلباتهم وصلت من 3 لـ 5 أيام.' },
  weeklyFinance: { agent: 'accountant', title: 'التقرير المالي الأسبوعي', input: 'اعمل التقرير المالي للأسبوع اللي فات وابعته للـ CEO.' },
  monthlyPlan: { agent: 'marketing', title: 'خطة الشهر الجاي', input: 'اعمل خطة التسويق للشهر الجاي (ومواسمه)، ووزّع الشغل على الفريق، وابعت الخطة للـ CEO.' },
};

/** "09:00" daily · "sun 10:00" weekly · "25 12:00" monthly */
function due(spec, now = new Date()) {
  const s = String(spec || '').trim().toLowerCase();
  const hm = cairoHM(now);
  let m;
  if ((m = s.match(/^(\d{2}:\d{2})$/))) return hm === m[1];
  if ((m = s.match(/^(sun|mon|tue|wed|thu|fri|sat)\s+(\d{2}:\d{2})$/))) return cairoWeekday(now) === m[1] && hm === m[2];
  if ((m = s.match(/^(\d{1,2})\s+(\d{2}:\d{2})$/))) return Number(cairoDate(now).slice(8)) === Number(m[1]) && hm === m[2];
  return false;
}

function once(key) {
  const k = `ran:${key}:${cairoDate()}`;
  if (kvGet(k)) return false;
  kvSet(k, true);
  return true;
}

export async function tick(now = new Date()) {
  const sched = settings().schedule;
  for (const [job, def] of Object.entries(JOBS)) {
    if (!due(sched[job], now) || !agent(def.agent)?.enabled || !once(job)) continue;
    createTask({ agent_id: def.agent, title: def.title, input: def.input, created_by: 'system', priority: 4 });
  }
  // custom employees hired by HR can have a daily time
  for (const a of all(`SELECT id, name FROM agents WHERE custom=1 AND enabled=1`)) {
    const spec = kvGet(`schedule:${a.id}`);
    if (spec?.at && due(spec.at, now) && once(`custom:${a.id}`)) createTask({ agent_id: a.id, title: spec.title || 'الشغل اليومي', input: spec.input || 'اعمل شغلك اليومي.', created_by: 'system', priority: 5 });
  }
  if (cairoHM(now) === '03:30' && once('backup')) { try { backup(); } catch (e) { console.error('[backup]', e.message); } }
  await flushQuietQueue().catch(() => {});
  await publishDue().catch(e => console.error('[publish]', e.message));
  const every = Math.max(2, Number(settings().orders.pollMinutes) || 10);
  if (orders.ordersReady() && Date.now() - (kvGet('ordersPolledAt') || 0) > every * 60e3) {
    kvSet('ordersPolledAt', Date.now());
    await pollOrders().catch(e => console.error('[orders]', e.message));
  }
}

/** scheduled posts whose time has come */
export async function publishDue() {
  const due = all(`SELECT * FROM content WHERE status='scheduled' AND scheduled_at <= ? ORDER BY scheduled_at LIMIT 5`, new Date().toISOString());
  for (const c of due) {
    run(`UPDATE content SET status='publishing' WHERE id=?`, c.id);
    const platforms = JSON.parse(c.platforms || '[]'), media = JSON.parse(c.media || '[]');
    const results = {}, errors = [];
    for (const p of platforms) {
      try {
        if (p === 'instagram') results.instagram = await meta.publishInstagram({ caption: c.caption, media });
        else if (p === 'facebook') results.facebook = await meta.publishFacebook({ caption: c.caption, media });
        else if (p === 'tiktok') {
          results.tiktok = 'manual';
          await notifyCEO({ title: 'تيك توك: جاهز تنزّله', body: 'الفيديو والكابشن مستنيينك. افتح وانسخ ونزّل من تطبيق تيك توك.', url: `/#/content/${c.id}`, urgent: true, type: 'content' });
        }
      } catch (e) { errors.push(`${p}: ${e.message}`); }
    }
    run(`UPDATE content SET status=?, result=? WHERE id=?`, errors.length && Object.keys(results).length === 0 ? 'failed' : 'published', JSON.stringify({ results, errors }), c.id);
    if (errors.length) await notifyCEO({ title: 'بوست ما نزلش', body: errors.join(' · '), url: `/#/content/${c.id}`, urgent: true, type: 'error' });
    else logEvent('social', 'published', `نزل: ${clip(c.caption, 60)}`, `content:${c.id}`);
  }
}

/** new website orders → the CEO knows, the orders employee starts */
export async function pollOrders() {
  const list = await orders.listOrders(60);
  const first = !get('SELECT id FROM orders_seen LIMIT 1');
  for (const o of list.slice().reverse()) {
    if (get('SELECT id FROM orders_seen WHERE id=?', o.id)) continue;
    run('INSERT INTO orders_seen(id,status) VALUES(?,?)', o.id, o.status);
    if (first || o.status !== 'new') continue;
    await notifyCEO({ title: `طلب جديد ${o.id} — ${egp(o.total)}`, body: `${o.name} · ${o.gov} · ${clip(String(o.items).split('\n')[0], 60)}`, url: '/#/orders', type: 'order' });
    if (agent('orders')?.enabled) createTask({ agent_id: 'orders', title: `طلب جديد ${o.id}`, created_by: 'system', priority: 2, input: `وصل طلب جديد من الموقع:\n${JSON.stringify(o, null, 1)}\n\nأكّده مع العميل على الواتساب (التفاصيل وكلام النقش بالظبط) وكمّل الخطوات.` });
  }
}

let timer = null;
export function startScheduler() {
  const loop = () => tick().catch(e => console.error('[tick]', e));
  // align to the start of each minute
  setTimeout(() => { loop(); timer = setInterval(loop, 60e3); }, 60e3 - (Date.now() % 60e3) + 500);
}
export const stopScheduler = () => clearInterval(timer);
export { JOBS, due };
