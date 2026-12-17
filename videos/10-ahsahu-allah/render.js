// يطلّع الفيديو النهائي: المشاهد + صوت الشيخ + شاشة الختام (ثيم كحلي، حركة أكتر)
// التشغيل: node render.js <ملف الصوت أو الفيديو الأصلي> [ملف الإخراج]
const {chromium} = require('playwright');
const {spawn, execFileSync} = require('child_process');
const path = require('path'), fs = require('fs');

const SRC = process.argv[2];
const OUT = process.argv[3] || path.join(__dirname, 'final.mp4');
const FPS = 30, DUR = 32.6, XFADE = 0.5;
const ENDCARD = path.join(__dirname, '../../video-brand/export/endcard-navy.mp4');
const TMP = OUT.replace(/\.mp4$/, '') + '-scenes.mp4';
if (!SRC || !fs.existsSync(SRC)) { console.error('محتاج مسار الصوت الأصلي'); process.exit(1); }

(async () => {
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', FPS, '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', TMP], {stdio: ['pipe', 'inherit', 'inherit']});
  const b = await chromium.launch();
  const p = await b.newPage({viewport: {width: 1080, height: 1920}});
  p.on('pageerror', e => { console.error(e); process.exit(1); });
  await p.goto('file://' + path.join(__dirname, 'scene.html') + '?t=0');
  await p.waitForFunction('window.ready');
  const N = Math.round(DUR * FPS);
  for (let i = 0; i < N; i++) {
    await p.evaluate(t => renderAt(t), i / FPS);
    const buf = await p.screenshot({type: 'jpeg', quality: 94});
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`frame ${i}/${N}`);
  }
  await b.close(); ff.stdin.end();
  await new Promise(r => ff.on('close', r));

  // دمج: المشاهد ← ختام (xfade) + الصوت الأصلي بيخفت في الآخر
  const off = DUR - XFADE;
  const END_DUR = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', ENDCARD]).toString());
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', TMP, '-i', ENDCARD, '-i', SRC,
    '-filter_complex',
    `[0:v][1:v]xfade=transition=fade:duration=${XFADE}:offset=${off},format=yuv420p[v];` +
    `[2:a]atrim=0:${DUR},asetpts=N/SR/TB,afade=t=out:st=${DUR - 0.15}:d=0.15,apad=whole_dur=${off + END_DUR},aresample=48000[a]`,
    '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT], {stdio: 'inherit'});
  fs.unlinkSync(TMP);
  console.log('done', OUT);
})();
