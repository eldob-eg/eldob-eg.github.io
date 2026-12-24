// ريندر سريع للفيديوهات اللي بتستخدم videos/lib/yaqeen.js: بيقسم الفريمات على كذا متصفح في نفس الوقت.
// التشغيل: node render.js <scene.html> <الفيديو الأصلي> <الإخراج.mp4> [عدد العمال=4]
// المدة وشاشة الختام بتتقري من window.META جوه المشهد.
const {chromium}=require('playwright');
const {spawn,execFileSync}=require('child_process');
const path=require('path'),fs=require('fs');
const [,,scene,SRC,OUT,W='4']=process.argv;
if(!scene||!SRC||!OUT||!fs.existsSync(SRC)){console.error('الاستخدام: node render.js scene.html source.mp4 out.mp4 [workers]');process.exit(1)}
const FPS=30,XFADE=.5,N_W=+W,url='file://'+path.resolve(scene)+'?t=0';
async function open(){const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>{console.error(e);process.exit(1)});await p.goto(url);await p.waitForFunction('window.ready');return{b,p}}
(async()=>{
  const first=await open();const M=await first.p.evaluate('window.META');const N=Math.round(M.dur*FPS);
  const segs=[];
  await Promise.all([...Array(N_W)].map(async(_,w)=>{
    const a=Math.floor(N*w/N_W),z=Math.floor(N*(w+1)/N_W),f=`${OUT}.part${w}.mp4`;segs[w]=f;
    const {b,p}=w?await open():first;
    const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',FPS,'-i','-','-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-crf','14','-threads','1',f],{stdio:['pipe','inherit','inherit']});
    for(let i=a;i<z;i++){await p.evaluate(t=>renderAt(t),i/FPS);const buf=await p.screenshot({type:'jpeg',quality:93});if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r))}
    await b.close();ff.stdin.end();await new Promise(r=>ff.on('close',r));
  }));
  const list=OUT+'.txt';fs.writeFileSync(list,segs.map(s=>`file '${path.resolve(s)}'`).join('\n'));
  const END=path.join(__dirname,`../export/endcard-${M.endcard}.mp4`),off=M.dur-XFADE;
  const ED=parseFloat(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',END]).toString());
  execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',list,'-i',END,'-i',SRC,'-filter_complex',
    `[0:v]settb=AVTB,fps=${FPS}[m];[1:v]settb=AVTB,fps=${FPS}[e];[m][e]xfade=transition=fade:duration=${XFADE}:offset=${off},format=yuv420p[v];`+
    `[2:a]atrim=0:${M.dur},asetpts=N/SR/TB,afade=t=out:st=${M.dur-M.fade}:d=${M.fade},apad=whole_dur=${off+ED},aresample=48000[a]`,
    '-map','[v]','-map','[a]','-c:v','libx264','-crf','19','-preset','medium','-c:a','aac','-b:a','192k','-movflags','+faststart',OUT],{stdio:'inherit'});
  segs.forEach(s=>fs.unlinkSync(s));fs.unlinkSync(list);console.log('done',OUT,(off+ED).toFixed(1)+'s');
})();
