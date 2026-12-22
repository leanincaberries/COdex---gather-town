import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'http'; import fs from 'fs';
export async function open(root, port, vp={width:1200,height:720}, extra={}) {
  const T={html:'text/html',js:'text/javascript',glb:'model/gltf-binary',css:'text/css'};
  const srv=http.createServer((q,r)=>{const f=root+'/'+(q.url.split('?')[0].slice(1)||'index.html');if(!fs.existsSync(f)){r.writeHead(404);return r.end();}r.writeHead(200,{'content-type':T[f.split('.').pop()]||'application/octet-stream'});r.end(fs.readFileSync(f));}).listen(port);
  const b=await chromium.launch({executablePath:fs.existsSync('/usr/bin/google-chrome')?'/usr/bin/google-chrome':undefined,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const p=await b.newPage({viewport:vp,...extra}),errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.route(/fonts\.g/,r=>r.abort());
  await p.goto(`http://localhost:${port}/`);await p.waitForFunction(()=>window.__grand,null,{timeout:120000});await p.evaluate(()=>__grand.pause());
  await p.waitForFunction(()=>!document.querySelector('#top p.box'),null,{timeout:180000});
  return {p,b,errs,close:async()=>{await b.close();srv.close();}};
}
