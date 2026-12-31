/* محاكاة الخرز: فيزياء ثابتة (نفس النتيجة كل مرة) جوه دايرة.
   كورة واحدة بتتقسم كل ما تخبط في النجمة، لحد ما الدايرة تتملي، وبعدين النجمة تختفي والخرز يستقر.
   لون كل خرزة بيتحدد من مكانها الأخير في الصورة (colors-<مدة>.js)، فالصورة بتتكوّن لوحدها. */
(function(){
const R=470,DT=1/240,RF=7,NP=8,PR=22;
function make(D){
  const HOLD=6,SET=8.5,T1=D-HOLD-SET,TF=D-HOLD;               // T1: الخلاط بيقف، TF: كل حاجة ثابتة
  const NF=Math.round(.95*(R*R)/(RF*RF)),MAX=NF+10;
  const x=new Float64Array(MAX),y=new Float64Array(MAX),vx=new Float64Array(MAX),vy=new Float64Array(MAX),born=new Float64Array(MAX);
  const head=new Int32Array(200*200),next=new Int32Array(MAX),pi=new Int32Array(MAX*8),pj=new Int32Array(MAX*8);
  let n=1,step=0,seed=2525;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  x[0]=-190;y[0]=-250;vx[0]=260;vy[0]=0;
  const ev=[];let hitT=-9;
  const sm=k=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
  // عدد الكور المستهدف مع الوقت: أُسّي في الأول، وبعدين ثابت المعدل
  const nt=t=>{const u=t/T1;if(u<=0)return 1;const a=.46,Na=420;if(u<a)return Math.exp(Math.log(Na)*Math.pow(u/a,.92));return Na+(NF-Na)*Math.min(1,(u-a)/(1-a))};
  const rt=t=>{const u=Math.max(0,Math.min(1,t/(T1*.5)));return Math.exp(Math.log(30)+(Math.log(RF)-Math.log(30))*Math.pow(u,.8))};
  const starR=t=>200*(1-sm((t-(T1-2.5))/4.5))*(1+.07*Math.sin(t*.9));
  const wd=t=>(.40+.38*sm((t/T1-.3)/.3))*(1-sm((t-(T1-1.5))/4)),ws=t=>-(1.15+.75*sm((t/T1-.35)/.3))*(1-sm((t-(T1-1))/3.5));
  let ad=0,as=0;
  const S={R,PR,NP,D,T1,TF,NF,x,y,born,ev,get n(){return n},get ad(){return ad},get as(){return as},get hitT(){return hitT},rt,starR,
    time:()=>step*DT,
    to(t){t=Math.min(t,TF);const target=Math.round(t/DT);while(step<target)one();}};
  function split(i,t,r){if(n>=MAX||n>=nt(t))return;const j=n++;const a=rnd()*6.283;x[j]=x[i]+Math.cos(a)*r*.9;y[j]=y[i]+Math.sin(a)*r*.9;const sp=Math.hypot(vx[i],vy[i])*.75+120;vx[j]=Math.cos(a)*sp;vy[j]=Math.sin(a)*sp;born[j]=t;if(n<900||rnd()<.12){ev.push([t,x[i],y[i]]);if(ev.length>60)ev.shift()}hitT=t}
  function box(i,a,h,r,om,e,t){const c=Math.cos(a),s=Math.sin(a),px=x[i]*c+y[i]*s,py=-x[i]*s+y[i]*c;const qx=Math.max(-h,Math.min(h,px)),qy=Math.max(-h,Math.min(h,py));let nx,ny,pen;
    if(qx===px&&qy===py){const dx=h-Math.abs(px),dy=h-Math.abs(py);if(dx<dy){nx=px<0?-1:1;ny=0;pen=dx+r}else{nx=0;ny=py<0?-1:1;pen=dy+r}}
    else{const dx=px-qx,dy=py-qy,d=Math.sqrt(dx*dx+dy*dy);if(d>=r)return false;nx=dx/d;ny=dy/d;pen=r-d}
    const wx=nx*c-ny*s,wy=nx*s+ny*c;x[i]+=wx*pen;y[i]+=wy*pen;const sx=-om*y[i],sy=om*x[i],vn=(vx[i]-sx)*wx+(vy[i]-sy)*wy;if(vn<0){vx[i]-=(1+e)*vn*wx;vy[i]-=(1+e)*vn*wy}return true}
  function one(){
    const t=step*DT,r=rt(t),d2=4*r*r,f=n/NF,late=t>T1,e=late?0:Math.max(.12,.93-f*1.6),g=(950-690*Math.min(1,f*1.15))*(late?1-1.22*sm((t-T1-2.6)/1.8):1),od=wd(t),os=ws(t);
    ad+=od*DT;as+=os*DT;const h=starR(t)/Math.SQRT2,drag=late?1-DT*(.35+12*sm((t-T1-5.4)/2.8)):1-DT*(.02+.5*f),vm=1500;
    const cs=2*r+.01,gw=Math.min(199,Math.ceil(2*R/cs)+3),off=R+cs;head.fill(-1,0,gw*gw);
    // هزّة خفيفة في الآخر علشان السطح يستوي
    const jx=t>T1-.5&&t<T1+4?520*Math.sin(t*2*Math.PI*4.3)*sm((t-T1+.5)/.6)*(1-sm((t-T1-2)/1.4)):0;
    for(let i=0;i<n;i++){vy[i]+=g*DT;vx[i]+=jx*DT;vx[i]*=drag;vy[i]*=drag;const s=vx[i]*vx[i]+vy[i]*vy[i];if(s>vm*vm){const k=vm/Math.sqrt(s);vx[i]*=k;vy[i]*=k}x[i]+=vx[i]*DT;y[i]+=vy[i]*DT;
      let c=Math.floor((x[i]+off)/cs),q=Math.floor((y[i]+off)/cs);c=c<0?0:c>=gw?gw-1:c;q=q<0?0:q>=gw?gw-1:q;const k=q*gw+c;next[i]=head[k];head[k]=i}
    // خرزة مع خرزة: قايمة الجيران مرة، وبعدين كذا لفّة تصحيح علشان الرصّة تشيل بعضها
    let m0=0;const near=(2*r+1.2)*(2*r+1.2),add=(i,j)=>{const dx=x[j]-x[i],dy=y[j]-y[i];if(dx*dx+dy*dy<near&&m0<pi.length){pi[m0]=i;pj[m0++]=j}};
    for(let q=0;q<gw;q++)for(let c=0;c<gw;c++){let i=head[q*gw+c];while(i>=0){let j=next[i];while(j>=0){add(i,j);j=next[j]}
      if(c+1<gw){j=head[q*gw+c+1];while(j>=0){add(i,j);j=next[j]}}if(q+1<gw){for(let a=c?c-1:0;a<=c+1&&a<gw;a++){j=head[(q+1)*gw+a];while(j>=0){add(i,j);j=next[j]}}}i=next[i]}}
    const IT=n<300?1:n<1200?2:5,rel0=f>.3?.9:1;
    for(let it=0;it<IT;it++){for(let k=0;k<m0;k++){const i=pi[k],j=pj[k],dx=x[j]-x[i],dy=y[j]-y[i],q=dx*dx+dy*dy;if(q>=d2||q===0)continue;const d=Math.sqrt(q),nx=dx/d,ny=dy/d,p=(2*r-d)*.5*rel0;x[i]-=nx*p;y[i]-=ny*p;x[j]+=nx*p;y[j]+=ny*p;const v=(vx[j]-vx[i])*nx+(vy[j]-vy[i])*ny;if(v<0){const m=(1+(it?0:e))*.5*v;vx[i]+=m*nx;vy[i]+=m*ny;vx[j]-=m*nx;vy[j]-=m*ny}}
      if(it<IT-1){const L=R-r;for(let i=0;i<n;i++){const w=x[i]*x[i]+y[i]*y[i];if(w>L*L){const d=L/Math.sqrt(w);x[i]*=d;y[i]*=d}}}}
    const n0=n,pc=[];for(let k=0;k<NP;k++){const a=ad+k*Math.PI*2/NP;pc.push(Math.cos(a)*(R-2),Math.sin(a)*(R-2))}
    for(let i=0;i<n0;i++){
      const q=x[i]*x[i]+y[i]*y[i];
      if(h>3&&q<(h*1.42+r)*(h*1.42+r)){const a=box(i,as,h,r,os,e,t),b=box(i,as+Math.PI/4,h,r,os,e,t);if((a||b)&&t-born[i]>.12){if(n<30){const sp=Math.hypot(vx[i],vy[i]);if(sp<700){vx[i]*=1.12;vy[i]*=1.12}}split(i,t,r)}}
      if(q>(R-r-PR*1.3)*(R-r-PR*1.3)){for(let k=0;k<NP;k++){const dx=x[i]-pc[2*k],dy=y[i]-pc[2*k+1],m=dx*dx+dy*dy,rr=PR+r;if(m<rr*rr&&m>0){const d=Math.sqrt(m),nx=dx/d,ny=dy/d;x[i]+=nx*(rr-d);y[i]+=ny*(rr-d);const sx=-od*pc[2*k+1],sy=od*pc[2*k],v=(vx[i]-sx)*nx+(vy[i]-sy)*ny;if(v<0){vx[i]-=(1+e)*v*nx;vy[i]-=(1+e)*v*ny}if(n<nt(t)-3&&t-born[i]>.12)split(i,t,r)}}}
      const w=x[i]*x[i]+y[i]*y[i],L=R-r;if(w>L*L){const d=Math.sqrt(w),nx=x[i]/d,ny=y[i]/d;x[i]=nx*L;y[i]=ny*L;const v=vx[i]*nx+vy[i]*ny;if(v>0){vx[i]-=(1+e)*v*nx;vy[i]-=(1+e)*v*ny}
        // احتكاك بسيط مع الحيطة اللي بتلف
        const tx=-ny,ty=nx,rel=vx[i]*tx+vy[i]*ty-od*R,fr=f>.05?.05:.004;vx[i]-=rel*fr*tx;vy[i]-=rel*fr*ty}
    }
    step++;
  }
  return S;
}
window.BeadSim={make};
})();
