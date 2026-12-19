// node queue/test-core.js — checks the queue engine with a fake clock (Cairo = UTC+2 in winter)
const Q = require('./core.js');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) pass++; else { fail++; console.log('FAIL ' + name + (extra !== undefined ? '  — ' + JSON.stringify(extra) : '')); } };

const OFF = 2 * 3600000;
const pad = n => String(n).padStart(2, '0');
function clk(ms) {
  const d = new Date(ms + OFF), p = new Date(ms + OFF - 864e5);
  return { ms, min: d.getUTCHours() * 60 + d.getUTCMinutes(), wd: d.getUTCDay(),
    ymd: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    ymdPrev: `${p.getUTCFullYear()}-${pad(p.getUTCMonth() + 1)}-${pad(p.getUTCDate())}` };
}
const at = (s) => Date.parse(s + '+02:00');   // Cairo wall time → ms
const M = 60000;

const data = {
  openAt: '14:00', closeAt: '04:00',
  barbers: [
    { id: 'A', name: 'ibrahem', status: 'active', days: [1, 2, 3, 4, 5, 6] },   // off Sunday
    { id: 'B', name: 'mohamed', status: 'active', days: [0, 2, 3, 4, 5, 6] },   // off Monday
    { id: 'H', name: 'hidden', status: 'hidden' }
  ]
};
let cfg = Q.config(data);
ok('hidden barber dropped', cfg.barbers.length === 2);
ok('default services', cfg.services.length === 6 && cfg.services[0].id === 'cut');
ok('default policy', cfg.policy.grace === 10 && cfg.policy.max === 25);
ok('tempClosed object off', Q.config({ tempClosed: { on: false, text: 'x' } }).tempClosed === false);
ok('tempClosed object on', Q.config({ tempClosed: { on: true } }).tempClosed === true);

// Thursday 17 Dec 2026, 18:00 Cairo
let now = at('2026-12-17T18:00:00');
let st = Q.emptyState('');
let r = Q.act(st, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'كريم', ph: '01012345678' });
ok('join ok', r.ok && r.t.n === 1 && r.t.st === 'wait' && r.t.e === 25, r);
ok('day set on first act', st.day === '2026-12-17', st.day);
const karim = r.t;
r = Q.act(st, cfg, clk(now + M), { op: 'join', b: 'A', s: ['cut', 'beard'], nm: 'ليث' });
const laith = r.t;
ok('second join, 40 min', r.ok && r.t.n === 2 && r.t.e === 40);
let tv = Q.ticketView(st, cfg, clk(now + M), laith);
ok('laith waits behind karim', tv.ahead === 1 && tv.wait === 25, tv);
ok('range', tv.lo === 20 && tv.hi === 30, tv);

// bad joins
ok('needs a name', Q.act(st, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'x' }).err === 'name');
ok('needs a service', Q.act(st, cfg, clk(now), { op: 'join', b: 'A', s: ['nope'], nm: 'سامي' }).err === 'svc');
ok('hidden barber refused', Q.act(st, cfg, clk(now), { op: 'join', b: 'H', s: ['cut'], nm: 'سامي' }).err === 'nobarber');
// closed at 10:00
ok('closed in the morning', Q.act(st, cfg, clk(at('2026-12-17T10:00:00')), { op: 'join', b: 'A', s: ['cut'], nm: 'سامي' }).err !== undefined);

// fastest: A has 65 min, B empty → B
r = Q.act(st, cfg, clk(now + 2 * M), { op: 'join', b: 'fast', s: ['cut'], nm: 'باسل' });
ok('fastest picks the empty barber', r.ok && r.t.b === 'B', r.t && r.t.b);
const basel = r.t;

