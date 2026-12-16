// فضة HQ — the CEO's panel. Plain JS, no build step.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');

/* ───────── api ───────── */
async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { 'x-fada': '1', ...(opts.body && typeof opts.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && !path.startsWith('/api/login') && !path.startsWith('/api/session')) { boot(); throw new Error('لازم تسجّل دخول'); }
  if (!r.ok || j.error) throw new Error(j.error || `خطأ ${r.status}`);
  return j;
}
const post = (p, b, m = 'POST') => api(p, { method: m, body: JSON.stringify(b || {}) });

function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 2600);
}
const fail = e => toast(e.message || String(e), true);

/* ───────── formatting ───────── */
const toDate = s => (s ? new Date(/Z|[+-]\d\d:?\d\d$/.test(s) ? s : String(s).replace(' ', 'T') + 'Z') : null);
const fmtTime = s => { const d = toDate(s); return d ? d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }) : ''; };
const fmtDay = s => { const d = toDate(s); return d ? d.toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Africa/Cairo' }) : ''; };
function ago(s) {
  const d = toDate(s); if (!d) return '';
  const m = Math.round((Date.now() - d) / 60e3);
  if (m < 1) return 'دلوقتي'; if (m < 60) return `من ${m} د`; if (m < 1440) return `من ${Math.round(m / 60)} س`;
  return fmtDay(s);
}
const egp = n => `${Number(n || 0).toLocaleString('en-US')} ج`;
const usd = n => `${Number(n || 0).toFixed(2)}$`;
const initials = name => String(name || '؟').replace(/^ال/, '').trim().slice(0, 2);
const imp = n => `<span class="imp ${n >= 5 ? 'c5' : ''}">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

/* ───────── icons ───────── */
const P = {
  home: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  office: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4',
  check: 'M9 12l2 2 4-4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
  people: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM22 19v-1a4 4 0 0 0-3-3.9M16 3.1A3.5 3.5 0 0 1 16 10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  team: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  tasks: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  box: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  cart: 'M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.5a1 1 0 0 0 1-.8L21 8H6M9 20h.01M18 20h.01',
  cal: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  money: 'M3 7h18v10H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 10v.01M18 14v.01',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M19 19v2H6',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  send: 'M5 12h13M12 5l7 7-7 7',
  clip: 'M21 11.5 12.5 20a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L10.2 17.7a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8',
  plus: 'M12 5v14M5 12h14',
};
const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n]}"/></svg>`;

/* ───────── state ───────── */
const S = { overview: null, me: null, agents: [] };
const agentName = id => S.agents.find(a => a.id === id)?.name || (id === 'ceo' ? 'إنت' : id === 'system' ? 'السيستم' : id);

/* ───────── shell ───────── */
const NAV = [
  ['', 'المكتب', 'office'], ['approvals', 'الموافقات', 'check'], ['chat', 'مدير المكتب', 'chat'], ['inbox', 'العملاء', 'people'],
  ['dashboard', 'الأرقام', 'home'], ['team', 'الموظفين', 'team'], ['tasks', 'المهام', 'tasks'], ['products', 'المنتجات', 'box'], ['orders', 'الطلبات', 'cart'],
  ['content', 'المحتوى', 'cal'], ['files', 'الملفات', 'folder'], ['money', 'الفلوس', 'money'], ['guide', 'دليل الشركة', 'book'], ['settings', 'الإعدادات', 'gear'],
];
const TABS = ['', 'approvals', 'chat', 'inbox'];

function shell() {
  app.innerHTML = `<div class="shell">
    <nav class="side"><div class="brand"><img src="/icons/logo.png" alt=""><b>فضة HQ</b></div>
      ${NAV.map(([r, t, i], k) => `${k === 4 ? '<div class="sep"></div>' : ''}<a href="#/${r}" data-r="${r}">${ic(i)}<span>${t}</span><span class="badge hide" data-b="${r}"></span></a>`).join('')}
    </nav>
    <div><header class="top"><button class="back hide" id="back" aria-label="رجوع">→</button><h1 id="title">فضة HQ</h1><span id="topx"></span></header><main id="main"></main></div>
    <nav class="tabs">${TABS.map(r => { const [, t, i] = NAV.find(n => n[0] === r); return `<a href="#/${r}" data-r="${r}">${ic(i)}<span>${t}</span><span class="badge hide" data-b="${r}"></span></a>`; }).join('')}
      <a href="#" id="moreBtn">${ic('more')}<span>المزيد</span></a></nav>
  </div>`;
  $('#moreBtn').onclick = e => { e.preventDefault(); sheet(`<h3>المزيد</h3><div class="menu">${NAV.filter(n => !TABS.includes(n[0])).map(([r, t, i]) => `<a href="#/${r}">${ic(i)}${t}</a>`).join('')}<a href="#" id="logout">↩ تسجيل خروج</a></div>`, s => { $$('a', s).forEach(a => a.addEventListener('click', () => closeSheet())); $('#logout', s).onclick = async e => { e.preventDefault(); await post('/api/logout'); location.reload(); }; }); };
  $('#back').onclick = () => history.back();
}

function setBadges() {
  const c = S.overview?.counts || {};
  const set = (r, n) => $$(`[data-b="${r}"]`).forEach(b => { b.textContent = n; b.classList.toggle('hide', !n); });
  set('approvals', c.approvals || 0); set('inbox', c.unread || 0);
}

let sheetEl = null;
function sheet(html, init) {
  closeSheet();
  sheetEl = document.createElement('div');
  sheetEl.className = 'sheet-bg';
  sheetEl.innerHTML = `<div class="sheet">${html}</div>`;
  sheetEl.addEventListener('click', e => { if (e.target === sheetEl) closeSheet(); });
  document.body.appendChild(sheetEl);
  init?.(sheetEl);
  return sheetEl;
}
function closeSheet() { sheetEl?.remove(); sheetEl = null; }

/* ───────── router ───────── */
const VIEWS = {};
let current = null;
async function render() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const name = parts[0] || '';
  const view = VIEWS[name] || VIEWS[''];
  $$('[data-r]').forEach(a => a.classList.toggle('on', a.dataset.r === name));
  $('#back').classList.toggle('hide', parts.length < 2);
  $('#topx').innerHTML = '';
  current = { name, parts, id: Math.random() };
  const me = current.id;
  const main = $('#main');
  main.classList.remove('full');
  main.innerHTML = '';
  try { await view(main, parts.slice(1), () => me === current.id); }
  catch (e) { if (me === current.id) main.innerHTML = `<div class="banner bad">${h(e.message)}</div>`; }
  window.scrollTo(0, 0);
}
const title = t => { $('#title').textContent = t; document.title = `${t} · فضة HQ`; };
window.addEventListener('hashchange', render);

/* ───────── live updates ───────── */
let es = null;
const live = { event: new Set(), chat: new Set() };
function connectLive() {
  es?.close();
  es = new EventSource('/api/stream');
  es.addEventListener('event', e => { const ev = JSON.parse(e.data); live.event.forEach(f => f(ev)); refreshOverview(); });
  es.addEventListener('chat', e => { const l = JSON.parse(e.data); live.chat.forEach(f => f(l)); });
  es.onerror = () => { es.close(); setTimeout(connectLive, 5000); };
}
let ovT = null;
function refreshOverview() { clearTimeout(ovT); ovT = setTimeout(async () => { try { S.overview = await api('/api/overview'); setBadges(); } catch {} }, 400); }

/* ═════════ VIEWS ═════════ */

/* ── home ── */
VIEWS.dashboard = async (main, _, alive) => {
  title('الأرقام');
  const o = S.overview = await api('/api/overview'); setBadges();
  if (!alive()) return;
  const c = o.counts, b = o.spend.budget, pct = b.monthlyUsd ? Math.min(100, o.spend.month / b.monthlyUsd * 100) : 0;
  const todo = o.checklist.filter(x => !x.done);
  const hour = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'Africa/Cairo' }));
  main.innerHTML = `
    <div class="row" style="margin-bottom:14px"><div class="grow"><h2 style="font-size:22px;font-weight:800">${hour < 12 ? 'صباح الخير' : hour < 18 ? 'أهلًا' : 'مساء الخير'} 👋</h2><p class="mute">${h(o.company.name)} · ${o.agents.filter(a => a.enabled).length} موظف شغالين</p></div>
      <a class="btn pri" href="#/chat">${ic('chat')} اكتب لمدير المكتب</a></div>
    ${o.queue.halted && o.queue.hasKey ? `<div class="banner bad" style="margin-bottom:12px"><div class="grow"><b>الموظفين واقفين</b><p>${h(o.queue.halted)}</p></div><a class="btn sm" href="#/settings">الإعدادات</a></div>` : ''}
    ${!o.queue.hasKey ? `<div class="banner warn" style="margin-bottom:12px"><div class="grow"><b>الموظفين مستنيين مفتاح Anthropic</b><p>من غيره محدش يقدر يشتغل. حطه من الإعدادات ← المفاتيح.</p></div><a class="btn sm" href="#/settings">حطه</a></div>` : ''}
    <div class="grid g2 g4">
      <a class="card kpi" href="#/approvals"><b>${c.approvals}</b><span>مستني موافقتك${c.inReview ? ` · ${c.inReview} عند المراجع` : ''}</span></a>
      <a class="card kpi" href="#/tasks"><b>${o.working.length}</b><span>شغالين دلوقتي · ${c.openTasks} في الانتظار</span></a>
      <a class="card kpi" href="#/inbox"><b>${c.unread}</b><span>رسايل عملاء جديدة</span></a>
      <a class="card kpi" href="#/money"><b>${usd(o.spend.month)}</b><span>تكلفة الموظفين الشهر ده</span><div class="meter ${pct > 90 ? 'bad' : pct > 70 ? 'warn' : ''}" style="margin-top:8px"><i style="width:${pct}%"></i></div></a>
    </div>
    ${todo.length ? `<div class="sec"><h2>تجهيز الشركة</h2><span class="chip">${o.checklist.length - todo.length} من ${o.checklist.length}</span><a class="more" href="#/settings">الإعدادات ←</a></div>
      <div class="list">${o.checklist.map(x => `<a class="item" href="#/settings"><span class="chip ${x.done ? 'ok' : ''}">${x.done ? '✓' : '○'}</span><div class="grow t" style="font-weight:600${x.done ? ';color:var(--mute);text-decoration:line-through' : ''}">${h(x.label)}</div></a>`).join('')}</div>` : ''}
    <div class="sec"><h2>شغالين دلوقتي</h2><a class="more" href="#/team">الموظفين ←</a></div>
    <div class="list" id="working">${o.working.length ? o.working.map(w => `<a class="item" href="#/tasks/${w.id}"><span class="dot busy"></span><div class="grow"><div class="t">${h(agentName(w.agent_id))}</div><div class="s">${h(w.title)}</div></div></a>`).join('') : '<div class="empty">محدش شغال دلوقتي</div>'}</div>
    <div class="sec"><h2>بسرعة</h2></div>
    <div class="grid g2 g4">
      <a class="card kpi" href="#/products/new"><b>${ic('box')}</b><span>منتج جديد على الموقع</span></a>
      <a class="card kpi" href="#/files"><b>${ic('folder')}</b><span>ارفع صور أو فيديو</span></a>
      <a class="card kpi" href="#/content"><b>${c.scheduledPosts}</b><span>بوستات متجدولة</span></a>
      <a class="card kpi" href="#/orders"><b>${c.ordersToday}</b><span>طلبات النهارده</span></a>
    </div>
    <div class="sec"><h2>اللي بيحصل</h2></div>
    <div class="card feed" id="feed">${feedHtml(o.events)}</div>`;
  const onEv = ev => { if (!alive()) return live.event.delete(onEv); const f = $('#feed'); if (f) f.insertAdjacentHTML('afterbegin', feedHtml([ev])); };
  live.event.add(onEv);
};
const EV_ICON = { approval: '🟡', executed: '✅', error: '⚠️', done: '✓', task: '•', decision: '👤', message: '💬', escalation: '🔔', customer: '💬', order: '🛒', published: '📣', budget: '💵', login: '🔑' };
function evLink(ref) {
  const [k, v] = String(ref || '').split(':');
  return { task: `#/tasks/${v}`, approval: `#/approvals/${v}`, content: `#/content`, file: `#/files` }[k] || (String(ref || '').startsWith('/') ? ref : null);
}
const feedHtml = evs => evs.length ? evs.map(e => { const l = evLink(e.ref); return `<div class="ev"><time>${fmtTime(e.ts)}</time><div class="grow">${EV_ICON[e.type] || '•'} ${l ? `<a href="${h(l)}" style="text-decoration:none">${h(e.text)}</a>` : h(e.text)}</div></div>`; }).join('') : '<div class="empty">لسه مفيش حاجة</div>';

