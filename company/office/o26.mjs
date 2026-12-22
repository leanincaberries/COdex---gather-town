// Nothing on the 2D map or in the 3D office covers anything else, at five widths:  node o26.mjs
import {start} from './o1.mjs';process.env.V='team';const s=await start(1440,900),{p}=s;const until=v=>p.waitForFunction(v=>window.__grand?.state.view===v&&document.body.dataset.view==='office',v,{timeout:60000});
for(const [id,v] of [['to-map','plan'],['to-office','overview']]){await p.click('#'+id);await until(v);
 for(const w of [1440,1280,1100,900,390]){await p.setViewportSize({width:w,height:w<500?780:850});await p.waitForTimeout(500);
  const bad=await p.evaluate(()=>{const seen=[...document.querySelectorAll('#bar button,#tools button,#order .give,#note p,#top p,#tour > *,#needs')].filter(e=>e.offsetParent&&e.getClientRects().length&&e.textContent!==''),r=e=>e.getBoundingClientRect(),n=e=>e.id||e.textContent.slice(0,18),out=[];
   for(const a of seen){const q=r(a);if(q.left<0||q.right>innerWidth+1||q.bottom>innerHeight+1)out.push(n(a)+' off screen');for(const b of seen)if(a!==b&&!a.contains(b)&&!b.contains(a)&&seen.indexOf(a)<seen.indexOf(b)){const t=r(b);if(q.left<t.right-2&&t.left<q.right-2&&q.top<t.bottom-2&&t.top<q.bottom-2)out.push(n(a)+' x '+n(b))}}return out});
  console.log(bad.length?'FAIL':'ok  ',id,w,bad.join(' | '));if(w===1440||w===390){await p.evaluate(()=>{__grand.step(.03,false);__grand.step(.001)});await p.screenshot({path:`/tmp/t/l-${id}-${w}.jpg`,type:'jpeg'});}}
 await p.setViewportSize({width:1440,height:900});}
console.log(s.errs);await s.b.close();
