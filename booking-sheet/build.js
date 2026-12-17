// node booking-sheet/build.js — puts base.gs + queue.gs + queue/core.js into the one Code.gs you paste into Apps Script
const fs = require('fs'), path = require('path');
const dir = __dirname;
const core = fs.readFileSync(path.join(dir, '..', 'queue', 'core.js'), 'utf8')
  .replace(/\nif \(typeof module !== 'undefined'\) module\.exports = QCore;\s*$/, '\n');
const out = fs.readFileSync(path.join(dir, 'base.gs'), 'utf8').trimEnd() + '\n' +
  fs.readFileSync(path.join(dir, 'queue.gs'), 'utf8').trimEnd() + '\n\n' +
  '// ===== محرك الطابور (نفس الملف queue/core.js في الموقع) =====\n' + core;
fs.writeFileSync(path.join(dir, 'Code.gs'), out);
console.log('Code.gs', out.length, 'chars');
