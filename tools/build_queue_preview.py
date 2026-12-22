#!/usr/bin/env python3
"""Builds /preview/ for the live-queue feature: the site + barber page running on the in-browser demo.
Run from the repo root: python3 tools/build_queue_preview.py"""
import json, re, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(os.path.join(ROOT, 'preview'), exist_ok=True)

def rep(s, old, new, cnt=1):
    assert s.count(old) == cnt, (old[:70], s.count(old))
    return s.replace(old, new)

RIBBON = ('<style>@media(min-width:900px){#pvr{position:fixed!important;bottom:0;left:0;right:0}}</style><div id="pvr" style="position:relative;z-index:80;padding:6px 10px;text-align:center;'
          'font:600 12px/1.4 Readex Pro,sans-serif;background:#ffd27a;color:#2a1c08">'
          'نسخة تجربة · الطابور هنا تجريبي ومش بيوصل للمحل · كود الحلاق 1234 · '
          '<a href="barber.html" target="_blank" style="color:#1a140b">افتح صفحة الحلاق</a> · '
          '<a href="#" onclick="QDEMO_API.reset();location.reload();return false" style="color:#1a140b">ابدأ من الأول</a></div>')

# ---------- the site ----------
s = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
s = rep(s, '''  const safeUrl = u => { u = String(u||""); return /^(https?:|tel:|#|img\\/|uploads\\/)/i.test(u) ? u : "#"; };''',
        '''  const safeUrl = u => { u = String(u||""); if (/^(img|uploads)\\//i.test(u)) return "../" + u; return /^(https?:|tel:|#)/i.test(u) ? u : "#"; };''')
s = rep(s, '''  const NO_TRACK = (() => { try { return localStorage.getItem("eldob_no_track") === "1"; } catch(_) { return false; } })();''',
        '''  const NO_TRACK = true; // preview: visits here are not counted''')
s = rep(s, '''    navigator.serviceWorker.register("sw.js").catch(() => {});''', '''    /* preview: no offline cache */''')
s = rep(s, '<link rel="manifest" href="manifest.webmanifest">', '<meta name="robots" content="noindex">')
s = rep(s, '<link rel="icon" href="icons/icon-192.png" type="image/png">', '<link rel="icon" href="../icons/icon-192.png" type="image/png">')
s = rep(s, '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">', '<link rel="apple-touch-icon" href="../icons/apple-touch-icon.png">')
s = rep(s, '<link rel="stylesheet" href="queue/site.css">', '<link rel="stylesheet" href="../queue/site.css">')
s = rep(s, 'href="theme.css"', 'href="../theme.css"')
s = rep(s, '<script src="queue/site.js" defer></script>', '<script src="../queue/site.js" defer></script>')
s = rep(s, '<script>\n(async function(){', '<script src="../queue/core.js"></script>\n<script src="../queue/demo.js"></script>\n<script>\n(async function(){')
s = s.replace('<title>El-Dob |', '<title>Preview · El-Dob |', 1)
s = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + RIBBON, s, count=1)
s = s.replace("icon: 'icons/icon-192.png'", "icon: '../icons/icon-192.png'")
open(os.path.join(ROOT, 'preview', 'index.html'), 'w', encoding='utf-8').write(s)

# ---------- preview data: the real data with the queue switched on ----------
d = json.load(open(os.path.join(ROOT, 'data.json'), encoding='utf-8'))
q = d.get('queue') or {}
q['on'] = True
d['queue'] = q
d['tempClosed'] = {'on': False, 'text': ''}
json.dump(d, open(os.path.join(ROOT, 'preview', 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

# ---------- the barber page ----------
bp = os.path.join(ROOT, 'barber.html')
if os.path.exists(bp):
    b = open(bp, encoding='utf-8').read()
    b = rep(b, '<script src="queue/core.js"></script>', '<script src="../queue/core.js"></script>\n<script src="../queue/demo.js"></script>')
    b = b.replace('href="queue/site.css"', 'href="../queue/site.css"')
    b = b.replace('href="theme.css"', 'href="../theme.css"')
    b = b.replace('const ROOT = "";', 'const ROOT = "../";')
    b = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + RIBBON.replace('barber.html', 'index.html#queue').replace('افتح صفحة الحلاق', 'افتح صفحة الزبون'), b, count=1)
    b = rep(b, '<title>', '<title>Preview · ')
    open(os.path.join(ROOT, 'preview', 'barber.html'), 'w', encoding='utf-8').write(b)
print('preview built')
