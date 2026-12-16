// Everything that leaves the company goes through here: the CEO's policy decides
// whether it runs on its own, goes to the reviewer first, or waits for the CEO.
import { all, get, run, j, settings, logEvent, kvSet } from './db.js';
import { ACTION_LABELS } from './config.js';
import { createTask, addChat } from './tasks.js';
import { notifyCEO } from './push.js';
import { agent, createAgent, updateAgent } from './agents/store.js';
import * as site from './integrations/site.js';
import * as orders from './integrations/orders.js';
import * as meta from './integrations/meta.js';
import { clip, fromCairo } from './util.js';

// kinds the reviewer looks at before the CEO (when the reviewer is switched on)
const REVIEWED = new Set(['publish_product', 'update_prices', 'publish_post', 'broadcast', 'reply_comment', 'publish_review', 'customer_discount']);

export const approval = id => {
  const a = get('SELECT * FROM approvals WHERE id=?', id);
  return a && { ...a, payload: j(a.payload, {}), preview: j(a.preview, {}), result: j(a.result, a.result) };
};
export const approvals = (status = 'pending', limit = 100) =>
  all(`SELECT * FROM approvals ${status === 'all' ? '' : 'WHERE status IN (' + status.split(',').map(() => '?').join(',') + ')'} ORDER BY id DESC LIMIT ?`,
    ...(status === 'all' ? [limit] : [...status.split(','), limit])).map(a => ({ ...a, payload: j(a.payload, {}), preview: j(a.preview, {}), result: j(a.result, a.result) }));

const policyOf = kind => settings().policy?.[kind] || 'ask';

/**
 * Called by employees' tools. Returns a short Arabic line for the employee.
 * auto  → executes now; ask → reviewer (if on) then CEO.
 */
export async function propose({ kind, agent_id, task_id, title, summary = '', payload, preview = {} }) {
  const reviewerOn = settings().reviewerGate && agent('reviewer')?.enabled && agent_id !== 'reviewer';
  const auto = policyOf(kind) === 'auto';
  const status = auto ? 'approved' : reviewerOn && REVIEWED.has(kind) ? 'review' : 'pending';
  const r = run(`INSERT INTO approvals(kind,agent_id,task_id,title,summary,payload,preview,status,decided_at) VALUES(?,?,?,?,?,?,?,?,?)`,
    kind, agent_id, task_id, clip(title, 200), clip(summary, 4000), JSON.stringify(payload), JSON.stringify(preview), status, auto ? new Date().toISOString() : null);
  const id = Number(r.lastInsertRowid);
  if (auto) {
    const res = await execute(id);
    return res.ok ? `اتنفذ على طول (مش محتاج موافقة): ${res.text}` : `حاولت أنفذ وفشل: ${res.text}`;
  }
  if (status === 'review') {
    createTask({ agent_id: 'reviewer', title: `راجع: ${clip(title, 120)}`, input: `راجع طلب الموافقة رقم ${id} (${ACTION_LABELS[kind] || kind}) قبل ما يوصل للـ CEO.`, created_by: agent_id, parent_id: task_id, priority: 3 });
    logEvent(agent_id, 'approval', `اتبعت للمراجع: ${title}`, `approval:${id}`);
    return `اتبعت للمراجع وبعده للـ CEO (طلب رقم ${id}). مش محتاج تستنى، كمّل باقي شغلك.`;
  }
  await notifyCEO({ title: `${agent(agent_id)?.name || agent_id}: ${clip(title, 80)}`, body: clip(summary, 140), url: `/#/approvals/${id}`, tag: `approval-${id}`, agent: agent_id, type: 'approval' });
  return `اتبعت للـ CEO للموافقة (طلب رقم ${id}). مش محتاج تستنى، كمّل باقي شغلك.`;
}

/** reviewer decisions */
export async function reviewPass(id, note, fixes) {
  const a = approval(id);
  if (!a || a.status !== 'review') throw new Error('الطلب ده مش مستني مراجعة');
  const payload = fixes && typeof fixes === 'object' ? applyEdits(a.kind, a.payload, fixes) : a.payload;
  run(`UPDATE approvals SET status='pending', review_note=?, payload=? WHERE id=?`, clip(note || 'تمام', 500), JSON.stringify(payload), id);
  await notifyCEO({ title: `${agent(a.agent_id)?.name || a.agent_id}: ${clip(a.title, 80)}`, body: `✓ المراجع: ${clip(note || 'تمام', 100)}`, url: `/#/approvals/${id}`, tag: `approval-${id}`, agent: a.agent_id, type: 'approval' });
  return 'تمام، اتبعت للـ CEO.';
}
export function reviewReturn(id, problems) {
  const a = approval(id);
  if (!a || a.status !== 'review') throw new Error('الطلب ده مش مستني مراجعة');
  run(`UPDATE approvals SET status='returned', review_note=?, decided_at=datetime('now') WHERE id=?`, clip(problems, 2000), id);
  if (a.kind === 'publish_post' && a.payload.content_id) run(`UPDATE content SET status='rejected' WHERE id=?`, a.payload.content_id);
  createTask({ agent_id: a.agent_id, title: `تعديل من المراجع: ${clip(a.title, 100)}`, created_by: 'reviewer', parent_id: a.task_id, priority: 3,
    input: `المراجع رجّع طلبك رقم ${id} عشان:\n${problems}\n\nده اللي كنت بعته:\n${JSON.stringify(a.payload, null, 1).slice(0, 12000)}\n\nصلّح وابعته تاني بنفس الأداة.` });
  logEvent('reviewer', 'review', `رجّع لـ${agent(a.agent_id)?.name}: ${clip(a.title, 80)}`, `approval:${id}`);
  return 'اترجع للموظف يصلّحه.';
}

