/* El-Dob live queue engine.
 * One piece of logic shared by the bookings sheet (Apps Script), the site's demo mode and the tests,
 * so wait times are worked out the same way everywhere.
 * Pure: no network, no storage, no clock of its own. Callers pass `clk`:
 *   { ms, min (minutes since midnight, Cairo), wd (0 = Sunday), ymd, ymdPrev }
 */
var QCore = (function () {
  'use strict';

  var ACTIVE = { wait: 1, onway: 1, here: 1, called: 1 };          // waiting in line
  var FINAL = { done: 1, noshow: 1, cancel: 1, gone: 1, expired: 1 }; // left the line

  var DEFAULT_SERVICES = [
    { id: 'cut', name: 'قص شعر', min: 25 },
    { id: 'beard', name: 'تحديد دقن', min: 15 },
    { id: 'fade', name: 'سكن فيد', min: 35 },
    { id: 'kids', name: 'حلاقة أطفال', min: 20 },
    { id: 'wash', name: 'غسيل وسشوار', min: 10 },
    { id: 'face', name: 'تنظيف بشرة', min: 20 }
  ];
  var DEFAULT_POLICY = {
    on: true,        // queue switched on
    remote: true,    // customers can join from the site
    max: 25,         // most people waiting per barber
    grace: 10,       // minutes to arrive after being called, then it counts as a no-show
    sched: true,     // "book for a time" allowed
    perHour: 1,      // timed bookings per barber per hour
    showPolicy: true // show the rules before joining
  };
  var KEEP_FINAL_MIN = 45;   // finished tickets stay visible to their owner this long
  var SCHED_LEAD = 2;        // minutes: a timed booking joins the line when it would reach the chair around its time

  function clampInt(v, lo, hi, def) {
    var n = Math.round(Number(v));
    if (!isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, n));
  }
  function hm(s) {
    var m = String(s || '').match(/^(\d{1,2}):(\d{2})/);
    return m ? (Number(m[1]) % 24) * 60 + Number(m[2]) : null;
  }
  function cleanName(s) {
    return String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  }
  function cleanPhone(s) {
    var d = String(s == null ? '' : s).replace(/[^\d+]/g, '').slice(0, 16);
    return d.replace(/\D/g, '').length >= 8 ? d : '';
  }
  function rid(n) {
    var s = '';
    while (s.length < n) s += Math.random().toString(36).slice(2);
    return s.slice(0, n);
  }

  // ---------- configuration (from data.json) ----------
  function config(data) {
    data = data || {};
    var q = data.queue || {};
    var list = Array.isArray(q.services) && q.services.length ? q.services : DEFAULT_SERVICES;
    var services = [];
    list.forEach(function (s) {
      if (s && s.id && s.name) services.push({ id: String(s.id).slice(0, 24), name: String(s.name).slice(0, 40), min: clampInt(s.min, 3, 240, 20) });
    });
    if (!services.length) services = DEFAULT_SERVICES.slice();
    var p = {};
    Object.keys(DEFAULT_POLICY).forEach(function (k) { p[k] = q[k] !== undefined ? q[k] : DEFAULT_POLICY[k]; });
    p.on = !!p.on; p.remote = !!p.remote; p.sched = !!p.sched; p.showPolicy = !!p.showPolicy;
    p.max = clampInt(p.max, 1, 40, 25);
    p.grace = clampInt(p.grace, 2, 60, 10);
    p.perHour = clampInt(p.perHour, 0, 6, 1);
    var barbers = [];
    (data.barbers || []).forEach(function (b) {
      if (!b || !b.id || b.status === 'hidden') return;
      barbers.push({
        id: String(b.id), name: String(b.name || ''), status: b.status || 'active',
        days: Array.isArray(b.days) && b.days.length ? b.days.map(Number) : null
      });
    });
    var open = hm(data.openAt), close = hm(data.closeAt);
    return {
      services: services, policy: p, barbers: barbers,
      open: open == null ? 14 * 60 : open, close: close == null ? 4 * 60 : close,
      tempClosed: data.tempClosed === true || !!(data.tempClosed && data.tempClosed.on === true)
    };
  }

  // ---------- time helpers ----------
  function overnight(cfg) { return cfg.close < cfg.open; }
  function isOpenAt(cfg, min) {
    if (cfg.tempClosed) return false;
    if (cfg.open === cfg.close) return true;
    return overnight(cfg) ? (min >= cfg.open || min < cfg.close) : (min >= cfg.open && min < cfg.close);
  }
  function isOpen(cfg, clk) { return isOpenAt(cfg, clk.min); }
  // after midnight (before closing) we are still on the previous day's shift
  function shiftWd(cfg, clk) { return overnight(cfg) && clk.min < cfg.close ? (clk.wd + 6) % 7 : clk.wd; }
  // the queue's day changes two hours after closing
  function dayKey(cfg, clk) {
    if (!overnight(cfg)) return clk.ymd;
    return clk.min < Math.min(cfg.close + 120, cfg.open) ? clk.ymdPrev : clk.ymd;
  }
  function minuteOf(clk, ms) { return ((Math.floor(clk.min + (ms - clk.ms) / 60000) % 1440) + 1440) % 1440; }
  // minutes from now until the shop closes (Infinity when open all day)
  function minsToClose(cfg, clk) {
    if (cfg.open === cfg.close) return Infinity;
    var d = cfg.close - clk.min;
    return d < 0 ? d + 1440 : d;
  }

  // ---------- state ----------
  function emptyState(day) {
    return { v: 1, day: day || '', seq: 0, t: [], acc: {}, learn: {}, st: {} };
  }
  function barberOf(cfg, id) {
    for (var i = 0; i < cfg.barbers.length; i++) if (cfg.barbers[i].id === id) return cfg.barbers[i];
    return null;
  }
  function svcOf(cfg, id) {
    for (var i = 0; i < cfg.services.length; i++) if (cfg.services[i].id === id) return cfg.services[i];
    return null;
  }
  function findT(state, id) {
    for (var i = 0; i < state.t.length; i++) if (state.t[i].i === id) return state.t[i];
    return null;
  }
  function stats(state, bid) {
    if (!state.st[bid]) state.st[bid] = { d: 0, x: 0, c: 0, sm: 0 };
    return state.st[bid];
  }

  // minutes a service takes at this barber: what the shop set, until he has 3+ real timings
  function svcMin(state, cfg, bid, sid) {
    var d = svcOf(cfg, sid);
    var L = state.learn[bid] && state.learn[bid][sid];
    if (L && L[1] >= 3) return Math.max(3, Math.round(L[0]));
    return d ? d.min : 20;
  }
  function estOf(state, cfg, bid, svcs) {
    var list = (svcs || []).filter(function (s) { return svcOf(cfg, s); });
    if (!list.length) return svcMin(state, cfg, bid, cfg.services[0].id);
    var sum = 0;
    list.forEach(function (s) { sum += svcMin(state, cfg, bid, s); });
    return sum;
  }

  function lineOf(state, bid) {
    return state.t.filter(function (t) { return t.b === bid && ACTIVE[t.st]; })
      .sort(function (x, y) { return (x.r - y.r) || (x.n - y.n); });
  }
  function chairOf(state, bid) {
    for (var i = 0; i < state.t.length; i++) if (state.t[i].b === bid && state.t[i].st === 'chair') return state.t[i];
    return null;
  }

  // wait (minutes) for everyone in a barber's line, and for whoever joins next
  function barberPlan(state, cfg, clk, bid) {
    var chair = chairOf(state, bid);
    var rem = 0;
    if (chair) rem = Math.max(1, chair.e - (clk.ms - chair.a) / 60000);
    var line = lineOf(state, bid), run = rem;
    var rows = line.map(function (t, i) {
      var w = run;
      run += t.e;
      return { t: t, ahead: i, wait: Math.round(w) };
    });
    return { chair: chair, chairRem: Math.round(rem), rows: rows, next: Math.round(run), count: line.length };
  }

  // why a customer can't join this barber right now ('' = they can)
  function joinBlock(state, cfg, clk, bid, mode) {
    var p = cfg.policy, b = barberOf(cfg, bid);
    if (!b) return 'nobarber';
    if (!p.on) return 'off';
    if (!p.remote) return 'remoteoff';
    if (b.status === 'vacation') return 'vacation';
    if (b.days && b.days.indexOf(shiftWd(cfg, clk)) < 0) return 'dayoff';
    if (mode === 'at') return p.sched && p.perHour > 0 ? '' : 'schedoff';
    if (state.acc[bid] === false) return 'paused';
    if (!isOpen(cfg, clk)) return 'closed';
    if (lineOf(state, bid).length >= p.max) return 'full';
    if (barberPlan(state, cfg, clk, bid).next > minsToClose(cfg, clk)) return 'late';
    return '';
  }

  function fastest(state, cfg, clk, svcs) {
    var best = null;
    cfg.barbers.forEach(function (b) {
      if (joinBlock(state, cfg, clk, b.id, 'now')) return;
      var plan = barberPlan(state, cfg, clk, b.id);
      var score = plan.next + estOf(state, cfg, b.id, svcs) * 0.01;
      if (!best || score < best.score) best = { id: b.id, score: score };
    });
    return best ? best.id : null;
  }

  function finalize(state, t, st, clk, ev) {
    t.st = st;
    t.f = clk.ms;
    var s = stats(state, t.b);
    if (st === 'done') { s.d++; if (t.a) s.sm += Math.round((clk.ms - t.a) / 60000); }
    if (st === 'noshow') s.x++;
    if (st === 'cancel') s.c++;
    ev.push({ type: 'final', t: JSON.parse(JSON.stringify(t)) });
  }

  // learn real service times from each finished cut (wild timings are ignored)
  function learn(state, cfg, t, clk) {
    if (!t.a) return;
    var actual = (clk.ms - t.a) / 60000;
    var defs = (t.s || []).map(function (s) { return svcOf(cfg, s); }).filter(Boolean);
    if (!defs.length) return;
    var sumDef = 0;
    defs.forEach(function (d) { sumDef += d.min; });
    if (actual < sumDef * 0.35 || actual > sumDef * 3) return;
    if (!state.learn[t.b]) state.learn[t.b] = {};
    defs.forEach(function (d) {
      var sample = actual * d.min / sumDef;
      var L = state.learn[t.b][d.id] || [sample, 0];
      var n = L[1] + 1, w = 1 / Math.min(n, 20);
      L[0] = L[1] === 0 ? sample : L[0] + (sample - L[0]) * w;
      L[1] = n;
      L[0] = Math.round(L[0] * 10) / 10;
      state.learn[t.b][d.id] = L;
    });
  }

  // ---------- housekeeping: new day, calls that ran out, timed bookings, old tickets ----------
  function tick(state, cfg, clk) {
    var ev = [];
    var day = dayKey(cfg, clk);
    if (state.day !== day) {
      state.t.forEach(function (t) {
        if (ACTIVE[t.st] || t.st === 'chair' || t.st === 'sched') { t.st = 'expired'; t.f = clk.ms; ev.push({ type: 'final', t: JSON.parse(JSON.stringify(t)) }); }
      });
      state.t = [];
      state.seq = 0;
      state.st = {};
      state.day = day;
    }
    var graceMs = cfg.policy.grace * 60000;
    state.t.forEach(function (t) {
      if (t.st === 'called' && t.c && clk.ms - t.c >= graceMs) finalize(state, t, 'noshow', clk, ev);
    });
    // timed bookings join the line when they'd reach the chair around their time
    var scheds = state.t.filter(function (t) { return t.st === 'sched'; }).sort(function (x, y) { return x.at - y.at; });
    scheds.forEach(function (t) {
      var plan = barberPlan(state, cfg, clk, t.b);
      if (clk.ms + (plan.next + SCHED_LEAD) * 60000 >= t.at) {
        t.st = 'wait';
        t.r = clk.ms;
        t.j2 = clk.ms;
        ev.push({ type: 'schedIn', t: JSON.parse(JSON.stringify(t)) });
      } else if (clk.ms > t.at + 60 * 60000) {
        finalize(state, t, 'cancel', clk, ev);
      }
    });
    var keep = KEEP_FINAL_MIN * 60000;
    state.t = state.t.filter(function (t) { return !(FINAL[t.st] && clk.ms - (t.f || 0) > keep); });
    return ev;
  }

  // ---------- actions ----------
  // a.op: customer → join, onway, here, leave   (needs a.i + a.k for their ticket)
  //       barber   → next, seat, finish, noshow, remove, arrived, unseat, walkin, accept, move  (caller checks the PIN)
  function act(state, cfg, clk, a, opt) {
    opt = opt || {};
    var uid = opt.uid || rid;
    var ev = tick(state, cfg, clk);
    var res = run(state, cfg, clk, a || {}, uid, ev);
    res.ev = ev.concat(res.ev || []);
    return res;
  }

  function run(state, cfg, clk, a, uid, ev) {
    var op = a.op, t, b;
    function own() {
      var x = findT(state, String(a.i || ''));
      return x && x.k === String(a.k || '') ? x : null;
    }
    function mine() {
      var x = findT(state, String(a.i || ''));
      return x && x.b === a.b ? x : null;
    }

    if (op === 'join') {
      var mode = a.mode === 'at' ? 'at' : 'now';
      var svcs = (Array.isArray(a.s) ? a.s : []).map(String).filter(function (s) { return svcOf(cfg, s); }).slice(0, 6);
      if (!svcs.length) return { ok: false, err: 'svc' };
      var nm = cleanName(a.nm);
      if (nm.length < 2) return { ok: false, err: 'name' };
      var bid = a.b === 'fast' ? fastest(state, cfg, clk, svcs) : String(a.b || '');
      if (!bid) return { ok: false, err: 'nobody' };
      var why = joinBlock(state, cfg, clk, bid, mode);
      if (why) return { ok: false, err: why };
      var at = 0;
      if (mode === 'at') {
        at = Number(a.at);
        if (!isFinite(at) || at < clk.ms + 15 * 60000 || at > clk.ms + 16 * 3600000) return { ok: false, err: 'attime' };
        var atMin = minuteOf(clk, at);
        if (!isOpenAt(cfg, atMin)) return { ok: false, err: 'atclosed' };
        var hour = Math.floor(at / 3600000);
        var sameHour = state.t.filter(function (x) { return x.b === bid && x.at && Math.floor(x.at / 3600000) === hour && x.st !== 'cancel'; }).length;
        if (sameHour >= cfg.policy.perHour) return { ok: false, err: 'hourfull' };
      }
      state.seq++;
      t = {
        i: uid(8), k: uid(16), n: state.seq, b: bid, s: svcs, e: estOf(state, cfg, bid, svcs),
        nm: nm, ph: cleanPhone(a.ph), o: mode === 'at' ? 'sched' : 'web',
        st: mode === 'at' ? 'sched' : 'wait', j: clk.ms, r: clk.ms
      };
      if (at) t.at = at;
      state.t.push(t);
      if (mode === 'at') ev.push.apply(ev, tick(state, cfg, clk));   // may join right away if the line is long
      return { ok: true, t: t };
    }

    if (op === 'onway' || op === 'here' || op === 'leave') {
      t = own();
      if (!t) return { ok: false, err: 'ticket' };
      if (op === 'leave') {
        if (!(ACTIVE[t.st] || t.st === 'sched')) return { ok: false, err: 'state' };
        finalize(state, t, 'cancel', clk, ev);
        return { ok: true, t: t };
      }
      if (!ACTIVE[t.st]) return { ok: false, err: 'state' };
      if (op === 'onway') { if (t.st === 'wait') t.st = 'onway'; t.ow = clk.ms; }
      else { t.st = 'here'; t.h = clk.ms; }
      return { ok: true, t: t };
    }

    // ----- barber side (a.b = barber id, already checked by the caller) -----
    b = barberOf(cfg, a.b);
    if (!b) return { ok: false, err: 'nobarber' };

    if (op === 'accept') { state.acc[b.id] = !!a.on; return { ok: true }; }

    if (op === 'next') {
      if (chairOf(state, b.id)) return { ok: false, err: 'busy' };
      var line = lineOf(state, b.id);
      if (!line.length) return { ok: false, err: 'empty' };
      t = line[0];
      if (t.st === 'here') { t.st = 'chair'; t.a = clk.ms; return { ok: true, t: t }; }
      if (t.st !== 'called') { t.st = 'called'; t.c = clk.ms; }
      return { ok: true, t: t, called: true };
    }

    if (op === 'call') {
      t = mine();
      if (!t || !ACTIVE[t.st]) return { ok: false, err: 'ticket' };
      if (t.st !== 'here') { t.st = 'called'; t.c = clk.ms; }
      return { ok: true, t: t };
    }

    if (op === 'seat') {   // put this person on the chair (the ones before keep their place)
      if (chairOf(state, b.id)) return { ok: false, err: 'busy' };
      t = mine();
      if (!t || !ACTIVE[t.st]) return { ok: false, err: 'ticket' };
      t.st = 'chair'; t.a = clk.ms;
      return { ok: true, t: t };
    }

    if (op === 'finish') {
      t = chairOf(state, b.id);
      if (!t) return { ok: false, err: 'nochair' };
      learn(state, cfg, t, clk);
      finalize(state, t, 'done', clk, ev);
      return { ok: true, t: t };
    }

    if (op === 'unseat') {   // seated by mistake: back to the front of the line
      t = chairOf(state, b.id);
      if (!t) return { ok: false, err: 'nochair' };
      t.st = 'here'; delete t.a;
      var first = lineOf(state, b.id)[0];
      t.r = first ? Math.min(first.r, t.r) - 1 : t.r;
      return { ok: true, t: t };
    }

    if (op === 'arrived') {
      t = mine();
      if (!t || !ACTIVE[t.st]) return { ok: false, err: 'ticket' };
      t.st = 'here'; t.h = clk.ms;
      return { ok: true, t: t };
    }

    if (op === 'noshow' || op === 'remove') {
      t = mine();
      if (!t || !(ACTIVE[t.st] || t.st === 'sched')) return { ok: false, err: 'ticket' };
      finalize(state, t, op === 'noshow' ? 'noshow' : 'gone', clk, ev);
      return { ok: true, t: t };
    }

    if (op === 'move') {   // nudge someone up or down the line
      t = mine();
      if (!t || !ACTIVE[t.st]) return { ok: false, err: 'ticket' };
      var L2 = lineOf(state, b.id), idx = L2.indexOf(t), to = idx + (a.dir < 0 ? -1 : 1);
      if (to < 0 || to >= L2.length) return { ok: false, err: 'edge' };
      var other = L2[to], tmp = t.r;
      t.r = other.r; other.r = tmp;
      if (t.r === other.r) t.r += a.dir < 0 ? -1 : 1;
      return { ok: true, t: t };
    }

    if (op === 'walkin') {   // someone who walked in off the street
      var ws = (Array.isArray(a.s) ? a.s : []).map(String).filter(function (s) { return svcOf(cfg, s); }).slice(0, 6);
      if (!ws.length) ws = [cfg.services[0].id];
      state.seq++;
      t = {
        i: uid(8), k: uid(16), n: state.seq, b: b.id, s: ws, e: estOf(state, cfg, b.id, ws),
        nm: cleanName(a.nm) || 'زبون', ph: cleanPhone(a.ph), o: 'walk', st: 'here', j: clk.ms, r: clk.ms, h: clk.ms
      };
      state.t.push(t);
      return { ok: true, t: t };
    }

    return { ok: false, err: 'op' };
  }

  // ---------- what each screen sees ----------
  function maskName(nm) {
    var w = String(nm || '').trim().split(' ')[0] || '';
    return w ? w.charAt(0) + '.' : '';
  }

  // public: anyone can see this (no names, no phones)
  function publicView(state, cfg, clk) {
    return {
      ts: clk.ms, day: state.day, open: isOpen(cfg, clk), toClose: minsToClose(cfg, clk) === Infinity ? null : minsToClose(cfg, clk),
      policy: { on: cfg.policy.on, remote: cfg.policy.remote, sched: cfg.policy.sched && cfg.policy.perHour > 0, grace: cfg.policy.grace, max: cfg.policy.max, showPolicy: cfg.policy.showPolicy },
      services: cfg.services.map(function (s) { return { id: s.id, name: s.name, min: s.min }; }),
      barbers: cfg.barbers.map(function (b) {
        var plan = barberPlan(state, cfg, clk, b.id), svc = {};
        cfg.services.forEach(function (s) { svc[s.id] = svcMin(state, cfg, b.id, s.id); });
        return {
          id: b.id, block: joinBlock(state, cfg, clk, b.id, 'now'), schedBlock: joinBlock(state, cfg, clk, b.id, 'at'),
          count: plan.count, wait: plan.next, busy: !!plan.chair, chairRem: plan.chairRem, svc: svc,
          line: plan.rows.slice(0, 12).map(function (r) { return { n: r.t.n, st: r.t.st, o: r.t.o }; })
        };
      })
    };
  }

  // one customer's ticket
  function ticketView(state, cfg, clk, t) {
    if (!t) return null;
    var v = { i: t.i, n: t.n, b: t.b, st: t.st, s: t.s, e: t.e, nm: t.nm, o: t.o, j: t.j };
    if (t.at) v.at = t.at;
    if (t.st === 'called') { v.c = t.c; v.graceEnd = t.c + cfg.policy.grace * 60000; }
    if (t.st === 'chair') { v.a = t.a; v.rem = Math.max(0, Math.round(t.e - (clk.ms - t.a) / 60000)); }
    if (FINAL[t.st]) v.f = t.f;
    if (ACTIVE[t.st]) {
      var plan = barberPlan(state, cfg, clk, t.b);
      plan.rows.forEach(function (r) {
        if (r.t === t) {
          v.ahead = r.ahead; v.wait = r.wait;
          var spread = Math.max(5, Math.round(r.wait * 0.2));
          v.lo = Math.max(0, r.wait - spread); v.hi = r.wait + spread;
          v.eta = clk.ms + r.wait * 60000;
        }
      });
      v.busy = !!plan.chair;
    }
    if (t.st === 'sched') {
      var p2 = barberPlan(state, cfg, clk, t.b);
      v.joinAround = Math.max(clk.ms, t.at - (p2.next + SCHED_LEAD) * 60000);
    }
    return v;
  }

  // the barber's own screen (names and phones of his customers)
  function barberView(state, cfg, clk, bid) {
    var plan = barberPlan(state, cfg, clk, bid), s = stats(state, bid);
    var L = state.learn[bid] || {};
    return {
      ts: clk.ms, id: bid, accepting: state.acc[bid] !== false, open: isOpen(cfg, clk), grace: cfg.policy.grace,
      chair: plan.chair ? { i: plan.chair.i, n: plan.chair.n, nm: plan.chair.nm, ph: plan.chair.ph, s: plan.chair.s, e: plan.chair.e, a: plan.chair.a, o: plan.chair.o, rem: plan.chairRem } : null,
      line: plan.rows.map(function (r) {
        var t = r.t;
        return { i: t.i, n: t.n, nm: t.nm, ph: t.ph, s: t.s, e: t.e, st: t.st, o: t.o, j: t.j, c: t.c, h: t.h, ow: t.ow, wait: r.wait, graceEnd: t.c ? t.c + cfg.policy.grace * 60000 : null };
      }),
      sched: state.t.filter(function (t) { return t.b === bid && t.st === 'sched'; }).sort(function (x, y) { return x.at - y.at; })
        .map(function (t) { return { i: t.i, n: t.n, nm: t.nm, ph: t.ph, s: t.s, at: t.at }; }),
      recent: state.t.filter(function (t) { return t.b === bid && FINAL[t.st]; }).sort(function (x, y) { return y.f - x.f; }).slice(0, 6)
        .map(function (t) { return { n: t.n, nm: t.nm, st: t.st, f: t.f }; }),
      stats: { done: s.d, noshow: s.x, cancel: s.c, avg: s.d ? Math.round(s.sm / s.d) : 0, waiting: plan.count, next: plan.next },
      learned: cfg.services.map(function (sv) {
        var l = L[sv.id];
        return { id: sv.id, name: sv.name, set: sv.min, real: l ? Math.round(l[0]) : null, n: l ? l[1] : 0, used: svcMin(state, cfg, bid, sv.id) };
      })
    };
  }

  return {
    ACTIVE: ACTIVE, FINAL: FINAL, DEFAULT_SERVICES: DEFAULT_SERVICES, DEFAULT_POLICY: DEFAULT_POLICY,
    config: config, emptyState: emptyState, dayKey: dayKey, isOpen: isOpen, shiftWd: shiftWd,
    tick: tick, act: act, publicView: publicView, ticketView: ticketView, barberView: barberView,
    findT: findT, estOf: estOf, barberPlan: barberPlan, joinBlock: joinBlock, maskName: maskName
  };
})();
if (typeof module !== 'undefined') module.exports = QCore;
