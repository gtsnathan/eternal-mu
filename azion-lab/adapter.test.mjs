import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { initializeStorage, databaseRequest, AzionGameDB, mapNamespace } from './d1-adapter.mjs';

const db=new DatabaseSync(':memory:'); db.exec('PRAGMA foreign_keys=ON');
const storage={
  sql:{exec(query,...params){
    const stripped=query.trim().replace(/^--[^\n]*\n/g,'').trim();
    // Migrations are SQL scripts; they contain no bound parameters.
    if (/^(CREATE|ALTER|DROP)\b/i.test(stripped)&&!params.length){db.exec(query);return {toArray:()=>[],rowsWritten:0};}
    // Node's test driver binds numbered placeholders as named parameters.
    let values=params;
    if(/\?\d+/.test(query)){query=query.replace(/\?(\d+)/g,':p$1');values=[Object.fromEntries(params.map((v,i)=>['p'+(i+1),v]))];}
    const stmt=db.prepare(query);const rows=stmt.all(...values);
    const changes=/^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i.test(query)? Number(db.prepare('SELECT changes() AS n').get().n):0;
    return {toArray:()=>rows,rowsWritten:changes};
  }},
  transactionSync(fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
};
initializeStorage(storage);initializeStorage(storage);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM emu_schema_migrations').get().n,10);
assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get().n,13);
assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);

const bridge=new AzionGameDB({getByName(name){assert.equal(name,'eternal-mu-game-db-v1');return {fetch:req=>databaseRequest(storage,req)}}});
const user=await bridge.prepare('INSERT INTO accounts(username,email,pass_hash,terms_at,created_at) VALUES(?1,?2,?3,?4,?5) RETURNING id').bind('ficticio','test@example.invalid','not-a-real-password',0,0).first();
assert.equal(user.id,1);
const char=await bridge.prepare('INSERT INTO characters(account_id,name,class,hair_color,hair_style,str,agi,vit,ene,hp,mp,gold,map,x,y,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id').bind(1,'Laboratorio','dark_warrior',0,0,10,10,10,10,100,100,100,'valoria',0,0,0).first();
const item='INSERT INTO items(id,char_id,item_key,qty,slot) VALUES(?,?,?,?,?)';
const saved=await bridge.batch([bridge.prepare(item).bind('i1',char.id,'pot_hp',1,0),bridge.prepare(item).bind('i2',char.id,'pot_mp',1,1)]);
assert.deepEqual(saved.map(x=>x.meta.changes),[1,1]);
const before=await bridge.prepare('SELECT gold FROM characters WHERE id=?').bind(char.id).first();
await assert.rejects(bridge.batch([bridge.prepare('UPDATE characters SET gold=0 WHERE id=?').bind(char.id),bridge.prepare(item).bind('i3',char.id,'pot_hp',1,0)]));
const after=await bridge.prepare('SELECT gold FROM characters WHERE id=?').bind(char.id).first();
assert.equal(after.gold,before.gold);
assert.equal((await bridge.prepare('SELECT * FROM items').all()).results.length,2);
assert.equal(await bridge.prepare("SELECT id FROM items WHERE id='missing'").first(),null);
assert.equal((await bridge.prepare("UPDATE characters SET gold=1 WHERE id=?").bind(char.id).run()).meta.changes,1);
assert.equal((await databaseRequest(storage,new Request('https://public.example/query',{method:'POST'}))).status,404);
assert.deepEqual(mapNamespace({getByName:name=>({name})}).get('test',{locationHint:'sam'}),{name:'test'});
console.log('PASS: 10 migrations; 12 game tables; integrity; first/all/run; changes; atomic duplicate-key rollback; map namespace; private DB endpoint');
