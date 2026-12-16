// Keeps Fada HQ running: restarts it if it ever crashes, and keeps a log file.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataFile = path.join(here, '.datadir');
const dataDir = process.env.FADA_DATA_DIR || (fs.existsSync(dataFile) ? fs.readFileSync(dataFile, 'utf8').trim() : path.join(here, 'data'));
const logDir = path.join(dataDir, 'logs');
fs.mkdirSync(logDir, { recursive: true });
const logFile = path.join(logDir, 'hq.log');

function log(line) {
  try {
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > 5e6) fs.renameSync(logFile, logFile + '.old');
    fs.appendFileSync(logFile, line);
  } catch {}
}

let restarts = [];
function start() {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(here, 'server.js')], { cwd: here, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = d => { process.stdout.write(d); log(`[${new Date().toISOString()}] ${d}`); };
  child.stdout.on('data', out);
  child.stderr.on('data', out);
  child.on('exit', code => {
    if (code === 0) return process.exit(0);
    const now = Date.now();
    restarts = restarts.filter(t => now - t < 10 * 60e3).concat(now);
    const wait = restarts.length > 5 ? 60e3 : 3e3;
    log(`[${new Date().toISOString()}] stopped (code ${code}); restarting in ${wait / 1000}s\n`);
    setTimeout(start, wait);
  });
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { child.kill(sig); process.exit(0); });
}
start();
