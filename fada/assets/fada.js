/* FADA — shared site script: header, footer, cart, checkout, gifts, orders, language, light/dark.
   Each page calls FADA.page({ t:{en:{},ar:{}}, init(){}, render(){} }). Content comes from data.json. */
(function () {
'use strict';

/* ───────── common text ───────── */
const T = {
en:{
  nav_home:'Home', nav_shop:'Shop', nav_look:'Build the Look', nav_nfc:'NFC Tech', nav_story:'Our Story', nav_track:'Track order', nav_help:'Help', lang:'العربية',
  cart:'Your bag', subtotal:'Subtotal', ship_calc:'Shipping is calculated at checkout by governorate.', checkout:'Checkout',
  empty_t:'Your bag is empty', empty_p:'Find a piece made to tell your story.', shop_now:'Shop now', remove:'Remove', edit:'Edit',
  free_left:'You’re {n} EGP away from free shipping', free_ok:'You’ve unlocked free shipping ✦', added:'Added to your bag',
  co_t:'Checkout', co_s:'We’ll confirm your order and your engraving details with you before we start crafting.',
  f_name:'Full name', f_phone:'Mobile number', f_gov:'Governorate', f_choose:'Choose…', f_addr:'Address (street, building, floor, apartment)',
  f_note:'Notes (optional)', f_pay:'Payment', pay1:'Cash on delivery', pay2:'InstaPay / e-wallet',
  shipping:'Shipping', free:'Free', total:'Total', place:'Place order', sending:'Sending…',
  err_req:'Please fill in your name, mobile number, governorate and address.', err_phone:'Please enter a valid Egyptian mobile number.',
  err_gift:'Please fill in the recipient’s name, mobile, governorate and address.', err_date:'Please choose a delivery date.',
  gift_t:'This is a gift 🎁', gift_occ:'Occasion', occ:['Anniversary','Birthday','Engagement','Wedding','Valentine’s','Graduation','Just because'],
  gift_msg:'Message for the gift card (optional)', gift_msg_ph:'Write it the way you’d say it…',
  gift_other:'Send it to someone else', gift_rname:'Recipient’s name', gift_rphone:'Recipient’s mobile', gift_raddr:'Recipient’s address',
  gift_date:'Deliver on', gift_date_s:'Made to order: the earliest date is {d}.', gift_hide:'Hide prices from the recipient', gift_wrap:'Royal gift packaging and card are free.',
  done_t:'Order received!', done_id:'Your order number', done_p:'We’ll message you to confirm the details before crafting. Keep your order number to track it.',
  done_p_mail:'Your order is ready in an email to Fada. Just press send in your mail app. If it didn’t open, copy the order and send it to us on Instagram or by email.',
  done_p_wa:'Your order is ready in WhatsApp. Just press send.',
  track_btn:'Track my order', wa_btn:'Send on WhatsApp', copy_btn:'Copy order', copied:'Order copied', ig_btn:'Send on Instagram', mail_btn:'Open email again', close:'Close',
  f_p:'Handcrafted 925 sterling silver from Egypt. Fada — turning feelings into something that lasts.', pay_cod:'CASH ON DELIVERY', pay_wallet:'E-WALLET',
  f_shop:'Shop', f_help:'Help', f_follow:'Follow us', f_contact:'Contact us', f_ship:'Shipping & delivery', f_returns:'Exchange & returns', all:'All',
  copy:'© 2026 FADA Sterling Silver Jewelry. Handcrafted in Egypt.',
  b_nfc:'📡 Smart NFC', b_bestseller:'Best seller', b_new:'New', b_sale:'Sale', b_made:'Made to order', soldout:'Sold out',
  choose:'Choose options', quick:'+ Quick add', from:'From',
  engr:'Engraving', theme:'Light or dark mode',
},
ar:{
  nav_home:'الرئيسية', nav_shop:'المتجر', nav_look:'كوّن قطعتك', nav_nfc:'تقنية NFC', nav_story:'حكايتنا', nav_track:'تتبع طلبك', nav_help:'مساعدة', lang:'English',
  cart:'سلتك', subtotal:'المجموع', ship_calc:'الشحن بيتحسب في الخطوة الجاية حسب المحافظة.', checkout:'إتمام الطلب',
  empty_t:'السلة فاضية', empty_p:'لاقي القطعة اللي تحكي حكايتك.', shop_now:'تسوق دلوقتي', remove:'إزالة', edit:'تعديل',
  free_left:'فاضلك {n} جنيه وتاخد الشحن مجاني', free_ok:'الشحن بقى مجاني ✦', added:'اتضافت للسلة',
  co_t:'إتمام الطلب', co_s:'هنأكد معاك الطلب وتفاصيل النقش قبل ما نبدأ نصنع القطعة.',
  f_name:'الاسم بالكامل', f_phone:'رقم الموبايل', f_gov:'المحافظة', f_choose:'اختار…', f_addr:'العنوان (الشارع، العمارة، الدور، الشقة)',
  f_note:'ملاحظات (اختياري)', f_pay:'طريقة الدفع', pay1:'الدفع عند الاستلام', pay2:'إنستاباي / محفظة',
  shipping:'الشحن', free:'مجاني', total:'الإجمالي', place:'أكّد الطلب', sending:'بنبعت…',
  err_req:'من فضلك اكتب الاسم، ورقم الموبايل، والمحافظة، والعنوان.', err_phone:'من فضلك اكتب رقم موبايل مصري صحيح.',
  err_gift:'من فضلك اكتب اسم ورقم وعنوان ومحافظة الشخص اللي هيستلم الهدية.', err_date:'من فضلك اختار ميعاد التوصيل.',
  gift_t:'دي هدية 🎁', gift_occ:'المناسبة', occ:['عيد جواز','عيد ميلاد','خطوبة','فرح','عيد الحب','تخرج','من غير مناسبة'],
  gift_msg:'رسالة كارت الهدية (اختياري)', gift_msg_ph:'اكتبها زي ما هتقولها…',
  gift_other:'ابعتها لشخص تاني', gift_rname:'اسم اللي هيستلم', gift_rphone:'موبايل اللي هيستلم', gift_raddr:'عنوان اللي هيستلم',
  gift_date:'تتسلم يوم', gift_date_s:'القطعة بتتصنع مخصوص: أقرب ميعاد {d}.', gift_hide:'خبّي الأسعار عن اللي هيستلم', gift_wrap:'التغليف الملكي وكارت الهدية مجانًا.',
  done_t:'طلبك وصلنا!', done_id:'رقم طلبك', done_p:'هنكلمك نأكد التفاصيل قبل ما نبدأ نصنع. احتفظ برقم الطلب عشان تتابعه.',
  done_p_mail:'طلبك جاهز في إيميل لفضة، دوس إرسال من برنامج الإيميل. لو ما فتحش، انسخ الطلب وابعتهولنا على إنستجرام أو الإيميل.',
  done_p_wa:'طلبك جاهز على واتساب، دوس إرسال بس.',
  track_btn:'تابع طلبك', wa_btn:'ابعت على واتساب', copy_btn:'انسخ الطلب', copied:'اتنسخ الطلب', ig_btn:'ابعت على إنستجرام', mail_btn:'افتح الإيميل تاني', close:'إغلاق',
  f_p:'فضة إسترليني 925 مصنوعة يدوياً في مصر. فضة — بنحوّل المشاعر لحاجة تعيش.', pay_cod:'الدفع عند الاستلام', pay_wallet:'محفظة إلكترونية',
  f_shop:'المتجر', f_help:'مساعدة', f_follow:'تابعنا', f_contact:'تواصل معانا', f_ship:'الشحن والتوصيل', f_returns:'الاستبدال والاسترجاع', all:'الكل',
  copy:'© 2026 فضة للمجوهرات الفضية. صناعة يدوية في مصر.',
  b_nfc:'📡 تقنية NFC', b_bestseller:'الأكثر طلبًا', b_new:'جديد', b_sale:'خصم', b_made:'تصنيع حسب الطلب', soldout:'خلصت',
  choose:'اختار المواصفات', quick:'+ أضف بسرعة', from:'من',
  engr:'النقش', theme:'الوضع الفاتح أو الغامق',
}};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let LANG = localStorage.getItem('fada_lang') || 'en';
let PAGE = { t: { en: {}, ar: {} } };
const t = k => (PAGE.t[LANG]?.[k] ?? T[LANG][k] ?? PAGE.t.en?.[k] ?? T.en[k] ?? k);
const nm = o => (o ? (o[LANG] || o.en || o.ar || '') : '');
const num = n => LANG === 'ar' ? Number(n).toLocaleString('ar-EG') : Number(n).toLocaleString('en-US');
const fmt = n => LANG === 'ar' ? num(n) + ' ج.م' : num(n) + ' EGP';
const isLight = () => document.documentElement.dataset.theme === 'light';
const pic = o => (isLight() && o.light) ? o.light : (o.img || o.src);
function toast(msg){ let el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2400); }
const STORE = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } };

