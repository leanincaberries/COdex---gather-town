import {open} from './lib.mjs'; const [root,port]=process.argv.slice(2);
const {p,errs,close}=await open(root,+port,{width:900,height:560});
const r=await p.evaluate(async()=>{const G=__grand,B=await import('/building.js'),{seats,RANKS}=await import('/org.js');const out=[];
 for(const [place,space] of [['east','east'],['leadership','leadership'],['pantheon','pantheon'],['library-2','library-2'],['texas','texas']]){G.setView('follow');G.goTo(place);for(let i=0;i<60;i++)G.step(.033,false);
  const list=seats.filter(q=>q.space.key===space).map(q=>{const k=RANKS[q.rank],v=new B.THREE.Vector3(q.x+Math.sin(q.rot)*k.chair,(q.y??k.y)+1.2,q.z+Math.cos(q.rot)*k.chair).project(B.camera);return{n:q.name,x:(v.x+1)*450,y:(1-v.y)*280,z:v.z}}).filter(v=>v.z<1&&v.x>20&&v.x<880&&v.y>20&&v.y<480);let ok=0;
  for(const a of list){let got=null;const f=e=>{got=e.detail.name;e.preventDefault()};addEventListener('office:open',f,{once:true});const c=document.querySelector('#view');const o={pointerId:1,clientX:a.x,clientY:a.y,bubbles:true};c.setPointerCapture=()=>{};c.dispatchEvent(new PointerEvent('pointerdown',o));c.dispatchEvent(new PointerEvent('pointerup',o));removeEventListener('office:open',f);if(got)ok++;else{G.setView('follow');G.goTo(place);for(let i=0;i<60;i++)G.step(.033,false);}}
  out.push([place,list.length,'opened',ok]);}
 return out;});console.log(JSON.stringify(r),errs.filter(e=>!/FAILED/.test(e)));
await p.evaluate(()=>{const G=__grand;G.setView('follow');G.pos.set(0,1.7,-24);G.look(0,0);for(let i=0;i<60;i++)G.step(.033,false);G.step(.001);G.step(.001)});await p.screenshot({path:`/tmp/s/hall-${port}.png`});await close();process.exit(0);
