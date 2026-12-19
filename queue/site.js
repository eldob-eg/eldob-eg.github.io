/* El-Dob — live queue on the site (customer side).
 * Talks to the bookings sheet (Apps Script). In the preview, window.QDEMO_API stands in for it.
 * Waits for the main page script to publish window.ELDOB. */
(function () {
  'use strict';
  function ready(cb) {
    if (window.ELDOB) cb(window.ELDOB);
    else document.addEventListener('eldob:ready', function () { cb(window.ELDOB); }, { once: true });
  }

  ready(function (E) {
    var SHOP = E.SHOP, esc = E.esc, safeUrl = E.safeUrl, mstyle = E.mstyle;
    var $ = function (id) { return document.getElementById(id); };
    var URL_ = (SHOP.booking || {}).sheetUrl || '';
    var ENABLED = (SHOP.queue || {}).on === true && (window.QDEMO_API || /^https:\/\/script\.google\.com\//.test(URL_));
    if (!ENABLED) return;

    var ACTIVE = { wait: 1, onway: 1, here: 1, called: 1 };
    var LIVE = { wait: 1, onway: 1, here: 1, called: 1, chair: 1, sched: 1 };
    var SHOP_LL = { lat: 31.1944836, lng: 29.9181325 };

    // ---------- talking to the sheet ----------
    var API = window.QDEMO_API || {
      get: function (q) {
        return fetch(URL_ + '?' + new URLSearchParams(q).toString(), { cache: 'no-store' }).then(function (r) { return r.json(); });
      },
      post: function (body) {
        return fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
          .then(function (r) { return r.json(); });
      }
    };

    // ---------- saved bits ----------
    var store = {
      get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
      set: function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (_) { } }
    };
    var SAVED = store.get('eldob_q', null);          // {i, k, b, n}
    var ME = store.get('eldob_q_me', { nm: '', ph: '' });
    var PUB = null, TK = null, lastSync = 0, offline = false, printed = false;
    var fired = {};
    try { fired = JSON.parse(sessionStorage.getItem('eldob_q_fired') || '{}'); } catch (_) { }
    var trip = store.get('eldob_q_trip', null);       // {km, car, walk, mode, ts}

    // ---------- formatting ----------
    var cairoFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    function clock(ms) {
      var p = cairoFmt.formatToParts(new Date(ms)), h = 0, m = 0;
      p.forEach(function (x) { if (x.type === 'hour') h = +x.value; if (x.type === 'minute') m = +x.value; });
      return { h: h % 24, m: m };
    }
    function fmtTime(ms) {
      var c = clock(ms), h12 = c.h % 12 || 12;
      return h12 + ':' + String(c.m).padStart(2, '0') + ' ' + (c.h < 12 ? 'ص' : 'م');
    }
    function fmtMin(m) {
      m = Math.max(0, Math.round(m));
      if (m < 1) return 'دلوقتي';
      if (m < 60) return m + ' د';
      var h = Math.floor(m / 60), r = m % 60;
      return h + ' س' + (r ? ' ' + r + ' د' : '');
    }
    function cdText(ms) {
      var s = Math.max(0, Math.ceil(ms / 1000));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
    var WHY = {
      off: 'الدور الأونلاين مقفول', remoteoff: 'الدور بالحضور في المحل بس', vacation: 'في أجازة', dayoff: 'مش موجود النهارده',
      paused: 'مش مستقبل دلوقتي', closed: 'المحل مقفول', full: 'الدور كامل', late: 'مش هيلحق قبل القفل', nobarber: 'مش متاح', schedoff: ''
    };
    var ERR = {
      svc: 'اختار خدمة واحدة على الأقل', name: 'اكتب اسمك (حرفين على الأقل)', nobody: 'مفيش حلاق متاح دلوقتي',
      attime: 'اختار ميعاد بعد ربع ساعة على الأقل', atclosed: 'المحل مقفول في الميعاد ده', hourfull: 'الساعة دي اتحجزت، اختار ميعاد تاني',
      busy: 'فيه ضغط دلوقتي، جرّب تاني', ticket: 'الدور ده مش موجود', state: 'مينفعش دلوقتي'
    };
    function errText(code) { return ERR[code] || WHY[code] || 'حصلت مشكلة، جرّب تاني'; }

    function barberInfo(id) {
      var b = (SHOP.barbers || []).find(function (x) { return x.id === id; }) || {};
      return { id: id, name: b.name || 'حلاق', photo: b.photo, focus: b.focus };
    }
    function avatar(id, cls) {
      var b = barberInfo(id);
      return '<span class="q-av ' + (cls || '') + '">' + (b.photo ? '<img src="' + esc(safeUrl(b.photo)) + '" alt="" loading="lazy" style="' + mstyle(b.focus) + '">' : esc((b.name || '?').trim().charAt(0))) + '</span>';
    }
    function pubB(id) { return PUB && PUB.barbers.find(function (b) { return b.id === id; }); }
    function svcName(id) { var s = PUB && PUB.services.find(function (x) { return x.id === id; }); return s ? s.name : ''; }
    function fastest() {
      if (!PUB) return null;
      var best = null;
      PUB.barbers.forEach(function (b) { if (!b.block && (!best || b.wait < best.wait)) best = b; });
      return best;
    }
    function isActive() { return TK && LIVE[TK.st]; }

    // ---------- alerts: sound, vibration, notification ----------
    var actx = null;
    function unlockAudio() {
      try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (_) { }
    }
    addEventListener('pointerdown', unlockAudio, { once: true, capture: true });
    function beep(strong) {
      try {
        unlockAudio();
        if (!actx) return;
        var notes = strong ? [880, 1175, 880, 1175] : [784, 1047];
        notes.forEach(function (f, i) {
          var o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + i * 0.22;
          o.type = 'sine'; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
          o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + 0.21);
        });
      } catch (_) { }
    }
    function notify(id, title, body, strong) {
      var key = (TK ? TK.i : '') + ':' + id;
      if (fired[key]) return;
      fired[key] = 1;
      try { sessionStorage.setItem('eldob_q_fired', JSON.stringify(fired)); } catch (_) { }
      beep(strong);
      try { if (navigator.vibrate) navigator.vibrate(strong ? [300, 120, 300, 120, 300] : [200, 100, 200]); } catch (_) { }
      showAlert(title, body, strong);
      if (document.hidden && window.Notification && Notification.permission === 'granted') {
        var opts = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'eldob-q', renotify: true };
        if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(function (r) { r.showNotification(title, opts); }).catch(function () { });
        else { try { new Notification(title, opts); } catch (_) { } }
      }
      var t0 = document.title, n = 0;
      if (document.hidden) {
        var iv = setInterval(function () { document.title = (n++ % 2) ? t0 : '🔔 ' + title; if (!document.hidden || n > 30) { clearInterval(iv); document.title = t0; } }, 1000);
      }
    }
    var alertEl = null;
    function showAlert(title, body, strong) {
      if (!alertEl) {
        alertEl = document.createElement('div');
        alertEl.className = 'q-alert';
        alertEl.setAttribute('role', 'alert');
        alertEl.style.cssText = 'position:fixed;z-index:60;top:calc(12px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(92vw,420px);padding:14px 16px;border-radius:18px;background:rgba(27,26,24,.96);backdrop-filter:blur(14px);box-shadow:0 18px 40px rgba(0,0,0,.55);cursor:pointer;transition:opacity .3s,transform .3s';
        alertEl.addEventListener('click', function () { alertEl.style.opacity = '0'; location.hash = '#queue'; });
        document.body.appendChild(alertEl);
      }
      alertEl.style.border = '1px solid ' + (strong ? 'rgba(255,107,87,.8)' : 'rgba(241,211,155,.6)');
      alertEl.innerHTML = '<b style="display:block;font-size:1rem;color:' + (strong ? '#ffb3a6' : '#f1d39b') + '">' + esc(title) + '</b><span style="font-size:.86rem;color:#d9cfbf">' + esc(body) + '</span>';
      alertEl.style.opacity = '1';
      clearTimeout(alertEl._t);
      alertEl._t = setTimeout(function () { alertEl.style.opacity = '0'; }, strong ? 15000 : 8000);
    }
    function leaveAt() {
      if (!TK || !trip || !TK.eta) return null;
      var mins = trip.mode === 'walk' ? trip.walk : trip.car;
      return TK.eta - (mins + 3) * 60000;
    }
    function checkAlerts(prev) {
      if (!TK) return;
      var name = barberInfo(TK.b).name;
      if (TK.st === 'called') notify('called', 'اتنادى عليك! 🔔', 'تعالى دلوقتي عند ' + name + '، عندك ' + ((PUB && PUB.policy.grace) || 10) + ' دقايق', true);
      if (prev && prev.st === 'sched' && TK.st === 'wait') notify('in', 'دخلت الدور ✓', 'إنت رقم ' + TK.n + ' عند ' + name);
      if (ACTIVE[TK.st] && TK.st !== 'here' && TK.st !== 'called') {
        var la = leaveAt();
        if (la && Date.now() >= la) notify('go', 'اطلع دلوقتي 🚗', 'عشان توصل على دورك عند ' + name);
        else if (!trip && TK.wait <= 15) notify('soon', 'قرّب دورك ✂️', TK.ahead === 0 ? 'إنت اللي عليه الدور، اطلع دلوقتي' : 'فاضل حوالي ' + fmtMin(TK.wait) + '، اطلع دلوقتي');
      }
      if (TK.st === 'chair') notify('chair', 'على الكرسي ✂️', 'نعيمًا مقدمًا');
    }

    // ---------- syncing ----------
    var timer = null, inflight = false;
    function schedule(ms) {
      clearTimeout(timer);
      if (ms == null) {
        var onQ = page() === 'queue', active = isActive();
        if (document.hidden) ms = active ? 45000 : 0;
        else ms = active ? (onQ ? 8000 : 15000) : (onQ || page() === 'home' ? 20000 : 0);
      }
      if (ms) timer = setTimeout(refresh, ms);
    }
    function refresh() {
      if (inflight) return;
      inflight = true;
      var prev = TK;
      var req = SAVED ? API.get({ q: 'tk', i: SAVED.i, k: SAVED.k }) : API.get({ q: 'pub' });
      return req.then(function (res) {
        if (!res || (!res.pub && !res.tk)) throw new Error('no queue');   // the sheet's code doesn't know the queue yet
        offline = false;
        if (res.pub) PUB = res.pub;
        if (SAVED) {
          if (res.ok && res.tk) TK = res.tk;
          else if (res.error === 'ticket') { SAVED = null; TK = null; store.set('eldob_q', null); }
        }
        lastSync = Date.now();
        checkAlerts(prev);
        render();
      }).catch(function () {
        offline = true;
        render();
        schedule(15000);
        return;
      }).then(function () { inflight = false; if (!offline) schedule(); });
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); else schedule(); });
    addEventListener('online', refresh);

    // ---------- where are we ----------
    function page() {
      var h = (location.hash || '#home').slice(1);
      if (h.indexOf('queue') === 0) return 'queue';
      return h.split('/')[0] || 'home';
    }

    // ---------- join form state ----------
    var F = { b: null, s: null, mode: 'now', slot: 0, err: '' };
    function defaultSvcs() {
      if (!PUB || !PUB.services.length) return [];
      return [PUB.services[0].id];
    }

    // ---------- rendering ----------
    function render() {
      renderHome();
      renderPill();
      renderTab();
      if (page() === 'queue') renderQueue();
      if (E.repaintCrowd) E.repaintCrowd();
    }

    function renderTab() {
      var dot = document.querySelector('#tabbar .q-tab .q-dot');
      if (dot) dot.hidden = !(TK && (TK.st === 'called' || (ACTIVE[TK.st] && TK.wait <= 15)));
    }

    function renderPill() {
      var el = $('qPill');
      if (!el) return;
      if (!isActive() || page() === 'queue') { el.hidden = true; return; }
      el.hidden = false;
      el.classList.toggle('hot', TK.st === 'called');
      var name = barberInfo(TK.b).name;
      var txt = TK.st === 'called' ? 'اتنادى عليك! تعالى دلوقتي'
        : TK.st === 'chair' ? 'على الكرسي ✂️'
          : TK.st === 'sched' ? 'محجوز ' + fmtTime(TK.at)
            : (TK.ahead === 0 ? 'إنت اللي عليه الدور' : 'قدامك ' + TK.ahead) + ' · ~' + fmtMin(TK.wait);
      el.innerHTML = '<span class="n">#' + TK.n + '</span><span>' + esc(txt) + '</span><span style="color:var(--muted)">· ' + esc(name) + '</span>';
    }

    function renderHome() {
      var el = $('qHome');
      if (!el) return;
      if (isActive()) {
        var nm = barberInfo(TK.b).name;
        el.hidden = false;
        el.innerHTML = '<div class="q-home-h"><b>دورك</b><span class="q-live"><i></i>لايف</span></div>' +
          '<a class="q-mini" href="#queue"><span class="num">#' + TK.n + '</span><span class="t"><b>' +
          esc(TK.st === 'called' ? 'اتنادى عليك! تعالى دلوقتي' : TK.st === 'chair' ? 'إنت على الكرسي ✂️' : TK.st === 'sched' ? 'محجوز على ' + fmtTime(TK.at) : (TK.ahead === 0 ? 'إنت اللي عليه الدور' : 'قدامك ' + TK.ahead)) +
          '</b><small>عند ' + esc(nm) + (TK.wait != null && ACTIVE[TK.st] ? ' · الانتظار ~' + fmtMin(TK.wait) : '') + '</small></span>' + avatar(TK.b) + '</a>';
        return;
      }
      if (!PUB) { el.hidden = offline; el.innerHTML = '<div class="q-skel" style="margin:0;height:150px"></div>'; return; }
      if (!PUB.policy.on || !PUB.policy.remote || !PUB.barbers.length) { el.hidden = true; return; }
      el.hidden = false;
      var rows = PUB.barbers.map(function (b) {
        var info = barberInfo(b.id), off = !!b.block && b.block !== 'full' && b.block !== 'late';
        var sub = b.block ? WHY[b.block] : b.count === 0 && !b.busy ? 'فاضي دلوقتي ✓' : (b.count ? 'قدامك ' + b.count : 'الكرسي مشغول');
        var free = !b.block && b.wait <= 2;
        return '<a class="q-row ' + (off ? 'off' : '') + (free ? ' free' : '') + '" href="#queue/' + encodeURIComponent(b.id) + '">' + avatar(b.id) +
          '<span class="t"><b>' + esc(info.name) + '</b><small>' + esc(sub) + '</small></span>' +
          (b.block && off ? '' : '<span class="w"><b>' + (free ? '0' : '~' + b.wait) + '</b><small>دقيقة</small></span>') + '</a>';
      }).join('');
      var fast = fastest();
      el.innerHTML = '<div class="q-home-h"><b>الدور دلوقتي</b><span class="q-live' + (PUB.open ? '' : ' off') + '"><i></i>' + (PUB.open ? 'لايف' : 'مقفول') + '</span></div>' +
        '<div class="q-rows">' + rows + '</div>' +
        '<a class="q-btn" href="#queue">' + (fast ? 'خد دورك أونلاين ⚡ أقل انتظار ' + (fast.wait <= 2 ? 'دلوقتي' : '~' + fmtMin(fast.wait)) : (PUB.policy.sched ? 'احجز دورك على ساعة' : 'شوف الدور')) + '</a>';
    }

    // ----- queue page -----
    var root = null, built = '';
    function renderQueue() {
      root = $('qRoot');
      if (!root) return;
      var want = !PUB ? 'load' : (TK && (LIVE[TK.st] || TK.f)) ? 'ticket' : 'join';
      if (want === 'load' && offline) {
        root.innerHTML = '<div class="q-empty"><div class="big">💈</div><b>الدور الأونلاين مش متاح دلوقتي</b>جرّب كمان شوية، أو تعالى المحل على طول.</div>';
        built = 'off';
        return;
      }
      if (want === 'load') {
        if (built !== 'load') { root.innerHTML = '<div class="q-skel"></div><div class="q-skel" style="height:90px"></div><div class="q-skel" style="height:200px"></div>'; built = 'load'; }
        return;
      }
      if (want === 'ticket') { renderTicket(); built = 'ticket'; return; }
      if (built !== 'join') { buildJoin(); built = 'join'; }
      updateJoin();
    }

    // ===== the join form =====
    function buildJoin() {
      var p = PUB.policy;
      if (!p.on || !p.remote) {
        root.innerHTML = '<div class="q-empty"><div class="big">💈</div><b>الدور بالحضور في المحل دلوقتي</b>تعالى وخد دورك من المحل.</div>';
        return;
      }
      root.innerHTML =
        '<div class="q-layout"><div class="q-main">' +
        '<div class="q-hello"><span class="q-live" id="qLive"><i></i>لايف</span><h2>خد دورك وإنت في البيت</h2><p>اختار حلاقك والخدمة، وتابع دورك لحد ما يقرّب.</p></div>' +
        '<div class="q-banner" id="qOff" hidden>مش قادر أوصل للدور دلوقتي، بنحاول تاني…</div>' +
        '<section class="q-sec"><h3>مين يحلقلك؟</h3><div class="q-bpick" id="qBp" role="radiogroup" aria-label="اختار الحلاق"></div></section>' +
        '<section class="q-sec"><h3>هتعمل إيه؟ <small id="qSvH">تقدر تختار أكتر من خدمة</small></h3><div class="q-svcs" id="qSv"></div><div class="q-total"><span>المدة التقريبية</span><b id="qDur"></b></div></section>' +
        '<section class="q-sec" id="qWhenSec"><h3>امتى؟</h3><div class="q-seg"><button type="button" data-m="now" aria-pressed="true">دلوقتي</button><button type="button" data-m="at" aria-pressed="false">على ساعة</button></div>' +
        '<div class="q-at" id="qAt" hidden><div class="big" id="qAtBig"></div><input type="range" id="qAtR" min="0" max="0" step="1" value="0" aria-label="الميعاد"><div class="scale" id="qAtScale"></div>' +
        '<div class="hint">⏱️ <b>الساعة هدف مش موعد ثابت.</b> هنراقب الدور عنك، ولما يقرّب من ميعادك هندخلك الطابور لوحدنا، وإنت تابع من هنا.</div></div></section>' +
        '</div><div class="q-side">' +
        '<section class="q-sec"><h3>بياناتك</h3><div class="q-fields"><input id="qNm" autocomplete="given-name" maxlength="24" placeholder="اسمك" value="' + esc(ME.nm) + '">' +
        '<input id="qPh" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="رقم موبايلك (اختياري، لو الحلاق حب يكلمك)" value="' + esc(ME.ph) + '" dir="ltr" style="text-align:right">' +
        '<input id="qHp" class="q-hp" tabindex="-1" autocomplete="off" aria-hidden="true"></div>' +
        (p.showPolicy ? '<ul class="q-rules"><li>لما يتنادى عليك قدامك <b>' + p.grace + ' دقايق</b> توصل، وبعدها بيتحسب غياب ودورك بيروح.</li><li>الوقت تقريبي وبيتحدث لايف حسب الشغل في المحل.</li><li>تقدر تخرج من الدور في أي وقت.</li></ul>' : '') +
        '</section>' +
        '<div class="q-cta"><div class="sum"><span id="qSum1"></span><b id="qSum2"></b></div><button class="q-btn" id="qGo" type="button">خد دوري</button><div class="q-err" id="qErr" role="alert"></div></div>' +
        '</div></div>';

      $('qBp').addEventListener('click', function (e) {
        var c = e.target.closest('.q-bcard');
        if (!c || c.getAttribute('aria-disabled') === 'true') return;
        F.b = c.dataset.b; F.err = ''; updateJoin();
      });
      $('qSv').addEventListener('click', function (e) {
        var c = e.target.closest('.q-chip');
        if (!c) return;
        var id = c.dataset.s, i = F.s.indexOf(id);
        if (i >= 0) { if (F.s.length > 1) F.s.splice(i, 1); } else F.s.push(id);
        updateJoin();
      });
      root.querySelector('.q-seg').addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b || b.disabled) return;
        F.mode = b.dataset.m; F.err = ''; updateJoin();
      });
      $('qAtR').addEventListener('input', function () { F.slot = +this.value; updateJoin(); });
      $('qGo').addEventListener('click', join);
      if (F.s == null) F.s = defaultSvcs();
      var pre = (location.hash.match(/^#queue\/(.+)$/) || [])[1];
      if (pre) { try { F.b = decodeURIComponent(pre); } catch (_) { } }
    }

    function selected() {
      if (F.b === 'fast' || !F.b) return fastest();
      return pubB(F.b);
    }
    function totalFor(b) {
      var sum = 0;
      (F.s || []).forEach(function (s) { sum += (b && b.svc && b.svc[s]) || ((PUB.services.find(function (x) { return x.id === s; }) || {}).min || 0); });
      return sum;
    }
    function slotsFor(b) {
      // every 15 minutes from 20 minutes from now, while the shop is open (this opening only)
      var out = [], now = Date.now(), dur = totalFor(b) || 20, start = Math.ceil((now + 20 * 60000) / 900000) * 900000;
      var open = E.isOpenAt, c;
      for (var t = start; t < now + 16 * 3600000; t += 900000) {
        c = clock(t);
        var m = c.h * 60 + c.m, endC = clock(t + (dur - 1) * 60000);
        if (open(m) && open(endC.h * 60 + endC.m)) out.push(t);
        else if (out.length) break;
      }
      return out;
    }

    function updateJoin() {
      if (!$('qBp')) return;
      var p = PUB.policy, fast = fastest();
      $('qOff').hidden = !offline;
      $('qLive').className = 'q-live' + (PUB.open ? '' : ' off');
      $('qLive').innerHTML = '<i></i>' + (PUB.open ? 'لايف · اتحدّث ' + (Date.now() - lastSync < 15000 ? 'دلوقتي' : 'من ' + Math.round((Date.now() - lastSync) / 1000) + ' ث') : 'المحل مقفول دلوقتي');
      // if the picked barber can't take people now, fall back
      var schedOk = p.sched;
      if (F.mode === 'now' && F.b && F.b !== 'fast') { var sb = pubB(F.b); if (!sb || sb.block) { if (!(sb && !sb.schedBlock && schedOk)) F.b = null; } }
      if (!F.b) F.b = fast ? 'fast' : (PUB.barbers.find(function (b) { return !b.schedBlock; }) || {}).id || null;
      if (F.mode === 'now' && F.b && F.b !== 'fast' && pubB(F.b) && pubB(F.b).block && !pubB(F.b).schedBlock && schedOk) F.mode = 'at';
      if (F.mode === 'at' && F.b === 'fast') F.b = (fast || PUB.barbers.find(function (b) { return !b.schedBlock; }) || {}).id || null;

      // barber cards
      var cards = [];
      if (F.mode === 'now') {
        cards.push('<button type="button" class="q-bcard fast' + (F.b === 'fast' ? ' sel' : '') + '" data-b="fast" role="radio" aria-checked="' + (F.b === 'fast') + '"' + (fast ? '' : ' aria-disabled="true"') + '>' +
          '<span class="bolt">⚡</span><b>الأسرع</b><span class="meta">' + (fast ? 'مع ' + esc(barberInfo(fast.id).name) : 'مفيش حد متاح') + '</span><span class="wait">' + (fast ? (fast.wait <= 2 ? 'فاضي' : '~' + fmtMin(fast.wait)) : '—') + '</span></button>');
      }
      PUB.barbers.forEach(function (b) {
        var block = F.mode === 'at' ? b.schedBlock : b.block, info = barberInfo(b.id);
        var load = Math.min(100, Math.round(b.wait / 1.2));
        cards.push('<button type="button" class="q-bcard' + (F.b === b.id ? ' sel' : '') + '" data-b="' + esc(b.id) + '" role="radio" aria-checked="' + (F.b === b.id) + '"' + (block ? ' aria-disabled="true"' : '') + ' style="--load:' + load + '">' +
          '<span class="ring">' + avatar(b.id) + '</span><b>' + esc(info.name) + '</b>' +
          '<span class="meta">' + (block ? esc(WHY[block] || '') : F.mode === 'at' ? 'متاح للحجز' : b.count ? 'قدامك ' + b.count : (b.busy ? 'الكرسي مشغول' : 'فاضي ✓')) + '</span>' +
          (block ? '' : '<span class="wait">' + (F.mode === 'at' ? '' : (b.wait <= 2 ? '0 د' : '~' + fmtMin(b.wait))) + '</span>') + '</button>');
      });
      $('qBp').innerHTML = cards.join('');

      // services with this barber's real times
      var sb2 = selected();
      $('qSv').innerHTML = PUB.services.map(function (s) {
        var mins = (sb2 && sb2.svc && sb2.svc[s.id]) || s.min, on = F.s.indexOf(s.id) >= 0;
        return '<button type="button" class="q-chip' + (on ? ' on' : '') + '" data-s="' + esc(s.id) + '" aria-pressed="' + on + '"><span>' + esc(s.name) + '</span><small>' + mins + ' د</small></button>';
      }).join('');
      var total = totalFor(sb2);
      $('qDur').textContent = fmtMin(total);

      // now / at a time
      var seg = root.querySelectorAll('.q-seg button');
      $('qWhenSec').hidden = !schedOk;
      seg.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.m === F.mode)); });
      var slots = [];
      if (F.mode === 'at') {
        slots = slotsFor(sb2);
        var r = $('qAtR');
        $('qAt').hidden = false;
        if (!slots.length) { $('qAtBig').innerHTML = '<small>مفيش مواعيد متاحة النهارده</small>'; r.hidden = true; $('qAtScale').innerHTML = ''; }
        else {
          r.hidden = false;
          F.slot = Math.min(F.slot, slots.length - 1);
          r.max = String(slots.length - 1); r.value = String(F.slot);
          var t = fmtTime(slots[F.slot]).split(' ');
          $('qAtBig').innerHTML = esc(t[0]) + '<small>' + esc(t[1] === 'م' ? 'مساءً' : 'صباحًا') + '</small>';
          $('qAtScale').innerHTML = '<span>' + fmtTime(slots[0]) + '</span><span>' + fmtTime(slots[slots.length - 1]) + '</span>';
        }
      } else $('qAt').hidden = true;

      // summary + button
      var go = $('qGo'), s1 = $('qSum1'), s2 = $('qSum2');
      if (!sb2) { go.disabled = true; s1.textContent = 'مفيش حلاق متاح دلوقتي'; s2.textContent = ''; }
      else if (F.mode === 'at') {
        go.disabled = !slots.length;
        s1.textContent = 'حجز على ساعة مع ' + barberInfo(sb2.id).name;
        s2.textContent = slots.length ? fmtTime(slots[F.slot]) : '';
        go.textContent = 'احجزلي على ' + (slots.length ? fmtTime(slots[F.slot]) : '');
      } else {
        go.disabled = !!sb2.block;
        s1.textContent = 'هتبقى رقم ' + (sb2.count + 1) + ' عند ' + barberInfo(sb2.id).name;
        s2.textContent = 'دورك حوالي ' + fmtTime(Date.now() + sb2.wait * 60000);
        go.textContent = 'خد دوري';
      }
      $('qErr').textContent = F.err;
      F._slots = slots;
    }

    function join() {
      var nm = $('qNm').value.trim(), ph = $('qPh').value.trim(), go = $('qGo');
      if (nm.length < 2) { F.err = ERR.name; $('qErr').textContent = F.err; $('qNm').focus(); return; }
      unlockAudio();
      var b = F.b === 'fast' ? 'fast' : F.b;
      var a = { op: 'join', b: b, s: F.s, nm: nm, ph: ph, mode: F.mode, hp: $('qHp').value };
      if (F.mode === 'at') a.at = F._slots[F.slot];
      ME = { nm: nm, ph: ph }; store.set('eldob_q_me', ME);
      go.disabled = true; go.textContent = 'لحظة…';
      API.post({ kind: 'q', a: a }).then(function (res) {
        if (res.pub) PUB = res.pub;
        if (!res.ok) { F.err = errText(res.error); updateJoin(); return; }
        SAVED = { i: res.tk.i, k: res.k, b: res.tk.b, n: res.tk.n };
        store.set('eldob_q', SAVED);
        TK = res.tk; printed = false; lastSync = Date.now();
        if (history.replaceState) history.replaceState(null, '', '#queue');
        render();
        schedule();
        scrollTo({ top: 0, behavior: 'smooth' });
      }).catch(function () { F.err = 'مش قادر أوصل، اتأكد من النت وجرّب تاني'; updateJoin(); });
    }

    // ===== the ticket =====
    function stageIdx(st) { return { sched: -1, wait: 0, onway: 1, called: 1, here: 2, chair: 3, done: 4 }[st]; }
    function renderTicket() {
      var t = TK, b = barberInfo(t.b), pb = pubB(t.b) || {}, p = PUB.policy;
      var cls = '', h2 = '', sub = '', extra = '';
      var svcs = (t.s || []).map(svcName).filter(Boolean).join(' + ');
      var ended = !LIVE[t.st];
      if (t.st === 'sched') { cls = 'sched'; h2 = 'حجزنالك على ' + fmtTime(t.at); sub = 'هندخلك الدور لوحدنا حوالي ' + fmtTime(t.joinAround || t.at); }
      else if (t.st === 'called') { cls = 'called'; h2 = 'اتنادى عليك! تعالى دلوقتي'; sub = 'لو ما وصلتش قبل الوقت ما يخلص، دورك بيروح'; extra = '<div class="q-count" data-cd="' + t.graceEnd + '">' + cdText(t.graceEnd - Date.now()) + '</div>'; }
      else if (t.st === 'chair') { cls = 'chair'; h2 = 'على الكرسي ✂️'; sub = 'فاضل حوالي ' + fmtMin(t.rem || 0); }
      else if (ACTIVE[t.st]) {
        var la0 = leaveAt(), soon = la0 ? la0 <= Date.now() : t.wait <= 15;
        cls = soon ? 'soon' : '';
        h2 = t.st === 'here' ? (t.ahead === 0 ? 'إنت اللي عليه الدور ✓' : 'إنت في المحل ✓') : soon ? (t.ahead === 0 ? 'إنت اللي عليه الدور، تعالى' : 'قرّب دورك، اطلع دلوقتي') : 'إنت في الدور';
        sub = 'عند ' + b.name + (svcs ? ' · ' + svcs : '');
      } else {
        cls = 'ended';
        h2 = { done: 'نعيمًا 🙏', noshow: 'اتحسب غياب', cancel: 'خرجت من الدور', gone: 'الدور ده اتشال', expired: 'الدور ده خلص مع نهاية اليوم' }[t.st] || 'الدور خلص';
        sub = { done: 'نورتنا يا ' + (t.nm || '') + '، يارب تكون القصة عجبتك', noshow: 'اتنادى عليك وما وصلتش في الوقت', cancel: 'تقدر تاخد دور جديد في أي وقت', gone: 'لو فيه حاجة غلط كلّمنا على واتساب', expired: '' }[t.st] || '';
      }
      var stats = '';
      if (ACTIVE[t.st] && t.st !== 'called') stats = '<div class="q-stats"><div><b>' + t.ahead + '</b><small>قدامك</small></div><div><b>' + (t.wait <= 0 ? '0' : '~' + t.wait) + '</b><small>دقيقة (' + t.lo + '–' + t.hi + ')</small></div><div><b>' + fmtTime(t.eta).split(' ')[0] + '</b><small>دورك حوالي ' + (fmtTime(t.eta).split(' ')[1] === 'م' ? 'م' : 'ص') + '</small></div></div>';
      else if (t.st === 'sched') stats = '<div class="q-stats"><div><b>' + fmtTime(t.at).split(' ')[0] + '</b><small>ميعادك</small></div><div><b>' + fmtTime(t.joinAround || t.at).split(' ')[0] + '</b><small>هتدخل الدور</small></div><div><b>' + (pb.count || 0) + '</b><small>في الدور دلوقتي</small></div></div>';
      else if (t.st === 'chair') stats = '<div class="q-stats"><div><b>' + fmtTime(t.a).split(' ')[0] + '</b><small>قعدت</small></div><div><b>~' + (t.rem || 0) + '</b><small>دقيقة فاضلة</small></div><div><b>' + t.e + '</b><small>مدة الخدمة</small></div></div>';
      var ahead = '';
      if (ACTIVE[t.st] && t.st !== 'called' && pb.line) {
        var before = pb.line.filter(function (x) { return x.n !== t.n; }).slice(0, t.ahead);
        var dots = before.slice(0, 9).map(function (x) { return '<span class="p ' + (x.st === 'here' ? 'here' : x.st === 'onway' || x.st === 'called' ? 'away' : '') + '" title="' + (x.st === 'here' ? 'في المحل' : 'لسه') + '"></span>'; }).join('');
        ahead = '<div class="q-ahead" aria-label="ترتيبك في الدور">' + (pb.busy ? '<span class="seat" title="الكرسي">💈</span>' : '') + dots + (t.ahead > 9 ? '<span class="more">+' + (t.ahead - 9) + '</span>' : '') + '<span class="me">إنت</span></div>';
      }
      var si = stageIdx(t.st), steps = '';
      if (si != null && si >= 0) {
        steps = '<div class="q-steps">' + ['في الدور', t.st === 'called' ? 'اتنادى' : 'في الطريق', 'وصلت', 'على الكرسي', 'نعيمًا'].map(function (l, i) {
          return '<div class="' + (i < si ? 'done' : i === si ? 'cur' : '') + '">' + l + '</div>';
        }).join('') + '</div>';
      }

      var html = '<div class="q-banner" id="qOff"' + (offline ? '' : ' hidden') + '>مش قادر أوصل للدور دلوقتي، بنحاول تاني…</div>' +
        '<div class="q-layout"><div class="q-main">' +
        '<div class="q-ticket ' + cls + (!printed && !ended ? ' print' : '') + '">' +
        '<div class="q-tk-top">' + avatar(t.b) + '<span class="t"><small>دورك عند</small><b>' + esc(b.name) + '</b></span><span class="q-live' + (ended ? ' off' : '') + '"><i></i>' + (ended ? 'خلص' : 'لايف') + '</span></div>' +
        '<div class="q-tk-num"><div class="lab">TICKET</div><div class="n">#' + t.n + '</div></div>' +
        '<div class="q-tk-head"><h2>' + esc(h2) + '</h2><p>' + esc(sub) + '</p>' + extra + '</div>' +
        (stats ? '<div class="q-perf"></div>' + stats : '') + ahead + '</div>' + steps +
        '</div><div class="q-side">' + sideCards(t, ended) + '</div></div>';
      root.innerHTML = html;
      printed = true;
      bindTicket();
    }

    function sideCards(t, ended) {
      var out = '';
      if (ended) {
        out += '<div class="q-card"><div class="q-acts">' +
          '<button class="q-btn wide" type="button" data-act="again">خد دور جديد</button>' +
          (t.st === 'done' && $('revWrite') && !$('revWrite').hidden ? '<button class="q-btn ghost wide" type="button" data-act="rate">⭐ قيّم تجربتك</button>' : '') + '</div></div>';
        return out;
      }
      if ((ACTIVE[t.st] && t.st !== 'here') || t.st === 'sched') {
        var la = leaveAt(), body;
        if (!trip) body = '<p class="q-note">نحسبلك المسافة من مكانك للمحل، ونقولك تطلع الساعة كام عشان توصل على دورك بالظبط.</p><div class="q-acts"><button class="q-btn ghost wide small" type="button" data-act="trip">📍 احسب وقت الطريق</button></div>';
        else {
          var due = la && la <= Date.now();
          body = '<div class="q-trip"><div class="leave"><small>' + (t.st === 'sched' ? 'هنقولك تطلع امتى أول ما تدخل الدور' : due ? 'عشان توصل على دورك' : 'عشان توصل على دورك اطلع الساعة') + '</small>' +
            (t.st === 'sched' ? '<b>—</b>' : due ? '<b class="now">اطلع دلوقتي 🚗</b>' : '<b>' + fmtTime(la) + '</b>') + '</div>' +
            '<div class="q-modes"><button type="button" data-mode="car" aria-pressed="' + (trip.mode !== 'walk') + '">🚗<b>' + trip.car + ' د</b></button><button type="button" data-mode="walk" aria-pressed="' + (trip.mode === 'walk') + '">🚶<b>' + trip.walk + ' د</b></button></div></div>' +
            '<p class="q-note" style="margin-top:8px">المسافة حوالي ' + trip.km + ' كم · <a href="#" data-act="trip" style="color:var(--brass)">احسب تاني</a></p>';
        }
        out += '<div class="q-card"><h4>🧭 طريقك للمحل</h4>' + body + '</div>';
      }
      var acts = [];
      if (t.st === 'wait' || t.st === 'called') acts.push('<button class="q-btn ghost small" type="button" data-act="onway">🚗 أنا في الطريق</button>');
      if (t.st === 'wait' || t.st === 'onway' || t.st === 'called') acts.push('<button class="q-btn small' + (t.st === 'called' ? '' : ' ghost') + '" type="button" data-act="here">✓ وصلت المحل</button>');
      if (window.Notification && Notification.permission === 'default') acts.push('<button class="q-btn ghost small wide" type="button" data-act="notif">🔔 نبّهني لما دوري يقرب</button>');
      if (SHOP.mapsLink) acts.push('<a class="q-btn ghost small wide" href="' + esc(safeUrl(SHOP.mapsLink)) + '" target="_blank" rel="noopener">📍 افتح الـ Location</a>');
      if (acts.length) out += '<div class="q-card"><div class="q-acts">' + acts.join('') + '</div><p class="q-note" style="margin-top:10px">خلّي الصفحة دي مفتوحة، وهي هتتحدث لوحدها وتنبّهك بصوت لما دورك يقرب.</p></div>';
      if (t.st !== 'chair') out += '<button class="q-leave" type="button" data-act="leave">' + (t.st === 'sched' ? 'الغي الحجز' : 'اخرج من الدور') + '</button>';
      return out;
    }

    function bindTicket() {
      root.querySelectorAll('[data-act]').forEach(function (el) {
        el.addEventListener('click', function (e) {
          e.preventDefault();
          var act = el.dataset.act;
          if (act === 'again') { SAVED = null; TK = null; store.set('eldob_q', null); built = ''; render(); refresh(); return; }
          if (act === 'rate') { $('revWrite').click(); return; }
          if (act === 'trip') return findTrip();
          if (act === 'notif') { Notification.requestPermission().then(function () { render(); }); return; }
          if (act === 'leave' && !confirm(TK.st === 'sched' ? 'تلغي الحجز؟' : 'متأكد إنك عايز تخرج من الدور؟')) return;
          var op = { onway: 'onway', here: 'here', leave: 'leave' }[act];
          if (!op) return;
          el.disabled = true;
          API.post({ kind: 'q', a: { op: op, i: SAVED.i, k: SAVED.k } }).then(function (res) {
            if (res.pub) PUB = res.pub;
            if (res.tk) TK = res.tk;
            if (!res.ok) showAlert('مينفعش', errText(res.error));
            render(); schedule();
          }).catch(function () { el.disabled = false; showAlert('مش قادر أوصل', 'اتأكد من النت وجرّب تاني'); });
        });
      });
      root.querySelectorAll('[data-mode]').forEach(function (el) {
        el.addEventListener('click', function () { trip.mode = el.dataset.mode; store.set('eldob_q_trip', trip); render(); });
      });
    }

    function findTrip() {
      if (!navigator.geolocation) { showAlert('مش متاح', 'الموبايل ده مش بيدي الموقع'); return; }
      navigator.geolocation.getCurrentPosition(function (pos) {
        var R = 6371, toR = Math.PI / 180, la1 = pos.coords.latitude * toR, la2 = SHOP_LL.lat * toR;
        var dLa = la2 - la1, dLo = (SHOP_LL.lng - pos.coords.longitude) * toR;
        var a = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
        var km = 2 * R * Math.asin(Math.sqrt(a)) * 1.3;   // streets aren't straight lines
        trip = { km: Math.round(km * 10) / 10, car: Math.max(3, Math.round(km / 20 * 60 + 4)), walk: Math.max(2, Math.round(km / 4.8 * 60)), mode: km > 1.5 ? 'car' : 'walk', ts: Date.now() };
        store.set('eldob_q_trip', trip);
        render();
      }, function () { showAlert('محتاجين إذن الموقع', 'اسمح للمتصفح يعرف مكانك عشان نحسب وقت الطريق'); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
    }

    // live countdowns between syncs
    setInterval(function () {
      document.querySelectorAll('[data-cd]').forEach(function (el) { el.textContent = cdText(+el.dataset.cd - Date.now()); });
      if (page() === 'queue' && built === 'join' && $('qLive') && PUB) $('qLive').innerHTML = '<i></i>' + (PUB.open ? 'لايف · اتحدّث ' + (Date.now() - lastSync < 15000 ? 'دلوقتي' : 'من ' + Math.round((Date.now() - lastSync) / 1000) + ' ث') : 'المحل مقفول دلوقتي');
      if (TK && ACTIVE[TK.st] && trip) checkAlerts(TK);
    }, 1000);

    // live crowd chip on the cover (replaces the manual one while the queue is on)
    E.liveCrowd = function () {
      if (!PUB || !PUB.policy.on || !PUB.open) return null;
      var waits = PUB.barbers.filter(function (b) { return !b.block; }).map(function (b) { return b.wait; });
      if (!waits.length) return null;
      var w = Math.min.apply(null, waits), people = PUB.barbers.reduce(function (s, b) { return s + b.count; }, 0);
      if (w <= 5) return { level: 'free', title: 'فاضي، تعالى على طول', sub: 'مفيش انتظار دلوقتي · لايف' };
      return { level: w <= 30 ? 'medium' : 'busy', title: w <= 30 ? 'زحمة متوسطة' : 'زحمة', sub: 'الانتظار حوالي ' + w + ' دقيقة · ' + people + ' في الدور · لايف' };
    };

    addEventListener('hashchange', function () {
      if (page() === 'queue') {
        var pre = (location.hash.match(/^#queue\/(.+)$/) || [])[1];
        if (pre) { try { F.b = decodeURIComponent(pre); F.mode = 'now'; } catch (_) { } }
        built = built === 'join' ? 'join' : built;
      }
      render(); schedule();
      if (page() === 'queue' || page() === 'home') refresh();
    });
    E.queueRender = render;
    render();
    refresh();
  });
})();
