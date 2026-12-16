// The Fada website lives in GitHub (fada/data.json + images). Same thing the site's own admin panel does.
import fs from 'node:fs';
import path from 'node:path';
import { settings } from '../db.js';
import { secret } from '../secrets.js';
import { file as getFile } from '../files.js';

const site = () => settings().site;

async function gh(p, opts = {}) {
  const token = secret('githubToken');
  if (!token) throw new Error('مفتاح GitHub مش متحط في الإعدادات');
  const r = await fetch('https://api.github.com' + p, {
    ...opts,
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'fada-hq', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!r.ok) {
    const msg = { 401: 'مفتاح GitHub غلط أو خلص', 403: 'مفتاح GitHub مالوش صلاحية كتابة', 404: 'الريبو أو الملف مش موجود', 409: 'تعارض في التعديل', 422: 'الملف كبير أو فيه مشكلة' }[r.status] || `GitHub ${r.status}`;
    const e = new Error(msg); e.status = r.status; throw e;
  }
  return r.status === 204 ? null : r.json();
}
const contentsPath = rel => {
  const s = site();
  return `/repos/${s.owner}/${s.repo}/contents/${(s.folder + rel).split('/').map(encodeURIComponent).join('/')}`;
};

// cache the catalog for 2 minutes; agents read it a lot
let cached = null, cachedAt = 0;
export async function readSite(force = false) {
  if (!force && cached && Date.now() - cachedAt < 120e3) return cached;
  const s = site();
  let data, sha = null;
  if (secret('githubToken')) {
    const f = await gh(contentsPath('data.json') + '?ref=' + encodeURIComponent(s.branch) + '&t=' + Date.now());
    data = JSON.parse(Buffer.from(f.content, 'base64').toString('utf8')); sha = f.sha;
  } else {
    // read-only fallback from the public site
    const r = await fetch(s.url.replace(/\/?$/, '/') + 'data.json?t=' + Date.now()).catch(() => { throw new Error('مش قادر أوصل لموقع فضة (اتأكد من النت)'); });
    if (!r.ok) throw new Error('مش قادر أقرا بيانات الموقع');
    data = await r.json();
  }
  cached = { data, sha }; cachedAt = Date.now();
  return cached;
}

/** read-modify-write data.json, retrying on concurrent edits */
export async function updateSite(mutate, message) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, sha } = await readSite(true);
    if (!sha) throw new Error('مفتاح GitHub مش متحط في الإعدادات');
    const next = structuredClone(data);
    const out = await mutate(next);
    try {
      await gh(contentsPath('data.json'), { method: 'PUT', body: JSON.stringify({ message, branch: site().branch, sha, content: Buffer.from(JSON.stringify(next, null, 2) + '\n').toString('base64') }) });
      cached = { data: next, sha: null }; cachedAt = 0;
      return out;
    } catch (e) { if (e.status !== 409 || attempt === 2) throw e; }
  }
}

/** copy a file from the media library to the site; returns its site-relative path */
export async function uploadImage(fileId, slug) {
  const f = getFile(fileId);
  if (!f) throw new Error('صورة مش موجودة: ' + fileId);
  const ext = path.extname(f.abs).slice(1).toLowerCase() || 'jpg';
  const rel = `img/p/${slug}-${f.id.slice(0, 6)}.${ext}`;
  const existing = await gh(contentsPath(rel) + '?ref=' + encodeURIComponent(site().branch)).catch(e => (e.status === 404 ? null : Promise.reject(e)));
  if (!existing) await gh(contentsPath(rel), { method: 'PUT', body: JSON.stringify({ message: `فضة: صورة ${slug}`, branch: site().branch, content: fs.readFileSync(f.abs).toString('base64') }) });
  return rel;
}

/* ───── products ───── */
const SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;
const bi = (o, f) => { if (!o || typeof o !== 'object' || !String(o.ar || '').trim() || !String(o.en || '').trim()) throw new Error(`${f}: لازم عربي وإنجليزي`); return { ar: String(o.ar).trim(), en: String(o.en).trim() }; };

