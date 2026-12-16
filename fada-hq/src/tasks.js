// Tasks are the unit of work: one employee, one job. Chat lines are what people see.
import { all, get, run, j, logEvent } from './db.js';
import { agent } from './agents/store.js';

const wake = new Set();
export const onNewTask = fn => wake.add(fn);

export function createTask({ agent_id, title, input = '', created_by = 'ceo', parent_id = null, priority = 5, attachments = [], thread = null, not_before = null }) {
  const a = agent(agent_id);
  if (!a) throw new Error(`مفيش موظف اسمه ${agent_id}`);
  const r = run(`INSERT INTO tasks(agent_id,title,input,created_by,parent_id,priority,attachments,thread,not_before) VALUES(?,?,?,?,?,?,?,?,?)`,
    agent_id, String(title).slice(0, 200), String(input || '').slice(0, 30000), created_by, parent_id, priority,
    JSON.stringify((attachments || []).slice(0, 20)), thread, not_before);
  const id = Number(r.lastInsertRowid);
  logEvent(agent_id, 'task', `مهمة جديدة لـ${a.name}: ${title}`, `task:${id}`);
  for (const fn of wake) { try { fn(); } catch {} }
  return id;
}

export const task = id => { const t = get('SELECT * FROM tasks WHERE id=?', id); return t && { ...t, attachments: j(t.attachments, []) }; };

export function step(task_id, kind, name, text, data) {
  run('INSERT INTO steps(task_id,kind,name,text,data) VALUES(?,?,?,?,?)', task_id, kind, name || null,
    String(text ?? '').slice(0, 20000), data === undefined ? null : JSON.stringify(data).slice(0, 50000));
}
export const steps = task_id => all('SELECT * FROM steps WHERE task_id=? ORDER BY id', task_id).map(s => ({ ...s, data: j(s.data) }));

/** how deep a chain of hand-offs is (to stop employees passing work around forever) */
export function depth(id) {
  let d = 0, cur = get('SELECT parent_id FROM tasks WHERE id=?', id);
  while (cur?.parent_id && d < 20) { d++; cur = get('SELECT parent_id FROM tasks WHERE id=?', cur.parent_id); }
  return d;
}

/* ── chat lines (CEO ↔ chief, customers ↔ customer service) ── */
const chatListeners = new Set();
export const onChat = fn => { chatListeners.add(fn); return () => chatListeners.delete(fn); };
export function addChat({ channel, peer = '', role, text, attachments = [], agent_id = null, meta = null }) {
  const r = run('INSERT INTO chat(channel,peer,role,text,attachments,agent_id,meta) VALUES(?,?,?,?,?,?,?)',
    channel, peer, role, String(text ?? '').slice(0, 20000), JSON.stringify(attachments), agent_id, meta ? JSON.stringify(meta) : null);
  const line = { id: Number(r.lastInsertRowid), channel, peer, role, text, attachments, agent_id, meta, ts: new Date().toISOString() };
  for (const fn of chatListeners) { try { fn(line); } catch {} }
  return line;
}
export const chatLines = (channel, peer = '', limit = 50, before = null) =>
  all(`SELECT * FROM chat WHERE channel=? AND peer=? ${before ? 'AND id < ?' : ''} ORDER BY id DESC LIMIT ?`, ...(before ? [channel, peer, before, limit] : [channel, peer, limit]))
    .reverse().map(c => ({ ...c, attachments: j(c.attachments, []), meta: j(c.meta) }));