/** fields the CEO may change before approving, per kind */
const EDITABLE = {
  publish_post: ['caption', 'scheduled_at', 'platforms'], broadcast: ['messages'], reply_comment: ['reply'], customer_reply: ['text'],
  customer_discount: ['text'], update_prices: ['changes'], publish_review: ['text', 'name'], refund: ['amount', 'message'],
};
function applyEdits(kind, payload, edits) {
  const out = structuredClone(payload);
  for (const k of EDITABLE[kind] || []) if (edits[k] !== undefined) out[k] = edits[k];
  if (kind === 'publish_product' && edits.product) out.product = { ...out.product, ...edits.product };
  return out;
}

/** CEO decisions from the panel */
export async function decide(id, decision, { note = '', edits = null } = {}) {
  const a = approval(id);
  if (!a) throw new Error('الطلب مش موجود');
  if (!['pending', 'review'].includes(a.status)) throw new Error('الطلب ده اتقرر قبل كده');
  if (decision === 'approve') {
    if (edits) run('UPDATE approvals SET payload=? WHERE id=?', JSON.stringify(applyEdits(a.kind, a.payload, edits)), id);
    run(`UPDATE approvals SET status='approved', ceo_note=?, decided_at=datetime('now') WHERE id=?`, note, id);
    logEvent('ceo', 'decision', `✅ وافقت: ${a.title}`, `approval:${id}`);
    return execute(id);
  }
  if (decision === 'reject' || decision === 'changes') {
    run(`UPDATE approvals SET status=?, ceo_note=?, decided_at=datetime('now') WHERE id=?`, decision === 'reject' ? 'rejected' : 'changes', note, id);
    if (a.kind === 'publish_post' && a.payload.content_id) run(`UPDATE content SET status='rejected' WHERE id=?`, a.payload.content_id);
    logEvent('ceo', 'decision', `${decision === 'reject' ? '❌ رفضت' : '✏️ طلبت تعديل'}: ${a.title}${note ? ' — ' + note : ''}`, `approval:${id}`);
    if (decision === 'changes' || note) {
      createTask({ agent_id: a.agent_id, title: `${decision === 'reject' ? 'الـ CEO رفض' : 'الـ CEO عايز تعديل'}: ${clip(a.title, 100)}`, created_by: 'ceo', parent_id: a.task_id, priority: 2,
        input: `${decision === 'reject' ? 'الـ CEO رفض' : 'الـ CEO طلب تعديل على'} طلبك رقم ${id}.\nكلام الـ CEO: ${note || '(من غير تعليق)'}\n\nده اللي كنت بعته:\n${JSON.stringify(a.payload, null, 1).slice(0, 12000)}\n\n${decision === 'changes' ? 'عدّل حسب كلامه وابعته تاني بنفس الأداة.' : 'لو كلامه فيه حاجة تتعمل، اعملها. لو لأ، سجّل الملاحظة بـ remember عشان ما تتكررش.'}` });
    }
    return { ok: true, text: decision === 'reject' ? 'اترفض' : 'اترجع للموظف' };
  }
  throw new Error('قرار غير معروف');
}

/** run an approved action */
export async function execute(id) {
  const a = approval(id);
  try {
    const text = await EXECUTORS[a.kind](a.payload, a);
    run(`UPDATE approvals SET status='executed', result=? WHERE id=?`, JSON.stringify(text), id);
    logEvent(a.agent_id, 'executed', `اتنفذ: ${a.title}`, `approval:${id}`);
    return { ok: true, text: typeof text === 'string' ? text : JSON.stringify(text) };
  } catch (e) {
    run(`UPDATE approvals SET status='failed', result=? WHERE id=?`, JSON.stringify(e.message), id);
    logEvent(a.agent_id, 'error', `ما اتنفذش: ${a.title} — ${e.message}`, `approval:${id}`);
    if (a.status !== 'approved' || policyOf(a.kind) !== 'auto') await notifyCEO({ title: `ما اتنفذش: ${clip(a.title, 80)}`, body: e.message, url: `/#/approvals/${id}`, urgent: true, type: 'error' });
    return { ok: false, text: e.message };
  }
}

