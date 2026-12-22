// the team chart:  V=team node o15.mjs desk|phone
import {start} from './o1.mjs';const ph=process.argv[2]==='phone',s=await start(...(ph?[390,780]:[1440,900])),{p,api}=s,n=(ph?'q':'c');const w=t=>p.waitForTimeout(t),chk=(c,m,x='')=>console.log(c?'ok  ':'FAIL',m,x),co=()=>api('GET','/company'),shot=async k=>{await w(350);await p.screenshot({path:`/tmp/t/${n}${k}.png`})};
try{await w(500);await shot(0);chk(!(await p.evaluate(()=>!!window.__grand)),'3D not loaded yet');
await p.locator('#team .man').first().click();await w(400);chk(await p.locator('#side .person').isVisible(),'a person opens');await shot(1);await p.keyboard.press('Escape');await w(200);
const id=async x=>(await co()).employees.find(e=>e.name===x);
if(!ph){await p.dragAndDrop('.man:has-text("Cy")','.man:has-text("Rosalind")');await w(600);chk((await id('Cy')).reportsTo===(await id('Rosalind')).id,'drag onto a person');
await p.evaluate(()=>document.querySelector('#team').scrollBy(0,300));await w(200);await p.dragAndDrop('.man:has-text("Miles")','.dep:has(h2:text-is("Support"))');await w(600);const c=await co();chk(c.departments.find(d=>d.id===c.employees.find(e=>e.name==='Miles').department).name==='Support','drag into a department');}
await p.locator('.new').click();await p.fill('#new-section','Legal');await p.locator('#side .reply button').click();await w(700);await p.fill('#quick-name','Nora');await p.locator('.roles button').first().click();await w(900);chk((await p.locator('.dep:has(h2:text-is("Legal")) .man').count())===1,'new department with a hire');await p.keyboard.press('Escape');
const r=await api('GET','/roles');for(const t of r.teams)await api('POST','/teams',{team:t.key});await w(2500);await shot(2);await p.evaluate(()=>document.querySelector('#team').scrollBy(0,700));await shot(3);
chk(await p.locator('#team .man').count()===(await co()).employees.length,'everyone is on the chart',(await co()).employees.length);
chk(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#team').scrollWidth<=innerWidth),'no sideways scroll');
await s.office();await w(500);await s.step(1);await shot(4);await p.click('#to-team');await w(300);chk(await p.locator('#team .man').first().isVisible(),'back to the chart');
}catch(e){console.log('FAIL',e.message.slice(0,600));await p.screenshot({path:`/tmp/t/${n}-fail.png`})}console.log(s.errs);await s.b.close();
