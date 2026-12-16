import { all, get, run, j } from '../db.js';
import { ROSTER } from './roster.js';

const BUILTIN = Object.fromEntries(ROSTER.map(a => [a.id, a]));

/** Seed the built-in employees once; later edits (model, effort, on/off, extra notes) are kept. */
export function seedAgents() {
  for (const a of ROSTER) {
    const row = get('SELECT id FROM agents WHERE id=?', a.id);
    if (!row) {
      run(`INSERT INTO agents(id,name,title_en,dept,importance,phase,enabled,effort,role,tools,custom) VALUES(?,?,?,?,?,?,?,?,?,?,0)`,
        a.id, a.name, a.title_en, a.dept, a.importance, a.phase, a.phase === 1 ? 1 : 0, a.effort, a.role, JSON.stringify(a.tools));
    } else {
      // built-in job descriptions and tools follow the code; CEO's settings stay
      run('UPDATE agents SET name=?, title_en=?, dept=?, importance=?, phase=?, role=?, tools=? WHERE id=? AND custom=0',
        a.name, a.title_en, a.dept, a.importance, a.phase, a.role, JSON.stringify(a.tools), a.id);
    }
  }
}

const shape = r => r && ({
  ...r, enabled: !!r.enabled, custom: !!r.custom, tools: j(r.tools, []),
  tasks: BUILTIN[r.id]?.tasks || [],
});

export const agent = id => shape(get('SELECT * FROM agents WHERE id=?', id));
export const agents = () => all('SELECT * FROM agents ORDER BY custom, rowid').map(shape);

export function updateAgent(id, patch) {
  const a = agent(id);
  if (!a) throw new Error('موظف مش موجود');
  const allowed = { enabled: v => (v ? 1 : 0), model: v => v || null, effort: v => v || null, extra: v => String(v || '').slice(0, 4000) };
  if (a.custom) Object.assign(allowed, { name: String, dept: String, role: String, tools: v => JSON.stringify(v), importance: Number });
  for (const [k, f] of Object.entries(allowed)) if (k in patch) run(`UPDATE agents SET ${k}=? WHERE id=?`, f(patch[k]), id);
  return agent(id);
}

export function createAgent(def) {
  const id = String(def.id || '').toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40);
  if (!id || get('SELECT id FROM agents WHERE id=?', id)) throw new Error('اسم الموظف (id) مكرر أو فاضي');
  run(`INSERT INTO agents(id,name,title_en,dept,importance,phase,enabled,effort,role,tools,custom) VALUES(?,?,?,?,?,?,1,?,?,?,1)`,
    id, def.name, def.title_en || '', def.dept || 'الإدارة', Number(def.importance || 3), 0, def.effort || 'medium', def.role, JSON.stringify(def.tools || []));
  return agent(id);
}