/* ───── executors ───── */
async function sendAndLog(channel, peer, text, fileId, imageUrl, agent_id) {
  await meta.sendMessage(channel, peer, text, fileId, imageUrl);
  addChat({ channel, peer, role: 'agent', text: text || '', attachments: fileId ? [fileId] : imageUrl ? [imageUrl] : [], agent_id });
  run(`UPDATE contacts SET last_out=datetime('now') WHERE channel=? AND peer=?`, channel, peer);
}

export const EXECUTORS = {
  async publish_product(p) { const r = await site.publishProduct(p.product, p.newCategory); return `${r.replaced ? 'اتحدّث' : 'اتنشر'} على الموقع: ${r.url}`; },
  async update_prices(p) { const r = await site.setPrices(p.changes); kvSet('pricesSetAt', { at: new Date().toISOString(), silver: p.silverRef || null }); return `اتغيّرت ${r.length} أسعار`; },
  async product_visibility(p) { await site.setVisibility(p.id, p.status); return `المنتج ${p.id} بقى ${p.status === 'active' ? 'ظاهر' : 'مخفي'}`; },
  async publish_post(p, a) {
    const when = p.scheduled_at ? fromCairo(p.scheduled_at) : null;
    run(`UPDATE content SET status='scheduled', caption=?, platforms=?, scheduled_at=? WHERE id=?`, p.caption, JSON.stringify(p.platforms), (when || new Date()).toISOString(), p.content_id);
    return when && when > new Date() ? `اتجدول ${p.scheduled_at}` : 'هينزل دلوقتي';
  },
  async reply_comment(p) { await meta.replyComment(p.platform, p.comment_id, p.reply); return 'اترد على الكومنت'; },
  async customer_reply(p, a) { await sendAndLog(p.channel, p.peer, p.text, p.file, p.imageUrl, a.agent_id); return 'اتبعتت'; },
  async customer_discount(p, a) { await sendAndLog(p.channel, p.peer, p.text, null, null, a.agent_id); return 'اتبعت للعميل'; },
  async refund(p, a) {
    run('INSERT OR IGNORE INTO ledger(kind,amount,category,note,ref) VALUES(?,?,?,?,?)', 'expense', Number(p.amount), 'refunds', clip(p.reason, 300), `refund:${p.order_id}`);
    if (p.message && p.channel && p.peer) await sendAndLog(p.channel, p.peer, p.message, null, null, a.agent_id);
    return 'اتسجل الاسترجاع. رجّع الفلوس للعميل بنفسك (إنستاباي أو كاش).';
  },
  async cancel_order(p) { await orders.setOrderStatus(p.id, 'cancelled'); return `الطلب ${p.id} اتلغى`; },
  async order_status(p) { await orders.setOrderStatus(p.id, p.status); run('INSERT INTO orders_seen(id,status) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status', p.id, p.status); return `الطلب ${p.id}: ${orders.STATUS_AR[p.status]}`; },
  async broadcast(p, a) {
    let ok = 0; const fails = [];
    for (const m of p.messages) {
      try { await sendAndLog(m.channel || 'whatsapp', m.peer, m.text, null, null, a.agent_id); ok++; }
      catch (e) { fails.push(`${m.name || m.peer}: ${e.message}`); }
    }
    return `اتبعت ${ok} من ${p.messages.length}${fails.length ? '. ما وصلش: ' + fails.join(' · ') : ''}`;
  },
  async purchase(p) { return `اتوافق. اشتري: ${p.items.map(i => `${i.qty} ${i.name}`).join('، ')}. لما تشتري قول للمحاسب السعر الحقيقي.`; },
  async ad_spend(p) { return `اتوافق على الحملة. اعملها من Meta Ads Manager بالإعدادات دي، وقول للمحاسب لما تدفع.`; },
  async hire_agent(p) { const a = createAgent(p.agent); return `الموظف الجديد "${a.name}" بدأ شغل`; },
  async change_agent(p) { const a = updateAgent(p.id, p.changes); return `اتعدّل "${a.name}"`; },
  async publish_review(p) { await site.addReview(p); return 'الريفيو اتنشر على الموقع'; },
  async inventory_update(p) {
    run(`INSERT INTO inventory(sku,name,qty,low_at,note,updated_at) VALUES(?,?,?,?,?,datetime('now')) ON CONFLICT(sku) DO UPDATE SET name=COALESCE(excluded.name,name), qty=excluded.qty, low_at=COALESCE(excluded.low_at,low_at), note=COALESCE(excluded.note,note), updated_at=excluded.updated_at`,
      p.sku, p.name ?? null, p.qty, p.low_at ?? null, p.note ?? null);
    return `${p.sku}: ${p.qty}`;
  },
  async ledger_entry(p) {
    run('INSERT INTO ledger(kind,amount,category,note,ref) VALUES(?,?,?,?,?)', p.kind, Number(p.amount), p.category || 'other', clip(p.note, 300), p.ref || null);
    return `اتسجل ${p.kind === 'sale' ? 'بيع' : 'مصروف'} ${p.amount} ج`;
  },
};
