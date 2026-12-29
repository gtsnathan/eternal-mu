import Storage from 'azion:storage';
import { ASSETS } from './asset-manifest.mjs';
const MIME={html:'text/html; charset=utf-8',js:'application/javascript; charset=utf-8',svg:'image/svg+xml',png:'image/png',ico:'image/x-icon',webp:'image/webp',jpg:'image/jpeg',glb:'model/gltf-binary',mp3:'audio/mpeg',webmanifest:'application/manifest+json',txt:'text/plain; charset=utf-8'};
export async function staticRequest(request) {
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed',{status:405});
  let path;
  try{path=decodeURIComponent(new URL(request.url).pathname).replace(/^\//,'')}catch(_){return new Response('Bad request',{status:400})}
  if(path===''||path==='index')path='index.html';
  if(['jogar','admin','guia'].includes(path))path+='.html';
  if(path!=='game-azion-perf1.js'&&!Object.hasOwn(ASSETS,path))return new Response('Not found',{status:404});
  try{
    const obj=await new Storage('eternal-mu-azion-test-assets').get(path==='game-azion-perf1.js'?path:ASSETS[path]);
    const type=MIME[path.split('.').pop()]||obj.contentType||'application/octet-stream';
    const headers={'content-type':type,'cache-control':path.endsWith('.html')?'no-store':'public, max-age=3600','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'strict-origin-when-cross-origin'};
    if(request.method==='HEAD')return new Response(null,{headers});
    if(path.endsWith('.html')){
      const html=new TextDecoder().decode(await obj.arrayBuffer()).replace(/<body[^>]*>/i,m=>m+'<div style="background:#5c3900;color:#fff;padding:8px;text-align:center;font:14px sans-serif">AMBIENTE EXPERIMENTAL AZION — utilize uma conta de teste e uma senha diferente da original.</div>');
      return new Response(path==='jogar.html'?html.replace(/src="game\.js\?v=[^"]+"/,'src="/game-azion-perf1.js?v=1"'):html,{headers});
    }
    return new Response(obj.content,{headers});
  }catch(e){console.error('asset lookup',path,String(e));return new Response('Asset indisponível',{status:503})}
}
