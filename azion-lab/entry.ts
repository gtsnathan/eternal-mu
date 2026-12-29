// Experimental Azion entrypoint, with allowlisted Object Storage assets.
// Do not deploy with wrangler; this entry is intentionally isolated from Cloudflare.
import { DurableObject } from 'azion:durable_objects';
import originalWorker, { MapRoom as OriginalRoom } from '../server/worker';
import { initializeStorage, databaseRequest, adaptEnv } from './d1-adapter.mjs';
import { staticRequest } from './static-assets.mjs';
import { gameplayPerformancePage } from './performance-probe.mjs';
import { normalizeCookieRequest, normalizeCookieResponse, sessionTransportProbe } from './session-compat.mjs';

export class GameDatabase extends DurableObject {
  private readonly storage: any;
  constructor(ctx: any, env: any) {
    super(ctx,env);
    this.storage=ctx.storage;
    initializeStorage(this.storage);
  }
  fetch(request: Request) { return databaseRequest(this.storage,request); }
}
export class MapRoom extends DurableObject {
  private readonly room: OriginalRoom;
  constructor(ctx: any, env: any) {
    super(ctx,env);
    this.room=new OriginalRoom(ctx,adaptEnv(env) as Env);
  }
  fetch(request: Request) { return this.room.fetch(request); }
}
export default {
  async fetch(request: Request, env: any): Promise<Response> {
    const pathname=new URL(request.url).pathname;
    if (pathname === '/api/azion-perf-probe') return gameplayPerformancePage();
    if (pathname === '/api/azion-session-probe') return sessionTransportProbe(request);
    if (pathname !== '/ws' && !pathname.startsWith('/api/')) return staticRequest(request);
    try { return await normalizeCookieResponse(request, await originalWorker.fetch(normalizeCookieRequest(request),adaptEnv(env) as Env)); }
    catch (e) { console.error('Eternal MU test backend',e); return new Response(JSON.stringify({error:'Servidor experimental indisponível.'}), {status:503,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
  }
};