// barber A: next → karim not here → called
r = Q.act(st, cfg, clk(now + 3 * M), { op: 'next', b: 'A' });
ok('next calls someone not here yet', r.ok && r.called && r.t.i === karim.i && karim.st === 'called');
tv = Q.ticketView(st, cfg, clk(now + 3 * M), karim);
ok('called ticket shows deadline', tv.graceEnd === now + 3 * M + 10 * M, tv);
// laith arrives, barber seats laith while karim keeps his place
Q.act(st, cfg, clk(now + 4 * M), { op: 'here', i: laith.i, k: laith.k });
ok('customer marks arrived', laith.st === 'here');
ok('wrong token refused', Q.act(st, cfg, clk(now), { op: 'here', i: laith.i, k: 'bad' }).err === 'ticket');
r = Q.act(st, cfg, clk(now + 4 * M), { op: 'seat', b: 'A', i: laith.i });
ok('seat laith', r.ok && laith.st === 'chair');
ok('cannot seat two', Q.act(st, cfg, clk(now + 4 * M), { op: 'seat', b: 'A', i: karim.i }).err === 'busy');
ok('karim still first', Q.barberPlan(st, cfg, clk(now + 4 * M), 'A').rows[0].t === karim);
// karim never comes → no-show after 10 minutes
Q.tick(st, cfg, clk(now + 12 * M + 59000));
ok('not yet a no-show at 9:59', karim.st === 'called');
let ev = Q.tick(st, cfg, clk(now + 13 * M));
ok('no-show after grace', karim.st === 'noshow' && ev.some(e => e.type === 'final' && e.t.i === karim.i));
// finish laith after 36 min → learning sample
r = Q.act(st, cfg, clk(now + 40 * M), { op: 'finish', b: 'A' });
ok('finish', r.ok && laith.st === 'done');
ok('learned one sample', st.learn.A.cut[1] === 1 && st.learn.A.beard[1] === 1, st.learn.A);
ok('stats', st.st.A.d === 1 && st.st.A.x === 1, st.st.A);
// learning only kicks in after 3 samples
ok('not used before 3 samples', Q.estOf(st, cfg, 'A', ['cut']) === 25);
for (let i = 0; i < 3; i++) {
  const t0 = now + (50 + i * 30) * M;
  const w = Q.act(st, cfg, clk(t0), { op: 'walkin', b: 'A', s: ['cut'] });
  ok('walk-in arrives present', w.ok && w.t.st === 'here' && w.t.nm === 'زبون');
  Q.act(st, cfg, clk(t0), { op: 'next', b: 'A' });
  ok('walk-in seated by next', w.t.st === 'chair');
  Q.act(st, cfg, clk(t0 + 20 * M), { op: 'finish', b: 'A' });
}
const learnedCut = Q.estOf(st, cfg, 'A', ['cut']);
ok('learned cut ≈ 20-23 min now', learnedCut >= 19 && learnedCut <= 23, learnedCut);
ok('other barber unaffected', Q.estOf(st, cfg, 'B', ['cut']) === 25);
// wild timing ignored (forgot to press finish for 3 hours)
const before = JSON.stringify(st.learn.A.cut);
const w2 = Q.act(st, cfg, clk(now + 150 * M), { op: 'walkin', b: 'A', s: ['cut'] }).t;
Q.act(st, cfg, clk(now + 150 * M), { op: 'next', b: 'A' });
Q.act(st, cfg, clk(now + 330 * M), { op: 'finish', b: 'A' });
ok('3-hour cut ignored for learning', JSON.stringify(st.learn.A.cut) === before && w2.st === 'done');

// chair remaining time feeds the wait
let st2 = Q.emptyState('');
const t2 = at('2026-12-17T20:00:00');
const x1 = Q.act(st2, cfg, clk(t2), { op: 'walkin', b: 'B', s: ['cut'] }).t;
Q.act(st2, cfg, clk(t2), { op: 'next', b: 'B' });
const x2 = Q.act(st2, cfg, clk(t2 + 10 * M), { op: 'join', b: 'B', s: ['beard'], nm: 'عمر' }).t;
tv = Q.ticketView(st2, cfg, clk(t2 + 10 * M), x2);
ok('wait = rest of the cut on the chair', tv.wait === 15 && tv.ahead === 0, tv);
const pv = Q.publicView(st2, cfg, clk(t2 + 10 * M));
const pB = pv.barbers.find(b => b.id === 'B');
ok('public view: next joiner wait', pB.wait === 30 && pB.count === 1 && pB.busy, pB);
ok('public view hides names', JSON.stringify(pv).indexOf('عمر') < 0);
// over-running cut: at least 1 minute left
tv = Q.ticketView(st2, cfg, clk(t2 + 40 * M), x2);
ok('over-running cut still counts 1 min', tv.wait === 1, tv);

