// ريندر من غير صوت. التشغيل: node render.js <المدة: 60 أو 180> <الإخراج.mp4> [fps=60] [crf=21] [عمال=4]
// لازم colors-<المدة>.js يكون موجود (make-colors.js). كل عامل بيعيد المحاكاة لحد الجزء بتاعه، والنتيجة واحدة.
const {chromium}=require('playwright'),{spawn,execFileSync}=require('child_process'),path=require('path'),fs=require('fs');
const [,,D0,OUT,F='60',CRF='21',W='4']=process.argv,D=+D0,FPS=+F,N=Math.round(D*FPS),NW=+W;
(async()=>{const segs=[];await Promise.all([...Array(NW)].map(async(_,w)=>{
  // الأول أخف (كور أقل)، فبناخد منه فريمات أكتر
  const cut=k=>Math.round(N*Math.pow(k/NW,.86)),a=cut(w),z=cut(w+1),f=`${OUT}.part${w}.mp4`;segs[w]=f;
  const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>{console.error(e);process.exit(1)});
  await p.goto('file://'+path.join(__dirname,'scene.html')+`?t=0&d=${D}`);await p.waitForFunction('window.ready&&window.COL');
  for(let q=0;q<a/FPS;q+=5)await p.evaluate(t=>S.to(t),Math.max(0,Math.min(q,a/FPS-.3)));
  const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',FPS,'-i','-','-an','-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-crf',CRF,'-threads','1',f],{stdio:['pipe','inherit','inherit']});
  for(let i=a;i<z;i++){await p.evaluate(t=>renderAt(t),i/FPS);const buf=await p.screenshot({type:'jpeg',quality:92});if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));if((i-a)%600===0)console.log(`w${w} ${i-a}/${z-a}`)}
  await b.close();ff.stdin.end();await new Promise(r=>ff.on('close',r))}));
  const l=OUT+'.txt';fs.writeFileSync(l,segs.map(s=>`file '${path.resolve(s)}'`).join('\n'));
  execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',l,'-c','copy','-movflags','+faststart',OUT]);segs.forEach(s=>fs.unlinkSync(s));fs.unlinkSync(l);console.log('done',OUT)})();
