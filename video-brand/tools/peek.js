// معاينة: بيرسم فريمات معيّنة من scene.html كصور jpg
// التشغيل: node peek.js <مسار scene.html كامل> <فولدر الإخراج> 2.5 7.0 12.3 ...
const {chromium}=require('playwright');
(async()=>{const [,,file,outdir,...ts]=process.argv;const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+file+'?t=0');await p.waitForFunction('window.ready');
for(const t of ts){await p.evaluate(t=>renderAt(t),+t);await p.screenshot({path:`${outdir}/f${t}.jpg`,type:'jpeg',quality:80});}
await b.close();})();