/* ── the office (3D) ── */
let officeMod = null;
VIEWS[''] = async (main, _, alive) => {
  title('المكتب');
  main.classList.add('full');
  main.innerHTML = `<div class="office"><div class="office-stage" id="stage"></div>
    <div class="o-hud"><div class="o-clock" id="oClock"></div><div class="o-stats" id="oStats"></div>
      <div class="o-btns"><button class="btn sm" id="oHome" title="رجّع الكاميرا">⌂</button><a class="btn sm" href="#/dashboard">الأرقام</a></div></div>
    <div class="o-hint" id="oHint">دوس على أي موظف · اسحب عشان تتحرك</div>
    <div class="o-panel hide" id="oPanel"></div></div>`;
  const tick = () => { const c = $('#oClock'); if (c) c.textContent = new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }); };
  tick(); const clockT = setInterval(tick, 15e3);
  officeMod ||= await import('/office.js');
  if (!alive()) return clearInterval(clockT);
  let data = await api('/api/office');
  let picked = null;
  const office = officeMod.mountOffice($('#stage'), { onPick: id => openPanel(id), onApproval: id => location.hash = '#/approvals/' + id });
  const draw = () => {
    office.update(data);
    const a = data.agents, on = a.filter(x => x.state !== 'off');
    const ap = a.reduce((s, x) => s + x.approvals.filter(y => y.status === 'pending').length, 0);
    $('#oStats').innerHTML = `<span class="chip"><span class="dot busy"></span> ${a.filter(x => x.state === 'working').length} شغالين</span><span class="chip"><span class="dot on"></span> ${on.filter(x => x.state !== 'working').length} فاضيين</span>${ap ? `<a class="chip warn" href="#/approvals">${ap} مستنية موافقتك</a>` : ''}${data.queue.halted || !data.queue.hasKey ? `<a class="chip bad" href="#/settings">${data.queue.hasKey ? 'الموظفين واقفين' : 'محتاجين مفتاح Anthropic'}</a>` : ''}`;
    if (picked) openPanel(picked, true);
  };
  draw();
  $('#oHome').onclick = () => office.home();
  let refreshT = null;
  const refresh = () => { clearTimeout(refreshT); refreshT = setTimeout(async () => { try { data = await api('/api/office'); if (alive()) draw(); } catch {} }, 500); };
  const onEv = () => { if (!alive()) { live.event.delete(onEv); return; } refresh(); };
  live.event.add(onEv);
  const poll = setInterval(() => alive() ? refresh() : (clearInterval(poll), clearInterval(clockT), office.destroy(), main.classList.remove('full')), 15e3);
  window.addEventListener('hashchange', function off() { if (!alive()) { office.destroy(); clearInterval(poll); clearInterval(clockT); main.classList.remove('full'); window.removeEventListener('hashchange', off); } });

  function openPanel(id, keep) {
    const a = data.agents.find(x => x.id === id);
    if (!a) return;
    const typed = keep ? $('#oTxt')?.value : '';
    picked = id;
    if (!keep) office.focus(id);
    $('#oHint')?.classList.add('hide');
    const P = a.persona, stateTxt = { working: 'شغال دلوقتي', queued: `عنده ${a.queued} مهمة مستنية`, idle: 'فاضي', off: 'مش شغال (مقفول)' }[a.state];
    const panel = $('#oPanel');
    panel.classList.remove('hide');
    panel.innerHTML = `<button class="o-x" id="oX" aria-label="قفل">✕</button>
      <div class="row"><div class="av" style="background:${h(P.shirt)};color:#fff">${h(P.name.slice(0, 1))}</div><div class="grow"><b style="font-size:18px">${h(P.name)}</b><div class="mute small">${h(a.role)} · ${h(a.dept)}</div></div>
        <label class="switch"><input type="checkbox" id="oEn" ${a.state !== 'off' ? 'checked' : ''}><span></span></label></div>
      <div class="o-now ${a.state}"><span class="dot ${a.state === 'working' ? 'busy' : a.state === 'off' ? '' : 'on'}"></span><div class="grow"><b>${stateTxt}</b>${a.current ? `<a href="#/tasks/${a.current.id}" class="small" style="display:block">على مكتبه: ${h(a.current.title)}</a>` : `<span class="small mute" style="display:block">${h(office.where(id))}</span>`}</div>${a.doneToday ? `<span class="chip ok">${a.doneToday} النهارده</span>` : ''}</div>
      ${a.approvals.length ? `<div class="o-sec">مستني موافقتك</div>${a.approvals.map(x => `<a class="o-ap" href="#/approvals/${x.id}"><b>${h(x.title)}</b><span class="chip ${x.status === 'review' ? 'info' : 'warn'}">${x.status === 'review' ? 'عند المراجع' : 'افتح'}</span></a>`).join('')}` : ''}
      ${a.tasks?.length ? `<div class="o-sec">شغلانته</div><ul class="o-list">${a.tasks.map(t => `<li>${h(t)}</li>`).join('')}</ul>` : ''}
      <div class="o-sec">كلّم ${h(P.name)}</div>
      <div class="o-compose"><textarea id="oTxt" rows="2" placeholder="اكتب أو سجّل لـ${h(P.name)}…">${h(typed || '')}</textarea>
        <div class="row"><button class="ic-btn hide" id="oMic" title="سجّل بصوتك">🎙</button><span class="grow small mute" id="oMicS"></span><a class="btn sm" href="#/team/${a.id}">صفحته</a><button class="btn sm pri" id="oSend">ابعت</button></div></div>`;
    $('#oX').onclick = () => { picked = null; panel.classList.add('hide'); };
    $('#oEn').onchange = async e => { try { await post('/api/agents/' + id, { enabled: e.target.checked }, 'PATCH'); toast(e.target.checked ? `${P.name} وصل المكتب ✓` : `${P.name} روّح`); refresh(); } catch (er) { fail(er); } };
    $('#oSend').onclick = async () => {
      const input = $('#oTxt').value.trim();
      if (!input) return toast('اكتب المطلوب', true);
      try { await post('/api/tasks', { agent_id: id, input }); $('#oTxt').value = ''; toast(`اتبعت لـ${P.name} ✓`); refresh(); } catch (e) { fail(e); }
    };
    voiceInput($('#oMic'), $('#oTxt'), $('#oMicS'));
  }
};

/** speech-to-text into a textarea (Egyptian Arabic) where the browser supports it */
function voiceInput(btn, ta, status) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || !btn) return;
  btn.classList.remove('hide');
  let rec = null;
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'ar-EG'; rec.interimResults = true; rec.continuous = true;
    const base = ta.value ? ta.value + ' ' : '';
    rec.onresult = e => { ta.value = base + [...e.results].map(r => r[0].transcript).join(' '); };
    rec.onend = () => { rec = null; btn.classList.remove('rec'); status.textContent = ''; };
    rec.onerror = () => { status.textContent = 'ما سمعتش، جرّب تاني'; };
    rec.start(); btn.classList.add('rec'); status.textContent = 'بسمعك… دوس تاني لما تخلص';
  };
}

/* ── approvals ── */
VIEWS.approvals = async (main, [id], alive) => {
  if (id) return approvalView(main, Number(id), alive);
  title('الموافقات');
  let tab = 'pending,review';
  const draw = async () => {
    const list = await api('/api/approvals?status=' + tab);
    if (!alive()) return;
    $('#apList').innerHTML = list.length ? list.map(a => `<a class="item" href="#/approvals/${a.id}"><div class="av">${h(initials(a.agentName))}</div><div class="grow"><div class="row"><span class="t grow">${h(a.title)}</span><span class="tiny mute">${ago(a.created_at)}</span></div><div class="s">${h(a.agentName || '')} · ${h(a.kindLabel)}${a.summary ? ' — ' + h(a.summary) : ''}</div></div>${statusChip(a.status)}</a>`).join('') : `<div class="empty">${tab.startsWith('pending') ? 'مفيش حاجة مستنياك ✓' : 'مفيش'}</div>`;
  };
  main.innerHTML = `<div class="seg" id="apTabs" style="margin-bottom:12px">${[['pending,review', 'مستنية'], ['executed,approved', 'اتنفذت'], ['rejected,changes,returned', 'اترفضت أو رجعت'], ['failed', 'فشلت']].map(([k, t]) => `<button data-k="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div class="list" id="apList"><div class="empty">…</div></div>`;
  $$('#apTabs button').forEach(b => b.onclick = () => { tab = b.dataset.k; $$('#apTabs button').forEach(x => x.classList.toggle('on', x === b)); draw().catch(fail); });
  await draw();
  const onEv = ev => { if (!alive()) return live.event.delete(onEv); if (['approval', 'executed', 'decision', 'review'].includes(ev.type)) draw().catch(() => {}); };
  live.event.add(onEv);
};
const STATUS = { pending: ['مستنية موافقتك', 'warn'], review: ['عند المراجع', 'info'], approved: ['اتوافق', 'ok'], executed: ['اتنفذت', 'ok'], rejected: ['اترفضت', 'bad'], changes: ['رجعت للتعديل', 'info'], returned: ['المراجع رجّعها', 'info'], failed: ['فشلت', 'bad'],
  queued: ['في الانتظار', ''], running: ['شغال', 'warn'], done: ['خلصت', 'ok'], cancelled: ['اتلغت', ''], held: ['مستنية', ''], scheduled: ['متجدول', 'info'], published: ['نزل', 'ok'], draft: ['مسودة', ''], publishing: ['بينزل', 'warn'] };
