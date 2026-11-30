import { chromium } from 'playwright-core';
const B='http://localhost:3100', sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0; const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) fails++;};
const br=await chromium.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const errs=[];
const plan=[['customer@zammove.test','Demo1234','customer',['home','book','bookings','rent','track','settings','reports']],['owner1@zammove.test','Demo1234','owner',['dash','veh','drv']],['driver1@zammove.test','Demo1234','driver',['dash','req','veh']],['admin@zammove.test','TestPass1','cashier',['queue','pv','led','sum']]];
for (const vw of [1366, 390]) {
 const p=await (await br.newContext({viewport:{width:vw,height:860}})).newPage(); p.on('pageerror',e=>errs.push(e.message));
 for(const [em,pw,ws,pgs] of plan){
  await p.goto(B+'/customer/'); await sleep(700);
  const r=await p.evaluate(([em,pw])=>ZAPI.auth('login',{em,pw}),[em,pw]); if(!r.ok){ok(false,'login '+em);continue}
  await p.evaluate(([me,ws])=>{S.me=me;S.ws=ws;save();},[r.me,ws]); await p.evaluate(()=>ZAPI.refresh().then(()=>render())); await sleep(900);
  for(const pg of pgs){
   await p.evaluate(([ws,pg])=>{ if(ws=='customer'){location.hash='#'+pg;view=pg;} else {S.wp=S.wp||{};S.wp[ws]=pg;} render();},[ws,pg]); await sleep(900);
   const o=await p.evaluate(()=>{const a=document.getElementById('app');return {h1:a.querySelectorAll('h1').length,bc:a.querySelectorAll('.zph-bc').length,pp:a.querySelectorAll('.zph-p').length,ch:a.querySelectorAll('.zad-chart').length,sw:document.documentElement.scrollWidth,W:document.documentElement.clientWidth}});
   const first=['home','dash','queue'].includes(pg);
   if(vw==1366){
    ok(o.h1==1,`${ws}/${pg}: one h1`);
    if(!first) ok(o.bc==1,`${ws}/${pg}: breadcrumb`);
    if(pg=='dash'&&ws!='customer') ok(o.ch>=2,`${ws}/${pg}: ${o.ch} charts`);
    if(pg=='queue') ok(o.ch==2,`${ws}/${pg}: ${o.ch} charts`);
   } else ok(o.sw<=o.W,`${ws}/${pg} @390: no sideways scroll (${o.sw}/${o.W})`);
  }
 }
}
ok(!errs.length,'no page errors '+errs.slice(0,3).join('|'));
await br.close(); console.log(fails?fails+' FAILED':'ALL PASSED');
