import {start} from './o1.mjs';const s=await start(390,780),{p,shot,api,step}=s;const w=t=>p.waitForTimeout(t),chk=(c,m)=>console.log(c?'ok  ':'FAIL',m);const co=()=>api('GET','/company');
try{await w(1200);await shot('p0');
await p.locator('.part.empty button').first().tap();await w(400);await p.fill('#new-section','Legal');await p.locator('#side .reply button').tap();await w(900);chk((await co()).departments.some(d=>d.name==='Legal'&&/^library/.test(d.building)),'section becomes a department');
await p.fill('#quick-name','Nora');await shot('p1');await p.locator('.roles button').first().tap();await w(1200);const c=await co(),n=c.employees.find(e=>e.name==='Nora');chk(n&&c.departments.find(d=>d.id===n.department).name==='Legal','hired into it');
chk(await p.evaluate(async id=>{const {seats}=await import('/org.js');return seats.some(q=>q.who?.id===id&&q.space.key.startsWith('library'))},n.id),'sits in the library');
await p.locator('text=Go to desk').tap();await shot('p2');await p.locator('#flat').tap();await shot('p3');
chk(await p.evaluate(()=>document.documentElement.scrollWidth)<=390,'fits');
}catch(e){console.log('FAIL',e.message.slice(0,1500));await p.screenshot({path:'/tmp/t/o-p-fail.png'})}console.log(s.errs);await s.b.close();