const statusChip = s => { const [t, c] = STATUS[s] || [s, '']; return `<span class="chip ${c}">${t}</span>`; };

async function approvalView(main, id, alive) {
  const a = await api('/api/approvals/' + id);
  if (!alive()) return;
  title(a.kindLabel);
  const p = a.payload, pv = a.preview || {};
  const open = ['pending', 'review'].includes(a.status);
  let body = '';
  if (a.kind === 'publish_product') {
    const pr = pv.product || p.product;
    body = `<div class="card preview-prod"><div class="gallery">${(pr.images || []).map(i => `<img src="${h(typeof i === 'string' ? i : i.src)}" alt="">`).join('')}</div>
      <div style="margin-top:12px"><span class="chip ${pv.exists ? 'info' : 'ok'}">${pv.exists ? 'تحديث منتج موجود' : 'منتج جديد'}</span> <span class="chip">${h(pr.category)}</span> ${(pr.badges || []).map(b => `<span class="chip">${h(b)}</span>`).join(' ')}</div>
      <h2 style="font-size:20px;font-weight:800;margin-top:8px">${h(pr.name.ar)}</h2><p class="mute ltr">${h(pr.name.en)}</p>
      <div class="price" style="margin:6px 0">${egp(pr.price)}${pr.compare ? `<s>${egp(pr.compare)}</s>` : ''}</div>
      <p style="font-weight:700">${h(pr.short.ar)}</p><p class="pre soft" style="margin-top:8px">${h(pr.desc.ar)}</p>
      <details class="adv"><summary>بالإنجليزي</summary><div class="ltr"><p style="font-weight:700">${h(pr.short.en)}</p><p class="pre soft">${h(pr.desc.en)}</p></div></details>
      ${(pr.options || []).length ? `<div style="margin-top:10px">${pr.options.map(o => `<div><b>${h(o.ar)}:</b> ${o.values.map(v => `${h(v.ar)}${v.price ? ` (+${egp(v.price)})` : ''}`).join('، ')}</div>`).join('')}</div>` : ''}
      <dl class="kv" style="margin-top:10px"><dt>النقش</dt><dd>${pr.engrave ? (pr.engrave.type === 'map' ? 'خريطة مكان' : `كلام (أقصى ${pr.engrave.max} حرف)`) : 'من غير نقش'}</dd><dt>بيتعمل مخصوص</dt><dd>${pr.madeToOrder ? 'أيوه' : 'لأ'}</dd><dt>علبة NFC</dt><dd>${pr.nfc ? 'أيوه' : 'لأ'}</dd><dt>رابط</dt><dd class="ltr">${h(pr.id)}</dd></dl></div>`;
  } else if (a.kind === 'update_prices') {
    body = `<div class="card"><table class="t"><tr><th>المنتج</th><th>من</th><th>إلى</th><th>ليه</th></tr>${(pv.rows || []).map((r, i) => `<tr><td>${h(r.name)}</td><td>${egp(r.from)}</td><td>${open ? `<input type="number" data-price="${i}" value="${r.to}" style="width:100px">` : egp(r.to)}</td><td class="small soft">${h(r.reason)}</td></tr>`).join('')}</table></div>`;
  } else if (a.kind === 'publish_post') {
    body = `<div class="card"><div class="media">${(pv.media || []).map(m => m.kind === 'video' ? `<video src="${h(m.url)}" controls playsinline preload="metadata"></video>` : `<img src="${h(m.url)}" alt="">`).join('')}</div>
      <div class="field" style="margin-top:12px"><label>الكابشن</label>${open ? `<textarea id="edCaption" rows="8">${h(p.caption)}</textarea>` : `<p class="pre">${h(p.caption)}</p>`}</div>
      <div class="row wrap"><span class="chip ink">${(p.platforms || []).join(' + ')}</span><span class="grow"></span>${open ? `<input type="text" id="edWhen" value="${h(p.scheduled_at)}" class="ltr" style="width:180px">` : `<b>${h(p.scheduled_at)}</b>`}</div><p class="tiny mute" style="margin-top:4px">الميعاد بتوقيت القاهرة (سنة-شهر-يوم ساعة:دقيقة)</p></div>`;
  } else if (a.kind === 'broadcast') {
    body = `<div class="card"><p class="soft" style="margin-bottom:8px">${h(a.summary)}</p>${(p.messages || []).map((m, i) => `<div style="border-top:1px solid var(--line);padding:10px 0"><div class="row"><b class="grow">${h(m.name || m.peer)}</b><span class="tiny mute ltr">${h(m.channel || 'whatsapp')} ${h(m.peer)}</span></div>${m.note ? `<p class="tiny mute">${h(m.note)}</p>` : ''}${open ? `<textarea data-msg="${i}" rows="3">${h(m.text)}</textarea>` : `<p class="pre">${h(m.text)}</p>`}</div>`).join('')}</div>`;
  } else if (a.kind === 'reply_comment') {
    body = `<div class="card"><p class="mute small">الكومنت</p><p class="pre" style="margin-bottom:10px">${h(p.comment_text)}</p><div class="field"><label>الرد</label>${open ? `<textarea id="edReply" rows="3">${h(p.reply)}</textarea>` : `<p class="pre">${h(p.reply)}</p>`}</div></div>`;
  } else if (['customer_reply', 'customer_discount'].includes(a.kind)) {
    body = `<div class="card"><p class="mute small">لـ ${h(p.peer)} (${h(p.channel)})</p>${open ? `<textarea id="edText" rows="5">${h(p.text)}</textarea>` : `<p class="pre">${h(p.text)}</p>`}</div>`;
  } else if (a.kind === 'hire_agent') {
    const g = p.agent;
    body = `<div class="card"><h3 style="font-size:18px;font-weight:800">${h(g.name)} <span class="mute small ltr">${h(g.title_en || '')}</span></h3><p class="mute">${h(g.dept)}</p><p class="pre" style="margin-top:8px">${h(a.summary)}</p><details class="adv"><summary>الوصف الوظيفي والأدوات</summary><p class="pre ltr small">${h(g.role)}</p><p class="small ltr">${h(g.tools.join(', '))}</p></details></div>`;
  } else if (a.kind === 'ad_spend') {
    body = `<div class="card"><dl class="kv"><dt>المنصة</dt><dd>${h(p.platform)}</dd><dt>الهدف</dt><dd>${h(p.objective)}</dd><dt>الجمهور</dt><dd>${h(p.audience)}</dd><dt>الميزانية</dt><dd>${egp(p.daily_budget_egp)} × ${h(p.days)} يوم = <b>${egp(p.daily_budget_egp * p.days)}</b></dd>${p.target_cost_per_order_egp ? `<dt>أقصى تكلفة للطلب</dt><dd>${egp(p.target_cost_per_order_egp)}</dd>` : ''}${p.copy ? `<dt>نص الإعلان</dt><dd class="pre">${h(p.copy)}</dd>` : ''}</dl>${(pv.media || []).length ? `<div class="media" style="margin-top:10px">${pv.media.map(m => m.kind === 'video' ? `<video src="${h(m.url)}" controls playsinline></video>` : `<img src="${h(m.url)}">`).join('')}</div>` : ''}</div>`;
  } else {
    body = `<div class="card"><dl class="kv">${Object.entries(p).filter(([, v]) => v !== null && v !== '').map(([k, v]) => `<dt>${h(k)}</dt><dd class="pre">${h(typeof v === 'object' ? JSON.stringify(v, null, 1) : v)}</dd>`).join('')}</dl></div>`;
  }
  main.innerHTML = `<div class="ap-meta" style="margin-bottom:10px">${statusChip(a.status)}<span class="chip">${h(a.agentName || a.agent_id)}</span><span class="tiny mute">${ago(a.created_at)}</span>${a.task_id ? `<a class="tiny mute" href="#/tasks/${a.task_id}">المهمة ←</a>` : ''}</div>
    <h2 style="font-size:19px;font-weight:800;margin-bottom:6px">${h(a.title)}</h2>
    ${a.summary && !['broadcast'].includes(a.kind) ? `<p class="soft pre" style="margin-bottom:10px">${h(a.summary)}</p>` : ''}
    ${a.review_note ? `<div class="banner info" style="margin-bottom:10px"><div class="grow"><b>المراجع:</b> <span style="font-weight:500">${h(a.review_note)}</span></div></div>` : ''}
    ${body}
    ${a.ceo_note ? `<div class="banner info" style="margin-top:10px">ملاحظتك: ${h(a.ceo_note)}</div>` : ''}
    ${a.result ? `<div class="banner ${a.status === 'failed' ? 'bad' : 'ok'}" style="margin-top:10px">${h(typeof a.result === 'string' ? a.result : JSON.stringify(a.result))}</div>` : ''}
    ${open ? `<div class="ap-actions"><button class="btn ok big" id="apOk">✓ نفّذ</button><button class="btn big" id="apEdit">✎ عدّل</button><button class="btn bad big" id="apNo">✕ لأ</button></div>
      ${a.status === 'review' ? '<p class="tiny mute">لسه عند المراجع، بس تقدر تقرر دلوقتي.</p>' : ''}` : ''}`;
  if (!open) return;
  const edits = () => {
    const e = {};
    if ($('#edCaption')) e.caption = $('#edCaption').value;
    if ($('#edWhen')) e.scheduled_at = $('#edWhen').value.trim();
    if ($('#edReply')) e.reply = $('#edReply').value;
    if ($('#edText')) e.text = $('#edText').value;
    if ($$('[data-msg]').length) e.messages = p.messages.map((m, i) => ({ ...m, text: $(`[data-msg="${i}"]`).value }));
    if ($$('[data-price]').length) e.changes = (pv.rows || []).map((r, i) => ({ id: r.id, price: Number($(`[data-price="${i}"]`).value) }));
    return Object.keys(e).length ? e : null;
  };
  const decideNow = async (decision, note) => {
    $$('.ap-actions button').forEach(b => b.disabled = true);
    try { const r = await post(`/api/approvals/${id}`, { decision, note, edits: decision === 'approve' ? edits() : null }); toast(r.ok === false ? 'ما اتنفذش: ' + r.text : decision === 'approve' ? 'اتنفذ ✓' : 'تمام'); approvalView(main, id, alive); }
    catch (e) { fail(e); $$('.ap-actions button').forEach(b => b.disabled = false); }
  };
  $('#apOk').onclick = () => decideNow('approve');
  $('#apEdit').onclick = () => sheet(`<h3>عايز تعديل إيه؟</h3><textarea id="noteT" rows="4" placeholder="مثلًا: السعر 1500 مش 1400، وغيّر أول صورة"></textarea><button class="btn pri block" id="noteGo" style="margin-top:10px">ابعت للموظف</button>`, s => { $('#noteT', s).focus(); $('#noteGo', s).onclick = () => { const n = $('#noteT', s).value.trim(); if (!n) return toast('اكتب التعديل', true); closeSheet(); decideNow('changes', n); }; });
  $('#apNo').onclick = () => sheet(`<h3>ترفضه؟</h3><textarea id="noteT" rows="3" placeholder="ليه؟ (اختياري، بس بيساعد الموظف يتعلم)"></textarea><button class="btn bad block" id="noteGo" style="margin-top:10px">ارفض</button>`, s => { $('#noteGo', s).onclick = () => { closeSheet(); decideNow('reject', $('#noteT', s).value.trim()); }; });
}

