// The office floor: picks queued tasks and gives them to employees, a few at a time.
import crypto from 'node:crypto';
import { all, get, run, logEvent, kvGet, kvSet } from './db.js';
import { secret } from './secrets.js';
import { budgetBlock } from './budget.js';
import { runTask, Retry, Halt, hasClient } from './agents/runtime.js';
import { onNewTask, task as getTask } from './tasks.js';
import { notifyCEO } from './push.js';
import { agent } from './agents/store.js';
import { clip, sqlNow } from './util.js';

const CONCURRENCY = Number(process.env.FADA_WORKERS || 3);
let running = 0, timer = null, stopped = false;

const keyPrint = () => crypto.createHash('sha256').update(secret('anthropicKey') || '').digest('hex').slice(0, 12);
export const queueState = () => ({ running, halted: kvGet('halted', null)?.msg || null, hasKey: hasClient() });
export function resume() { kvSet('halted', null); logEvent('system', 'queue', 'الموظفين رجعوا يشتغلوا'); kick(); }

function next() {
  // highest priority first; skip employees that are off and conversations already being answered
  return get(`SELECT t.id FROM tasks t JOIN agents a ON a.id = t.agent_id
    WHERE t.status='queued' AND a.enabled=1 AND (t.not_before IS NULL OR t.not_before <= ?)
      AND (t.thread IS NULL OR t.thread = 'ceo' OR NOT EXISTS (SELECT 1 FROM tasks r WHERE r.thread = t.thread AND r.status='running'))
    ORDER BY t.priority, t.id LIMIT 1`, sqlNow());
}

async function work(id) {
  running++;
  run(`UPDATE tasks SET status='running', started_at=datetime('now'), attempts=attempts+1 WHERE id=?`, id);
  const t = getTask(id);
  try {
    const result = await runTask(id);
    run(`UPDATE tasks SET status='done', result=?, finished_at=datetime('now'), error=NULL WHERE id=?`, result, id);
    logEvent(t.agent_id, 'done', `${agent(t.agent_id)?.name}: ${clip(t.title, 80)} ✓`, `task:${id}`);
  } catch (e) {
    if (e instanceof Halt) {
      run(`UPDATE tasks SET status='queued', attempts=attempts-1 WHERE id=?`, id);
      if (kvGet('halted')?.msg !== e.message) {
        kvSet('halted', { msg: e.message, kind: e.kind, key: keyPrint(), at: Date.now() });
        const last = kvGet('haltNotice');
        if (last?.msg !== e.message || Date.now() - last.at > 6 * 3600e3) {
          kvSet('haltNotice', { msg: e.message, at: Date.now() });
          await notifyCEO({ title: 'الموظفين وقفوا', body: e.message, url: '/#/settings', urgent: true, type: 'error' });
        }
      }
    } else if (e instanceof Retry && t.attempts < 5) {
      run(`UPDATE tasks SET status='queued', not_before=?, error=? WHERE id=?`, sqlNow(e.delayMs * t.attempts), e.message, id);
    } else {
      run(`UPDATE tasks SET status='failed', error=?, finished_at=datetime('now') WHERE id=?`, clip(e.message, 1000), id);
      logEvent(t.agent_id, 'error', `${agent(t.agent_id)?.name} ما خلّصش: ${clip(t.title, 60)} — ${clip(e.message, 200)}`, `task:${id}`);
      if (t.created_by === 'ceo' || t.thread === 'ceo') await notifyCEO({ title: `${agent(t.agent_id)?.name} ما خلّصش مهمة`, body: clip(e.message, 140), url: `/#/tasks/${id}`, type: 'error' });
      console.error(`[task ${id}]`, e);
    }
  } finally {
    running--;
    kick();
  }
}

export function kick() {
  if (stopped) return;
  const h = kvGet('halted');
  if (h) {
    // a halt clears itself once its reason is gone: key added or changed, budget raised, new day
    if (!hasClient()) return;
    if ((h.kind === 'key' || h.kind === 'credit') && h.key === keyPrint() && Date.now() - h.at < 30 * 60e3) return;
    if (h.kind === 'budget' && budgetBlock()) return;
    kvSet('halted', null);
  }
  while (running < CONCURRENCY) {
    const n = next();
    if (!n) break;
    run(`UPDATE tasks SET status='running' WHERE id=? AND status='queued'`, n.id);
    work(n.id);
  }
}

export function startQueue() {
  // tasks that were running when the laptop shut down go back in the queue
  run(`UPDATE tasks SET status='queued' WHERE status='running'`);
  onNewTask(() => setImmediate(kick));
  timer = setInterval(kick, 20e3);
  kick();
}
export function stopQueue() { stopped = true; clearInterval(timer); }

export function cancelTask(id) {
  const t = getTask(id);
  if (!t || !['queued', 'held'].includes(t.status)) throw new Error('المهمة دي مش في الانتظار');
  run(`UPDATE tasks SET status='cancelled', finished_at=datetime('now') WHERE id=?`, id);
}
export function retryTask(id) {
  const t = getTask(id);
  if (!t || !['failed', 'cancelled'].includes(t.status)) throw new Error('المهمة دي مش فاشلة');
  run(`UPDATE tasks SET status='queued', error=NULL, not_before=NULL, attempts=0 WHERE id=?`, id);
  kick();
}
