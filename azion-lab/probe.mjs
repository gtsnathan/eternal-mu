// Isolated smoke tests: no production credentials or data access.
export class ProbeRoom {
  constructor(ctx) { this.ctx = ctx; this.peers = new Set(); }
  async fetch(request) {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return new Response(JSON.stringify({ durableObject: true }), {headers:{'content-type':'application/json','cache-control':'no-store'}});
    }
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    this.peers.add(server);
    server.addEventListener('message', event => {
      if (event.data !== 'ping') return;
      for (const peer of this.peers) {
        try { peer.send('pong'); } catch (_) { this.peers.delete(peer); }
      }
    });
    server.addEventListener('close', () => this.peers.delete(server));
    server.addEventListener('error', () => this.peers.delete(server));
    return new Response(null, {status:101, webSocket:client});
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/probe/room' || path === '/probe/ws') {
      if (!env.EMU_AZION_PROBE_ROOM) return new Response('Probe binding missing', {status:503});
      return env.EMU_AZION_PROBE_ROOM.getByName('isolated-smoke-test').fetch(request);
    }
    if (path !== '/probe/health') return new Response('Azion compatibility test only', {status:404});
    const out = {function:true, sql:false, pbkdf2:false};
    try {
      const conn = await Azion.Sql.Database.open('eternal-mu-azion-test');
      const rows = await conn.query('SELECT 1 AS ok', []);
      out.sql = !!(await rows.next());
    } catch (_) {}
    try {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('probe'), 'PBKDF2', false, ['deriveBits']);
      await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(16),iterations:100000},key,256);
      out.pbkdf2 = true;
    } catch (_) {}
    return new Response(JSON.stringify(out), {headers:{'content-type':'application/json','cache-control':'no-store'}});
  }
};
