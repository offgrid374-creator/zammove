import { chromium } from 'playwright-core';
const B='http://localhost:3100', sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0; const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m); if(!c) fails++;};
const br=await chromium.launch({executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const p=await (await br.newContext({viewport:{width:1280,height:1000}})).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
for (const [em,ws] of [['owner1@zammove.test','owner'],['driver1@zammove.test','driver']]) {
 await p.goto(B+'/customer/'); await sleep(700);
 const r=await p.evaluate(([em])=>ZAPI.auth('login',{em,pw:'Demo1234'}),[em]);
 await p.evaluate(([me,ws])=>{S.me=me;S.ws=ws;S.wp={};save();},[r.me,ws]); await p.evaluate(()=>ZAPI.refresh().then(()=>{}));
 const rows=await p.evaluate(([em,ws])=>{
  const veh = ws=='owner' ? S.vh.find(v=>v.owner==em).id : (S.asg.find(a=>a.driver==em)||{}).vehicle;
  for (let i=0;i<6;i++){ const d=new Date(Date.now()-i*9*864e5).toISOString(); const id='ZZ'+i;
   S.bk.push({id,st:'Completed',cd:d,veh,drvUser:em==S.me.em&&ws=='driver'?em:'x@y',tot:1000+i*100});
   S.pay.push({id:'P'+i,bid:id,by:'x',amount:1000+i*100,method:i%2?'GCash':'Cash',status:'Recorded by driver',t:d,kind:'down'}); }
  render(); return S.bk.length; },[em,ws]); await sleep(900);
 const o=await p.evaluate(()=>({svgs:document.querySelectorAll('#app .zad-chart svg').length,rects:document.querySelectorAll('#app .zad-chart rect').length,aria:[...document.querySelectorAll('#app .zad-chart svg')].map(s=>s.getAttribute('aria-label')).join(' | ')}));
 console.log(ws,JSON.stringify(o));
 ok(o.rects>=2,`${ws}: bars are drawn from the records`);
}
ok(!errs.length,'no page errors '+errs.join('|'));
await br.close(); console.log(fails?fails+' FAILED':'ALL PASSED');