/* ── chat with the chief / any employee ── */
VIEWS.chat = async (main, _, alive) => {
  title('مدير المكتب');
  S.agents = S.agents.length ? S.agents : await api('/api/agents');
  const lines = await api('/api/chat');
  if (!alive()) return;
  main.innerHTML = `<div class="chat" id="chat"></div><div class="typing hide" id="typing">بيشتغل</div>
    <div class="composer"><div class="pending-files" id="pend"></div>
      <div class="row tiny mute"><span>لـ</span><select id="to" style="width:auto;max-width:230px;flex:none;padding:4px 8px;border-radius:9px">${S.agents.map(a => `<option value="${a.id}" ${a.id === 'chief' ? 'selected' : ''}>${h(a.name)}${a.enabled ? '' : ' (مش شغال)'}</option>`).join('')}</select></div>
      <div class="bar"><button class="ic" id="att" aria-label="إرفاق">${ic('clip')}</button><textarea id="txt" rows="1" placeholder="اكتب لمدير المكتب…"></textarea><button class="ic send" id="snd" aria-label="ابعت">${ic('send')}</button></div>
      <input type="file" id="fileIn" multiple accept="image/*,video/*" hidden></div>`;
  const box = $('#chat');
  const draw = l => `<div class="msg ${l.role === 'ceo' ? 'me' : 'them'}"><span class="who">${l.role === 'ceo' ? 'إنت' + (l.meta?.to ? ' ← ' + h(agentName(l.meta.to)) : '') : h(l.agentName || agentName(l.agent_id))}</span>
    ${l.text ? `<div class="b">${linkify(l.text)}</div>` : ''}${attHtml(l.attachments)}${l.meta?.open ? `<a class="btn sm" href="${h(l.meta.open)}">افتح المحادثة</a>` : ''}<span class="when">${fmtTime(l.ts)}</span></div>`;
  box.innerHTML = lines.length ? lines.map(draw).join('') : `<div class="msg sys"><div class="b">ده شات مدير المكتب. اكتب له أي حاجة عايزها: "عايز منتج جديد"، "إيه أخبار الطلبات"، "جهزوا لعيد الحب"… وهو يوزّع الشغل على الفريق.</div></div>`;
  const bottom = () => window.scrollTo(0, document.body.scrollHeight);
  bottom();
  const onChat = l => { if (!alive()) return live.chat.delete(onChat); if (l.channel !== 'ceo') return; box.insertAdjacentHTML('beforeend', draw(l)); if (l.role !== 'ceo') $('#typing').classList.add('hide'); bottom(); };
  live.chat.add(onChat);
  const files = uploader($('#pend'));
  $('#att').onclick = () => $('#fileIn').click();
  $('#fileIn').onchange = e => { files.add([...e.target.files]); e.target.value = ''; };
  const txt = $('#txt');
  txt.addEventListener('input', () => { txt.style.height = 'auto'; txt.style.height = Math.min(180, txt.scrollHeight) + 'px'; });
  const sendIt = async () => {
    const text = txt.value.trim();
    if (files.busy()) return toast('استنى الملفات تخلص رفع');
    if (!text && !files.ids().length) return;
    $('#snd').disabled = true;
    try { await post('/api/chat', { text, attachments: files.ids(), to: $('#to').value }); txt.value = ''; txt.style.height = ''; files.clear(); $('#typing').classList.remove('hide'); }
    catch (e) { fail(e); } finally { $('#snd').disabled = false; }
  };
  $('#snd').onclick = sendIt;
  txt.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width:900px)').matches) { e.preventDefault(); sendIt(); } });
};
const linkify = t => h(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener" class="ltr">$1</a>').replace(/(#\/[\w/-]+)/g, '<a href="$1">$1</a>');
const attHtml = att => (att || []).length ? `<div class="att">${att.map(a => /^https?:/.test(a) ? `<img src="${h(a)}" alt="">` : `<a href="/files/${h(a)}" target="_blank"><img src="/files/${h(a)}" alt="" data-vfb></a>`).join('')}</div>` : '';

/** uploads files as soon as they're picked; shows progress */
function uploader(el) {
  const items = [];
  const draw = () => { el.innerHTML = items.map((it, i) => `<div class="pf">${it.preview ? `<img src="${it.preview}">` : `<span>${it.kind === 'video' ? '🎬' : '📄'}</span>`}<button data-i="${i}">×</button><span class="bar" style="width:${it.id ? 100 : it.pct}%"></span></div>`).join(''); $$('button', el).forEach(b => b.onclick = () => { items.splice(Number(b.dataset.i), 1); draw(); }); };
  return {
    add(files) {
      for (const f of files) {
        const it = { name: f.name, kind: f.type.split('/')[0], pct: 0, preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : null };
        items.push(it); draw();
        uploadFile(f, p => { it.pct = p; draw(); }).then(r => { it.id = r.id; draw(); }).catch(e => { fail(e); items.splice(items.indexOf(it), 1); draw(); });
      }
    },
    ids: () => items.filter(i => i.id).map(i => i.id), busy: () => items.some(i => !i.id), clear() { items.length = 0; draw(); },
  };
}
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)/.test(file.type) || file.size < 1.5e6) return file;
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * s), height: Math.round(bmp.height * s) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}
function uploadFile(file, onProgress, note = '') {
  return shrinkImage(file).then(f => new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/files');
    x.setRequestHeader('x-fada', '1'); x.setRequestHeader('x-name', encodeURIComponent(f.name)); x.setRequestHeader('x-note', encodeURIComponent(note));
    x.upload.onprogress = e => e.lengthComputable && onProgress?.(Math.round(e.loaded / e.total * 100));
    x.onload = () => { try { const j = JSON.parse(x.responseText); x.status < 300 ? res(j) : rej(new Error(j.error || 'فشل الرفع')); } catch { rej(new Error('فشل الرفع')); } };
    x.onerror = () => rej(new Error('فشل الرفع'));
    x.send(f);
  }));
}

/* ── team ── */
VIEWS.team = async (main, [id], alive) => {
  if (id) return agentView(main, id, alive);
  title('الموظفين');
  const list = S.agents = await api('/api/agents');
  if (!alive()) return;
  const depts = [...new Set(list.map(a => a.dept))];
  main.innerHTML = `<p class="soft" style="margin-bottom:6px">${list.filter(a => a.enabled).length} شغالين من ${list.length}. شغّل أو وقّف أي موظف من الزرار.</p>
    ${depts.map(d => `<div class="sec"><h2>${h(d)}</h2></div><div class="list">${list.filter(a => a.dept === d).map(a => `
      <div class="item" data-id="${a.id}"><div class="av">${h(initials(a.name))}</div>
        <div class="grow"><div class="row"><span class="t">${h(a.name)}</span>${imp(a.importance)}<span class="dot ${a.working ? 'busy' : a.enabled ? 'on' : ''}"></span></div>
        <div class="s">${a.working ? 'شغال دلوقتي' : a.queued ? `${a.queued} مهمة مستنية` : a.enabled ? `خلّص ${a.doneWeek} مهمة الأسبوع ده` : `مش شغال · المرحلة ${a.phase || '—'}`}${a.costMonth ? ` · ${usd(a.costMonth)}` : ''}</div></div>
        <label class="switch"><input type="checkbox" data-tog="${a.id}" ${a.enabled ? 'checked' : ''}><span></span></label></div>`).join('')}</div>`).join('')}`;
  $$('.item[data-id]').forEach(el => el.onclick = e => { if (!e.target.closest('.switch')) location.hash = '#/team/' + el.dataset.id; });
  $$('[data-tog]').forEach(t => t.onchange = async () => { try { await post('/api/agents/' + t.dataset.tog, { enabled: t.checked }, 'PATCH'); toast(t.checked ? 'اشتغل ✓' : 'وقف'); } catch (e) { fail(e); t.checked = !t.checked; } });
};

