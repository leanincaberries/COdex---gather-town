import {start} from './o1.mjs';const s=await start(1440,900),{p,shot,api}=s;
const r=await api('GET','/roles');for(const t of r.teams)await api('POST','/teams',{team:t.key});await p.waitForTimeout(3000);console.log(await p.evaluate(async()=>{const {seats}=await import('/org.js');return seats.filter(q=>q.who).length}));await shot('k3');console.log(s.errs);await s.b.close();