/** Validate and normalise a product proposed by the catalog employee (images still as file ids). */
export function normaliseProduct(p, categories) {
  if (!SLUG.test(p.id || '')) throw new Error('id لازم يكون إنجليزي صغير وشرط، زي silver-heart-necklace');
  const price = Number(p.price);
  if (!(price > 0)) throw new Error('السعر لازم يكون رقم أكبر من صفر');
  const compare = p.compare ? Number(p.compare) : 0;
  if (compare && compare <= price) throw new Error('السعر قبل الخصم لازم يكون أكبر من السعر');
  const cat = String(p.category || '');
  const catOk = categories.some(c => c.id === cat) || (p.newCategory && p.newCategory.id === cat);
  if (!catOk) throw new Error('القسم مش موجود: ' + cat);
  if (!Array.isArray(p.images) || !p.images.length) throw new Error('لازم صورة واحدة على الأقل');
  const out = {
    id: p.id, status: p.status === 'hidden' ? 'hidden' : 'active', category: cat,
    name: bi(p.name, 'الاسم'), price, ...(compare ? { compare } : {}),
    badges: (p.badges || []).filter(b => ['new', 'bestseller', 'nfc', 'limited', 'gift'].includes(b)),
    madeToOrder: p.madeToOrder !== false, nfc: !!p.nfc,
    short: bi(p.short, 'الجملة القصيرة'), desc: bi(p.desc, 'الوصف'),
    images: p.images.map(i => ({ src: typeof i === 'string' ? i : i.src || i.file })),
    options: (p.options || []).map(o => ({
      id: String(o.id), en: String(o.en || ''), ar: String(o.ar || ''),
      values: (o.values || []).map(v => ({ id: String(v.id), en: String(v.en || ''), ar: String(v.ar || ''), ...(v.price ? { price: Number(v.price) } : {}), ...(v.img ? { img: v.img } : {}), ...(v.photo ? { photo: v.photo } : {}) })),
    })),
    engrave: !p.engrave || !p.engrave.type ? null
      : p.engrave.type === 'map' ? { type: 'map', required: p.engrave.required !== false, phrase: String(p.engrave.phrase || 'كل الطرق تؤدي إليك') }
      : { type: 'text', required: p.engrave.required !== false, max: Number(p.engrave.max || 20), shape: ['bar', 'disc', 'heart'].includes(p.engrave.shape) ? p.engrave.shape : 'bar', placeholder: { ar: p.engrave.placeholder?.ar || 'اسم أو تاريخ', en: p.engrave.placeholder?.en || 'A name or a date' } },
    created: new Date().toISOString().slice(0, 10),
  };
  if (p.stageOption) out.stageOption = String(p.stageOption);
  return out;
}

const isFileRef = s => typeof s === 'string' && /^(file:)?[a-f0-9]{16}$/.test(s);

/** Publish (add or replace) a product: uploads its images, then writes data.json. */
export async function publishProduct(prod, newCategory) {
  const imgs = [];
  for (const i of prod.images) imgs.push({ src: isFileRef(i.src) ? await uploadImage(i.src, prod.id) : i.src });
  for (const o of prod.options || []) for (const v of o.values) {
    if (isFileRef(v.img)) v.img = await uploadImage(v.img, prod.id);
    if (isFileRef(v.photo)) v.photo = await uploadImage(v.photo, prod.id);
  }
  const final = { ...prod, images: imgs };
  return updateSite(d => {
    if (newCategory && !d.categories.some(c => c.id === newCategory.id)) d.categories.push({ id: newCategory.id, en: newCategory.en, ar: newCategory.ar, image: imgs[0].src });
    const i = d.products.findIndex(p => p.id === final.id);
    if (i >= 0) d.products[i] = { ...d.products[i], ...final, created: d.products[i].created || final.created }; else d.products.unshift(final);
    return { url: `${site().url.replace(/\/?$/, '/')}product.html?id=${final.id}`, replaced: i >= 0 };
  }, `فضة: ${i18nName(final)} (عن طريق الكتالوج)`);
}
const i18nName = p => p.name?.ar || p.id;

export async function setPrices(changes) {
  return updateSite(d => {
    const done = [];
    for (const c of changes) {
      const p = d.products.find(x => x.id === c.id);
      if (!p) continue;
      done.push({ id: c.id, from: p.price, to: Number(c.price) });
      p.price = Number(c.price);
      if (p.compare && p.compare <= p.price) delete p.compare;
    }
    return done;
  }, 'فضة: تحديث أسعار');
}

export async function setVisibility(id, status) {
  return updateSite(d => {
    const p = d.products.find(x => x.id === id);
    if (!p) throw new Error('منتج مش موجود');
    p.status = status;
    return { id, status };
  }, `فضة: ${status === 'active' ? 'إظهار' : status === 'soldout' ? 'خلص' : 'إخفاء'} ${id}`);
}

export async function addReview(review) {
  return updateSite(d => {
    d.reviews = d.reviews || [];
    d.reviews.unshift({ name: review.name, text: review.text, rating: Math.min(5, Math.max(1, Number(review.rating || 5))), product: review.product || '', date: new Date().toISOString().slice(0, 10) });
    return { ok: true };
  }, 'فضة: ريفيو جديد');
}

export const siteUrl = rel => site().url.replace(/\/?$/, '/') + rel;
