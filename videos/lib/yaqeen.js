/* مكتبة «يقين» المشتركة: العلامة الثابتة فوق، الكلام كلمة كلمة، وأدوات الحركة.
   كل scene.html بيناديها وبيبدأ بـ Y.start({dur, theme, caps, render}). الرسم والستايل بتوع كل فيديو لوحده. */
(function(){
const BASE=new URL('../../video-brand/fonts/',document.currentScript.src).href;
const NS='http://www.w3.org/2000/svg';
const css=`
@font-face{font-family:Ruqaa;src:url(${BASE}aref-ruqaa-arabic-700-normal.woff2);font-weight:700}
@font-face{font-family:Amiri;src:url(${BASE}amiri-arabic-700-normal.woff2);font-weight:700}
@font-face{font-family:Amiri;src:url(${BASE}amiri-arabic-400-normal.woff2);font-weight:400}
*{margin:0;padding:0;box-sizing:border-box}
html,body{overflow:hidden;background:#000}
.frame{width:1080px;height:1920px;position:relative;overflow:hidden}
svg.stage{position:absolute;inset:0;width:1080px;height:1920px}
.wm{position:absolute;top:96px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:13px;z-index:50}
.wm svg{width:65px;height:65px;overflow:visible}
.wm .w{font:700 44px Amiri;color:var(--ink);line-height:1}
.wm .s{width:1px;height:42px;background:var(--ink);opacity:.35}
.wm .n{font:700 34px Ruqaa;color:var(--ac);line-height:1}
.cap{position:absolute;top:285px;left:60px;right:60px;text-align:center;font:700 74px/1.45 Amiri;color:var(--ink);z-index:40}
.cap.long{font-size:64px}
.cap span{display:inline-block;margin:0 8px}
.cap .a{color:var(--ac)}
.cap .r{color:var(--red,#FF7A6E)}
`;
const st=document.createElement('style');st.textContent=css;document.head.prepend(st);

const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const easeOut=x=>1-Math.pow(1-x,3);
const easeIn=x=>x*x*x;
const back=x=>{const c=2.2;return x<=0?0:1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2)};
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const lerp=(a,b,m)=>a+(b-a)*m;
const kf=(t,k,e=ease)=>{if(t<=k[0][0])return k[0][1];for(let i=1;i<k.length;i++)if(t<=k[i][0]){const[a,va]=k[i-1],[b,vb]=k[i];return va+(vb-va)*e((t-a)/(b-a))}return k[k.length-1][1]};
const rng=s=>()=>(s=(s*16807)%2147483647)/2147483647;
const mk=(p,tag,a={},txt)=>{const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);if(txt!=null)e.textContent=txt;if(typeof p==='string')p=document.getElementById(p);p.appendChild(e);return e};
const set=(e,a)=>{if(typeof e==='string')e=document.getElementById(e);for(const k in a)e.setAttribute(k,a[k]);return e};
const show=(id,v)=>{(typeof id==='string'?document.getElementById(id):id).style.display=v?'':'none';return v};
const AR=n=>String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d]);
const punch=(t,t0,from=1.6)=>t<t0?from:lerp(from,1,easeOut(seg(t,t0,t0+.22)));
const shake=(t,hits,amp=1)=>{let x=0,y=0,r=0;hits.forEach(h=>{const d=t-h;if(d>=0&&d<.35){const k=Math.exp(-d*12)*amp;x+=Math.sin(d*90)*20*k;y+=Math.cos(d*77)*14*k;r+=Math.sin(d*60)*1.1*k}});return`translate(${x} ${y}) rotate(${r} 540 960)`};
/* سحب خط: بيرسم المسار تدريجيًا (k من 0 لـ 1) */
const draw=(e,k)=>{if(typeof e==='string')e=document.getElementById(e);const L=e._L||(e._L=e.getTotalLength());e.style.strokeDasharray=L;e.style.strokeDashoffset=L*(1-k);e.style.opacity=k<=0?0:1};

/* سطر كلام: L('كلمة@وقت *دهبي@وقت !أحمر@وقت', النهاية). الكلمة من غير وقت بتاخد وقت اللي قبلها + شوية */
function L(txt,end){let last=0;const ws=txt.trim().split(/\s+/).map(tok=>{let[w,t]=tok.split('@');let f=0;if(w[0]==='*'){f=1;w=w.slice(1)}else if(w[0]==='!'){f=2;w=w.slice(1)}
  last=t!=null&&t!==''?+t:last+.12;return[w.replace(/_/g,' '),last,f]});return[ws[0][1]-.05,end,ws]}
