// The video editor: look inside clips (frames) and render vertical reels from a cut plan, with ffmpeg.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Resvg } from '@resvg/resvg-js';
import { ASSETS_DIR } from './config.js';
import { FFMPEG, file as getFile, newFileTarget, registerFile } from './files.js';

const exec = promisify(execFile);
const W = 1080, H = 1920, FPS = 30;

export async function probe(abs) {
  // ffmpeg exits non-zero with only -i; the info is on stderr
  const r = await exec(FFMPEG, ['-hide_banner', '-i', abs], { maxBuffer: 10e6 }).catch(e => e);
  const err = String(r.stderr || '');
  const d = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const v = err.match(/Video: [^\n]*?(\d{2,5})x(\d{2,5})/);
  const rot = err.match(/rotation of (-?\d+)/) || err.match(/rotate\s*:\s*(-?\d+)/);
  let [w, h] = v ? [Number(v[1]), Number(v[2])] : [0, 0];
  if (rot && Math.abs(Number(rot[1])) % 180 === 90) [w, h] = [h, w];
  return { duration: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0, width: w, height: h, hasAudio: /Audio: /.test(err), hasVideo: !!v };
}

/** duration + evenly spaced frames (as JPEG buffers with their timestamps) */
export async function inspect(fileId, frames = 8) {
  const f = getFile(fileId);
  if (!f) throw new Error('ملف مش موجود: ' + fileId);
  const info = await probe(f.abs);
  if (!info.hasVideo) throw new Error('الملف ده مش فيديو');
  const n = Math.max(2, Math.min(16, frames));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fada-frames-'));
  try {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = Math.min(info.duration - 0.05, (info.duration * (i + 0.5)) / n);
      const p = path.join(tmp, `${i}.jpg`);
      await exec(FFMPEG, ['-v', 'error', '-ss', t.toFixed(2), '-i', f.abs, '-frames:v', '1', '-vf', 'scale=480:-2', '-q:v', '5', p]);
      if (fs.existsSync(p)) out.push({ t: Number(t.toFixed(1)), jpg: fs.readFileSync(p) });
    }
    return { ...info, name: f.name, frames: out };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

const escXml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FONT_FILES = () => fs.readdirSync(path.join(ASSETS_DIR, 'fonts')).filter(f => f.endsWith('.ttf')).map(f => path.join(ASSETS_DIR, 'fonts', f));

/** a full-frame transparent PNG with one caption, rendered with the Arabic fonts */
function captionPng(text, position = 'bottom', size = 64) {
  const lines = String(text).split('\n').slice(0, 3);
  const lh = size * 1.35, boxH = lines.length * lh + size * 0.8;
  const y0 = position === 'top' ? 260 : position === 'center' ? (H - boxH) / 2 : H - 420 - boxH;
  const rtl = /[؀-ۿ]/.test(text);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <rect x="80" y="${y0}" width="${W - 160}" height="${boxH}" rx="28" fill="#0a0a0b" fill-opacity="0.55"/>
  ${lines.map((l, i) => `<text x="${W / 2}" y="${y0 + size * 0.4 + lh * (i + 0.8)}" font-family="Cairo" font-weight="700" font-size="${size}" fill="#ffffff" text-anchor="middle"${rtl ? ' direction="rtl"' : ''}>${escXml(l)}</text>`).join('')}
</svg>`;
  return new Resvg(svg, { font: { fontFiles: FONT_FILES(), loadSystemFonts: false, defaultFontFamily: 'Cairo' } }).render().asPng();
}

/**
 * plan = { segments:[{file,start,end}], texts:[{text,start,end,position,size}], music:{file,volume,start}, keepAudio, name }
 * returns the new file
 */
export async function render(plan) {
  const segs = (plan.segments || []).slice(0, 30);
  if (!segs.length) throw new Error('لازم مقطع واحد على الأقل');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fada-render-'));
  try {
    const args = ['-y', '-v', 'error'];
    const filters = [];
    let total = 0, idx = 0;
    const keepAudio = !!plan.keepAudio;
    for (const s of segs) {
      const f = getFile(s.file);
      if (!f) throw new Error('ملف مش موجود: ' + s.file);
      const info = await probe(f.abs);
      const start = Math.max(0, Number(s.start) || 0), end = Math.min(info.duration, Number(s.end) || info.duration);
      if (!(end > start)) throw new Error(`مقطع غلط في ${f.name}: البداية لازم قبل النهاية`);
      const dur = end - start;
      args.push('-ss', start.toFixed(3), '-t', dur.toFixed(3), '-i', f.abs);
      const vi = idx++;
      filters.push(`[${vi}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${FPS},format=yuv420p,trim=duration=${dur.toFixed(3)},setpts=PTS-STARTPTS[v${vi}]`);
      if (keepAudio) {
        if (info.hasAudio) filters.push(`[${vi}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=duration=${dur.toFixed(3)},asetpts=PTS-STARTPTS[a${vi}]`);
        else { args.push('-f', 'lavfi', '-t', dur.toFixed(3), '-i', 'anullsrc=r=44100:cl=stereo'); filters.push(`[${idx++}:a]asetpts=PTS-STARTPTS[a${vi}]`); }
      }
      s._vi = vi; total += dur;
    }
    if (total > 180) throw new Error('الفيديو أطول من 3 دقايق');
    const n = segs.length;
    filters.push(`${segs.map(s => `[v${s._vi}]${keepAudio ? `[a${s._vi}]` : ''}`).join('')}concat=n=${n}:v=1:a=${keepAudio ? 1 : 0}[vc]${keepAudio ? '[ac]' : ''}`);
    let vlast = 'vc';
    (plan.texts || []).slice(0, 20).forEach((t, k) => {
      const png = path.join(tmp, `t${k}.png`);
      fs.writeFileSync(png, captionPng(t.text, t.position, Math.min(110, Math.max(36, Number(t.size) || 64))));
      args.push('-i', png);
      const a = Math.max(0, Number(t.start) || 0), b = Math.min(total, Number(t.end) || total);
      filters.push(`[${vlast}][${idx++}:v]overlay=0:0:enable='between(t,${a.toFixed(2)},${b.toFixed(2)})'[o${k}]`);
      vlast = `o${k}`;
    });
    let alast = keepAudio ? 'ac' : null;
    if (plan.music?.file) {
      const m = getFile(plan.music.file);
      if (!m) throw new Error('ملف المزيكا مش موجود');
      args.push('-ss', String(Number(plan.music.start) || 0), '-i', m.abs);
      const vol = Math.min(1.5, Math.max(0.05, Number(plan.music.volume) || 0.6));
      filters.push(`[${idx++}:a]aresample=44100,aformat=channel_layouts=stereo,atrim=duration=${total.toFixed(3)},afade=t=out:st=${Math.max(0, total - 1.5).toFixed(2)}:d=1.5,volume=${vol}[mu]`);
      if (alast) { filters.push(`[${alast}][mu]amix=inputs=2:duration=first:dropout_transition=0[am]`); alast = 'am'; } else alast = 'mu';
    }
    const t = newFileTarget(`${plan.name || 'reel'}.mp4`);
    args.push('-filter_complex', filters.join(';'), '-map', `[${vlast}]`);
    if (alast) args.push('-map', `[${alast}]`, '-c:a', 'aac', '-b:a', '160k');
    args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-t', total.toFixed(3), t.abs);
    await exec(FFMPEG, args, { maxBuffer: 20e6, timeout: 15 * 60e3 });
    return { file: registerFile({ id: t.id, rel: t.rel, name: `${plan.name || 'reel'}.mp4`, origin: 'video', note: plan.note || '' }), duration: Number(total.toFixed(2)) };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
