// Local preview uses SQLite and filesystem storage. Hosted requests use D1 and R2.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import './build.mjs';
import {pathToFileURL} from 'node:url';
const {default:worker}=await import(pathToFileURL(path.resolve('dist/server/index.js')));
const root=path.resolve('.local');
await fs.mkdir(root+'/uploads',{recursive:true});
const sql=new DatabaseSync(root+'/workshop.db');
sql.exec('PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)');
for(const f of (await fs.readdir('drizzle')).filter(x=>x.endsWith('.sql')).sort()){
  if(sql.prepare('SELECT name FROM local_migrations WHERE name=?').get(f))continue;
  sql.exec('BEGIN');
  try{sql.exec(await fs.readFile('drizzle/'+f,'utf8'));sql.prepare('INSERT INTO local_migrations VALUES(?)').run(f);sql.exec('COMMIT');}catch(e){sql.exec('ROLLBACK');throw e;}
}
function statement(query,args=[]){
  const s=sql.prepare(query);
  return {bind:(...next)=>statement(query,next),first:()=>s.get(...args)||null,all:()=>({results:s.all(...args)}),run:()=>({meta:s.run(...args)})};
}
const env={DB:{prepare:statement,batch:statements=>{sql.exec('BEGIN');try{const values=statements.map(s=>s.run());sql.exec('COMMIT');return values;}catch(e){sql.exec('ROLLBACK');throw e;}}},
  FILES:{put:(k,data)=>fs.writeFile(root+'/uploads/'+k,data),get:async k=>({body:await fs.readFile(root+'/uploads/'+k)}),delete:k=>fs.rm(root+'/uploads/'+k,{force:true})},
  ADMIN_INITIAL_PASSWORD:process.env.ADMIN_INITIAL_PASSWORD||randomUUID()};
const args=process.argv.slice(2);
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const port=Number(option('--port',process.env.PORT||3000)),host=option('--host',process.env.HOST||'127.0.0.1');
http.createServer(async(req,res)=>{
  try{
    const url='http://'+req.headers.host+req.url;
    const headers=new Headers(req.headers);
    for(const name of [...headers.keys()])if(name.startsWith('oai-authenticated-'))headers.delete(name);
    headers.set('cf-connecting-ip',req.socket.remoteAddress||'local');
    const request=new Request(url,{headers,method:req.method,...(['GET','HEAD'].includes(req.method)?{}:{body:req,duplex:'half'})});
    const result=await worker.fetch(request,env);
    res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500);res.end();}
}).listen(port,host,()=>console.log('Workshop preview listening on http://'+host+':'+port));