let capEl,lastCap=-1,capWords=[],CAPS=[];
function drawCaption(t){
  const i=CAPS.findIndex((c,k)=>t>=c[0]&&t<Math.min(c[1]+.15,CAPS[k+1]?CAPS[k+1][0]:1e9));
  if(i!==lastCap){lastCap=i;capEl.innerHTML='';capWords=[];
    if(i>=0){capEl.className='cap'+(CAPS[i][2].map(w=>w[0]).join(' ').length>34?' long':'');CAPS[i][2].forEach(w=>{const s=document.createElement('span');s.textContent=w[0];if(w[2])s.className=w[2]===1?'a':'r';capEl.appendChild(s);capWords.push(s)})}}
  if(i<0)return;const[,end,ws]=CAPS[i],out=1-seg(t,end,end+.15);
  capWords.forEach((s,k)=>{const wt=ws[k][1],p=easeOut(seg(t,wt-.04,wt+.12)),pop=ws[k][2]?Math.max(.6,back(seg(t,wt-.04,wt+.2))):1;
    s.style.opacity=p*out;s.style.transform=`translateY(${(1-p)*20}px) scale(${pop})`;s.style.filter=p<1?`blur(${(1-p)*6}px)`:''});
}
function start({dur,endcard,fade=.2,caps=[],render}){
  const f=document.querySelector('.frame');
  const wm=document.createElement('div');wm.className='wm';wm.innerHTML=`<svg viewBox="0 0 100 100"><g fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M50 4v8"/><circle cx="50" cy="15" r="3"/><path d="M30 92V52Q30 30 50 20Q70 30 70 52V92M24 92h52"/></g><path d="M50 44C57 55 59 61 59 66A9 9 0 0 1 41 66C41 61 43 55 50 44Z" fill="var(--ac)"/></svg><div class="w">يَقين</div><div class="s"></div><div class="n">إسلام الفرماوي</div>`;
  f.appendChild(wm);capEl=document.createElement('div');capEl.className='cap';f.appendChild(capEl);CAPS=caps;
  const R=t=>{drawCaption(t);render(t)};
  window.renderAt=R;window.META={dur,endcard,fade};
  document.fonts.load('700 40px Amiri','يقين');document.fonts.load('400 40px Amiri','يقين');document.fonts.load('700 40px Ruqaa','يقين');
  setTimeout(()=>document.fonts.ready.then(()=>{const q=new URLSearchParams(location.search);
    if(q.has('t'))R(+q.get('t'));else{const t0=performance.now();const loop=()=>{R(((performance.now()-t0)/1000)%dur);requestAnimationFrame(loop)};loop()}
    window.ready=true}),50);
}

/* شخص واقف (رسم مسطّح) بأوضاع إيد، نقطة الأصل عند رجليه */
const POSES={rest:[[-28,-212],[-40,-150],[-36,-96],[28,-212],[40,-150],[36,-96]],
  dua:[[-28,-212],[-62,-165],[-26,-190],[28,-212],[62,-165],[26,-190]],
  up:[[-28,-212],[-70,-240],[-60,-310],[28,-212],[70,-240],[60,-310]],
  point:[[-28,-212],[-40,-150],[-36,-96],[28,-212],[90,-200],[150,-205]],
  heart:[[-28,-212],[-40,-150],[-36,-96],[28,-212],[46,-160],[2,-172]],
  shrug:[[-28,-212],[-80,-170],[-96,-210],[28,-212],[80,-170],[96,-210]],
  head:[[-28,-212],[-78,-230],[-34,-280],[28,-212],[78,-230],[34,-280]],
  hold:[[-28,-212],[-60,-150],[-30,-140],[28,-212],[60,-150],[30,-140]]};
function person(parent,{robe='#E7E1D3',skin='#C99A78',kufi='#F2EEE6',beard='#2A211E',shadow=.2,face=true}={}){
  const g=mk(parent,'g');mk(g,'ellipse',{cx:0,cy:4,rx:70,ry:13,fill:'#000',opacity:shadow});
  const b=mk(g,'g');mk(b,'path',{d:'M-52 0C-58 -100 -46 -190 -28 -224L28 -224C46 -190 58 -100 52 0Z',fill:robe});
  const arm=()=>mk(b,'path',{fill:'none',stroke:robe,'stroke-width':26,'stroke-linecap':'round','stroke-linejoin':'round'});
  const aL=arm(),aR=arm(),hL=mk(b,'circle',{r:12,fill:skin}),hR=mk(b,'circle',{r:12,fill:skin});
  const hd=mk(b,'g');mk(hd,'rect',{x:-10,y:-240,width:20,height:24,fill:skin});mk(hd,'circle',{cx:0,cy:-262,r:36,fill:skin});
  if(beard)mk(hd,'path',{d:'M-36 -262Q-36 -212 0 -206Q36 -212 36 -262Q18 -244 0 -244Q-18 -244 -36 -262Z',fill:beard});
  if(kufi)mk(hd,'path',{d:'M-37 -270Q-34 -302 0 -304Q34 -302 37 -270Z',fill:kufi});
  const eL=face&&mk(hd,'ellipse',{cx:-12,cy:-264,rx:3.2,ry:3.6,fill:'#1C1513'}),eR=face&&mk(hd,'ellipse',{cx:12,cy:-264,rx:3.2,ry:3.6,fill:'#1C1513'});
  return{g,b,hd,up({x=0,y=0,s=1,pose='rest',to=null,m=0,look=0,op=1,tilt=0,bob=0,dir=1}){
    let a=POSES[pose];if(to)a=a.map((p,i)=>[lerp(p[0],POSES[to][i][0],m),lerp(p[1],POSES[to][i][1],m)]);
    set(g,{transform:`translate(${x} ${y}) scale(${s*dir} ${s})`,opacity:op});set(b,{transform:`translate(0 ${bob})`});set(hd,{transform:`rotate(${tilt} 0 -230)`});
    set(aL,{d:`M${a[0]}L${a[1]}L${a[2]}`});set(aR,{d:`M${a[3]}L${a[4]}L${a[5]}`});set(hL,{cx:a[2][0],cy:a[2][1]});set(hR,{cx:a[5][0],cy:a[5][1]});
    if(face){set(eL,{cx:-12+look*7});set(eR,{cx:12+look*7})}}};
}
window.Y={person,clamp,ease,easeOut,easeIn,back,seg,lerp,kf,rng,mk,set,show,AR,punch,shake,draw,L,start,$:id=>document.getElementById(id)};
})();
