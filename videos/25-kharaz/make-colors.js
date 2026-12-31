// بيشغّل المحاكاة مرة كاملة، ويشوف كل خرزة وقفت فين، ويديها لون الصورة في المكان ده.
// التشغيل: node make-colors.js 60
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{for(const D of process.argv.slice(2)){const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('file://'+path.join(__dirname,'scene.html')+`?t=0&d=${D}`);await p.waitForFunction('window.ready');const r=await p.evaluate(()=>computeColors());fs.writeFileSync(path.join(__dirname,`colors-${D}.js`),'window.COL='+JSON.stringify(r.o)+';\n');console.log(D,'خرز:',r.n,'/',r.NF);await b.close()}})();
