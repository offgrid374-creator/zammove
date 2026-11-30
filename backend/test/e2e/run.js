'use strict';
/* Browser test runner: every test gets its own fresh copy of the demo data and its own server.
 *
 *   npm run test:e2e                     all browser tests (backend/test/e2e/browser/*_e2e.mjs)
 *   npm run test:e2e -- guide submit     only these (names with or without _e2e)
 *
 * For each test: copy fixture.json (demo accounts only, see make-fixture.js) to a temporary folder, start
 * backend/server.js on port 3100 with that copy, run the test with that folder as its working directory (the image
 * files tests upload are created there), stop the server, and record the result. Nothing touches backend/.data.
 *
 * Needs Google Chrome. Set CHROME_PATH if it is not in the default Windows location. Port 3100 must be free.
 * Logs: <temp>/zammove-e2e/<test>/output.log (the path is printed for every failure). */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const http = require('http');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..', '..'); // backend/
const DIR = path.join(__dirname, 'browser');
const FIXTURE = path.join(__dirname, 'fixture.json');
const WORK = path.join(os.tmpdir(), 'zammove-e2e');
const PORT = 3100;
/* tests that need more time than the default */
const SLOW = { sys_e2e: 1500e3, robust_e2e: 300e3 };
/* tests that are not run by default, and why */
const SKIP = {};
/* tests that start (and restart) the server themselves, with the prepared data file (SPW/BEW) */
const OWN = new Set(['p12_e2e']);

/* a small solid-colour PNG, written under every name a test uploads */
function png(w = 64, h = 48) {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  const crc = b => {
    let c = 0xffffffff;
    for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (ty, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([Buffer.from(ty), d]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([l, td, c]);
  };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * (w * 3 + 1) + 1 + x * 3;
      raw[i] = 40;
      raw[i + 1] = 140;
      raw[i + 2] = 120;
    }
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const IMAGES = ['car.png', 'vzm/p.png', 'ppl/p.jpg', 'probe/p.png', 'p12/p.jpg', 'ret/p.jpg'];

const get = url =>
  new Promise(res => {
    const r = http.get(url, x => (x.resume(), res(x.statusCode)));
    r.on('error', () => res(0));
    r.setTimeout(2000, () => (r.destroy(), res(0)));
  });
const wait = ms => new Promise(r => setTimeout(r, ms));
async function up(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await get(`http://127.0.0.1:${PORT}/api/health`)) == 200) return true;
    await wait(200);
  }
  return false;
}
const kill = p =>
  new Promise(res => {
    if (!p || p.exitCode != null) return res();
    p.once('exit', res);
    if (process.platform == 'win32') spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
    else p.kill('SIGKILL');
    setTimeout(res, 3000);
  });

/* make sure nothing is left listening on the port (a test that started its own server, a server that did not stop) */
async function freePort() {
  for (let i = 0; i < 10 && (await get(`http://127.0.0.1:${PORT}/api/health`)) != 0; i++) {
    if (process.platform == 'win32')
      await new Promise(r => spawn('powershell', ['-NoProfile', '-Command', `Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`], { stdio: 'ignore' }).on('exit', r));
    else await new Promise(r => spawn('sh', ['-c', `fuser -k ${PORT}/tcp`], { stdio: 'ignore' }).on('exit', r));
    await wait(500);
  }
}

async function runOne(name) {
  const work = path.join(WORK, name);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const img = png();
  for (const f of IMAGES) {
    fs.mkdirSync(path.join(work, path.dirname(f)), { recursive: true });
    fs.writeFileSync(path.join(work, f), img);
  }
  const data = path.join(work, 'e2e-data.json');
  fs.copyFileSync(FIXTURE, data);
  const log = fs.openSync(path.join(work, 'output.log'), 'w');
  const env = { ...process.env, PORT: String(PORT), STORE: 'file', DATA_FILE: data, GEO_OFFLINE: '1', TOKEN_SECRET: 'e2e-test-secret-not-for-production', SPW: work, BEW: ROOT }; // fixed secret: sessions survive a restart, and the real one in backend/.env is not used
  const srv = OWN.has(name) ? null : spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', log, log] });
  const t0 = Date.now();
  try {
    if (srv && !(await up(20000))) return { name, ok: false, why: 'the server did not start', ms: Date.now() - t0 };
    const out = await new Promise(res => {
      let text = '';
      const p = spawn(process.execPath, [path.join(DIR, name + '.mjs')], { cwd: work, env });
      const add = b => {
        text += b;
        fs.writeSync(log, b);
      };
      p.stdout.on('data', add);
      p.stderr.on('data', add);
      const timer = setTimeout(() => (add('\n[runner] timed out\n'), kill(p)), SLOW[name] || 240e3);
      p.on('exit', code => (clearTimeout(timer), res({ code, text })));
    });
    const fails = (out.text.match(/^FAIL .*/gm) || []).map(s => s.slice(5, 120));
    const ok = out.code === 0 && !fails.length && /ALL (STEPS )?PASSED/.test(out.text);
    const why = ok ? '' : fails.length ? fails.slice(0, 3).join(' | ') : (out.text.trim().split('\n').filter(l => /Error|timed out/.test(l))[0] || 'exit code ' + out.code).slice(0, 160);
    return { name, ok, why, ms: Date.now() - t0, log: path.join(work, 'output.log') };
  } finally {
    await kill(srv);
    await freePort();
    fs.closeSync(log);
  }
}

(async () => {
  if ((await get(`http://127.0.0.1:${PORT}/api/health`)) != 0) {
    console.error(`Port ${PORT} is in use. Stop the server running there first.`);
    process.exit(2);
  }
  const all = fs.readdirSync(DIR).filter(f => /_e2e\.mjs$/.test(f)).map(f => f.replace(/\.mjs$/, '')).sort();
  const asked = process.argv.slice(2).map(a => a.replace(/\.mjs$/, '').replace(/(_e2e)?$/, '_e2e'));
  const unknown = asked.filter(a => !all.includes(a));
  if (unknown.length) {
    console.error('Unknown test(s): ' + unknown.join(', ') + '\nAvailable: ' + all.join(', '));
    process.exit(2);
  }
  const list = asked.length ? asked : all.filter(n => !SKIP[n]);
  if (!asked.length) for (const n of all.filter(n => SKIP[n])) console.log(`skip  ${n}: ${SKIP[n]}`);
  const results = [];
  for (const n of list) {
    process.stdout.write(`run   ${n} ... `);
    const r = await runOne(n);
    results.push(r);
    console.log(`${r.ok ? 'PASS' : 'FAIL'} (${Math.round(r.ms / 1000)} s)${r.ok ? '' : '\n      ' + r.why + (r.log ? '\n      log: ' + r.log : '')}`);
  }
  const bad = results.filter(r => !r.ok);
  console.log(`\n${results.length - bad.length} of ${results.length} browser tests passed.`);
  process.exit(bad.length ? 1 : 0);
})();
