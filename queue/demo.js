/* El-Dob — queue demo for the preview: the same engine (queue/core.js) running in the browser,
 * shared between the customer page and the barber page through localStorage. Barber code: 1234 */
window.QDEMO_API = (function () {
  'use strict';
  var KEY = 'eldob_qdemo_state', DATA_URL = window.QDEMO_DATA || 'data.json';
  var dataP = null;
  function data() {
    if (!dataP) dataP = fetch(DATA_URL + '?v=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); });
    return dataP;
  }
  var f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' });
  function parts(ms) { var o = {}; f.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return o; }
  function clk(ms) {
    var p = parts(ms), q = parts(ms - 864e5);
    return {
      ms: ms, min: (+p.hour % 24) * 60 + +p.minute, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday),
      ymd: p.year + '-' + p.month + '-' + p.day, ymdPrev: q.year + '-' + q.month + '-' + q.day
    };
  }
  function cfgOf(d) {
    var cfg = QCore.config(d);
    cfg.open = 0; cfg.close = 0; cfg.tempClosed = false;   // the demo is "open" any time you try it
    return cfg;
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (_) { return null; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { } }
  function seed(cfg, c) {
    var st = QCore.emptyState(''), M = 60000, names = ['أحمد', 'مصطفى', 'يوسف', 'عمر', 'زياد'], k = 0;
    QCore.tick(st, cfg, c);
    cfg.barbers.forEach(function (b, bi) {
      if (QCore.joinBlock(st, cfg, c, b.id, 'now')) return;
      var w = QCore.act(st, cfg, clk(c.ms - 9 * M), { op: 'walkin', b: b.id, s: ['cut'] }).t;
      QCore.act(st, cfg, clk(c.ms - 9 * M), { op: 'seat', b: b.id, i: w.i });
      for (var i = 0; i < (bi === 0 ? 2 : 1); i++) {
        var t = QCore.act(st, cfg, clk(c.ms - (6 - i) * M), { op: 'join', b: b.id, s: i ? ['cut', 'beard'] : ['cut'], nm: names[k++ % names.length] }).t;
        if (i === 0) QCore.act(st, cfg, clk(c.ms - 2 * M), { op: 'here', i: t.i, k: t.k });
      }
    });
    return st;
  }
  function withState(fn) {
    return data().then(function (d) {
      var cfg = cfgOf(d), c = clk(Date.now()), st = load();
      if (!st || !st.t) st = seed(cfg, c);
      var out = fn(st, cfg, c);
      save(st);
      return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(out))); }, 220); });
    });
  }
  function bidOf(tok) { var m = String(tok || '').match(/^demo\.(.+)$/); return m ? m[1] : null; }

  return {
    demo: true,
    reset: function () { try { localStorage.removeItem(KEY); } catch (_) { } },
    get: function (q) {
      return withState(function (st, cfg, c) {
        QCore.tick(st, cfg, c);
        if (q.q === 'pub') return { ok: true, pub: QCore.publicView(st, cfg, c) };
        if (q.q === 'team') return { ok: true, barbers: cfg.barbers.map(function (b) { return { id: b.id, hasPin: true }; }) };
        var t = QCore.findT(st, String(q.i || ''));
        if (!t || t.k !== String(q.k || '')) return { ok: false, error: 'ticket', pub: QCore.publicView(st, cfg, c) };
        return { ok: true, tk: QCore.ticketView(st, cfg, c, t), pub: QCore.publicView(st, cfg, c) };
      });
    },
    post: function (d) {
      return withState(function (st, cfg, c) {
        var a = d.a || {}, res, who = null;
        if (d.kind === 'qb' && d.op === 'login') {
          return String(d.pin) === '1234' ? { ok: true, token: 'demo.' + d.b, b: d.b } : { ok: false, error: 'pin', left: 7 };
        }
        if (d.kind === 'qb') { who = bidOf(d.token); if (!who) return { ok: false, error: 'auth' }; }
        if (d.kind === 'q') {
          if (['join', 'onway', 'here', 'leave'].indexOf(a.op) < 0) return { ok: false, error: 'op' };
          res = QCore.act(st, cfg, c, a);
        } else if (d.op === 'view' || d.op === 'overview') {
          res = { ok: true, ev: QCore.tick(st, cfg, c) };
        } else {
          a.b = who || a.b;
          res = QCore.act(st, cfg, c, a);
        }
        var out = { ok: res.ok, error: res.err, called: res.called };
        if (d.kind === 'q') { if (res.t) out.tk = QCore.ticketView(st, cfg, c, res.t); if (res.t && a.op === 'join') out.k = res.t.k; out.pub = QCore.publicView(st, cfg, c); }
        else if (d.kind === 'qb') out.view = QCore.barberView(st, cfg, c, who);
        else { out.views = cfg.barbers.map(function (b) { return QCore.barberView(st, cfg, c, b.id); }); out.pub = QCore.publicView(st, cfg, c); }
        return out;
      });
    }
  };
})();