// day off and vacation
const sun = at('2026-12-20T18:00:00');   // Sunday: A is off
let st3 = Q.emptyState('');
ok('day off refused', Q.act(st3, cfg, clk(sun), { op: 'join', b: 'A', s: ['cut'], nm: 'سامي' }).err === 'dayoff');
ok('fastest skips the one off today', Q.act(st3, cfg, clk(sun), { op: 'join', b: 'fast', s: ['cut'], nm: 'سامي' }).t.b === 'B');
// after midnight on Monday 01:00 it's still Sunday's shift → A still off, B still working
const monNight = at('2026-12-21T01:00:00');
ok('Mon 1 AM still Sunday shift (A off)', Q.joinBlock(st3, cfg, clk(monNight), 'A', 'now') === 'dayoff');
ok('Mon 1 AM B can take people', Q.joinBlock(st3, cfg, clk(monNight), 'B', 'now') === '');
ok('day key stays Sunday at 1 AM', Q.dayKey(cfg, clk(monNight)) === '2026-12-20');
ok('day key changes at 6 AM', Q.dayKey(cfg, clk(at('2026-12-21T06:00:00'))) === '2026-12-21');
// "late": won't take someone who'd reach the chair after closing
let st4 = Q.emptyState('');
const late = at('2026-12-18T03:40:00');
Q.act(st4, cfg, clk(late), { op: 'join', b: 'B', s: ['fade'], nm: 'أحمد' });
ok('too late to finish before closing', Q.act(st4, cfg, clk(late + M), { op: 'join', b: 'B', s: ['cut'], nm: 'محمود' }).err === 'late');

// paused barber
let st5 = Q.emptyState('');
Q.act(st5, cfg, clk(now), { op: 'accept', b: 'A', on: false });
ok('paused refuses', Q.act(st5, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'سامي' }).err === 'paused');
Q.act(st5, cfg, clk(now), { op: 'accept', b: 'A', on: true });
ok('accepting again', Q.act(st5, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'سامي' }).ok);
// full line
const cfgSmall = Q.config(Object.assign({}, data, { queue: { max: 2 } }));
let st6 = Q.emptyState('');
Q.act(st6, cfgSmall, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'واحد' });
Q.act(st6, cfgSmall, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'اتنين' });
ok('full line refused', Q.act(st6, cfgSmall, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'تلاتة' }).err === 'full');
// remote join switched off
ok('remote off', Q.act(Q.emptyState(''), Q.config(Object.assign({}, data, { queue: { remote: false } })), clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'سامي' }).err === 'remoteoff');

// timed booking: wants 20:00, line empty → joins at 19:58
let st7 = Q.emptyState('');
const s0 = at('2026-12-17T17:00:00');
r = Q.act(st7, cfg, clk(s0), { op: 'join', b: 'B', s: ['cut'], nm: 'هشام', mode: 'at', at: at('2026-12-17T20:00:00') });
ok('timed booking stored', r.ok && r.t.st === 'sched' && r.t.o === 'sched', r);
const hs = r.t;
ok('second booking same hour refused', Q.act(st7, cfg, clk(s0), { op: 'join', b: 'B', s: ['cut'], nm: 'وليد', mode: 'at', at: at('2026-12-17T20:30:00') }).err === 'hourfull');
ok('other hour fine', Q.act(st7, cfg, clk(s0), { op: 'join', b: 'B', s: ['cut'], nm: 'وليد', mode: 'at', at: at('2026-12-17T21:10:00') }).ok);
ok('too soon refused', Q.act(st7, cfg, clk(s0), { op: 'join', b: 'A', s: ['cut'], nm: 'وليد', mode: 'at', at: s0 + 5 * M }).err === 'attime');
ok('closed time refused', Q.act(st7, cfg, clk(s0), { op: 'join', b: 'A', s: ['cut'], nm: 'وليد', mode: 'at', at: at('2026-12-18T05:00:00') }).err === 'atclosed');
Q.tick(st7, cfg, clk(at('2026-12-17T19:57:00')));
ok('not in line at 19:57', hs.st === 'sched');
Q.tick(st7, cfg, clk(at('2026-12-17T19:58:00')));
ok('joins the line at 19:58', hs.st === 'wait');
// with a long line it joins earlier: 3 cuts ahead = 75 min → joins ~18:43 for 20:00
let st8 = Q.emptyState('');
const s1 = at('2026-12-17T18:30:00');
for (const nm of ['أ1', 'ب2', 'ج3']) Q.act(st8, cfg, clk(s1), { op: 'join', b: 'A', s: ['cut'], nm });
const ts = Q.act(st8, cfg, clk(s1), { op: 'join', b: 'A', s: ['cut'], nm: 'تامر', mode: 'at', at: at('2026-12-17T20:00:00') }).t;
const tvs = Q.ticketView(st8, cfg, clk(s1), ts);
ok('timed ticket says when it will join', Math.abs(tvs.joinAround - at('2026-12-17T18:43:00')) < 2 * M, new Date(tvs.joinAround + OFF).toISOString());
Q.tick(st8, cfg, clk(at('2026-12-17T18:43:00')));
ok('joined behind the three', ts.st === 'wait' && Q.ticketView(st8, cfg, clk(at('2026-12-17T18:43:00')), ts).ahead === 3);

