/* An open page offers to reload when the page files change (shared/update.js, GET /api/version), so nobody keeps
 * looking at an old design. Changes only the modification time of one page file (its content is untouched). */
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const B = 'http://localhost:3100', sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const errs = [];
const P = await br.newPage({ viewport: { width: 1280, height: 900 } }); P.on('pageerror', e => errs.push(e.message));
await P.goto(B + '/customer/'); await sleep(1500);
const v1 = await (await fetch(B + '/api/version')).json();
ok(v1.ok && v1.v, 'the server tells the version of the page files');
await P.evaluate(() => ZUPDATE_CHECK()); await sleep(300);
ok((await P.locator('#zupd').count()) == 0, 'nothing is shown while the files are the same');
/* a page file changes (only its date) */
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'frontend', 'customer', 'js', '41-skeleton.js');
const st = fs.statSync(file);
fs.utimesSync(file, st.atime, new Date());
await sleep(10500); // the server caches the version for 10 seconds
await P.evaluate(() => ZUPDATE_CHECK()); await sleep(500);
ok(await P.locator('#zupd').isVisible(), 'after a change, the page offers to reload');
ok(/ZamMove was updated/.test(await P.locator('#zupd').innerText()), 'it says why');
await P.locator('#zupd .zupd-x').click(); await sleep(200);
ok((await P.locator('#zupd').count()) == 0, '"Later" closes it; it never reloads by itself');
fs.utimesSync(file, st.atime, st.mtime); // put the date back
ok(!errs.length, 'no page errors ' + errs.join(' | '));
await br.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
