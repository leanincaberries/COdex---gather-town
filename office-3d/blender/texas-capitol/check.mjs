import b from './texas-capitol.js';
// flood fill from the entrance on a 10 cm grid; every seat must be reachable to within a step
const S=.1,k=(i,j)=>i+','+j,seen=new Set(),q=[[0,175]];seen.add(k(0,175));
while(q.length){const[i,j]=q.pop();for(const[a,c]of[[1,0],[-1,0],[0,1],[0,-1]]){const n=[i+a,j+c];if(Math.abs(n[0])<210&&n[1]<=178&&n[1]>-210&&!seen.has(k(...n))&&b.inside(n[0]*S,n[1]*S)){seen.add(k(...n));q.push(n)}}}
const pts=[...seen].map(s=>s.split(',').map(v=>v*S));
console.log('walkable m2',(pts.length*S*S).toFixed(0),'view ok',b.inside(b.view.x,b.view.z));
for(const d of b.desks)console.log('seat',d.x.toFixed(2),d.z.toFixed(2),'inside?',b.inside(d.x,d.z),'nearest walkable',Math.min(...pts.map(p=>Math.hypot(p[0]-d.x,p[1]-d.z))).toFixed(2));
for(const[n,p]of Object.entries({centre:[0,0],north:[0,-16],east:[16,0],west:[-16,0],foyerE:[5,14],foyerW:[-5,14],slantE:[3.1,9.7],slantW:[-3.1,9.7],door:[0,17.8]}))console.log(n,pts.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<.15));
let bad=0;for(const p of pts)if(!b.airy(...p))bad++;console.log('walkable but not airy',bad);
let t=performance.now();for(let i=0;i<1e6;i++)b.inside(i%30-15,i%31-15);console.log('1M calls ms',(performance.now()-t).toFixed(0));
for(let j=178;j>-180;j-=8){let s='';for(let i=-64;i<=64;i+=4)s+=seen.has(k(i,j))?'.':'#';if(j%8==2||1)console.log(s)}