// leave + unseat + move + remove
let st9 = Q.emptyState('');
const a1 = Q.act(st9, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'أول' }).t;
const a2 = Q.act(st9, cfg, clk(now + 1000), { op: 'join', b: 'A', s: ['cut'], nm: 'تاني' }).t;
const a3 = Q.act(st9, cfg, clk(now + 2000), { op: 'join', b: 'A', s: ['cut'], nm: 'تالت' }).t;
Q.act(st9, cfg, clk(now), { op: 'move', b: 'A', i: a3.i, dir: -1 });
ok('move up', Q.barberPlan(st9, cfg, clk(now), 'A').rows.map(x => x.t.nm).join() === 'أول,تالت,تاني');
r = Q.act(st9, cfg, clk(now), { op: 'leave', i: a2.i, k: a2.k });
ok('customer leaves', r.ok && a2.st === 'cancel' && st9.st.A.c === 1);
Q.act(st9, cfg, clk(now), { op: 'seat', b: 'A', i: a3.i });
Q.act(st9, cfg, clk(now), { op: 'unseat', b: 'A' });
ok('unseat goes back to the front', a3.st === 'here' && Q.barberPlan(st9, cfg, clk(now), 'A').rows[0].t === a3);
Q.act(st9, cfg, clk(now), { op: 'remove', b: 'A', i: a1.i });
ok('barber removes', a1.st === 'gone');
ok('barber can’t touch another barber’s ticket', Q.act(st9, cfg, clk(now), { op: 'remove', b: 'B', i: a3.i }).err === 'ticket');

// old finished tickets are dropped after 45 min, new day clears everything
const nTickets = st9.t.length;
Q.tick(st9, cfg, clk(now + 46 * M));
ok('finished tickets pruned', st9.t.length === nTickets - 2, st9.t.map(t => t.st));
ev = Q.tick(st9, cfg, clk(at('2026-12-18T07:00:00')));
ok('new day: line cleared and archived', st9.t.length === 0 && st9.seq === 0 && ev.some(e => e.t.st === 'expired') && st9.day === '2026-12-18');

// barber view
let st10 = Q.emptyState('');
const c1 = Q.act(st10, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: 'كريم', ph: '010 1234 5678' }).t;
const bv = Q.barberView(st10, cfg, clk(now), 'A');
ok('barber sees name and phone', bv.line[0].nm === 'كريم' && bv.line[0].ph === '01012345678', bv.line[0]);
ok('barber learned table', bv.learned.length === 6 && bv.learned[0].used === 25);
ok('phone cleaned', c1.ph === '01012345678');
ok('names cleaned', Q.act(st10, cfg, clk(now), { op: 'join', b: 'A', s: ['cut'], nm: '<b>سيد</b>' }).t.nm === 'bسيد/b');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
