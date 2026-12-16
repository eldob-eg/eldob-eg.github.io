// Every tool an employee can use. Each employee only gets the tools listed in its job.
// Anything that leaves the company goes through approvals.propose(), never directly.
import { all, get, run, logEvent, settings, kvGet } from '../db.js';
import { agent, agents } from './store.js';
import { createTask, addChat, chatLines, depth } from '../tasks.js';
import { propose, approval, approvals, reviewPass, reviewReturn } from '../approvals.js';
import { notifyCEO } from '../push.js';
import { usageSummary, spentToday } from '../budget.js';
import { file as getFile, listFiles, imageBlock } from '../files.js';
import { renderSvg } from '../design.js';
import * as video from '../video.js';
import * as site from '../integrations/site.js';
import * as orders from '../integrations/orders.js';
import * as meta from '../integrations/meta.js';
import { cairoStamp, clip, fromCairo, egp } from '../util.js';
import { ACTION_LABELS } from '../config.js';

const S = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const str = description => ({ type: 'string', description });
const num = description => ({ type: 'number', description });
const bool = description => ({ type: 'boolean', description });
const arr = (items, description) => ({ type: 'array', items, description });
const en = (values, description) => ({ type: 'string', enum: values, description });
const BI = d => ({ type: 'object', properties: { ar: { type: 'string' }, en: { type: 'string' } }, required: ['ar', 'en'], description: d });

const text = t => [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 1) }];
const blocks = b => ({ __blocks: b }); // content blocks (text + images) for Claude
const jpgBlock = buf => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: buf.toString('base64') } });
const fileUrl = id => `/files/${id}`;

async function productsBrief() {
  const { data } = await site.readSite();
  return data;
}
function threadOf(ctx) {
  const m = String(ctx.task.thread || '').match(/^(whatsapp|instagram|messenger):(.+)$/);
  return m ? { channel: m[1], peer: m[2] } : null;
}

