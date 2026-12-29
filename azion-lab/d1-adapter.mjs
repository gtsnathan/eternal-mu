// Experimental D1-compatible adapter for Azion Durable Objects SQLite.
import { MIGRATIONS } from './migration-sql.mjs';

const ENDPOINT = 'https://internal-game-db/query';
/** Only internal callers can reach this object; no public handler forwards its URL. */
export function initializeStorage(storage) {
  const sql = storage.sql;
  sql.exec('CREATE TABLE IF NOT EXISTS emu_schema_migrations (name TEXT PRIMARY KEY)');
  for (const migration of MIGRATIONS) {
    storage.transactionSync(() => {
      if (sql.exec('SELECT name FROM emu_schema_migrations WHERE name=?', migration.path).toArray().length) return;
      sql.exec(migration.sql);
      sql.exec('INSERT INTO emu_schema_migrations(name) VALUES(?)', migration.path);
    });
  }
}
export function executeAtomic(storage, statements) {
  if (!Array.isArray(statements) || statements.length === 0) throw new Error('Invalid statement list');
  return storage.transactionSync(() => statements.map(st => {
    if (typeof st.query !== 'string' || !Array.isArray(st.params)) throw new Error('Invalid SQL statement');
    const cursor = storage.sql.exec(st.query, ...st.params);
    const results = cursor.toArray();
    return { results, meta: { changes: cursor.rowsWritten } };
  }));
}
export async function databaseRequest(storage, request) {
  if (request.method !== 'POST' || request.url !== ENDPOINT) return new Response('Not found', {status:404});
  try {
    const payload = await request.json();
    return Response.json(executeAtomic(storage, payload.statements), {headers:{'cache-control':'no-store'}});
  } catch (error) {
    // This response travels only to a server-side caller; never expose SQL text or error to clients.
    return Response.json({error:String(error)}, {status:500,headers:{'cache-control':'no-store'}});
  }
}
class Prepared {
  constructor(db, query, params=[]) { this.db=db; this.query=query; this.params=params; }
  bind(...values) { return new Prepared(this.db,this.query,values); }
  async first() { return (await this.all()).results[0] ?? null; }
  async all() { return (await this.db.batch([this]))[0]; }
  async run() { return (await this.db.batch([this]))[0]; }
}
export class AzionGameDB {
  constructor(namespace) {
    if (!namespace || typeof namespace.getByName !== 'function') throw new Error('Missing game database Durable Object binding');
    this.stub=namespace.getByName('eternal-mu-game-db-v1');
  }
  prepare(query) { return new Prepared(this,query); }
  async batch(statements) {
    if (!Array.isArray(statements) || statements.some(st=>!(st instanceof Prepared)||st.db!==this)) throw new Error('Foreign prepared statement');
    if (statements.length===0) return [];
    const r=await this.stub.fetch(new Request(ENDPOINT,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({statements:statements.map(({query,params})=>({query,params}))})}));
    const body=await r.json();
    if(!r.ok) throw new Error(body.error||'SQL operation failed');
    return body;
  }
}
export function mapNamespace(namespace) {
  if(!namespace || typeof namespace.getByName!=='function') throw new Error('Missing map Durable Object binding');
  return {idFromName: name=>name, get: name=>namespace.getByName(name)};
}
export function adaptEnv(env) {
  return {DB:new AzionGameDB(env.EMU_AZION_GAME_DB), MAP_ROOM:mapNamespace(env.EMU_AZION_MAP_ROOM)};
}
