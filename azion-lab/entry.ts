// Experimental Azion entrypoint. Serve public/ separately using Object Storage.
// Do not deploy with wrangler; this entry is intentionally isolated from Cloudflare.
import { DurableObject } from 'azion:durable_objects';
import originalWorker, { MapRoom as OriginalRoom } from '../server/worker';
import { initializeStorage, databaseRequest, adaptEnv } from './d1-adapter.mjs';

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
    if (pathname !== '/ws' && !pathname.startsWith('/api/')) return new Response('Not found',{status:404});
    try { return await originalWorker.fetch(request,adaptEnv(env) as Env); }
    catch (e) { console.error('Eternal MU test backend',e); return new Response(JSON.stringify({error:'Servidor experimental indisponível.'}), {status:503,headers:{'content-type':'application/json','cache-control':'no-store'}}); }
  }
};
