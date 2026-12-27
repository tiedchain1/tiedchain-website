import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const root=process.cwd();
export function database(filename=':memory:'){
  const sqlite=new DatabaseSync(filename);
  sqlite.exec(readFileSync(resolve(root,'migrations/0001_accounts.sql'),'utf8'));
  if(sqlite.prepare("PRAGMA table_info(tc_accounts)").all().some(c=>c.name==='google_id')){
    sqlite.exec('BEGIN IMMEDIATE');
    try{
      sqlite.exec(readFileSync(resolve(root,'migrations/0002_providers.sql'),'utf8'));
      sqlite.exec('COMMIT');
    }catch(error){sqlite.exec('ROLLBACK');throw error}
  }
  sqlite.exec(readFileSync(resolve(root,'migrations/0003_preview.sql'),'utf8'));
  const stmt=(raw,args=[])=>({
    bind:(...values)=>stmt(raw,values),
    first:()=>raw.get(...args)??null,
    all:()=>({results:raw.all(...args)}),
    run:()=>({meta:raw.run(...args)})
  });
  return {prepare:q=>stmt(sqlite.prepare(q)),batch:list=>{
    sqlite.exec('BEGIN IMMEDIATE');
    try{const values=list.map(s=>s.run());sqlite.exec('COMMIT');return values}
    catch(e){sqlite.exec('ROLLBACK');throw e}
  },close:()=>sqlite.close()};
}
