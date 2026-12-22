// "Walk the floor" in the 3D office:  node o24.mjs desk|phone
import {start} from './o1.mjs';const ph=process.argv[2]==='phone',s=await start(...(ph?[390,780]:[1440,900])),{p,api}=s,n=ph?'wq':'wd';p.setDefaultTimeout(8000);const w=t=>p.waitForTimeout(t),co=()=>api('GET','/company'),shot=async k=>{await s.step(1);await w(250);await p.screenshot({path:`/tmp/t/${n}-${k}.png`})};
const step=async(m,f)=>{try{const r=await f();console.log(r===false?'FAIL':'ok  ',m,r===true||r===undefined?'':r)}catch(e){console.log('FAIL',m,e.message.slice(0,250));await shot('fail-'+m.replace(/\W/g,''));}};
const view=()=>p.evaluate(()=>{const s=__grand.state;return {v:s.view,x:+s.pos[0].toFixed(1),z:+s.pos[2].toFixed(1)}}),who=()=>p.evaluate(()=>document.querySelector('#side .deep, #side')?.innerText.slice(0,60)),bar=()=>p.textContent('#tour');
await p.waitForSelector('#tour .walk',{timeout:60000}).catch(()=>{});await shot('before');
await step('offers a walk',async()=>{const t=await bar();return /Walk the floor.*need/.test(t)&&t});
const from=await view();
await step('goes to the first person',async()=>{await p.click('#tour .walk');await w(300);await shot('first');const v=await view();return v.v==='follow'&&!!(await p.locator('#side .ask, #side .paper').count())&&[JSON.stringify(v),await bar(),await who()].join(' | ')});
await step('next goes on to the end',async()=>{const seen=[];for(let i=0;i<15&&await p.locator('#tour .on').count();i++){seen.push(await bar());await p.click('#tour .yes');await w(250);if(i===0)await shot('second');}return !(await p.locator('#tour .on').count())&&seen.join(' / ')});
await step('puts you back',async()=>{const v=await view();await shot('back');return v.v===from.v&&JSON.stringify([from,v])});
await step('an answered person says so',async()=>{await p.click('#tour .walk',{timeout:60000});await w(300);const a=p.locator('#side .ask .acts button.yes').first();if(!await a.count())return 'nothing to press here';await a.click();await w(900);return await bar()});
await step('Escape closes the card, then the walk',async()=>{await p.keyboard.press('Escape');await w(150);const a=await p.locator('#tour .on').count();await p.keyboard.press('Escape');await w(150);return a===1&&!(await p.locator('#tour .on').count())});
await step('leaving the office ends it',async()=>{await p.waitForSelector('#tour .walk',{timeout:60000});await p.click('#tour .walk');await p.click('#to-team');await w(300);const t=await bar();await p.click('#to-office');await w(300);return t===''&&!(await p.locator('#tour .on').count())});
console.log(s.errs);await s.b.close();
