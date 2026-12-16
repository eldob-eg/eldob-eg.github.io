// The graphic designer writes SVG; this turns it into a PNG with the Fada fonts and logo.
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ASSETS_DIR } from './config.js';
import { file as getFile, saveBuffer } from './files.js';

const FONT_DIR = path.join(ASSETS_DIR, 'fonts');
const fontFiles = () => fs.readdirSync(FONT_DIR).filter(f => f.endsWith('.ttf')).map(f => path.join(FONT_DIR, f));

const dataUri = (abs, mime) => `data:${mime};base64,${fs.readFileSync(abs).toString('base64')}`;

/** replace href="file:ID" and href="asset:logo" with embedded images; refuse anything remote */
function resolveRefs(svg) {
  const missing = [];
  const out = svg.replace(/(href)\s*=\s*"([^"]+)"/g, (m, attr, ref) => {
    if (ref.startsWith('#') || ref.startsWith('data:')) return m;
    if (ref.startsWith('asset:')) {
      const name = ref.slice(6).replace(/[^a-z-]/g, '');
      const abs = path.join(ASSETS_DIR, `${name}.png`);
      if (!fs.existsSync(abs)) { missing.push(ref); return m; }
      return `${attr}="${dataUri(abs, 'image/png')}"`;
    }
    const id = ref.replace(/^file:/, '');
    const f = getFile(id);
    if (!f || f.kind !== 'image') { missing.push(ref); return `${attr}=""`; }
    return `${attr}="${dataUri(f.abs, f.mime)}"`;
  });
  return { svg: out.replace(/xlink:href=/g, 'href='), missing };
}

export function renderSvg(svgText, { name = 'design', origin = 'designer', note = '' } = {}) {
  const raw = String(svgText || '').trim();
  if (!raw.startsWith('<svg')) throw new Error('لازم يبدأ بـ <svg');
  if (raw.length > 400000) throw new Error('الـ SVG كبير قوي');
  if (/<script|on\w+\s*=|<foreignObject/i.test(raw)) throw new Error('ممنوع script أو foreignObject في التصميم');
  const { svg, missing } = resolveRefs(raw.replace(/^<svg(?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"'));
  const r = new Resvg(svg, {
    font: { fontFiles: fontFiles(), loadSystemFonts: false, defaultFontFamily: 'Cairo', sansSerifFamily: 'Cairo', serifFamily: 'Cormorant Garamond' },
    fitTo: { mode: 'original' }, background: undefined,
  });
  const img = r.render();
  if (img.width > 4000 || img.height > 4000) throw new Error('المقاس كبير قوي (أقصى 4000 بكسل)');
  const png = img.asPng();
  const f = saveBuffer(png, `${name.replace(/[^\w؀-ۿ-]+/g, '-').slice(0, 40) || 'design'}.png`, origin, note);
  return { file: f, width: img.width, height: img.height, missing };
}
