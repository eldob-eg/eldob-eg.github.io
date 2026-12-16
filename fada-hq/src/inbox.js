// Messages coming in: from customers (WhatsApp/Instagram/Messenger) and from the CEO.
import { get, run, logEvent } from './db.js';
import { agent } from './agents/store.js';
import { createTask, addChat, chatLines } from './tasks.js';
import { notifyCEO } from './push.js';
import { saveBuffer, file as getFile } from './files.js';
import * as meta from './integrations/meta.js';
import { clip } from './util.js';

/** one inbound customer message (already parsed from a webhook) */
export async function customerMessage({ channel, peer, name = '', text = '', media = [] }) {
  peer = String(peer).replace(/[^\w]/g, '');
  if (!peer) return;
  run(`INSERT INTO contacts(channel,peer,name,last_in,unread) VALUES(?,?,?,datetime('now'),1)
       ON CONFLICT(channel,peer) DO UPDATE SET last_in=datetime('now'), unread=unread+1, name=CASE WHEN contacts.name IS NULL OR contacts.name='' THEN excluded.name ELSE contacts.name END`,
    channel, peer, name || null);
  const files = [];
  for (const m of media.slice(0, 4)) {
    try {
      if (m.waId) { const d = await meta.waDownload(m.waId); files.push(saveBuffer(d.buf, `${m.kind}.${(d.mime || '').split('/')[1]?.split(';')[0] || 'bin'}`, `customer:${peer}`).id); }
      else if (m.url) { const r = await fetch(m.url); files.push(saveBuffer(Buffer.from(await r.arrayBuffer()), `${m.kind || 'file'}.${(r.headers.get('content-type') || '').split('/')[1]?.split(';')[0] || 'bin'}`, `customer:${peer}`).id); }
    } catch (e) { console.error('[media]', e.message); }
  }
  addChat({ channel, peer, role: 'customer', text, attachments: files });

  const c = get('SELECT * FROM contacts WHERE channel=? AND peer=?', channel, peer);
  const who = c?.name || peer;
  if (c?.takeover) {
    await notifyCEO({ title: `${who} (إنت ماسك المحادثة)`, body: clip(text, 140), url: `/#/inbox/${channel}/${peer}`, urgent: true, type: 'customer' });
    return;
  }
  const cs = agent('customer_service');
  if (!cs?.enabled) {
    await notifyCEO({ title: `رسالة جديدة من ${who}`, body: clip(text, 140), url: `/#/inbox/${channel}/${peer}`, type: 'customer' });
    return;
  }
  const thread = `${channel}:${peer}`;
  // one waiting task per conversation is enough: it reads the whole history when it starts
  if (!get(`SELECT id FROM tasks WHERE thread=? AND status='queued'`, thread)) {
    createTask({ agent_id: 'customer_service', title: `رسالة من ${who}`, created_by: 'system', priority: 2, thread });
  }
}

/** the CEO writes to an employee (the chief by default) from the panel */
export function ceoMessage({ text, attachments = [], to = 'chief' }) {
  const a = agent(to);
  if (!a) throw new Error('موظف مش موجود');
  const files = attachments.filter(f => getFile(f));
  addChat({ channel: 'ceo', role: 'ceo', text, attachments: files, meta: to !== 'chief' ? { to } : null });
  const recent = chatLines('ceo', '', 14).slice(0, -1)
    .map(l => `${l.role === 'ceo' ? 'الـ CEO' : agent(l.agent_id)?.name || 'موظف'}: ${clip(l.text, 600)}`).join('\n');
  const id = createTask({
    agent_id: to, title: clip(text || 'ملفات من الـ CEO', 120), created_by: 'ceo', priority: 1, thread: 'ceo', attachments: files,
    input: `${recent ? `آخر الكلام في شات الـ CEO (للسياق بس):\n${recent}\n\n` : ''}رسالة الـ CEO الجديدة ليك:\n${text || '(بعت ملفات من غير كلام)'}`,
  });
  if (!a.enabled) logEvent('system', 'warn', `${a.name} مش شغال، المهمة هتستنى لحد ما تفعّله`, `task:${id}`);
  return id;
}

/** the CEO replies to a customer himself */
export async function ceoReply({ channel, peer, text, file }) {
  await meta.sendMessage(channel, peer, text, file);
  addChat({ channel, peer, role: 'ceo', text, attachments: file ? [file] : [] });
  run(`UPDATE contacts SET last_out=datetime('now'), unread=0 WHERE channel=? AND peer=?`, channel, peer);
}
