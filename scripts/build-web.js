'use strict';
/* Builds the production copy of the web pages: npm run build:web
 *
 * For the customer app and the Admin Panel it reads index.html and packs the local scripts (in their page
 * order) and the local style sheets into one minified file each, named by content (app.<hash>.js /
 * app.<hash>.css), and writes dist/index.html next to them. The source files are never changed.
 *
 *   - The server (backend/src/app.js) uses dist/ only while it is newer than every source file, so
 *     editing a source file always shows at once and a stale build is never served.
 *   - One download, but every script still runs as its own script, in order, exactly as the separate
 *     <script> tags did. (A single joined script would change how top-level const/let behave between files
 *     and let one error stop everything after it.) Only names inside functions are shortened.
 *   - Outside scripts (Leaflet, fonts) stay as links.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const ROOT = path.join(__dirname, '..', 'frontend');
const APPS = ['customer', 'admin'];
const isLocal = u => !/^(https?:)?\/\//.test(u) && !u.startsWith('data:');
const NL = String.fromCharCode(10);

function buildApp(name) {
  const dir = path.join(ROOT, name),
    dist = path.join(dir, 'dist'),
    htmlPath = path.join(dir, 'index.html'),
    html = fs.readFileSync(htmlPath, 'utf8');
  const sources = [htmlPath];
  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].filter(m => isLocal(m[1]));
  const styles = [...html.matchAll(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/g)].filter(m => isLocal(m[1]));
  if (!scripts.length) throw new Error(name + ': no local scripts found in index.html');

  const parts = [];
  for (const m of scripts) {
    const file = path.resolve(dir, m[1]);
    sources.push(file);
    const code = fs.readFileSync(file, 'utf8');
    const out = /\.min\.js$/.test(file) ? code : esbuild.transformSync(code, { minify: true, target: 'es2019', legalComments: 'none' }).code;
    parts.push(out.replace(/\s+$/, '') + NL + '//# sourceURL=' + m[1].replace(/^(\.\.\/)+/, ''));
  }
  const loader =
    '(function(f){for(var i=0;i<f.length;i++){var s=document.createElement("script");s.text=f[i];document.head.appendChild(s);s.parentNode.removeChild(s)}})(';
  const js = loader + JSON.stringify(parts).replace(/<\/script/gi, '<\\/script') + ');' + NL;

  let css = '';
  for (const m of styles) {
    const file = path.resolve(dir, m[1]);
    sources.push(file);
    const code = fs.readFileSync(file, 'utf8');
    if (/url\(\s*(?!['"]?(data:|https?:|#))/.test(code)) throw new Error(`${path.relative(ROOT, file)} has a relative url(): bundling would break it`);
    css += esbuild.transformSync(code, { loader: 'css', minify: true }).code + NL;
  }
  const hash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
  const jsName = `app.${hash(js)}.js`,
    cssName = `app.${hash(css)}.css`;
  /* empty the folder, not remove it (a folder that is some process's working directory cannot be removed) */
  fs.mkdirSync(dist, { recursive: true });
  for (const f of fs.readdirSync(dist)) fs.rmSync(path.join(dist, f), { recursive: true, force: true });
  fs.writeFileSync(path.join(dist, jsName), js);
  fs.writeFileSync(path.join(dist, cssName), css);
  /* the bundle takes the place of the first local tag; the other local tags go */
  let out = html,
    first = true;
  for (const m of scripts) out = out.replace(m[0], first ? ((first = false), `<script src="${jsName}"></script>`) : '');
  first = true;
  for (const m of styles) out = out.replace(m[0], first ? ((first = false), `<link rel="stylesheet" href="${cssName}" />`) : '');
  fs.writeFileSync(path.join(dist, 'index.html'), out);
  fs.writeFileSync(path.join(dist, '.build.json'), JSON.stringify({ t: Date.now(), sources: sources.map(f => path.relative(ROOT, f).replace(/\\/g, '/')) }));
  const kb = n => (n / 1024).toFixed(0) + ' KB';
  const raw = scripts.reduce((s, m) => s + fs.statSync(path.resolve(dir, m[1])).size, 0);
  console.log(`${name}: ${scripts.length} scripts (${kb(raw)}) → ${jsName} (${kb(js.length)}); ${styles.length} style sheets → ${cssName} (${kb(css.length)})`);
}

for (const a of APPS) buildApp(a);