/* ═══════════ definitions ═══════════ */
export const TOOLS = {
  /* ── shared ── */
  remember: {
    description: 'Save a durable fact to the company memory (customer preference, CEO decision, lesson learned). Other employees can recall it.',
    input_schema: S({ topic: str('short topic, e.g. "pricing", "customer:01012345678", "brand"'), text: str('the fact, one or two sentences') }, ['topic', 'text']),
    run: ({ topic, text: t }, ctx) => { run('INSERT INTO notes(topic,text,created_by) VALUES(?,?,?)', clip(topic, 80), clip(t, 2000), ctx.agent.id); return 'اتحفظ.'; },
  },
  recall: {
    description: 'Search the company memory for facts saved earlier. Use before asking the CEO something that may already be known.',
    input_schema: S({ query: str('words to look for (Arabic or English)') }, ['query']),
    run: ({ query }) => {
      const words = String(query).split(/\s+/).filter(w => w.length > 1).slice(0, 5);
      const rows = words.length ? all(`SELECT topic,text,created_by,created_at FROM notes WHERE ${words.map(() => '(text LIKE ? OR topic LIKE ?)').join(' OR ')} ORDER BY id DESC LIMIT 20`, ...words.flatMap(w => [`%${w}%`, `%${w}%`])) : [];
      return rows.length ? rows : 'مفيش حاجة متسجلة عن ده.';
    },
  },
  hand_off: {
    description: 'Give a piece of work to another employee. The brief must be self-contained: they cannot see your conversation. Returns immediately; the other employee works on it separately.',
    input_schema: S({ to: str('employee id from agents_list, e.g. "catalog", "designer"'), title: str('short title in Arabic'), brief: str('everything they need: what, why, constraints, deadline, what done looks like'), attachments: arr({ type: 'string' }, 'file ids to pass along'), priority: { type: 'integer', minimum: 1, maximum: 9, description: '1 = urgent, 5 = normal' } }, ['to', 'title', 'brief']),
    run: ({ to, title, brief, attachments = [], priority = 5 }, ctx) => {
      const target = agent(to);
      if (!target) return { error: `مفيش موظف بالاسم ده. الموجودين: ${agents().map(a => a.id).join(', ')}` };
      if (to === ctx.agent.id) return { error: 'ما تبعتش لنفسك' };
      if (!target.enabled) return { error: `${target.name} مش شغال دلوقتي (المرحلة ${target.phase}). قول للـ CEO يفعّله من صفحة الموظفين، أو اعمل الشغل بنفسك لو تقدر.` };
      if (depth(ctx.task.id) >= 6) return { error: 'سلسلة التحويلات طويلة قوي. خلّص اللي تقدر عليه وبلّغ الـ CEO.' };
      if ((ctx.handoffs = (ctx.handoffs || 0) + 1) > 8) return { error: 'كفاية تحويلات في المهمة دي.' };
      const id = createTask({ agent_id: to, title, input: brief, created_by: ctx.agent.id, parent_id: ctx.task.id, priority, attachments: attachments.filter(a => getFile(a)) });
      return `اتبعت لـ${target.name} (مهمة رقم ${id}).`;
    },
  },
  report_to_ceo: {
    description: 'Send the CEO a short message in Egyptian Arabic (a question, a heads-up, a report). Arrives in the CEO chat and as a phone notification. Use sparingly; urgent only for problems that cannot wait.',
    input_schema: S({ message: str('the message, Egyptian Arabic, short'), urgent: bool('true only for real problems'), attachments: arr({ type: 'string' }, 'file ids to show') }, ['message']),
    run: async ({ message, urgent = false, attachments = [] }, ctx) => {
      addChat({ channel: 'ceo', role: 'agent', text: message, agent_id: ctx.agent.id, attachments: attachments.filter(a => getFile(a)) });
      await notifyCEO({ title: ctx.agent.name, body: clip(message, 160), url: '/#/chat', urgent, agent: ctx.agent.id, type: 'message' });
      ctx.reported = true;
      return 'وصل للـ CEO.';
    },
  },

  /* ── company overview ── */
  agents_list: {
    description: 'All employees: id, name, department, whether they are working now, and what they do.',
    input_schema: S({}),
    run: () => agents().map(a => ({ id: a.id, name: a.name, title: a.title_en, dept: a.dept, working: a.enabled, does: a.tasks?.join(' · ') || clip(a.role, 160) })),
  },
  agent_get: {
    description: 'Full job description, tools and settings of one employee.',
    input_schema: S({ id: str('employee id') }, ['id']),
    run: ({ id }) => { const a = agent(id); return a ? { id: a.id, name: a.name, dept: a.dept, enabled: a.enabled, model: a.model, effort: a.effort, role: a.role, extra: a.extra, tools: a.tools } : { error: 'مش موجود' }; },
  },
  tools_catalog: {
    description: 'Every tool that exists, with what it does, to design a new employee.',
    input_schema: S({}),
    run: () => Object.entries(TOOLS).map(([name, t]) => ({ name, does: clip(t.description, 160) })).concat([{ name: 'web_search', does: 'Search the web (costs a little per search).' }]),
  },
  tasks_overview: {
    description: 'Open and recent tasks across the company: who is working on what, what failed.',
    input_schema: S({ hours: num('look back this many hours, default 24') }),
    run: ({ hours = 24 }) => ({
      open: all(`SELECT id,agent_id,title,status,created_at FROM tasks WHERE status IN ('queued','running','held') ORDER BY id DESC LIMIT 40`),
      recent: all(`SELECT id,agent_id,title,status,substr(result,1,200) result,error,finished_at FROM tasks WHERE finished_at >= datetime('now', ?) ORDER BY id DESC LIMIT 40`, `-${Math.min(168, hours)} hours`),
    }),
  },
  approvals_list: {
    description: 'Approval requests. status: pending (waiting for the CEO), review (waiting for the reviewer), or all recent.',
    input_schema: S({ status: en(['pending', 'review', 'all'], 'default pending') }),
    run: ({ status = 'pending' }) => approvals(status, 40).map(a => ({ id: a.id, kind: ACTION_LABELS[a.kind] || a.kind, by: a.agent_id, title: a.title, status: a.status, at: a.created_at })),
  },
  stats_today: {
    description: "Today's numbers: tasks done, approvals waiting, customer messages, orders seen, AI spend.",
    input_schema: S({}),
    run: () => ({
      now: cairoStamp(),
      tasksDone: get(`SELECT COUNT(*) n FROM tasks WHERE status='done' AND finished_at >= date('now')`).n,
      tasksFailed: get(`SELECT COUNT(*) n FROM tasks WHERE status='failed' AND finished_at >= date('now')`).n,
      approvalsWaiting: get(`SELECT COUNT(*) n FROM approvals WHERE status IN ('pending','review')`).n,
      customerMessagesIn: get(`SELECT COUNT(*) n FROM chat WHERE channel != 'ceo' AND role='customer' AND ts >= date('now')`).n,
      conversations: get(`SELECT COUNT(DISTINCT peer) n FROM chat WHERE channel != 'ceo' AND ts >= date('now')`).n,
      newOrdersSeen: get(`SELECT COUNT(*) n FROM orders_seen WHERE seen_at >= date('now')`).n,
      aiSpendTodayUsd: Number(spentToday().toFixed(3)),
    }),
  },
  usage_summary: {
    description: 'What the AI employees cost (USD), by employee and day, against the monthly cap.',
    input_schema: S({ days: num('default 30') }),
    run: ({ days = 30 }) => usageSummary(days),
  },

  /* ── catalog & site ── */
  catalog_list: {
    description: 'Products on the Fada website (id, name, price, category, status). Optional filter.',
    input_schema: S({ query: str('words in the name'), category: str('category id') }),
    run: async ({ query, category }) => {
      const d = await productsBrief();
      return d.products.filter(p => (!category || p.category === category) && (!query || JSON.stringify(p.name).toLowerCase().includes(String(query).toLowerCase())))
        .map(p => ({ id: p.id, name: p.name?.ar, nameEn: p.name?.en, price: p.price, compare: p.compare || null, category: p.category, status: p.status, badges: p.badges, engraving: p.engrave?.type || 'none', url: site.siteUrl(`product.html?id=${p.id}`) }));
    },
  },
  catalog_get: {
    description: 'Everything about one product: descriptions, options, engraving, images (as site URLs).',
    input_schema: S({ id: str('product id') }, ['id']),
    run: async ({ id }) => {
      const d = await productsBrief();
      const p = d.products.find(x => x.id === id);
      if (!p) return { error: 'مش موجود' };
      return { ...p, url: site.siteUrl(`product.html?id=${p.id}`), images: (p.images || []).map(i => site.siteUrl(i.src)), shipping: d.regions?.map(r => ({ area: r.ar, fee: r.fee, days: r.days })), freeShippingOver: d.settings?.freeShippingOver };
    },
  },
  catalog_categories: {
    description: 'Product categories on the site.',
    input_schema: S({}),
    run: async () => (await productsBrief()).categories,
  },
  propose_product: {
    description: 'Propose a new product (or a full update of an existing one by the same id) for the website. Goes to the reviewer and the CEO; published only after approval. Images: file ids from the media library (or existing site paths like img/x.jpg).',
    input_schema: S({
      product: {
        type: 'object', description: 'the product', additionalProperties: false,
        properties: {
          id: str('english slug, lowercase-with-dashes'), category: str('category id'), name: BI('product name'), short: BI('one line'), desc: BI('2-3 short paragraphs'),
          price: num('EGP'), compare: num('old price in EGP, only if the CEO gave one'), badges: arr(en(['new', 'bestseller', 'nfc', 'limited', 'gift']), ''),
          madeToOrder: bool(''), nfc: bool('comes in the NFC memory box'), status: en(['active', 'hidden'], 'default active'),
          images: arr({ type: 'string' }, 'file ids in display order, hero first'),
          options: arr({ type: 'object', properties: { id: { type: 'string' }, ar: { type: 'string' }, en: { type: 'string' }, values: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, ar: { type: 'string' }, en: { type: 'string' }, price: { type: 'number', description: 'extra EGP' }, img: { type: 'string', description: 'file id' } }, required: ['id', 'ar', 'en'] } } }, required: ['id', 'ar', 'en', 'values'] }, 'choices like size, shape, chain'),
          engrave: { type: 'object', properties: { type: { type: 'string', enum: ['map', 'text'] }, required: { type: 'boolean' }, phrase: { type: 'string' }, max: { type: 'number' }, shape: { type: 'string', enum: ['bar', 'disc', 'heart'] } }, description: 'omit for no engraving' },
          stageOption: str('option id whose values have transparent images for the floating stage (optional)'),
        },
        required: ['id', 'category', 'name', 'short', 'desc', 'price', 'images'],
      },
      newCategory: { type: 'object', properties: { id: { type: 'string' }, ar: { type: 'string' }, en: { type: 'string' } }, required: ['id', 'ar', 'en'], description: 'only if a new category is needed' },
      note_to_ceo: str('one or two lines in Egyptian Arabic: what this is and anything to double-check'),
    }, ['product', 'note_to_ceo']),
    run: async ({ product, newCategory, note_to_ceo }, ctx) => {
      const d = await productsBrief();
      const cats = d.categories.concat(newCategory ? [newCategory] : []);
      for (const i of product.images || []) if (!/^img\//.test(i) && !getFile(i)) return { error: `الصورة ${i} مش موجودة في الملفات` };
      let prod;
      try { prod = site.normaliseProduct({ ...product, newCategory }, cats); } catch (e) { return { error: e.message }; }
      const exists = d.products.some(p => p.id === prod.id);
      const preview = { product: { ...prod, images: prod.images.map(i => (getFile(i.src) ? fileUrl(String(i.src).replace(/^file:/, '')) : site.siteUrl(i.src))) }, exists, newCategory: newCategory || null };
      return propose({ kind: 'publish_product', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `${exists ? 'تحديث' : 'منتج جديد'}: ${prod.name.ar} — ${egp(prod.price)}`, summary: note_to_ceo, payload: { product: prod, newCategory: newCategory || null }, preview });
    },
  },
  propose_product_visibility: {
    description: 'Propose showing, hiding, or marking a product sold out on the website.',
    input_schema: S({ id: str('product id'), status: en(['active', 'hidden', 'soldout'], ''), reason: str('why, in Arabic') }, ['id', 'status', 'reason']),
    run: async ({ id, status, reason }, ctx) => {
      const p = (await productsBrief()).products.find(x => x.id === id);
      if (!p) return { error: 'المنتج مش موجود' };
      return propose({ kind: 'product_visibility', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `${{ active: 'إظهار', hidden: 'إخفاء', soldout: 'خلص' }[status]}: ${p.name.ar}`, summary: reason, payload: { id, status } });
    },
  },
  propose_price_changes: {
    description: 'Propose new prices for one or more products, each with its reason.',
    input_schema: S({ changes: arr({ type: 'object', properties: { id: { type: 'string' }, price: { type: 'number' }, reason: { type: 'string' } }, required: ['id', 'price', 'reason'] }, ''), summary: str('one paragraph in Egyptian Arabic for the CEO'), silver_per_gram: num('silver price used, EGP/gram, if relevant') }, ['changes', 'summary']),
    run: async ({ changes, summary, silver_per_gram }, ctx) => {
      const d = await productsBrief();
      const rows = [];
      for (const c of changes) {
        const p = d.products.find(x => x.id === c.id);
        if (!p) return { error: `منتج مش موجود: ${c.id}` };
        if (!(c.price > 0)) return { error: `سعر غلط لـ ${c.id}` };
        rows.push({ id: c.id, name: p.name.ar, from: p.price, to: Math.round(c.price), reason: c.reason });
      }
      return propose({ kind: 'update_prices', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `تغيير ${rows.length} أسعار`, summary, payload: { changes: rows.map(r => ({ id: r.id, price: r.to })), silverRef: silver_per_gram || null }, preview: { rows } });
    },
  },
  propose_review_publish: {
    description: 'Propose publishing a real customer review on the website.',
    input_schema: S({ name: str('customer first name and initial, e.g. "Nour M."'), text: str('the review, as the customer wrote it (light typo fixes only)'), rating: num('1-5'), product: str('product id (optional)') }, ['name', 'text', 'rating']),
    run: (i, ctx) => propose({ kind: 'publish_review', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `ريفيو من ${i.name}`, summary: clip(i.text, 300), payload: i }),
  },

  /* ── files ── */
  files_list: {
    description: 'Recent files in the media library (photos and videos from the CEO, designs, edited videos).',
    input_schema: S({ kind: en(['image', 'video', 'audio'], 'filter'), limit: num('default 30') }),
    run: ({ kind, limit = 30 }) => listFiles({ kind, limit: Math.min(100, limit) }).map(f => ({ id: f.id, name: f.name, kind: f.kind, from: f.origin, note: f.note, at: f.created_at })),
  },
  file_view: {
    description: 'Look at a file: images are shown to you; videos show sampled frames.',
    input_schema: S({ id: str('file id') }, ['id']),
    run: async ({ id }) => {
      const f = getFile(id);
      if (!f) return { error: 'مش موجود' };
      if (f.kind === 'image') return blocks([{ type: 'text', text: `${f.name} (${f.id})${f.note ? ' — ' + f.note : ''}` }, await imageBlock(f)]);
      if (f.kind === 'video') { const i = await video.inspect(f.id, 4); return blocks([{ type: 'text', text: `${f.name}: ${i.duration.toFixed(1)}s ${i.width}x${i.height}${i.hasAudio ? ' with audio' : ''}. Frames at ${i.frames.map(x => x.t + 's').join(', ')}` }, ...i.frames.map(x => jpgBlock(x.jpg))]); }
      return `${f.name} (${f.mime}, ${Math.round(f.size / 1024)} KB)`;
    },
  },
  design_image: {
    description: 'Render an SVG design to PNG and save it to the media library. Fonts: Cairo (400/600/700/800), Cormorant Garamond (400/600). Images: href="file:ID" for library photos, href="asset:logo" or "asset:logo-light". Returns the new file id and shows you the result.',
    input_schema: S({ svg: str('complete <svg> with width, height and viewBox'), name: str('short english file name'), note: str('what it is, in Arabic') }, ['svg', 'name']),
    run: async ({ svg, name, note = '' }, ctx) => {
      const r = renderSvg(svg, { name, origin: ctx.agent.id, note });
      return blocks([{ type: 'text', text: `اتعمل ${r.file.id} (${r.width}x${r.height})${r.missing.length ? '. مش لاقي: ' + r.missing.join(', ') : ''}` }, await imageBlock(r.file)]);
    },
  },
  video_inspect: {
    description: 'Duration, size, audio and evenly sampled frames of a video, so you can see what is in it.',
    input_schema: S({ id: str('file id'), frames: num('how many frames, 4-16, default 10') }, ['id']),
    run: async ({ id, frames = 10 }) => {
      const i = await video.inspect(id, frames);
      return blocks([{ type: 'text', text: `${i.name}: ${i.duration.toFixed(2)}s, ${i.width}x${i.height}, ${i.hasAudio ? 'has audio' : 'no audio'}. Frames at: ${i.frames.map(x => x.t + 's').join(', ')}` }, ...i.frames.map(x => jpgBlock(x.jpg))]);
    },
  },
  video_render: {
    description: 'Cut and assemble a vertical 1080x1920 video from clips, with on-screen texts and optional music. Saves to the media library.',
    input_schema: S({
      name: str('english file name'), note: str('what it is, in Arabic'),
      segments: arr({ type: 'object', properties: { file: { type: 'string' }, start: { type: 'number' }, end: { type: 'number' } }, required: ['file', 'start', 'end'] }, 'in order; seconds within each source clip'),
      texts: arr({ type: 'object', properties: { text: { type: 'string' }, start: { type: 'number' }, end: { type: 'number' }, position: { type: 'string', enum: ['top', 'center', 'bottom'] }, size: { type: 'number' } }, required: ['text', 'start', 'end'] }, 'times on the final video; max 2 short lines each'),
      music: { type: 'object', properties: { file: { type: 'string' }, volume: { type: 'number' }, start: { type: 'number' } }, required: ['file'] },
      keepAudio: bool('keep the clips\' own sound'),
    }, ['name', 'segments']),
    run: async (plan, ctx) => {
      const r = await video.render(plan);
      const i = await video.inspect(r.file.id, 4);
      return blocks([{ type: 'text', text: `اتعمل الفيديو ${r.file.id} (${r.duration}s). دي لقطات منه:` }, ...i.frames.map(x => jpgBlock(x.jpg))]);
    },
  },

  /* ── customers ── */
  chat_history: {
    description: 'Messages with one customer (defaults to the conversation of this task).',
    input_schema: S({ peer: str('phone or user id'), channel: en(['whatsapp', 'instagram', 'messenger'], ''), limit: num('default 30') }),
    run: ({ peer, channel, limit = 30 }, ctx) => {
      const t = threadOf(ctx);
      const ch = channel || t?.channel || 'whatsapp', p = peer || t?.peer;
      if (!p) return { error: 'حدد العميل' };
      return chatLines(ch, p, Math.min(100, limit)).map(c => ({ from: c.role, text: c.text, at: c.ts, files: c.attachments }));
    },
  },
  contacts_list: {
    description: 'Customers who talked to us, newest first, with last message times and notes.',
    input_schema: S({ days: num('active in the last N days, default 7'), channel: en(['whatsapp', 'instagram', 'messenger'], '') }),
    run: ({ days = 7, channel }) => all(`SELECT c.channel, c.peer, c.name, c.tags, c.notes, c.last_in, c.last_out,
        (SELECT text FROM chat WHERE chat.channel=c.channel AND chat.peer=c.peer AND role='customer' ORDER BY id DESC LIMIT 1) last_message
      FROM contacts c WHERE c.last_in >= datetime('now', ?) ${channel ? 'AND c.channel=?' : ''} ORDER BY c.last_in DESC LIMIT 80`, `-${Math.min(400, days)} days`, ...(channel ? [channel] : [])),
  },
  contact_note: {
    description: 'Save a note, name or tags on the current customer (e.g. "اشترت قبل كده", "عيد جوازهم 5 مارس").',
    input_schema: S({ note: str(''), name: str(''), tags: str('comma separated') }),
    run: ({ note, name, tags }, ctx) => {
      const t = threadOf(ctx); if (!t) return { error: 'المهمة دي مش محادثة عميل' };
      run(`UPDATE contacts SET notes = CASE WHEN ? IS NULL THEN notes ELSE trim(notes || char(10) || ?) END, name=COALESCE(?,name), tags=COALESCE(?,tags) WHERE channel=? AND peer=?`, note ?? null, note ?? '', name ?? null, tags ?? null, t.channel, t.peer);
      return 'اتسجل.';
    },
  },
  send_message: {
    description: 'Send a message to a customer (WhatsApp/Instagram/Messenger). Defaults to the customer of this conversation. Optional media file.',
    input_schema: S({ text: str('the message'), to: str('phone (WhatsApp, international format without +, e.g. 2010...) or user id; default: this conversation'), channel: en(['whatsapp', 'instagram', 'messenger'], ''), file: str('file id of an image/video to attach') }, ['text']),
    run: async ({ text: t, to, channel, file }, ctx) => {
      const th = threadOf(ctx);
      const ch = channel || th?.channel || 'whatsapp', peer = String(to || th?.peer || '').replace(/[^\d\w]/g, '');
      if (!peer) return { error: 'مين العميل؟' };
      const c = get('SELECT takeover FROM contacts WHERE channel=? AND peer=?', ch, peer);
      if (c?.takeover) return { error: 'الـ CEO ماسك المحادثة دي بنفسه. ما تبعتش.' };
      if ((ctx.sent = (ctx.sent || 0) + 1) > 6) return { error: 'كفاية رسايل في المرة دي.' };
      return propose({ kind: 'customer_reply', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `رسالة لـ ${peer}`, summary: clip(t, 300), payload: { channel: ch, peer, text: t, file: file || null } });
    },
  },
  send_product: {
    description: 'Send a product to the customer of this conversation: its photo, name, price and link.',
    input_schema: S({ id: str('product id'), message: str('a short line to go with it (optional)') }, ['id']),
    run: async ({ id, message }, ctx) => {
      const th = threadOf(ctx); if (!th) return { error: 'المهمة دي مش محادثة عميل' };
      const p = (await productsBrief()).products.find(x => x.id === id && x.status !== 'hidden');
      if (!p) return { error: 'المنتج مش موجود أو مخفي' };
      const caption = `${message ? message + '\n\n' : ''}${p.name.ar}\n${egp(p.price)}${p.compare ? ` بدل ${egp(p.compare)}` : ''}\n${site.siteUrl(`product.html?id=${p.id}`)}`;
      return propose({ kind: 'customer_reply', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `منتج لـ ${th.peer}`, summary: caption, payload: { channel: th.channel, peer: th.peer, text: caption, imageUrl: p.images?.[0] ? site.siteUrl(p.images[0].src) : null } });
    },
  },
  escalate: {
    description: 'Hand this customer to the CEO (complaint, discount request, anything outside policy). Notifies the CEO right away.',
    input_schema: S({ summary: str('what the customer wants and what you told them, Egyptian Arabic'), suggestion: str('what you suggest the CEO does') }, ['summary']),
    run: async ({ summary, suggestion }, ctx) => {
      const th = threadOf(ctx);
      const who = th ? (get('SELECT name FROM contacts WHERE channel=? AND peer=?', th.channel, th.peer)?.name || th.peer) : '';
      if (th) run(`UPDATE contacts SET tags = trim(tags || ',محتاج-الـCEO', ',') WHERE channel=? AND peer=?`, th.channel, th.peer);
      addChat({ channel: 'ceo', role: 'agent', agent_id: ctx.agent.id, text: `🔔 عميل محتاجك${who ? ' (' + who + ')' : ''}:\n${summary}${suggestion ? '\n\nاقتراحي: ' + suggestion : ''}`, meta: th ? { open: `/#/inbox/${th.channel}/${th.peer}` } : null });
      await notifyCEO({ title: `عميل محتاجك: ${who}`, body: clip(summary, 150), url: th ? `/#/inbox/${th.channel}/${th.peer}` : '/#/chat', urgent: true, agent: ctx.agent.id, type: 'escalation' });
      return 'وصل للـ CEO. قول للعميل إننا هنرد عليه قريب.';
    },
  },
  propose_broadcast: {
    description: 'Propose sending a set of personal messages (follow-ups, review requests, season offers). Each message is for one customer. Needs the CEO.',
    input_schema: S({ purpose: str('why, in Egyptian Arabic'), messages: arr({ type: 'object', properties: { channel: { type: 'string', enum: ['whatsapp', 'instagram', 'messenger'] }, peer: { type: 'string' }, name: { type: 'string' }, text: { type: 'string' }, note: { type: 'string', description: 'e.g. "last message 3 days ago: outside 24h window"' } }, required: ['peer', 'text'] }, 'max 50') }, ['purpose', 'messages']),
    run: (i, ctx) => propose({ kind: 'broadcast', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `${i.messages.length} رسالة: ${clip(i.purpose, 80)}`, summary: i.purpose, payload: { messages: i.messages.slice(0, 50) } }),
  },

  /* ── orders ── */
  orders_list: {
    description: 'Recent website orders from the orders sheet.',
    input_schema: S({ status: en(['new', 'confirmed', 'crafting', 'shipped', 'delivered', 'cancelled'], 'filter'), limit: num('default 30') }),
    run: async ({ status, limit = 30 }) => (await orders.listOrders(200)).filter(o => !status || o.status === status).slice(0, Math.min(100, limit)),
  },
  order_get: {
    description: 'One order with all details.',
    input_schema: S({ id: str('order id, e.g. FD-251216-1234') }, ['id']),
    run: async ({ id }) => (await orders.getOrder(id)) || { error: 'مش لاقي الطلب' },
  },
  order_track: {
    description: 'Tracking for a customer: needs the order id and the phone used in the order.',
    input_schema: S({ id: str('order id'), phone: str('phone') }, ['id', 'phone']),
    run: async ({ id, phone }) => { const r = await orders.trackOrder(id, phone); return r.ok ? { ...r, statusAr: orders.STATUS_AR[r.status] } : 'مش لاقي طلب بالرقم ده والموبايل ده.'; },
  },
  set_order_status: {
    description: 'Change an order status. Cancelling needs the CEO.',
    input_schema: S({ id: str('order id'), status: en(['confirmed', 'crafting', 'shipped', 'delivered', 'cancelled'], ''), note: str('e.g. courier and tracking number') }, ['id', 'status']),
    run: (i, ctx) => propose({ kind: i.status === 'cancelled' ? 'cancel_order' : 'order_status', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `الطلب ${i.id}: ${orders.STATUS_AR[i.status]}`, summary: i.note || '', payload: { id: i.id, status: i.status } }),
  },
  propose_refund: {
    description: 'Propose refunding a customer (return within policy). Needs the CEO.',
    input_schema: S({ order_id: str(''), amount: num('EGP'), reason: str(''), message: str('message to send the customer once approved'), channel: en(['whatsapp', 'instagram', 'messenger'], ''), peer: str('customer phone/id') }, ['order_id', 'amount', 'reason']),
    run: (i, ctx) => propose({ kind: 'refund', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `استرجاع ${egp(i.amount)} — ${i.order_id}`, summary: i.reason, payload: i }),
  },

  /* ── inventory & money ── */
  inventory_list: {
    description: 'Materials and stock (chains, boxes, NFC boxes, packaging...) with quantities and low-stock levels.',
    input_schema: S({}),
    run: () => all('SELECT sku,name,qty,low_at,note,updated_at, qty <= low_at AS low FROM inventory ORDER BY low DESC, name'),
  },
  inventory_set: {
    description: 'Set or change a stock quantity (by exact qty or by delta).',
    input_schema: S({ sku: str('short id, e.g. "box-nfc"'), name: str('Arabic name'), qty: num('new quantity'), delta: num('or change by this'), low_at: num('warn at or below'), note: str('') }, ['sku']),
    run: (i, ctx) => {
      const cur = get('SELECT qty FROM inventory WHERE sku=?', i.sku);
      const qty = i.qty ?? ((cur?.qty || 0) + (i.delta || 0));
      if (!cur && !i.name) return { error: 'صنف جديد: لازم name' };
      return propose({ kind: 'inventory_update', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `مخزون ${i.sku}: ${qty}`, payload: { sku: i.sku, name: i.name, qty, low_at: i.low_at, note: i.note } });
    },
  },
  propose_purchase: {
    description: 'Propose buying materials. Needs the CEO.',
    input_schema: S({ items: arr({ type: 'object', properties: { name: { type: 'string' }, qty: { type: 'number' }, est_cost: { type: 'number', description: 'EGP total' } }, required: ['name', 'qty'] }, ''), supplier: str(''), reason: str('Egyptian Arabic') }, ['items', 'reason']),
    run: (i, ctx) => propose({ kind: 'purchase', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `شرا: ${i.items.map(x => x.name).join('، ')}`, summary: `${i.reason}${i.supplier ? '\nالمورد: ' + i.supplier : ''}\nالتكلفة التقريبية: ${egp(i.items.reduce((s, x) => s + (x.est_cost || 0), 0))}`, payload: i }),
  },
  ledger_add: {
    description: 'Record a sale or an expense (EGP). Use ref (e.g. order id) to avoid duplicates.',
    input_schema: S({ kind: en(['sale', 'expense'], ''), amount: num('EGP'), category: str('silver, packaging, shipping, ads, tools, salaries, refunds, sales, other'), note: str(''), ref: str('unique reference, e.g. order id') }, ['kind', 'amount']),
    run: (i, ctx) => {
      if (i.ref && get('SELECT id FROM ledger WHERE ref=?', i.ref)) return 'متسجل قبل كده.';
      return propose({ kind: 'ledger_entry', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `${i.kind === 'sale' ? 'بيع' : 'مصروف'} ${egp(i.amount)}`, payload: i });
    },
  },
  ledger_summary: {
    description: 'Totals of sales and expenses by category for the last N days.',
    input_schema: S({ days: num('default 7') }),
    run: ({ days = 7 }) => {
      const since = `-${Math.min(400, days)} days`;
      return {
        days, totals: all(`SELECT kind, ROUND(SUM(amount)) total, COUNT(*) n FROM ledger WHERE ts >= datetime('now', ?) GROUP BY kind`, since),
        byCategory: all(`SELECT kind, category, ROUND(SUM(amount)) total FROM ledger WHERE ts >= datetime('now', ?) GROUP BY kind, category ORDER BY total DESC`, since),
        last: all(`SELECT ts, kind, amount, category, note, ref FROM ledger ORDER BY id DESC LIMIT 15`),
      };
    },
  },
  silver_price_record: {
    description: "Record today's silver price per gram in EGP.",
    input_schema: S({ karat: en(['925', '999', '800'], ''), egp_per_gram: num(''), source: str('site name or URL') }, ['karat', 'egp_per_gram', 'source']),
    run: i => { run('INSERT INTO prices(metal,karat,egp_per_gram,source) VALUES(?,?,?,?)', 'silver', i.karat, i.egp_per_gram, clip(i.source, 300)); return 'اتسجل.'; },
  },
  silver_price_history: {
    description: 'Recorded silver prices, and the price when product prices were last set.',
    input_schema: S({ days: num('default 60') }),
    run: ({ days = 60 }) => ({ history: all(`SELECT substr(ts,1,10) day, karat, egp_per_gram, source FROM prices WHERE ts >= datetime('now', ?) ORDER BY id DESC LIMIT 120`, `-${days} days`), pricesLastSet: kvGet('pricesSetAt') }),
  },

  /* ── content ── */
  content_list: {
    description: 'Posts in the content calendar: scheduled, published, waiting for approval.',
    input_schema: S({ days: num('window around today, default 14') }),
    run: ({ days = 14 }) => all(`SELECT id,kind,platforms,substr(caption,1,160) caption,media,scheduled_at,status,result FROM content WHERE (scheduled_at BETWEEN datetime('now', ?) AND datetime('now', ?)) OR status IN ('draft','pending') ORDER BY scheduled_at DESC LIMIT 60`, `-${days} days`, `+${days} days`),
  },
  propose_post: {
    description: 'Propose a post for Instagram/Facebook/TikTok with caption, media and time (Cairo). Published automatically at that time after approval (TikTok: prepared for the CEO to post).',
    input_schema: S({ platforms: arr(en(['instagram', 'facebook', 'tiktok'], ''), ''), kind: en(['post', 'carousel', 'reel', 'story'], ''), caption: str('full caption with hashtags'), media: arr({ type: 'string' }, 'file ids in order'), scheduled_at: str('Cairo time "YYYY-MM-DD HH:MM"'), note_to_ceo: str('one line') }, ['platforms', 'kind', 'caption', 'media', 'scheduled_at']),
    run: async (i, ctx) => {
      const when = fromCairo(i.scheduled_at);
      if (!when) return { error: 'الميعاد لازم يكون بالشكل ده: 2026-12-20 21:00' };
      if (when < new Date(Date.now() - 5 * 60e3)) return { error: 'الميعاد ده فات' };
      for (const m of i.media) if (!getFile(m)) return { error: `الملف ${m} مش موجود` };
      if (!i.media.length) return { error: 'البوست محتاج صورة أو فيديو' };
      const r = run(`INSERT INTO content(kind,platforms,caption,media,scheduled_at,status,created_by) VALUES(?,?,?,?,?, 'pending', ?)`, i.kind, JSON.stringify(i.platforms), i.caption, JSON.stringify(i.media), when.toISOString(), ctx.agent.id);
      const content_id = Number(r.lastInsertRowid);
      const msg = await propose({ kind: 'publish_post', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `${{ post: 'بوست', carousel: 'كاروسيل', reel: 'ريل', story: 'ستوري' }[i.kind]} ${i.platforms.join(' + ')} — ${i.scheduled_at}`, summary: i.note_to_ceo || clip(i.caption, 200), payload: { content_id, caption: i.caption, platforms: i.platforms, scheduled_at: i.scheduled_at }, preview: { media: i.media.map(m => ({ id: m, url: fileUrl(m), kind: getFile(m).kind })), caption: i.caption } });
      run(`UPDATE content SET approval_id=(SELECT id FROM approvals WHERE kind='publish_post' AND json_extract(payload,'$.content_id')=?) WHERE id=?`, content_id, content_id);
      return msg;
    },
  },
  social_insights: {
    description: 'Likes and comments on recent Instagram posts.',
    input_schema: S({ limit: num('default 12') }),
    run: ({ limit = 12 }) => meta.igInsights(Math.min(30, limit)),
  },
  comments_list: {
    description: 'Recent comments on our Instagram and Facebook posts, with whether we already replied.',
    input_schema: S({ only_unreplied: bool('default true') }),
    run: async ({ only_unreplied = true }) => (await meta.recentComments(10)).filter(c => !only_unreplied || !c.replied).slice(0, 40),
  },
  propose_comment_reply: {
    description: 'Propose a public reply to a comment.',
    input_schema: S({ platform: en(['instagram', 'facebook'], ''), comment_id: str(''), comment_text: str('the original comment'), user: str(''), reply: str('our reply, Egyptian Arabic') }, ['platform', 'comment_id', 'comment_text', 'reply']),
    run: (i, ctx) => propose({ kind: 'reply_comment', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `رد على ${i.user || 'كومنت'}: ${clip(i.comment_text, 60)}`, summary: `الكومنت: ${i.comment_text}\nالرد: ${i.reply}`, payload: { platform: i.platform, comment_id: i.comment_id, reply: i.reply, comment_text: i.comment_text } }),
  },
  propose_ad_campaign: {
    description: 'Propose a paid ad campaign. Nothing is spent without the CEO.',
    input_schema: S({ name: str(''), platform: en(['meta', 'tiktok'], ''), objective: str('e.g. messages, sales, reach'), product: str('product id'), audience: str('age, gender, interests, governorates'), creative: arr({ type: 'string' }, 'file ids'), copy: str('ad text'), daily_budget_egp: num(''), days: num(''), target_cost_per_order_egp: num(''), reasoning: str('why this, in Egyptian Arabic') }, ['name', 'platform', 'objective', 'audience', 'daily_budget_egp', 'days', 'reasoning']),
    run: (i, ctx) => propose({ kind: 'ad_spend', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `إعلان: ${i.name} — ${egp(i.daily_budget_egp)} × ${i.days} يوم = ${egp(i.daily_budget_egp * i.days)}`, summary: i.reasoning, payload: i, preview: { media: (i.creative || []).filter(getFile).map(m => ({ id: m, url: fileUrl(m), kind: getFile(m).kind })) } }),
  },

  /* ── HR ── */
  propose_new_agent: {
    description: 'Propose hiring a new AI employee. Needs the CEO.',
    input_schema: S({ id: str('english id, lowercase_with_underscores'), name: str('Arabic job name'), title_en: str(''), dept: en(['الإدارة', 'المبيعات', 'العمليات', 'التسويق', 'المالية'], ''), role: str('job description in English: what to do, how to decide, what never to do, language'), tools: arr({ type: 'string' }, 'tool names from tools_catalog'), effort: en(['low', 'medium', 'high'], ''), why: str('why the company needs this, Egyptian Arabic') }, ['id', 'name', 'dept', 'role', 'tools', 'why']),
    run: (i, ctx) => {
      const bad = i.tools.filter(t => !TOOLS[t] && t !== 'web_search');
      if (bad.length) return { error: 'أدوات مش موجودة: ' + bad.join(', ') };
      const tools = [...new Set(['remember', 'recall', 'hand_off', 'report_to_ceo', ...i.tools])];
      return propose({ kind: 'hire_agent', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `تعيين: ${i.name}`, summary: i.why, payload: { agent: { ...i, tools } } });
    },
  },
  propose_agent_change: {
    description: 'Propose changing an employee: switch on/off, model, effort, or extra instructions (and role/tools for custom employees).',
    input_schema: S({ id: str(''), changes: { type: 'object', properties: { enabled: { type: 'boolean' }, model: { type: 'string' }, effort: { type: 'string' }, extra: { type: 'string' }, role: { type: 'string' }, tools: { type: 'array', items: { type: 'string' } } } }, reason: str('Egyptian Arabic') }, ['id', 'changes', 'reason']),
    run: (i, ctx) => agent(i.id) ? propose({ kind: 'change_agent', agent_id: ctx.agent.id, task_id: ctx.task.id, title: `تعديل: ${agent(i.id).name}`, summary: i.reason, payload: { id: i.id, changes: i.changes } }) : { error: 'مش موجود' },
  },

  /* ── reviewer ── */
  approval_get: {
    description: 'Open one approval request with everything in it (and its images).',
    input_schema: S({ id: num('approval id') }, ['id']),
    run: async ({ id }) => {
      const a = approval(id);
      if (!a) return { error: 'مش موجود' };
      const out = [{ type: 'text', text: JSON.stringify({ id: a.id, kind: a.kind, by: a.agent_id, title: a.title, summary: a.summary, status: a.status, payload: a.payload }, null, 1).slice(0, 30000) }];
      const imgs = [...(a.payload.product?.images || []).map(i => i.src), ...(a.preview?.media || []).filter(m => m.kind === 'image').map(m => m.id)].filter(x => getFile(x)).slice(0, 4);
      for (const i of imgs) out.push(await imageBlock(getFile(i)));
      return blocks(out);
    },
  },
  review_pass: {
    description: 'Approve an item as reviewer; it goes on to the CEO. You may include small fixes (same field names as the payload).',
    input_schema: S({ id: num('approval id'), note: str('one line for the CEO, Egyptian Arabic'), fixes: { type: 'object', description: 'optional corrected fields' } }, ['id', 'note']),
    run: ({ id, note, fixes }) => reviewPass(id, note, fixes),
  },
  review_return: {
    description: 'Send an item back to the employee who made it, with what to fix.',
    input_schema: S({ id: num('approval id'), problems: str('concrete list of what to fix, Egyptian Arabic') }, ['id', 'problems']),
    run: ({ id, problems }) => reviewReturn(id, problems),
  },
};

/** Claude API tool list for one employee (stable order so the prompt cache keeps hitting) */
export function toolsFor(names) {
  const out = [];
  for (const n of [...names].sort()) {
    if (n === 'web_search') continue;
    const t = TOOLS[n];
    if (t) out.push({ name: n, description: t.description, input_schema: t.input_schema });
  }
  if (names.includes('web_search')) out.push({ type: 'web_search_20260318', name: 'web_search', max_uses: 5, user_location: { type: 'approximate', country: 'EG', timezone: 'Africa/Cairo' } });
  return out;
}

export async function runTool(name, input, ctx) {
  const t = TOOLS[name];
  if (!t || !ctx.agent.tools.includes(name)) return { content: text({ error: `الأداة ${name} مش متاحة ليك` }), isError: true };
  try {
    const r = await t.run(input || {}, ctx);
    if (r?.__blocks) return { content: r.__blocks, isError: false };
    const isError = !!(r && typeof r === 'object' && !Array.isArray(r) && r.error);
    return { content: text(r ?? 'تمام'), isError };
  } catch (e) {
    logEvent(ctx.agent.id, 'tool-error', `${name}: ${e.message}`, `task:${ctx.task.id}`);
    return { content: text({ error: e.message }), isError: true };
  }
}
