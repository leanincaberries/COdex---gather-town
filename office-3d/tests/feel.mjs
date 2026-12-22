// what moving about feels like, in numbers: node feel.mjs <folder> <port>
import {open} from './lib.mjs'; const [root,port]=process.argv.slice(2);
const {p,errs,close}=await open(root,+port,{width:640,height:400}); const ev=f=>p.evaluate(f), say=(n,v)=>console.log(n.padEnd(46),JSON.stringify(v));
await ev(()=>{window.G=__grand;window.run=(s,f)=>{for(let i=0;i<s*60;i++){G.step(1/60,false);f?.()}};window.cam=()=>G.camera.position.clone();window.r2=v=>+v.toFixed(2);});
// 1 camera steadiness on a tour: biggest frame-to-frame change of the camera's distance, and shaking (direction flips)
const walk=async(place,secs,key)=>{await ev(`G.setView('follow');G.goTo('${place}');run(1)`);await p.keyboard.down(key);const o=await p.evaluate(s=>{let last=null,lastS=0,flips=0,big=0,n=0;run(s,()=>{const d=cam().distanceTo(G.pos);if(last!==null){const s=d-last;big=Math.max(big,Math.abs(s));if(Math.abs(s)>.03&&Math.abs(lastS)>.03&&s*lastS<0)flips++;if(Math.abs(s)>.1)n++;lastS=s;}last=d;});return{biggestStep:r2(big),bigSteps:n,shakes:flips}},secs);await p.keyboard.up(key);await ev('run(.5)');return o;};
for(const [a,k,s] of [['rotunda','d',4],['east','w',4],['leadership','a',5],['pantheon','d',5],['south','w',4],['texas','a',4]])say('walk '+a+' '+k,await walk(a,s,k));
// 2 one long scroll out, then in, 60 events a second
await ev("G.goTo('rotunda');run(1)");
say('scroll out',await ev(()=>{const c=document.querySelector('#view');let stall=0,ln=null,big=0,t=0;const lg=()=>Math.log(G.state.dist+.4);let l=lg();for(let i=0;i<150;i++){const w0=G.state.want;c.dispatchEvent(new WheelEvent('wheel',{deltaY:14,clientX:320,clientY:200,cancelable:true}));if(G.state.want===w0&&w0<300)stall++;G.step(1/60,false);const n=lg();big=Math.max(big,Math.abs(n-l));l=n;}return{ignoredEvents:stall,biggestStep:r2(big),end:r2(G.state.want)}}));
await ev('run(1)');
say('scroll in',await ev(()=>{const c=document.querySelector('#view');let stall=0;for(let i=0;i<260;i++){const s=G.state;c.dispatchEvent(new WheelEvent('wheel',{deltaY:-14,clientX:320,clientY:200,cancelable:true}));const e=G.state;if(e.want===s.want&&e.want>0)stall++;G.step(1/60,false);}run(1);const s=G.state;return{ignoredEvents:stall,view:s.view,fov:r2(s.fov)}}));
// 3 changing view: no sudden leap at the end of the move
say('overview to follow, biggest camera step',await ev(()=>{G.setView('follow');G.goTo('rotunda');G.setView('overview');run(2);let l=cam(),big=0,late=0,i=0;G.setView('follow');run(2,()=>{const c=cam(),d=c.distanceTo(l);if(i++>25)late=Math.max(late,d);big=Math.max(big,d);l=c;});return{big:r2(big),afterHalfSecond:r2(late)}}));
say('overview opens north up',await ev(()=>{G.goTo('east');G.setView('follow');run(1);G.setView('overview');run(2);return r2(Math.sin(G.camera.rotation.y))===0||r2(G.camera.rotation.z)===0}));
// 4 jump nearby
say('short jump, camera steps',await ev(()=>{G.setView('follow');G.goTo('leadership');run(1);const p=G.pos;let l=cam();G.jumpTo({x:p.x,z:p.z-4});const steps=[];const first=cam().distanceTo(l);l=cam();run(.6,()=>{const c=cam();steps.push(c.distanceTo(l));l=c;});return{atOnce:r2(first),biggest:r2(Math.max(...steps))}}));
// 5 how often it draws when nothing happens, and first sight of each place
say('drawings in 2 s of standing still',await p.evaluate(async()=>{const B=await import('/building.js');G.setView('follow');G.goTo('rotunda');run(3);const o=B.renderer.render.bind(B.renderer);let n=0;B.renderer.render=(...a)=>{n++;B.renderer.shadowMap.needsUpdate=false;};G.pause(false);await new Promise(r=>setTimeout(r,1500));n=0;await new Promise(r=>setTimeout(r,2000));G.pause(true);B.renderer.render=o;return n;}));
console.log('errors',errs.filter(e=>!/ERR_FAILED/.test(e)));await close();process.exit(0);
