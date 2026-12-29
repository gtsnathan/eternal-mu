// Azion-only cookie transport compatibility. Preserve HttpOnly/SameSite and existing server session model.
// Probe cookies are fixed non-secret values with a short lifetime. Never expose real tokens.
export function normalizeCookieRequest(request) {
  const value=request.headers.get('cookie');
  if (!value) return request;
  const normalized=value.split(';').map(x=>x.trim()).filter(Boolean).join('; ');
  if (normalized===value) return request;
  const headers=new Headers(request.headers);
  headers.set('Cookie',normalized);
  return new Request(request,{headers});
}

export async function normalizeCookieResponse(request,response) {
  const route=new URL(request.url).pathname;
  if(!['/api/register','/api/login','/api/password','/api/logout','/api/logout-all'].includes(route)) return response;
  const value=response.headers.get('set-cookie');
  if(!value) return response;
  const headers=new Headers();
  for(const [key,val] of response.headers.entries()) if(key.toLowerCase()!=='set-cookie') headers.append(key,val);
  headers.set('cache-control','private, no-store, max-age=0');
  headers.append('Set-Cookie', /(?:^|;\s*)Secure(?:;|$)/i.test(value) ? value : value+'; Secure');
  return new Response(await response.text(),{status:response.status,headers});
}

export function sessionTransportProbe(request) {
  const url=new URL(request.url);
  const mode=url.searchParams.get('mode');
  const headers=new Headers({'content-type':'text/html; charset=utf-8','cache-control':'private, no-store, max-age=0','x-content-type-options':'nosniff'});
  const cookie=request.headers.get('cookie')||'';
  const parts=cookie.split(';').map(x=>x.trim());
  if (mode==='set') headers.append('Set-Cookie','emu_transport_probe=ok; Path=/; Secure; SameSite=Lax; Max-Age=120');
  const found=parts.includes('emu_transport_probe=ok');
  const sessionPresent=parts.some(x=>/^em_session=[a-f0-9]{64}$/.test(x));
  return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Diagnóstico de sessão Azion</title><body><h1>Diagnóstico de sessão</h1><p>Modo: '+(mode==='set'?'set':'check')+'</p><p>Cookie de teste recebido no servidor: '+found+'</p><p>Cookie de sessão presente no servidor: '+sessionPresent+'</p><p id="client">Verificando cookie de teste no navegador…</p><a href="/api/azion-session-probe?mode=check">Verificar novamente</a><script>document.getElementById("client").textContent="Cookie de teste no navegador: "+document.cookie.split(";").map(x=>x.trim()).includes("emu_transport_probe=ok");</script></body></html>',{headers});
}
