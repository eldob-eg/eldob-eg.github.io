// يطلّع كل ملفات الهوية في مجلد export/
// التشغيل:  node render.js            (محتاج playwright و ffmpeg)
const {chromium} = require('playwright');
const {spawn} = require('child_process');
const fs = require('fs'), path = require('path');

const THEMES = (process.env.THEMES || 'navy,teal,olive,plum').split(',');
const OUT = path.join(__dirname, 'export');
const PAGE = 'file://' + path.join(__dirname, 'brand.html');
const FPS = 30, SECONDS = 5;

async function open(browser, query, viewport) {
  const p = await browser.newPage({viewport});
  await p.goto(`${PAGE}?${query}`);
  await p.waitForFunction('window.ready');
  return p;
}

async function shotElement(browser, query, file) {
  const p = await open(browser, query, {width: 2000, height: 2000});
  await p.locator('#root').screenshot({path: file, omitBackground: true});
  await p.close();
}

async function endcard(browser, theme) {
  const file = path.join(OUT, `endcard-${theme}.mp4`);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS, '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-movflags', '+faststart', file]);
  const p = await open(browser, `mode=endcard&theme=${theme}&t=0`, {width: 1080, height: 1920});
  for (let i = 0; i < FPS * SECONDS; i++) {
    await p.evaluate(t => renderAt(t), i / FPS);
    const buf = await p.screenshot({type: 'jpeg', quality: 95});
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  // آخر فريم كصورة ثابتة كمان
  await p.screenshot({path: path.join(OUT, `endcard-${theme}.png`)});
  await p.close();
  ff.stdin.end();
  await new Promise((res, rej) => ff.on('close', c => c ? rej(new Error('ffmpeg ' + c)) : res()));
}

(async () => {
  fs.mkdirSync(OUT, {recursive: true});
  const browser = await chromium.launch();
  for (const th of THEMES) {
    await shotElement(browser, `mode=logo&theme=${th}&size=440`, path.join(OUT, `logo-${th}.png`));
    await shotElement(browser, `mode=mark&theme=${th}&size=600`, path.join(OUT, `mark-${th}.png`));
    await shotElement(browser, `mode=watermark&theme=${th}&size=80`, path.join(OUT, `watermark-${th}.png`));
    const p = await open(browser, `mode=overlay&theme=${th}`, {width: 1080, height: 1920});
    await p.screenshot({path: path.join(OUT, `overlay-1080x1920-${th}.png`), omitBackground: true});
    await p.close();
    await endcard(browser, th);
    console.log('done', th);
  }
  await browser.close();
})();
