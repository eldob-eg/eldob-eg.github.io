// What the AI employees cost, and the hard monthly cap the CEO sets.
import { get, all, run, settings, logEvent, kvGet, kvSet } from './db.js';

// USD per million tokens. cache write = 1.25x input (5 min TTL), cache read listed.
export const MODELS = {
  'claude-opus-5-5': { label: 'Claude Opus 5.5 (الأذكى)', in: 4, out: 20, cacheRead: 0.2 },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5 (متوازن)', in: 2, out: 10, cacheRead: 0.1 },
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5 (الأرخص)', in: 0.1, out: 0.5, cacheRead: 0.01 },
  'claude-opus-5': { label: 'Claude Opus 5', in: 5, out: 25, cacheRead: 0.5 },
  'claude-opus-4-8': { label: 'Claude Opus 4.8', in: 5, out: 25, cacheRead: 0.5 },
  'claude-sonnet-5': { label: 'Claude Sonnet 5', in: 2, out: 10, cacheRead: 0.2 },
};
const WEB_SEARCH_USD = 0.01; // $10 per 1000 searches

export function costOf(model, u = {}) {
  const p = MODELS[model] || MODELS['claude-opus-5-5'];
  const inTok = u.input_tokens || 0, outTok = u.output_tokens || 0;
  const cr = u.cache_read_input_tokens || 0, cw = u.cache_creation_input_tokens || 0;
  const searches = u.server_tool_use?.web_search_requests || 0;
  return (inTok * p.in + cw * p.in * 1.25 + cr * p.cacheRead + outTok * p.out) / 1e6 + searches * WEB_SEARCH_USD;
}

export function recordUsage(agentId, taskId, model, u) {
  const cost = costOf(model, u);
  run(`INSERT INTO usage(agent_id,task_id,model,input_tokens,output_tokens,cache_read,cache_write,web_searches,cost) VALUES(?,?,?,?,?,?,?,?,?)`,
    agentId, taskId, model, u.input_tokens || 0, u.output_tokens || 0, u.cache_read_input_tokens || 0,
    u.cache_creation_input_tokens || 0, u.server_tool_use?.web_search_requests || 0, cost);
  if (taskId) run('UPDATE tasks SET cost = cost + ? WHERE id=?', cost, taskId);
  return cost;
}

const monthStart = () => { const d = new Date(); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`; };
const dayStart = () => new Date().toISOString().slice(0, 10);

export const spentMonth = () => get(`SELECT COALESCE(SUM(cost),0) c FROM usage WHERE ts >= ?`, monthStart()).c;
export const spentToday = () => get(`SELECT COALESCE(SUM(cost),0) c FROM usage WHERE ts >= ?`, dayStart()).c;

/** null when there is room; otherwise the reason in Arabic. Fires one warning per month at warnAt. */
export function budgetBlock() {
  const b = settings().budget, m = spentMonth(), d = spentToday();
  if (b.monthlyUsd > 0 && m >= b.monthlyUsd) return `وصلنا للحد الأقصى في الشهر (${b.monthlyUsd}$). الموظفين واقفين لحد ما تزوّد الحد أو الشهر يخلص.`;
  if (b.dailyUsd > 0 && d >= b.dailyUsd) return `وصلنا للحد الأقصى النهارده (${b.dailyUsd}$). الشغل هيكمل بكرة، أو زوّد الحد من الإعدادات.`;
  const key = 'budgetWarn:' + monthStart();
  if (b.monthlyUsd > 0 && m >= b.monthlyUsd * b.warnAt && !kvGet(key)) {
    kvSet(key, true);
    logEvent('system', 'budget', `اتصرف ${m.toFixed(2)}$ من ${b.monthlyUsd}$ الشهر ده`);
  }
  return null;
}

export function usageSummary(days = 30) {
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  return {
    month: spentMonth(), today: spentToday(), budget: settings().budget,
    byAgent: all(`SELECT agent_id, ROUND(SUM(cost),4) cost, COUNT(*) calls FROM usage WHERE ts >= ? GROUP BY agent_id ORDER BY cost DESC`, since),
    byDay: all(`SELECT substr(ts,1,10) day, ROUND(SUM(cost),4) cost FROM usage WHERE ts >= ? GROUP BY day ORDER BY day`, since),
  };
}
