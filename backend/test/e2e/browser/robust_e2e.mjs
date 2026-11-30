import { chromium } from 'playwright-core';
const B='http://localhost:3100', sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0; const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) fails++;};
const br=await chromium.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const p=await (await br.newContext({viewport:{width:1280,height:900}})).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.goto(B+'/customer/'); await sleep(800);
const r=await p.evaluate(()=>ZAPI.auth('login',{em:'customer@zammove.test',pw:'Demo1234'}));
await p.evaluate(([me])=>{S.me=me;S.ws='customer';save();},[r.me]); await p.evaluate(()=>ZAPI.refresh().then(()=>render())); await sleep(800);
/* confirm dialog */
await p.evaluate(()=>{ window.__a = ZCONFIRM('Cancel this booking?\nA fee applies.', { title: 'Cancel booking', ok: 'Cancel booking', cancel: 'Keep it' }).then(v => (window.__r = v)); });
await sleep(200);
ok(await p.locator('dialog.zcf[open]').count()==1,'the confirm dialog opens');
ok(await p.evaluate(()=>document.activeElement.className)=='zcf-no','the safe button (Keep it) has the focus first');
ok(await p.locator('dialog.zcf p').count()==2,'the message breaks into paragraphs');
await p.keyboard.press('Escape'); await sleep(200);
ok(await p.evaluate(()=>window.__r)===false,'Escape answers no');
await p.evaluate(()=>{ window.__r=null; ZCONFIRM('Sure?').then(v=>(window.__r=v)); }); await sleep(150);
await p.locator('.zcf-ok').click(); await sleep(150);
ok(await p.evaluate(()=>window.__r)===true,'the confirm button answers yes');
ok(await p.locator('dialog.zcf').count()==0,'the dialog is removed afterwards');
/* progress bar while a save is in flight */
await p.route('**/api/act/setAvail', async route => { await sleep(900); route.continue(); });
const pr = p.evaluate(()=>ZAPI.act('setAvail',{s:'Available'}));
await sleep(500);
ok(await p.evaluate(()=>{const b=document.getElementById('zprog');return !!b&&b.style.opacity==='1'}),'the progress bar shows while a save takes longer than 250 ms');
await pr; await sleep(400);
ok(await p.evaluate(()=>document.getElementById('zprog').style.opacity)==='0','and it goes away when the answer arrives');
await p.unroute('**/api/act/setAvail');
/* a quick request never flashes the bar */
await p.evaluate(()=>{document.getElementById('zprog').dataset.seen=''; });
await p.evaluate(()=>ZAPI.act('setAvail',{s:'Available'})); 
ok(await p.evaluate(()=>document.getElementById('zprog').style.opacity)==='0','a quick answer leaves the bar hidden');
/* idle sign-out */
await p.evaluate(()=>{ window.ZM_IDLE_MIN = 1; window.__out = ''; const o=ZAPI.onLogout; ZAPI.onLogout = m => { window.__out = m; o && o(m); }; ZAPI_IDLE_CHECK(); });
await sleep(65000+16000);
ok(await p.evaluate(()=>!ZAPI.token()),'after the idle time the session token is dropped');
ok(/signed out after 1 minute without activity/.test(await p.evaluate(()=>window.__out)),'and the person is told why: '+(await p.evaluate(()=>window.__out)).slice(0,70));
ok(!errs.length,'no page errors '+errs.join('|'));
await br.close(); console.log(fails?fails+' FAILED':'ALL PASSED');