async function agentView(main, id, alive) {
  const [a, set] = await Promise.all([api('/api/agents/' + id), api('/api/settings')]);
  if (!alive()) return;
  title(a.name);
  main.innerHTML = `<div class="card"><div class="row"><div class="av" style="width:52px;height:52px;font-size:18px">${h(initials(a.name))}</div><div class="grow"><h2 style="font-size:20px;font-weight:800">${h(a.name)}</h2><p class="mute ltr" style="text-align:right">${h(a.title_en || '')}</p></div>
      <label class="switch"><input type="checkbox" id="en" ${a.enabled ? 'checked' : ''}><span></span></label></div>
    <div class="row wrap" style="margin-top:10px"><span class="chip">${h(a.dept)}</span><span class="chip">${imp(a.importance)} ${h(a.importanceLabel || '')}</span>${a.phase ? `<span class="chip">المرحلة ${a.phase}</span>` : '<span class="chip info">اتعيّن من HR</span>'}</div>
    ${a.tasks?.length ? `<ul style="margin:12px 0 0;padding-inline-start:18px">${a.tasks.map(t => `<li>${h(t)}</li>`).join('')}</ul>` : ''}
    ${a.schedule?.length ? `<p class="small mute" style="margin-top:10px">مواعيده الثابتة: ${a.schedule.map(s => `${h(s.title)} (${h(s.at)})`).join('، ')}</p>` : ''}</div>
    <div class="sec"><h2>اديله شغل</h2></div>
    <div class="card"><textarea id="tIn" rows="3" placeholder="اكتب المهمة… مثلًا: ${a.id === 'designer' ? 'اعمل بوست لعيد الحب للسلسلة' : 'اعمل كذا'}"></textarea><div class="pending-files" id="tPend" style="margin-top:6px"></div>
      <div class="row" style="margin-top:8px"><button class="btn sm" id="tAtt">${ic('clip')} ملفات</button><span class="grow"></span><button class="btn pri" id="tGo">ابعت</button></div><input type="file" id="tFile" multiple accept="image/*,video/*,audio/*" hidden></div>
    <div class="sec"><h2>تعليمات خاصة منك</h2></div>
    <div class="card"><textarea id="extra" rows="4" placeholder="أي حاجة عايزه يمشي عليها دايمًا. مثلًا: ما تستخدمش إيموجي، أو: الأسعار دايمًا بتنتهي بـ 50">${h(a.extra || '')}</textarea>
      <div class="grid g2" style="margin-top:10px"><div class="field"><label>الموديل</label><select id="model"><option value="">الافتراضي (${h(set.models[set.settings.models.default] || set.settings.models.default)})</option>${Object.entries(set.models).map(([k, v]) => `<option value="${k}" ${a.model === k ? 'selected' : ''}>${h(v)}</option>`).join('')}</select></div>
      <div class="field"><label>قد إيه يفكّر</label><select id="effort">${[['low', 'قليل (أسرع وأرخص)'], ['medium', 'متوسط'], ['high', 'كتير (أدق وأغلى)']].map(([k, v]) => `<option value="${k}" ${(a.effort || 'medium') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
      <button class="btn pri" id="saveA">احفظ</button></div>
    <div class="sec"><h2>آخر مهامه</h2></div>
    <div class="list">${a.tasksList.length ? a.tasksList.map(t => `<a class="item" href="#/tasks/${t.id}"><div class="grow"><div class="t">${h(t.title)}</div><div class="s">${ago(t.created_at)} · من ${h(agentName(t.created_by))}${t.cost ? ' · ' + usd(t.cost) : ''}</div></div>${statusChip(t.status)}</a>`).join('') : '<div class="empty">لسه ما اشتغلش</div>'}</div>
    <details class="adv" style="margin-top:14px"><summary>الوصف الوظيفي الكامل والأدوات</summary><p class="pre ltr small soft">${h(a.role)}</p><p class="small ltr mute">${h(a.tools.join(' · '))}</p></details>`;
  $('#en').onchange = async e => { try { await post('/api/agents/' + id, { enabled: e.target.checked }, 'PATCH'); toast(e.target.checked ? 'اشتغل ✓' : 'وقف'); } catch (er) { fail(er); } };
  $('#saveA').onclick = async () => { try { await post('/api/agents/' + id, { extra: $('#extra').value, model: $('#model').value, effort: $('#effort').value }, 'PATCH'); toast('اتحفظ ✓'); } catch (e) { fail(e); } };
  const files = uploader($('#tPend'));
  $('#tAtt').onclick = () => $('#tFile').click();
  $('#tFile').onchange = e => { files.add([...e.target.files]); e.target.value = ''; };
  $('#tGo').onclick = async () => {
    const input = $('#tIn').value.trim();
    if (!input) return toast('اكتب المهمة', true);
    if (files.busy()) return toast('استنى الرفع');
    try { const r = await post('/api/tasks', { agent_id: id, input, attachments: files.ids() }); toast('اتبعتت ✓'); location.hash = '#/tasks/' + r.id; } catch (e) { fail(e); }
  };
}

/* ── tasks ── */
VIEWS.tasks = async (main, [id], alive) => {
  if (id) return taskView(main, Number(id), alive);
  title('المهام');
  S.agents = S.agents.length ? S.agents : await api('/api/agents');
  let tab = 'queued,running';
  const draw = async () => {
    const list = await api('/api/tasks?status=' + tab);
    if (!alive()) return;
    $('#tList').innerHTML = list.length ? list.map(t => `<a class="item" href="#/tasks/${t.id}"><div class="av">${h(initials(t.agentName))}</div><div class="grow"><div class="t">${h(t.title)}</div><div class="s">${h(t.agentName)} · ${ago(t.created_at)} · من ${h(agentName(t.created_by))}${t.cost ? ' · ' + usd(t.cost) : ''}${t.error ? ' · ' + h(t.error) : ''}</div></div>${statusChip(t.status)}</a>`).join('') : '<div class="empty">مفيش</div>';
  };
  main.innerHTML = `<div class="seg" id="tTabs" style="margin-bottom:12px">${[['queued,running', 'شغالة ومستنية'], ['done', 'خلصت'], ['failed', 'فشلت'], ['cancelled', 'اتلغت']].map(([k, t]) => `<button data-k="${k}" class="${k === tab ? 'on' : ''}">${t}</button>`).join('')}</div><div class="list" id="tList"><div class="empty">…</div></div>`;
  $$('#tTabs button').forEach(b => b.onclick = () => { tab = b.dataset.k; $$('#tTabs button').forEach(x => x.classList.toggle('on', x === b)); draw().catch(fail); });
  await draw();
  const onEv = ev => { if (!alive()) return live.event.delete(onEv); if (['task', 'done', 'error'].includes(ev.type)) draw().catch(() => {}); };
  live.event.add(onEv);
};
const STEP = { say: 'قال', tool: 'استخدم', result: 'النتيجة', 'tool-error': 'مشكلة', error: 'خطأ' };
async function taskView(main, id, alive) {
  const t = await api('/api/tasks/' + id);
  if (!alive()) return;
  title('مهمة #' + id);
  main.innerHTML = `<div class="ap-meta">${statusChip(t.status)}<span class="chip">${h(t.agentName)}</span><span class="tiny mute">من ${h(agentName(t.created_by))} · ${ago(t.created_at)}${t.cost ? ' · ' + usd(t.cost) : ''}</span></div>
    <h2 style="font-size:19px;font-weight:800;margin:8px 0">${h(t.title)}</h2>
    ${t.input ? `<details class="adv"><summary>المطلوب</summary><p class="pre soft">${h(t.input)}</p></details>` : ''}
    ${attHtml(t.attachments)}
    ${t.result ? `<div class="card" style="margin-top:10px"><p class="mute small">الخلاصة</p><p class="pre">${linkify(t.result)}</p></div>` : ''}
    ${t.error ? `<div class="banner bad" style="margin-top:10px">${h(t.error)}</div>` : ''}
    <div class="row" style="margin-top:10px;gap:8px">${['queued'].includes(t.status) ? '<button class="btn sm bad" id="cancel">إلغاء</button>' : ''}${['failed', 'cancelled'].includes(t.status) ? '<button class="btn sm" id="retry">جرّب تاني</button>' : ''}${t.parent_id ? `<a class="btn sm" href="#/tasks/${t.parent_id}">المهمة الأصلية</a>` : ''}</div>
    ${t.children?.length ? `<div class="sec"><h2>اتحوّل منها</h2></div><div class="list">${t.children.map(c => `<a class="item" href="#/tasks/${c.id}"><div class="grow"><div class="t">${h(c.title)}</div><div class="s">${h(agentName(c.agent_id))}</div></div>${statusChip(c.status)}</a>`).join('')}</div>` : ''}
    <div class="sec"><h2>خطوات الشغل</h2></div>
    <div class="card tl">${t.steps.length ? t.steps.map(s => `<div class="st ${s.kind}"><div class="h">${STEP[s.kind] || s.kind}${s.name ? ' · ' + h(s.name) : ''} · ${fmtTime(s.ts)}</div>${s.kind === 'say' ? `<p class="pre">${linkify(s.text)}</p>` : s.kind === 'tool' ? `<pre>${h(JSON.stringify(s.data, null, 1)).slice(0, 3000)}</pre>` : `<pre>${h(s.text)}</pre>`}${s.data?.images ? `<p class="tiny mute">+ ${s.data.images} صورة</p>` : ''}</div>`).join('') : '<div class="empty">لسه ما بدأش</div>'}</div>`;
  $('#cancel') && ($('#cancel').onclick = async () => { try { await post(`/api/tasks/${id}/cancel`); taskView(main, id, alive); } catch (e) { fail(e); } });
  $('#retry') && ($('#retry').onclick = async () => { try { await post(`/api/tasks/${id}/retry`); taskView(main, id, alive); } catch (e) { fail(e); } });
  if (['queued', 'running'].includes(t.status)) { const onEv = ev => { if (!alive()) return live.event.delete(onEv); if (ev.ref === `task:${id}`) { live.event.delete(onEv); taskView(main, id, alive); } }; live.event.add(onEv); setTimeout(() => alive() && t.status === 'running' && taskView(main, id, alive), 8000); }
}

/* ── products ── */
VIEWS.products = async (main, [sub], alive) => {
  if (sub === 'new') return newProduct(main, alive);
  title('المنتجات');
  $('#topx').innerHTML = `<a class="btn sm pri" href="#/products/new">${ic('plus')} منتج جديد</a>`;
  let d;
  try { d = await api('/api/products'); } catch (e) { main.innerHTML = `<div class="banner warn">${h(e.message)}</div>`; return; }
  if (!alive()) return;
  main.innerHTML = `<p class="soft" style="margin-bottom:12px">${d.products.length} منتج على الموقع. لإضافة منتج: صوّره وابعته، وموظف الكتالوج يجهّزه ويستنى موافقتك.</p>
    <div class="grid g2 g3">${d.products.map(p => `<a class="card prod-card" href="${h(d.base + 'product.html?id=' + p.id)}" target="_blank"><img src="${h(d.base + (p.images?.[0]?.src || 'img/logo.png'))}" alt="" loading="lazy"><div class="in"><b>${h(p.name?.ar)}</b><div class="row"><span class="grow">${egp(p.price)}</span>${p.status !== 'active' ? statusChip(p.status === 'hidden' ? 'cancelled' : p.status) : ''}</div></div></a>`).join('')}</div>`;
};
async function newProduct(main, alive) {
  title('منتج جديد');
  let cats = [];
  try { cats = (await api('/api/products')).categories; } catch {}
  if (!alive()) return;
  main.innerHTML = `<div class="card"><p class="soft" style="margin-bottom:12px">ابعت الصور والسعر وكلمتين عن القطعة. موظف الكتالوج هيكتب الاسم والوصف بالعربي والإنجليزي، ويجهّز الاختيارات، ويبعتهولك توافق قبل ما ينزل.</p>
    <div class="field"><label>الصور (أحلى صورة الأول)</label><div class="pending-files" id="pPend"></div><button class="btn" id="pAdd" style="margin-top:6px">${ic('plus')} اختار صور</button><input type="file" id="pFile" multiple accept="image/*" hidden></div>
    <div class="grid g2"><div class="field"><label>السعر (ج)</label><input type="number" id="pPrice" inputmode="numeric"></div><div class="field"><label>السعر قبل الخصم (اختياري)</label><input type="number" id="pCompare" inputmode="numeric"></div></div>
    <div class="field"><label>القسم</label><select id="pCat"><option value="">الموظف يختار</option>${cats.map(c => `<option value="${h(c.id)}">${h(c.ar)}</option>`).join('')}<option value="new">قسم جديد</option></select></div>
    <div class="field"><label>كلمني عن القطعة</label><textarea id="pText" rows="4" placeholder="مثلًا: انسيال فضة بقلب، ينفع ينقش عليه اسم لحد 10 حروف، مقاسين صغير وكبير، الكبير بـ 100 زيادة"></textarea></div>
    <button class="btn pri big block" id="pGo">ابعت لموظف الكتالوج</button></div>`;
  const files = uploader($('#pPend'));
  $('#pAdd').onclick = () => $('#pFile').click();
  $('#pFile').onchange = e => { files.add([...e.target.files]); e.target.value = ''; };
  $('#pGo').onclick = async () => {
    if (!files.ids().length) return toast(files.busy() ? 'استنى الصور تخلص رفع' : 'اختار صورة على الأقل', true);
    if (files.busy()) return toast('استنى الصور تخلص رفع');
    try {
      const cat = $('#pCat').value;
      const r = await post('/api/products/new', { files: files.ids(), price: $('#pPrice').value, compare: $('#pCompare').value, category: cat === 'new' ? 'اعمل قسم جديد مناسب' : cat, text: $('#pText').value.trim() });
      toast('اتبعت لموظف الكتالوج ✓'); location.hash = '#/tasks/' + r.id;
    } catch (e) { fail(e); }
  };
}

/* ── orders ── */
VIEWS.orders = async (main, _, alive) => {
  title('الطلبات');
  const d = await api('/api/orders');
  if (!alive()) return;
  if (!d.ready) { main.innerHTML = `<div class="banner warn"><div class="grow"><b>شيت الطلبات مش متوصل</b><p>من الإعدادات ← شيت الطلبات حط لينك الـ Web app وكلمة السر (ADMIN_KEY) اللي في الكود.</p></div><a class="btn sm" href="#/settings">الإعدادات</a></div>`; return; }
  main.innerHTML = `<div class="list">${d.orders.length ? d.orders.map(o => `<div class="item" style="cursor:default;align-items:flex-start"><div class="grow"><div class="row"><b class="ltr">${h(o.id)}</b><span class="grow"></span><b>${egp(o.total)}</b></div>
    <div class="small soft">${h(o.name)} · <a href="tel:${h(o.phone)}" class="ltr">${h(o.phone)}</a> · ${h(o.gov)} · ${ago(o.created)}</div><p class="small pre" style="margin-top:4px">${h(o.items)}${o.engraving ? '\n✦ ' + h(o.engraving) : ''}</p></div>
    <select data-o="${h(o.id)}" style="width:auto">${Object.entries(d.statuses).map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`).join('') : '<div class="empty">مفيش طلبات لسه</div>'}</div>`;
  $$('[data-o]').forEach(s => s.onchange = async () => { try { await post(`/api/orders/${encodeURIComponent(s.dataset.o)}/status`, { status: s.value }); toast('اتغيرت ✓'); } catch (e) { fail(e); } });
};

/* ── content calendar ── */
VIEWS.content = async (main, _, alive) => {
  title('المحتوى');
  const list = await api('/api/content');
  if (!alive()) return;
  const groups = {};
  for (const c of list) (groups[fmtDay(c.scheduled_at || c.created_at)] ||= []).push(c);
  main.innerHTML = list.length ? Object.entries(groups).map(([day, cs]) => `<div class="sec"><h2>${h(day)}</h2></div><div class="list">${cs.map(c => `<div class="item" style="align-items:flex-start;cursor:default"><div class="thumbs">${c.media.slice(0, 2).map(m => m.kind === 'video' ? `<video src="${h(m.url)}" muted playsinline preload="metadata"></video>` : `<img src="${h(m.url)}" alt="">`).join('')}</div>
    <div class="grow"><div class="row"><b>${fmtTime(c.scheduled_at)}</b><span class="chip">${h(c.platforms.join(' + '))}</span>${statusChip(c.status)}</div><div class="s pre">${h(c.caption)}</div>
    ${c.result?.errors?.length ? `<p class="small" style="color:var(--bad)">${h(c.result.errors.join(' · '))}</p>` : ''}${c.platforms.includes('tiktok') && c.status === 'published' ? `<p class="small">تيك توك: نزّل الفيديو وانسخ الكابشن <button class="btn sm" data-copy="${c.id}">انسخ الكابشن</button></p>` : ''}</div>
    ${['scheduled', 'pending'].includes(c.status) ? `<button class="btn sm bad" data-cancel="${c.id}">إلغاء</button>` : ''}</div>`).join('')}</div>`).join('')
    : '<div class="empty">لسه مفيش محتوى. اطلب من مدير المكتب: "جهزوا بوستات الأسبوع ده".</div>';
  $$('[data-cancel]').forEach(b => b.onclick = async () => { try { await post(`/api/content/${b.dataset.cancel}/cancel`); toast('اتلغى'); VIEWS.content(main, _, alive); } catch (e) { fail(e); } });
  $$('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(list.find(c => c.id == b.dataset.copy).caption); toast('اتنسخ ✓'); });
};

/* ── customer inbox ── */
const CH = { whatsapp: 'واتساب', instagram: 'إنستجرام', messenger: 'ماسنجر' };
VIEWS.inbox = async (main, [ch, peer], alive) => {
  if (ch && peer) return convView(main, ch, peer, alive);
  title('العملاء');
  const list = await api('/api/inbox');
  if (!alive()) return;
  main.innerHTML = list.length ? `<div class="list">${list.map(c => `<a class="item" href="#/inbox/${c.channel}/${encodeURIComponent(c.peer)}"><div class="av">${h(initials(c.name || '#'))}</div><div class="grow"><div class="row"><span class="t grow">${h(c.name || c.peer)}</span><span class="tiny mute">${ago(c.last_in || c.last_out)}</span></div><div class="s">${c.takeover ? '🙋 إنت ماسكها · ' : ''}${String(c.tags).includes('محتاج') ? '🔔 ' : ''}${h(c.last_text || '')}</div></div><span class="chip">${CH[c.channel] || c.channel}</span>${c.unread ? `<span class="badge">${c.unread}</span>` : ''}</a>`).join('')}</div>`
    : '<div class="empty">لسه مفيش رسايل. أول ما الواتساب يتربط، المحادثات هتظهر هنا وخدمة العملاء هترد.</div>';
  const onChat = l => { if (!alive()) return live.chat.delete(onChat); if (l.channel !== 'ceo') VIEWS.inbox(main, [], alive); };
  live.chat.add(onChat);
};
async function convView(main, ch, peer, alive) {
  const d = await api(`/api/inbox/${ch}/${encodeURIComponent(peer)}`);
  if (!alive()) return;
  const c = d.contact || {};
  title(c.name || peer);
  main.innerHTML = `<div class="card" style="margin-bottom:12px"><div class="row"><div class="grow"><b>${h(c.name || '')}</b> <span class="ltr mute">${h(peer)}</span> <span class="chip">${CH[ch] || ch}</span></div>
      <label class="row small" style="gap:6px;font-weight:700">أنا هرد بنفسي <span class="switch"><input type="checkbox" id="tk" ${c.takeover ? 'checked' : ''}><span></span></span></label></div>
    ${c.tags ? `<p class="small mute" style="margin-top:6px">${h(c.tags)}</p>` : ''}<details class="adv"><summary>ملاحظات عن العميل</summary><textarea id="notes" rows="3">${h(c.notes || '')}</textarea><button class="btn sm" id="saveN" style="margin-top:6px">احفظ</button></details></div>
    <div class="chat" id="conv">${d.messages.map(convMsg).join('')}</div>
    <div class="composer"><div class="bar"><textarea id="rTxt" rows="1" placeholder="ردّك على العميل…"></textarea><button class="ic send" id="rGo">${ic('send')}</button></div></div>`;
  window.scrollTo(0, document.body.scrollHeight);
  $('#tk').onchange = async e => { try { await post(`/api/inbox/${ch}/${encodeURIComponent(peer)}`, { takeover: e.target.checked }); toast(e.target.checked ? 'خدمة العملاء مش هترد، إنت اللي ماسكها' : 'خدمة العملاء رجعت ترد'); } catch (er) { fail(er); } };
  $('#saveN').onclick = async () => { try { await post(`/api/inbox/${ch}/${encodeURIComponent(peer)}`, { note: $('#notes').value }); toast('اتحفظ'); } catch (e) { fail(e); } };
  $('#rGo').onclick = async () => { const t = $('#rTxt').value.trim(); if (!t) return; try { await post(`/api/inbox/${ch}/${encodeURIComponent(peer)}`, { text: t }); $('#rTxt').value = ''; } catch (e) { fail(e); } };
  const onChat = l => { if (!alive()) return live.chat.delete(onChat); if (l.channel === ch && l.peer === peer) { $('#conv').insertAdjacentHTML('beforeend', convMsg(l)); window.scrollTo(0, document.body.scrollHeight); } };
  live.chat.add(onChat);
}
const convMsg = l => `<div class="msg ${l.role === 'customer' ? 'them' : 'me'}"><span class="who">${l.role === 'customer' ? 'العميل' : l.role === 'ceo' ? 'إنت' : h(l.agentName || 'خدمة العملاء')}</span>${l.text ? `<div class="b">${linkify(l.text)}</div>` : ''}${attHtml(l.attachments)}<span class="when">${fmtTime(l.ts)}</span></div>`;

/* ── files ── */
VIEWS.files = async (main, _, alive) => {
  title('الملفات');
  let kind = '';
  $('#topx').innerHTML = `<button class="btn sm pri" id="up">${ic('plus')} ارفع</button><input type="file" id="upIn" multiple accept="image/*,video/*,audio/*" hidden>`;
  const draw = async () => {
    const list = await api('/api/files' + (kind ? '?kind=' + kind : ''));
    if (!alive()) return;
    $('#fGrid').innerHTML = list.length ? list.map(f => `<div class="file" data-f="${f.id}">${f.kind === 'video' ? `<video src="${f.url}#t=0.5" muted playsinline preload="metadata"></video>` : f.kind === 'image' ? `<img src="${f.url}" loading="lazy" alt="">` : `<div class="card" style="aspect-ratio:4/5;display:grid;place-items:center">🎵 ${h(f.name)}</div>`}<p class="tiny mute" style="margin-top:3px">${h(agentName(f.origin))} · ${ago(f.created_at)}</p></div>`).join('') : '<div class="empty">مفيش ملفات</div>';
    $$('[data-f]').forEach(el => el.onclick = () => fileSheet(list.find(f => f.id === el.dataset.f), draw));
  };
  main.innerHTML = `<div class="seg" id="fk" style="margin-bottom:12px">${[['', 'الكل'], ['image', 'صور'], ['video', 'فيديوهات'], ['audio', 'صوت']].map(([k, t]) => `<button data-k="${k}" class="${k === kind ? 'on' : ''}">${t}</button>`).join('')}</div><div id="upP" class="pending-files" style="margin-bottom:10px"></div><div class="media" id="fGrid"></div>`;
  $$('#fk button').forEach(b => b.onclick = () => { kind = b.dataset.k; $$('#fk button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#up').onclick = () => $('#upIn').click();
  $('#upIn').onchange = e => {
    const up = uploader($('#upP')); up.add([...e.target.files]); e.target.value = '';
    const w = setInterval(() => { if (!up.busy()) { clearInterval(w); up.clear(); draw(); toast('اترفعت ✓'); } }, 700);
  };
  await draw();
};
function fileSheet(f, redraw) {
  sheet(`<h3>${h(f.name)}</h3>${f.kind === 'video' ? `<video src="${f.url}" controls playsinline style="width:100%;border-radius:14px"></video>` : f.kind === 'image' ? `<img src="${f.url}" style="border-radius:14px">` : `<audio src="${f.url}" controls></audio>`}
    ${f.note ? `<p class="soft" style="margin-top:8px">${h(f.note)}</p>` : ''}
    <div class="field" style="margin-top:12px"><label>ابعته لموظف بمهمة</label><select id="fTo">${S.agents.filter(a => a.enabled).map(a => `<option value="${a.id}" ${a.id === (f.kind === 'video' ? 'video' : 'designer') ? 'selected' : ''}>${h(a.name)}</option>`).join('')}</select><textarea id="fT" rows="2" placeholder="${f.kind === 'video' ? 'اعمل منه ريل 15 ثانية لعيد الحب' : 'اعمل منها بوست'}"></textarea></div>
    <div class="row"><button class="btn pri" id="fGo">ابعت</button><a class="btn" href="${f.url}" download>تنزيل</a><span class="grow"></span><button class="btn bad" id="fDel">امسح</button></div>`, s => {
    $('#fGo', s).onclick = async () => { const input = $('#fT', s).value.trim(); if (!input) return toast('اكتب المطلوب', true); try { const r = await post('/api/tasks', { agent_id: $('#fTo', s).value, input, attachments: [f.id] }); closeSheet(); location.hash = '#/tasks/' + r.id; } catch (e) { fail(e); } };
    $('#fDel', s).onclick = async () => { if (!confirm('تمسح الملف ده؟')) return; await api('/api/files/' + f.id, { method: 'DELETE' }); closeSheet(); redraw(); };
  });
}

/* ── money ── */
VIEWS.money = async (main, _, alive) => {
  title('الفلوس');
  const [u, l, inv] = await Promise.all([api('/api/usage'), api('/api/ledger'), api('/api/inventory')]);
  if (!alive()) return;
  const b = u.budget, pct = b.monthlyUsd ? Math.min(100, u.month / b.monthlyUsd * 100) : 0;
  const max = Math.max(...u.byAgent.map(x => x.cost), 0.0001);
  const sum = k => l.month.find(x => x.kind === k)?.total || 0;
  main.innerHTML = `<div class="sec" style="margin-top:0"><h2>تكلفة الموظفين (Claude)</h2></div>
    <div class="card"><div class="row"><b style="font-size:26px">${usd(u.month)}</b><span class="mute">من ${usd(b.monthlyUsd)} الشهر ده · النهارده ${usd(u.today)}</span></div><div class="meter ${pct > 90 ? 'bad' : pct > 70 ? 'warn' : ''}" style="margin:10px 0"><i style="width:${pct}%"></i></div>
      ${u.byAgent.map(x => `<div class="row small" style="margin-top:6px"><span style="width:120px">${h(agentName(x.agent_id))}</span><div class="meter grow"><i style="width:${x.cost / max * 100}%"></i></div><span class="ltr" style="width:60px">${usd(x.cost)}</span></div>`).join('') || '<p class="mute">لسه مفيش استخدام</p>'}
      <p class="tiny mute" style="margin-top:10px">الحد الأقصى تغيّره من الإعدادات. لو اتوصل له، الموظفين بيقفوا لوحدهم.</p></div>
    <div class="sec"><h2>الحسابات الشهر ده</h2></div>
    <div class="grid g2"><div class="card kpi"><b>${egp(sum('sale'))}</b><span>مبيعات</span></div><div class="card kpi"><b>${egp(sum('expense'))}</b><span>مصاريف</span></div></div>
    <div class="card" style="margin-top:12px"><div class="row wrap"><select id="lK" style="width:auto"><option value="expense">مصروف</option><option value="sale">بيع</option></select><input type="number" id="lA" placeholder="المبلغ" style="width:110px"><input type="text" id="lC" placeholder="البند (فضة، شحن، إعلانات…)" style="flex:1;min-width:140px"><button class="btn pri" id="lGo">سجّل</button></div></div>
    <div class="list" style="margin-top:12px">${l.last.slice(0, 30).map(x => `<div class="item" style="cursor:default"><div class="grow"><div class="t">${x.kind === 'sale' ? '＋' : '－'} ${egp(x.amount)} <span class="chip">${h(x.category || '')}</span></div><div class="s">${h(x.note || '')} ${x.ref ? '· ' + h(x.ref) : ''}</div></div><span class="tiny mute">${fmtDay(x.ts)}</span></div>`).join('') || '<div class="empty">مفيش حاجة متسجلة</div>'}</div>
    <div class="sec"><h2>المخزون والخامات</h2><button class="btn sm more" id="invAdd">${ic('plus')} صنف</button></div>
    <div class="list">${inv.map(i => `<div class="item" data-sku="${h(i.sku)}"><div class="grow"><div class="t">${h(i.name)}</div><div class="s">${h(i.note || '')}</div></div>${i.low ? '<span class="chip bad">قرب يخلص</span>' : ''}<b>${i.qty}</b></div>`).join('') || '<div class="empty">ضيف الخامات (سلاسل، علب، علب NFC…) عشان موظف المخزون يتابعها</div>'}</div>`;
  $('#lGo').onclick = async () => { try { await post('/api/ledger', { kind: $('#lK').value, amount: $('#lA').value, category: $('#lC').value }); toast('اتسجل ✓'); VIEWS.money(main, _, alive); } catch (e) { fail(e); } };
  const invSheet = (i = {}) => sheet(`<h3>${i.sku ? h(i.name) : 'صنف جديد'}</h3><div class="field"><label>الاسم</label><input type="text" id="iN" value="${h(i.name || '')}"></div><div class="grid g2"><div class="field"><label>الكمية</label><input type="number" id="iQ" value="${i.qty ?? 0}"></div><div class="field"><label>نبّهني لما يوصل</label><input type="number" id="iL" value="${i.low_at ?? 2}"></div></div><div class="field"><label>ملاحظة</label><input type="text" id="iNo" value="${h(i.note || '')}"></div><button class="btn pri block" id="iGo">احفظ</button>`, s => {
    $('#iGo', s).onclick = async () => { const name = $('#iN', s).value.trim(); if (!name) return; const sku = i.sku || name.replace(/\s+/g, '-').slice(0, 40); try { await post('/api/inventory/' + encodeURIComponent(sku), { name, qty: $('#iQ', s).value, low_at: $('#iL', s).value, note: $('#iNo', s).value }, 'PUT'); closeSheet(); VIEWS.money(main, _, alive); } catch (e) { fail(e); } };
  });
  $('#invAdd').onclick = () => invSheet();
  $$('[data-sku]').forEach(el => el.onclick = () => invSheet(inv.find(i => i.sku === el.dataset.sku)));
};

/* ── company guide ── */
VIEWS.guide = async (main, _, alive) => {
  title('دليل الشركة');
  const d = await api('/api/guide');
  if (!alive()) return;
  main.innerHTML = `<p class="soft" style="margin-bottom:10px">كل الموظفين بيقروا الدليل ده قبل أي شغل: الأسعار، والسياسات، وأسلوب الكلام. أي حاجة تكتبها هنا بيمشوا عليها.</p>
    <div class="card"><textarea id="g" rows="22" style="font-size:14px">${h(d.text)}</textarea><button class="btn pri" id="gSave" style="margin-top:10px">احفظ الدليل</button></div>
    <div class="sec"><h2>ذاكرة الشركة</h2><span class="chip">${d.notes.length}</span></div><p class="small mute" style="margin-bottom:8px">حاجات الموظفين اتعلموها وحفظوها. امسح أي حاجة غلط.</p>
    <div class="list">${d.notes.map(n => `<div class="item" style="cursor:default"><div class="grow"><div class="t small">${h(n.topic)} <span class="mute">· ${h(agentName(n.created_by))}</span></div><div class="s" style="-webkit-line-clamp:unset">${h(n.text)}</div></div><button class="btn sm bad" data-del="${n.id}">✕</button></div>`).join('') || '<div class="empty">لسه فاضية</div>'}</div>`;
  $('#gSave').onclick = async () => { try { await post('/api/guide', { text: $('#g').value }, 'PUT'); toast('اتحفظ ✓'); } catch (e) { fail(e); } };
  $$('[data-del]').forEach(b => b.onclick = async () => { await api('/api/notes/' + b.dataset.del, { method: 'DELETE' }); b.closest('.item').remove(); });
};

/* ── settings ── */
VIEWS.settings = async (main, _, alive) => {
  title('الإعدادات');
  const d = await api('/api/settings');
  if (!alive()) return;
  const s = d.settings;
  const sec = (k) => { const st = d.secrets[k]; return `<div class="item" style="cursor:default"><div class="grow"><div class="t small">${h(d.secretLabels[k])}</div><div class="s">${st.set ? `✓ متحط ${h(st.hint)}` : 'مش متحط'}</div></div><button class="btn sm" data-sec="${k}">${st.set ? 'غيّر' : 'حط'}</button></div>`; };
  const inp = (path, label, opts = {}) => { const v = path.split('.').reduce((o, k) => o?.[k], s); return `<div class="field"><label>${label}</label><input type="${opts.type || 'text'}" data-path="${path}" value="${h(v ?? '')}" ${opts.ltr ? 'class="ltr"' : ''} placeholder="${h(opts.ph || '')}">${opts.help ? `<span class="help">${opts.help}</span>` : ''}</div>`; };
  const isIOS = /iPhone|iPad/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  main.innerHTML = `
    <div class="sec" style="margin-top:0"><h2>الإشعارات على الموبايل</h2><span class="chip ${d.pushDevices ? 'ok' : ''}">${d.pushDevices} جهاز</span></div>
    <div class="card">${isIOS && !standalone ? `<div class="banner info" style="margin-bottom:10px"><div class="grow"><b>على الآيفون: الأول سطّب التطبيق</b><p>من Safari دوس زرار المشاركة ⬆️ ← Add to Home Screen ← Add. وبعدين افتح "فضة HQ" من الشاشة الرئيسية وارجع هنا.</p></div></div>` : ''}
      <div class="row"><button class="btn pri" id="pushOn">شغّل الإشعارات على الجهاز ده</button><button class="btn" id="pushTest">جرّب</button></div></div>

    <div class="sec"><h2>المفاتيح</h2></div><p class="small mute" style="margin-bottom:8px">بتتحفظ متشفّرة على اللابتوب بس، ومحدش يقدر يشوفها تاني ولا حتى من هنا.</p>
    <div class="list">${Object.keys(d.secretLabels).map(sec).join('')}</div>

    <div class="sec"><h2>الميزانية</h2></div>
    <div class="card"><div class="grid g2">${inp('budget.monthlyUsd', 'أقصى مبلغ في الشهر ($)', { type: 'number' })}${inp('budget.dailyUsd', 'أقصى مبلغ في اليوم ($)', { type: 'number' })}</div>
      <div class="field"><label>الموديل الافتراضي للموظفين</label><select data-path="models.default">${Object.entries(d.models).map(([k, v]) => `<option value="${k}" ${s.models.default === k ? 'selected' : ''}>${h(v)}</option>`).join('')}</select><span class="help">Opus هو الأذكى. Sonnet نص التمن تقريبًا. Haiku أرخص بكتير بس أبسط. تقدر تغيّر لكل موظف لوحده من صفحته.</span></div></div>

    <div class="sec"><h2>محتاج موافقتي على إيه</h2></div>
    <div class="list">${Object.entries(d.actionLabels).map(([k, v]) => `<div class="item" style="cursor:default"><div class="grow t small">${h(v)}</div><div class="seg"><button data-pol="${k}" data-v="ask" class="${s.policy[k] !== 'auto' ? 'on' : ''}">يستناني</button><button data-pol="${k}" data-v="auto" class="${s.policy[k] === 'auto' ? 'on' : ''}">لوحده</button></div></div>`).join('')}
      <div class="item" style="cursor:default"><div class="grow"><div class="t small">المراجع يراجع قبل ما يوصلني</div><div class="s">المنتجات، والبوستات، والأسعار، والرسايل الجماعية</div></div><label class="switch"><input type="checkbox" data-path="reviewerGate" ${s.reviewerGate ? 'checked' : ''}><span></span></label></div></div>

    <div class="sec"><h2>المواعيد الثابتة (بتوقيت القاهرة)</h2></div>
    <div class="card"><div class="grid g2">${Object.entries(d.jobs).map(([k, j]) => inp('schedule.' + k, `${h(j.title)} <span class="mute">· ${h(j.agentName)}</span>`, { ltr: true, help: k === 'weeklyFinance' ? 'يوم وساعة: sun 10:00' : k === 'monthlyPlan' ? 'يوم في الشهر وساعة: 25 12:00' : '' })).join('')}</div>
      <div class="grid g2">${inp('quietHours.from', 'ساعات الهدوء من', { ltr: true })}${inp('quietHours.to', 'لحد', { ltr: true, help: 'الإشعارات العادية بتستنى للصبح، والمهمة بس بتوصل' })}</div></div>

    <div class="sec"><h2>الربط</h2></div>
    <div class="card">
      ${inp('publicUrl', 'اللينك العام بتاع اللابتوب (Tailscale Funnel)', { ltr: true, ph: 'https://fada-laptop.tail1234.ts.net', help: 'ده اللي بتفتح منه التطبيق على الآيفون، وواتساب وإنستجرام بيوصلوا منه.' })}
      <details class="adv"><summary>موقع فضة على GitHub</summary><div class="grid g2">${inp('site.owner', 'Owner', { ltr: true })}${inp('site.repo', 'Repo', { ltr: true })}${inp('site.branch', 'Branch', { ltr: true })}${inp('site.folder', 'الفولدر', { ltr: true })}</div>${inp('site.url', 'لينك الموقع', { ltr: true })}</details>
      <details class="adv"><summary>شيت الطلبات</summary>${inp('orders.url', 'لينك الـ Web app', { ltr: true, ph: 'https://script.google.com/macros/s/…/exec' })}${inp('orders.pollMinutes', 'يشوف الطلبات الجديدة كل (دقيقة)', { type: 'number' })}<p class="small mute">كلمة السر (ADMIN_KEY) بتتحط تحت في المفاتيح.</p></details>
      <details class="adv"><summary>واتساب (Meta Cloud API)</summary>${inp('whatsapp.phoneNumberId', 'Phone number ID', { ltr: true })}${inp('whatsapp.businessId', 'WhatsApp Business Account ID', { ltr: true })}${inp('whatsapp.verifyToken', 'Verify token (اختار أي كلمة)', { ltr: true })}<p class="small">لينك الـ Webhook اللي هتحطه في Meta:<br><b class="ltr">${h(d.webhookUrl || 'حط اللينك العام الأول')}</b></p></details>
      <details class="adv"><summary>إنستجرام وفيسبوك</summary>${inp('meta.pageId', 'Facebook Page ID', { ltr: true })}${inp('meta.igUserId', 'Instagram Business Account ID', { ltr: true })}${inp('meta.graphVersion', 'Graph API version', { ltr: true, ph: 'v23.0' })}</details>
      <details class="adv"><summary>الشركة</summary>${inp('company.name', 'اسم الشركة')}${inp('company.nameEn', 'الاسم بالإنجليزي', { ltr: true })}</details>
      <button class="btn pri" id="saveS" style="margin-top:8px">احفظ الإعدادات</button></div>

    <div class="sec"><h2>الحساب</h2></div>
    <div class="card"><div class="grid g2"><div class="field"><label>الباسورد القديم</label><input type="password" id="pwO" autocomplete="current-password"></div><div class="field"><label>الباسورد الجديد (10 حروف أو أكتر)</label><input type="password" id="pwN" autocomplete="new-password"></div></div><button class="btn" id="pwGo">غيّر الباسورد</button>
      <button class="btn bad" id="out" style="margin-inline-start:8px">تسجيل خروج</button></div>`;

  $$('[data-sec]').forEach(b => b.onclick = () => sheet(`<h3>${h(d.secretLabels[b.dataset.sec])}</h3>${b.dataset.sec === 'anthropicKey' ? '<p class="small soft" style="margin-bottom:8px">من console.anthropic.com ← API Keys ← Create Key. بيبدأ بـ sk-ant-</p>' : b.dataset.sec === 'githubToken' ? '<p class="small soft" style="margin-bottom:8px">نفس مفتاح لوحة تحكم الموقع (Fine-grained، على ريبو الموقع، Contents: Read and write)</p>' : ''}<input type="password" id="sv" class="ltr" autocomplete="off" placeholder="الصقه هنا"><div class="row" style="margin-top:10px"><button class="btn pri" id="svGo">احفظ</button><span class="grow"></span>${d.secrets[b.dataset.sec].set ? '<button class="btn bad" id="svDel">امسحه</button>' : ''}</div>`, sh => {
    $('#sv', sh).focus();
    $('#svGo', sh).onclick = async () => { try { await post('/api/secrets', { key: b.dataset.sec, value: $('#sv', sh).value.trim() }, 'PUT'); closeSheet(); toast('اتحفظ ✓'); VIEWS.settings(main, _, alive); } catch (e) { fail(e); } };
    $('#svDel', sh) && ($('#svDel', sh).onclick = async () => { await post('/api/secrets', { key: b.dataset.sec, value: '' }, 'PUT'); closeSheet(); VIEWS.settings(main, _, alive); });
  }));
  $$('[data-pol]').forEach(b => b.onclick = async () => {
    try { await post('/api/settings', { policy: { [b.dataset.pol]: b.dataset.v } }, 'PUT'); $$(`[data-pol="${b.dataset.pol}"]`).forEach(x => x.classList.toggle('on', x === b)); toast('اتحفظ'); } catch (e) { fail(e); }
  });
  $('[data-path="reviewerGate"]').onchange = async e => { try { await post('/api/settings', { reviewerGate: e.target.checked }, 'PUT'); toast('اتحفظ'); } catch (er) { fail(er); } };
  $('#saveS').onclick = async () => {
    const patch = {};
    $$('[data-path]').forEach(el => {
      if (el.dataset.path === 'reviewerGate') return;
      const keys = el.dataset.path.split('.'); let o = patch;
      keys.slice(0, -1).forEach(k => o = o[k] ||= {});
      o[keys.at(-1)] = el.type === 'number' ? Number(el.value) : el.value.trim();
    });
    try { await post('/api/settings', patch, 'PUT'); toast('اتحفظت ✓'); } catch (e) { fail(e); }
  };
  $('#pushOn').onclick = () => enablePush(d.vapidPublicKey).then(() => VIEWS.settings(main, _, alive)).catch(fail);
  $('#pushTest').onclick = async () => { try { const r = await post('/api/push/test'); toast(r.sent ? `اتبعت لـ ${r.sent} جهاز` : 'مفيش أجهزة متسجلة', !r.sent); } catch (e) { fail(e); } };
  $('#pwGo').onclick = async () => { try { await post('/api/password', { old: $('#pwO').value, pass: $('#pwN').value }); toast('اتغير، ادخل تاني'); setTimeout(() => location.reload(), 1200); } catch (e) { fail(e); } };
  $('#out').onclick = async () => { await post('/api/logout'); location.reload(); };
};

async function enablePush(key) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error(/iPhone|iPad/.test(navigator.userAgent) ? 'افتح التطبيق من الشاشة الرئيسية (مش من Safari) وجرّب تاني' : 'المتصفح ده مش بيدعم الإشعارات');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('لازم توافق على الإشعارات من الإعدادات');
  const reg = await navigator.serviceWorker.ready;
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - key.length % 4) % 4)), c => c.charCodeAt(0));
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
  await post('/api/push/subscribe', { subscription: sub.toJSON() });
  toast('الإشعارات اشتغلت ✓');
}

/* ═════════ auth screens ═════════ */
function authScreen(setup) {
  const code = new URLSearchParams(location.search).get('setup') || '';
  app.innerHTML = `<div class="auth"><div class="box"><img src="/icons/logo.png" alt=""><h1>فضة HQ</h1><p class="mute">${setup ? 'أول مرة؟ اعمل حسابك كـ CEO' : 'أهلًا بيك'}</p>
    <form id="f">${setup ? `<div class="field"><label>كود الإعداد</label><input type="text" id="code" inputmode="numeric" value="${h(code)}" class="ltr"><span class="help">هتلاقيه في الشاشة السودا اللي فتحت لما شغّلت فضة HQ على اللابتوب</span></div>` : ''}
      <div class="field"><label>اسم المستخدم</label><input type="text" id="u" autocomplete="username" autocapitalize="none" class="ltr"></div>
      <div class="field"><label>الباسورد${setup ? ' (10 حروف أو أكتر)' : ''}</label><input type="password" id="p" autocomplete="${setup ? 'new-password' : 'current-password'}" class="ltr"></div>
      <p class="err" id="e"></p><button class="btn pri big block">${setup ? 'ابدأ' : 'دخول'}</button></form></div></div>`;
  $('#f').onsubmit = async e => {
    e.preventDefault(); $('#e').textContent = '';
    try {
      if (setup) await post('/api/setup', { code: $('#code').value, user: $('#u').value, pass: $('#p').value });
      else await post('/api/login', { user: $('#u').value, pass: $('#p').value });
      history.replaceState(null, '', '/' + location.hash);
      boot();
    } catch (er) { $('#e').textContent = er.message; }
  };
}

/* ═════════ boot ═════════ */
async function boot() {
  let s;
  try { s = await api('/api/session'); } catch { app.innerHTML = '<div class="auth"><div class="box"><img src="/icons/logo.png"><p>مش قادر أوصل للابتوب. اتأكد إنه شغال وإن النت شغال.</p><button class="btn" id="rl">جرّب تاني</button></div></div>'; $('#rl').onclick = () => location.reload(); return; }
  if (!s.authed) return authScreen(s.setup);
  shell();
  try { S.agents = await api('/api/agents'); } catch {}
  connectLive();
  refreshOverview();
  render();
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => { if (e.data?.type === 'navigate') location.href = e.data.url; });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#main')) { refreshOverview(); if (['dashboard', 'approvals'].includes(current?.name)) render(); } });
// a file shown as an image that turns out to be a video
document.addEventListener('error', ev => {
  const img = ev.target;
  if (img.tagName === 'IMG' && img.hasAttribute('data-vfb')) img.replaceWith(Object.assign(document.createElement('video'), { src: img.src, controls: true, playsInline: true, preload: 'metadata' }));
}, true);
boot();