/* ───────── data helpers ───────── */
let D = null;
const S = () => D.settings || {};
const product = id => D.products.find(p => p.id === id);
const visible = () => D.products.filter(p => p.status !== 'hidden');
const category = id => D.categories.find(c => c.id === id);
const optValue = (p, gid, vid) => p.options?.find(o => o.id === gid)?.values.find(v => v.id === vid);
function unitPrice(p, opts) {
  let n = Number(p.price) || 0;
  (p.options || []).forEach(g => { const v = g.values.find(v => v.id === opts?.[g.id]); if (v && v.price) n += Number(v.price); });
  return n;
}
const regionOf = gov => D.regions.find(r => r.gov.some(g => g[0] === gov));
const govName = gov => { const r = regionOf(gov); const g = r && r.gov.find(g => g[0] === gov); return g ? (LANG === 'ar' ? g[1] : g[0]) : gov; };
const productUrl = (p, opts) => 'product.html?id=' + encodeURIComponent(p.id) + (opts ? Object.entries(opts).map(([k, v]) => `&${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('') : '');
/* the main picture of a product: the photo for the chosen stage option, else its first image */
function mainImage(p, opts, preferCut) {
  const g = p.options?.find(o => o.id === p.stageOption);
  const v = g && (g.values.find(v => v.id === opts?.[g.id]) || g.values[0]);
  if (v && preferCut && (v.light || v.img)) return { src: pic(v), cut: true, chain: !!v.chain };
  if (v && v.photo) return { src: v.photo, cut: false };
  const im = p.images?.[0];
  return im ? { src: pic(im), cut: !!im.cut } : { src: 'img/logo.png', cut: true };
}
const needsChoice = p => (p.options || []).length > 0 || !!p.engrave;
function badgesHTML(p) {
  const b = [];
  if (p.compare && p.compare > p.price) b.push(`<span class="badge sale">-${Math.round((1 - p.price / p.compare) * 100)}%</span>`);
  (p.badges || []).forEach(k => b.push(`<span class="badge ${k === 'nfc' ? 'dark' : ''}">${esc(t('b_' + k))}</span>`));
  return b.join('');
}
function cardHTML(p) {
  const sv = p.options?.find(o => o.id === p.stageOption)?.values?.[0]; const cutFirst = !!(sv && (sv.light || sv.img));
  const a = mainImage(p, null, !!cutFirst);
  const second = p.images?.find(im => (im.src || im.img) !== a.src) || p.images?.[1];
  const out = p.status === 'soldout';
  return `<article class="card ${out ? 'out' : ''}" data-out="${esc(t('soldout'))}">
    <a class="ph" href="${productUrl(p)}" data-out="${esc(t('soldout'))}">
      <div class="badges">${badgesHTML(p)}</div>
      <img class="${a.cut ? 'cut' : ''}" src="${esc(a.src)}" alt="${esc(nm(p.name))}" loading="lazy">
      ${second ? `<img class="alt" src="${esc(pic(second))}" alt="" loading="lazy">` : ''}
    </a>
    ${!out ? `<button class="qa" data-qa="${esc(p.id)}">${esc(needsChoice(p) ? t('choose') : t('quick'))}</button>` : ''}
    <a class="meta" href="${productUrl(p)}"><span><b>${esc(nm(p.name))}</b><small>${esc(nm(category(p.category)))}</small></span>
      <span class="pr">${fmt(p.price)}${p.compare > p.price ? `<s>${fmt(p.compare)}</s>` : ''}</span></a>
  </article>`;
}
function bindCards(root) {
  $$('[data-qa]', root).forEach(b => b.onclick = e => {
    e.preventDefault(); const p = product(b.dataset.qa);
    if (needsChoice(p)) location.href = productUrl(p); else addToCart(p.id, {}, null, 1);
  });
}

/* ───────── chrome (header, footer, drawer…) ───────── */
const ICON = {
  sun: '<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>',
  bag: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  menu: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 7h18M3 12h18M3 17h18"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.2-.2-.2-.5-.4Z"/></svg>',
};
const LOGO = '<img class="logo-d" src="img/logo-light.png" alt=""><img class="logo-l" src="img/logo.png" alt=""><b>FADA</b><small>فضة</small>';
function chrome() {
  const here = location.pathname.split('/').pop() || 'index.html';
  const home = here === 'index.html' || here === '';
  const H = home ? '' : 'index.html';
  const links = [['index.html', 'nav_home'], ['shop.html', 'nav_shop'], [H + '#look', 'nav_look'], [H + '#nfc', 'nav_nfc'], [H + '#story', 'nav_story'], ['track.html', 'nav_track']];
  const linkHTML = links.map(([h, k]) => `<a href="${h}" data-i="${k}"></a>`).join('');
  document.body.insertAdjacentHTML('afterbegin', `
<div class="marquee" aria-hidden="true"><div class="track" id="mq"></div></div>
<header class="nav"><div class="wrap">
  <button class="icon-btn burger" id="burger" aria-label="Menu">${ICON.menu}</button>
  <a href="index.html" class="brand" aria-label="FADA">${LOGO}</a>
  <nav class="menu">${linkHTML}</nav>
  <div class="nav-end">
    <button class="icon-btn theme-btn" id="themeBtn" data-i-aria="theme">${ICON.sun}${ICON.moon}</button>
    <button class="icon-btn" id="langBtn" aria-label="Language"></button>
    <button class="icon-btn" id="cartBtn" aria-label="Cart">${ICON.bag}<span class="cart-count" id="cartCount">0</span></button>
  </div>
</div></header>
<div class="mnav" id="mnav"><div class="sheet">${linkHTML}</div></div>`);
  document.body.insertAdjacentHTML('beforeend', `
<footer class="foot"><div class="wrap">
  <div class="big-brand">FADA</div>
  <div class="foot-grid">
    <div><a href="index.html" class="brand" style="margin-bottom:16px">${LOGO}</a><p data-i="f_p"></p>
      <div class="pay"><span data-i="pay_cod"></span><span>INSTAPAY</span><span data-i="pay_wallet"></span></div></div>
    <div><h6 data-i="f_shop"></h6><ul id="footCats"></ul></div>
    <div><h6 data-i="f_help"></h6><ul><li><a href="track.html" data-i="nav_track"></a></li><li><a href="${H}#help" data-i="f_ship"></a></li><li><a href="${H}#help" data-i="f_returns"></a></li><li><a href="${H}#story" data-i="nav_story"></a></li><li><a id="footMail" data-i="f_contact"></a></li></ul></div>
    <div><h6 data-i="f_follow"></h6><ul><li><a id="fIg" target="_blank" rel="noopener">Instagram</a></li><li><a id="fTt" target="_blank" rel="noopener">TikTok</a></li><li><a id="fFb" target="_blank" rel="noopener">Facebook</a></li></ul></div>
  </div>
  <div class="copy"><span data-i="copy"></span><span>925 SILVER · CRAFTED FOR YOU</span></div>
</div></footer>
<div class="scrim" id="scrim"></div>
<aside class="drawer" id="drawer" aria-label="Cart">
  <div class="d-head"><h3 data-i="cart"></h3><button class="icon-btn" id="closeCart" aria-label="Close">✕</button></div>
  <div class="free" id="freeBox"><span id="freeTxt"></span><div class="bar"><i id="freeBar"></i></div></div>
  <div class="d-body" id="cartBody"></div>
  <div class="d-foot" id="cartFoot"><div class="row"><span data-i="subtotal"></span><b id="subTotal"></b></div><small data-i="ship_calc"></small><button class="btn block" id="checkoutBtn" data-i="checkout"></button></div>
</aside>
<div class="modal" id="modal" role="dialog" aria-modal="true"><div class="m-card" id="mCard"></div></div>
<a class="wa-float" id="waFloat" target="_blank" rel="noopener" aria-label="WhatsApp" hidden>${ICON.wa}</a>
<div class="toast" id="toast"></div>`);

  $('#burger').onclick = () => $('#mnav').classList.add('open');
  $('#mnav').onclick = () => $('#mnav').classList.remove('open');
  $('#langBtn').onclick = () => { LANG = LANG === 'ar' ? 'en' : 'ar'; localStorage.setItem('fada_lang', LANG); renderAll(); };
  $('#themeBtn').onclick = e => setTheme(isLight() ? 'dark' : 'light', e);
  $('#cartBtn').onclick = openCart; $('#closeCart').onclick = closeCart;
  $('#scrim').onclick = () => { closeCart(); closeModal(); $('#scrim').classList.remove('open'); };
  $('#checkoutBtn').onclick = () => { $('#drawer').classList.remove('open'); openCheckout(); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeCart(); $('#scrim').classList.remove('open'); $('#mnav').classList.remove('open'); } });
}

function renderChrome() {
  document.documentElement.lang = LANG; document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
  $$('[data-i]').forEach(el => { el.innerHTML = t(el.dataset.i); });
  $$('[data-i-ph]').forEach(el => { el.placeholder = t(el.dataset.iPh); });
  $$('[data-i-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.iAria)); });
  $('#langBtn').textContent = t('lang');
  const items = (D.announcements || []).map(nm);
  $('#mq').innerHTML = [...items, ...items, ...items, ...items].map(s => `<span>${esc(s)}</span>`).join('');
  $('#footCats').innerHTML = `<li><a href="shop.html">${esc(t('all'))}</a></li>` + D.categories.map(c => `<li><a href="shop.html?c=${encodeURIComponent(c.id)}">${esc(nm(c))}</a></li>`).join('');
  $('#footMail').href = 'mailto:' + S().email;
  $('#fIg').href = S().instagram || '#'; $('#fTt').href = S().tiktok || '#'; $('#fFb').href = S().facebook || '#';
  const wa = $('#waFloat');
  if (S().whatsapp) { wa.hidden = false; wa.href = 'https://wa.me/' + S().whatsapp; } else wa.hidden = true;
}

/* ───────── light / dark ───────── */
function setTheme(th, ev) {
  const d = document.documentElement;
  const apply = () => { d.dataset.theme = th; localStorage.setItem('fada_theme', th); const m = $('meta[name=theme-color]'); if (m) m.content = th === 'light' ? '#f6f5f2' : '#0a0a0b'; PAGE.render?.(); renderCart(); };
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { apply(); return; }
  const x = ev ? ev.clientX : innerWidth / 2, y = ev ? ev.clientY : 0;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(apply).ready.then(() => {
    d.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 750, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' });
  });
}

/* ───────── cart ───────── */
let CART = STORE.get('fada_cart2', []);
const saveCart = () => STORE.set('fada_cart2', CART);
function cleanCart() { CART = CART.filter(l => { const p = product(l.pid); return p && p.status !== 'hidden'; }); saveCart(); }
const lineKey = (pid, opts, engr) => pid + '|' + JSON.stringify(opts || {}) + '|' + JSON.stringify(engr || null);
const subtotal = () => CART.reduce((a, l) => a + l.qty * unitPrice(product(l.pid), l.opts), 0);
function addToCart(pid, opts, engr, qty) {
  const key = lineKey(pid, opts, engr);
  const ex = CART.find(l => l.key === key);
  if (ex) ex.qty = Math.min(9, ex.qty + qty); else CART.push({ key, pid, opts: opts || {}, engr: engr || null, qty });
  saveCart(); renderCart(); toast('✓ ' + t('added'));
  const cc = $('#cartCount'); cc.classList.add('bump'); setTimeout(() => cc.classList.remove('bump'), 300);
  setTimeout(openCart, 350);
}
function optsText(p, opts) {
  return (p.options || []).map(g => { const v = g.values.find(v => v.id === opts?.[g.id]); return v ? `${nm(g)}: ${nm(v)}` : ''; }).filter(Boolean).join(' · ');
}
function engrText(e, lang) {
  if (!e) return '';
  const L = lang || LANG;
  if (e.type === 'map') return (L === 'ar' ? '📍 ' : '📍 ') + (e.label ? e.label + ' — ' : '') + (e.lat != null ? `${(+e.lat).toFixed(5)}, ${(+e.lng).toFixed(5)}` : '') + (e.link ? ' — ' + e.link : '');
  if (e.type === 'text') return '✎ ' + [e.text, e.text2].filter(Boolean).join(' / ') + (e.font ? ` (${e.font})` : '');
  return '';
}
function renderCart() {
  if (!D) return;
  const count = CART.reduce((a, l) => a + l.qty, 0);
  $('#cartCount').textContent = count;
  const sub = subtotal(), over = S().freeShippingOver || 0, left = over - sub;
  $('#freeTxt').textContent = left > 0 ? t('free_left').replace('{n}', num(left)) : t('free_ok');
  $('#freeBar').style.width = (over ? Math.min(100, sub / over * 100) : 100) + '%';
  $('#subTotal').textContent = fmt(sub);
  $('#cartFoot').style.display = CART.length ? '' : 'none';
  $('#freeBox').style.display = CART.length && over ? '' : 'none';
  if (!CART.length) { $('#cartBody').innerHTML = `<div class="empty"><b>${esc(t('empty_t'))}</b><p>${esc(t('empty_p'))}</p><br><a class="btn ghost" href="shop.html">${esc(t('shop_now'))}</a></div>`; return; }
  $('#cartBody').innerHTML = CART.map((l, k) => {
    const p = product(l.pid), im = mainImage(p, l.opts, isLight());
    return `<div class="line-item"><a class="ph" href="${productUrl(p, l.opts)}"><img src="${esc(im.src)}" alt="" style="${im.cut ? 'object-fit:contain;padding:4px' : ''}"></a>
      <div><b>${esc(nm(p.name))}</b><small>${esc(optsText(p, l.opts))}</small>${l.engr ? `<small>${esc(engrText(l.engr))}</small>` : ''}
        <div class="qty"><button data-k="${k}" data-d="-1">−</button><output>${l.qty}</output><button data-k="${k}" data-d="1">+</button></div>
        <button class="rm" data-rm="${k}">${esc(t('remove'))}</button></div>
      <div class="p">${fmt(l.qty * unitPrice(p, l.opts))}</div></div>`;
  }).join('');
  $$('#cartBody [data-d]').forEach(b => b.onclick = () => { const l = CART[+b.dataset.k]; l.qty = Math.max(1, Math.min(9, l.qty + (+b.dataset.d))); saveCart(); renderCart(); });
  $$('#cartBody [data-rm]').forEach(b => b.onclick = () => { CART.splice(+b.dataset.rm, 1); saveCart(); renderCart(); });
}
function openCart() { $('#drawer').classList.add('open'); $('#scrim').classList.add('open'); }
function closeCart() { $('#drawer').classList.remove('open'); if (!$('#modal').classList.contains('open')) $('#scrim').classList.remove('open'); }
function closeModal() { $('#modal').classList.remove('open'); if (!$('#drawer').classList.contains('open')) $('#scrim').classList.remove('open'); }

/* ───────── checkout (with gifts) ───────── */
const F = STORE.get('fada_form', {});
const GIFT = { on: false, occ: '', msg: '', other: false, rname: '', rphone: '', rgov: '', raddr: '', date: '', hide: false };
function earliestDate() { const d = new Date(); d.setDate(d.getDate() + (Number(S().leadDays) || 3)); return d.toISOString().slice(0, 10); }
function govOptions(sel) {
  return D.regions.map(r => `<optgroup label="${esc(nm(r))}">${r.gov.map(g => `<option value="${esc(g[0])}" ${sel === g[0] ? 'selected' : ''}>${esc(LANG === 'ar' ? g[1] : g[0])}</option>`).join('')}</optgroup>`).join('');
}
const shipGov = () => (GIFT.on && GIFT.other) ? GIFT.rgov : F.gov;
function shippingFor(gov) { const r = regionOf(gov); if (!r) return null; return subtotal() >= (S().freeShippingOver || Infinity) ? 0 : r.fee; }
function readForm() {
  const v = id => ($(id)?.value || '').trim();
  Object.assign(F, { name: v('#fName'), phone: v('#fPhone').replace(/[\s-]/g, ''), gov: v('#fGov'), addr: v('#fAddr'), note: v('#fNote'), pay: $('input[name=pay]:checked')?.value || 'cod' });
  Object.assign(GIFT, { on: $('#gOn').checked, occ: $('input[name=occ]:checked')?.value || '', msg: v('#gMsg'), other: $('#gOther').checked, rname: v('#gName'), rphone: v('#gPhone').replace(/[\s-]/g, ''), rgov: v('#gGov'), raddr: v('#gAddr'), date: v('#gDate'), hide: $('#gHide').checked });
}
function openCheckout() {
  const occ = t('occ');
  $('#mCard').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:start;gap:10px"><div><h3>${esc(t('co_t'))}</h3><p style="color:var(--mute);font-size:13.5px;margin-top:8px">${esc(t('co_s'))}</p></div><button class="icon-btn" id="mClose" aria-label="Close">✕</button></div>
    <div class="grid2">
      <div class="field"><label for="fName">${esc(t('f_name'))}</label><input id="fName" autocomplete="name" value="${esc(F.name || '')}"></div>
      <div class="field"><label for="fPhone">${esc(t('f_phone'))}</label><input id="fPhone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="01xxxxxxxxx" value="${esc(F.phone || '')}"></div>
    </div>
    <div class="field"><label for="fGov">${esc(t('f_gov'))}</label><select id="fGov"><option value="">${esc(t('f_choose'))}</option>${govOptions(F.gov)}</select></div>
    <div class="field"><label for="fAddr">${esc(t('f_addr'))}</label><textarea id="fAddr" autocomplete="street-address">${esc(F.addr || '')}</textarea></div>

    <div class="gift ${GIFT.on ? 'on' : ''}" id="giftBox">
      <label class="sw"><input type="checkbox" class="toggle" id="gOn" ${GIFT.on ? 'checked' : ''}> ${esc(t('gift_t'))}</label>
      <div class="sub">
        <div class="field"><label>${esc(t('gift_occ'))}</label><div class="occasions">${occ.map((o, i) => `<label><input type="radio" name="occ" value="${esc(T.en.occ[i])}" ${GIFT.occ === T.en.occ[i] ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></div>
        <div class="field"><label for="gMsg">${esc(t('gift_msg'))}</label><textarea id="gMsg" maxlength="250" placeholder="${esc(t('gift_msg_ph'))}">${esc(GIFT.msg)}</textarea><div class="counter-txt" id="gCount"></div></div>
        <div class="field"><label for="gDate">${esc(t('gift_date'))}</label><input type="date" id="gDate" min="${earliestDate()}" value="${esc(GIFT.date)}"><small style="color:var(--mute);font-size:12px">${esc(t('gift_date_s').replace('{d}', new Date(earliestDate()).toLocaleDateString(LANG === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long' })))}</small></div>
        <label class="check"><input type="checkbox" id="gOther" ${GIFT.other ? 'checked' : ''}> ${esc(t('gift_other'))}</label>
        <div id="gOtherBox" ${GIFT.other ? '' : 'hidden'}>
          <div class="grid2">
            <div class="field"><label for="gName">${esc(t('gift_rname'))}</label><input id="gName" value="${esc(GIFT.rname)}"></div>
            <div class="field"><label for="gPhone">${esc(t('gift_rphone'))}</label><input id="gPhone" type="tel" dir="ltr" placeholder="01xxxxxxxxx" value="${esc(GIFT.rphone)}"></div>
          </div>
          <div class="field"><label for="gGov">${esc(t('f_gov'))}</label><select id="gGov"><option value="">${esc(t('f_choose'))}</option>${govOptions(GIFT.rgov)}</select></div>
          <div class="field"><label for="gAddr">${esc(t('gift_raddr'))}</label><textarea id="gAddr">${esc(GIFT.raddr)}</textarea></div>
        </div>
        <label class="check"><input type="checkbox" id="gHide" ${GIFT.hide ? 'checked' : ''}> ${esc(t('gift_hide'))}</label>
        <p style="font-size:12px;color:var(--mute);margin-top:10px">✦ ${esc(t('gift_wrap'))}</p>
      </div>
    </div>

    <div class="field"><label for="fNote">${esc(t('f_note'))}</label><input id="fNote" value="${esc(F.note || '')}"></div>
    <div class="field"><label>${esc(t('f_pay'))}</label><div class="pays">
      <label><input type="radio" name="pay" value="cod" ${F.pay !== 'instapay' ? 'checked' : ''}> ${esc(t('pay1'))}</label>
      <label><input type="radio" name="pay" value="instapay" ${F.pay === 'instapay' ? 'checked' : ''}> ${esc(t('pay2'))}</label>
    </div></div>
    <input type="text" id="hp" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0" aria-hidden="true">
    <div class="summary" id="sum"></div>
    <p class="err" id="err"></p>
    <button class="btn block" id="placeBtn">${esc(t('place'))}</button>`;
  $('#modal').classList.add('open'); $('#scrim').classList.add('open');
  $('#mClose').onclick = closeModal;
  const upd = () => { readForm(); $('#giftBox').classList.toggle('on', GIFT.on); $('#gOtherBox').hidden = !GIFT.other; $('#gCount').textContent = `${GIFT.msg.length}/250`; drawSum(); };
  $('#mCard').addEventListener('input', upd); $('#mCard').addEventListener('change', upd); upd();
  $('#placeBtn').onclick = placeOrder;
}
function drawSum() {
  const sub = subtotal(), ship = shippingFor(shipGov());
  $('#sum').innerHTML = `<div class="row"><span>${esc(t('subtotal'))}</span><span>${fmt(sub)}</span></div>
    <div class="row"><span>${esc(t('shipping'))}</span><span>${ship === null ? '—' : ship === 0 ? esc(t('free')) : fmt(ship)}</span></div>
    <div class="row total"><span>${esc(t('total'))}</span><span>${fmt(sub + (ship || 0))}</span></div>`;
}
const phoneOK = p => /^(\+?20|0)?1[0125]\d{8}$/.test(p);
function orderPayload() {
  const sub = subtotal(), gov = shipGov(), ship = shippingFor(gov), r = regionOf(gov);
  return {
    kind: 'order', hp: $('#hp').value, lang: LANG,
    items: CART.map(l => { const p = product(l.pid); const u = unitPrice(p, l.opts);
      return { pid: p.id, name: p.name.en, name_ar: p.name.ar,
        opts: (p.options || []).map(g => { const v = g.values.find(v => v.id === l.opts[g.id]); return v ? { group: g.en, group_ar: g.ar, value: v.en, value_ar: v.ar } : null; }).filter(Boolean),
        engr: l.engr, engr_text: engrText(l.engr, 'en'), qty: l.qty, unit: u, total: u * l.qty }; }),
    subtotal: sub, shipping: ship, total: sub + ship, region: r ? r.en : '',
    customer: { name: F.name, phone: F.phone, gov: F.gov, address: F.addr },
    gift: GIFT.on ? { occasion: GIFT.occ, message: GIFT.msg, date: GIFT.date, hidePrice: GIFT.hide, recipient: GIFT.other ? { name: GIFT.rname, phone: GIFT.rphone, gov: GIFT.rgov, address: GIFT.raddr } : null } : null,
    payment: F.pay === 'cod' ? 'Cash on delivery' : 'InstaPay / e-wallet', notes: F.note,
  };
}
function orderText(o, id) {
  const L = [];
  L.push(`FADA order${id ? ' ' + id : ''} — طلب جديد`); L.push('');
  o.items.forEach(i => {
    L.push(`• ${i.qty} × ${i.name} (${i.name_ar}) — ${i.total.toLocaleString('en-US')} EGP`);
    i.opts.forEach(x => L.push(`   ${x.group}: ${x.value} / ${x.value_ar}`));
    if (i.engr_text) L.push(`   Engraving: ${i.engr_text}`);
  });
  L.push('');
  L.push(`Subtotal: ${o.subtotal.toLocaleString('en-US')} EGP`);
  L.push(`Shipping: ${o.shipping === 0 ? 'Free' : o.shipping + ' EGP'} (${o.region})`);
  L.push(`Total: ${o.total.toLocaleString('en-US')} EGP`);
  L.push(`Payment: ${o.payment}`); L.push('');
  L.push(`Name: ${o.customer.name}`); L.push(`Mobile: ${o.customer.phone}`); L.push(`Governorate: ${o.customer.gov}`); L.push(`Address: ${o.customer.address}`);
  if (o.gift) {
    L.push(''); L.push('🎁 GIFT');
    if (o.gift.occasion) L.push(`Occasion: ${o.gift.occasion}`);
    if (o.gift.date) L.push(`Deliver on: ${o.gift.date}`);
    if (o.gift.message) L.push(`Card message: ${o.gift.message}`);
    if (o.gift.hidePrice) L.push('Hide prices from recipient');
    if (o.gift.recipient) { const r = o.gift.recipient; L.push(`Send to: ${r.name} — ${r.phone} — ${r.gov} — ${r.address}`); }
  }
  if (o.notes) { L.push(''); L.push(`Notes: ${o.notes}`); }
  return L.join('\n');
}
async function placeOrder() {
  readForm();
  const err = $('#err'); err.textContent = '';
  if (!F.name || !F.phone || !F.gov || !F.addr) { err.textContent = t('err_req'); return; }
  if (!phoneOK(F.phone)) { err.textContent = t('err_phone'); return; }
  if (GIFT.on && GIFT.other && (!GIFT.rname || !GIFT.rphone || !GIFT.rgov || !GIFT.raddr)) { err.textContent = t('err_gift'); return; }
  if (GIFT.on && GIFT.other && !phoneOK(GIFT.rphone)) { err.textContent = t('err_phone'); return; }
  STORE.set('fada_form', { name: F.name, phone: F.phone, gov: F.gov, addr: F.addr, pay: F.pay });
  const o = orderPayload();
  const btn = $('#placeBtn'); btn.disabled = true; btn.innerHTML = `<span class="spin" style="width:16px;height:16px"></span> ${esc(t('sending'))}`;
  let id = null;
  if (S().ordersUrl) {
    try {
      const r = await fetch(S().ordersUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(o) });
      const j = await r.json(); if (j.ok && j.id) id = j.id;
    } catch (_) {}
  }
  const text = orderText(o, id);
  const wa = S().whatsapp ? `https://wa.me/${S().whatsapp}?text=${encodeURIComponent(text)}` : null;
  const mail = `mailto:${S().email}?subject=${encodeURIComponent('FADA order ' + (id || ''))}&body=${encodeURIComponent(text)}`;
  if (id) {
    const mine = STORE.get('fada_orders', []); mine.unshift({ id, phone: F.phone, at: Date.now() }); STORE.set('fada_orders', mine.slice(0, 10));
    $('#mCard').innerHTML = `<div class="done"><div class="ok">✓</div><h3>${esc(t('done_t'))}</h3>
      <p style="color:var(--mute);margin-top:14px;font-size:13px">${esc(t('done_id'))}</p>
      <p style="font-family:'Anton';font-size:34px;letter-spacing:.06em;margin:4px 0 8px" dir="ltr">${esc(id)}</p>
      <p style="color:var(--mute);font-size:14px">${esc(t('done_p'))}</p>
      <div class="acts" style="margin-top:20px"><a class="btn block" href="track.html?id=${encodeURIComponent(id)}&phone=${encodeURIComponent(F.phone)}">${esc(t('track_btn'))}</a>
      ${wa ? `<a class="btn ghost block" href="${wa}" target="_blank" rel="noopener">${esc(t('wa_btn'))}</a>` : ''}
      <button class="btn ghost block" id="dClose">${esc(t('close'))}</button></div></div>`;
  } else {
    $('#mCard').innerHTML = `<div class="done"><div class="ok">✓</div><h3>${esc(t('done_t'))}</h3><p style="color:var(--mute);margin-top:10px;font-size:14px">${esc(wa ? t('done_p_wa') : t('done_p_mail'))}</p><pre>${esc(text)}</pre>
      <div class="acts"><a class="btn block" href="${wa || mail}" ${wa ? 'target="_blank" rel="noopener"' : ''}>${esc(wa ? t('wa_btn') : t('mail_btn'))}</a>
      <button class="btn ghost block" id="cpy">${esc(t('copy_btn'))}</button>
      <a class="btn ghost block" href="${esc(S().instagram)}" target="_blank" rel="noopener">${esc(t('ig_btn'))}</a>
      <button class="btn ghost block" id="dClose">${esc(t('close'))}</button></div></div>`;
    $('#cpy').onclick = () => navigator.clipboard?.writeText(text).then(() => toast('✓ ' + t('copied')));
    if (wa) window.open(wa, '_blank', 'noopener'); else location.href = mail;
  }
  $('#dClose').onclick = closeModal;
  CART = []; saveCart(); renderCart();
  Object.assign(GIFT, { on: false, occ: '', msg: '', other: false, rname: '', rphone: '', rgov: '', raddr: '', date: '', hide: false });
}

/* ───────── reveal on scroll ───────── */
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 }) : null;
function reveal(root) { $$('.reveal:not(.in)', root).forEach(el => io ? io.observe(el) : el.classList.add('in')); }

/* ───────── boot ───────── */
function renderAll() { renderChrome(); PAGE.render?.(); renderCart(); reveal(); if ($('#modal').classList.contains('open') && !$('#mCard .done')) { readForm(); openCheckout(); } }
async function boot() {
  chrome();
  try { const r = await fetch('data.json?v=' + Date.now(), { cache: 'no-store' }); D = await r.json(); }
  catch (_) { document.body.insertAdjacentHTML('beforeend', '<p style="padding:40px;text-align:center">Could not load the store. Please refresh.</p>'); return; }
  D.products ||= []; D.categories ||= []; D.regions ||= []; D.settings ||= {};
  cleanCart();
  PAGE.init?.();
  renderAll();
  addEventListener('load', () => setTimeout(() => D.products.forEach(p => (p.options || []).forEach(g => g.values.forEach(v => { if (v.light) new Image().src = v.light; if (v.img) new Image().src = v.img; }))), 2000));
}

window.FADA = {
  page(def) { PAGE = { ...def, t: { en: def.t?.en || {}, ar: def.t?.ar || {} } }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot(); },
  get D() { return D; }, get lang() { return LANG; },
  $, $$, esc, t, nm, num, fmt, pic, isLight, toast, STORE,
  product, visible, category, optValue, unitPrice, mainImage, needsChoice, badgesHTML, cardHTML, bindCards, productUrl,
  addToCart, openCart, regionOf, govName, reveal, engrText, settings: () => S(),
};
})();
