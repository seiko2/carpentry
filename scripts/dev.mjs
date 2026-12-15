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
await fs.mkdir(root+'/uploads/catalogue',{recursive:true});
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
  FILES:{
    put:async(k,data)=>{const p=path.resolve(root,'uploads',k);await fs.mkdir(path.dirname(p),{recursive:true});return fs.writeFile(p,data);},
    get:async k=>{try{return {body:await fs.readFile(path.resolve(root,'uploads',k))};}catch{return null;}},
    delete:k=>fs.rm(path.resolve(root,'uploads',k),{force:true})
  },
  ADMIN_INITIAL_PASSWORD:process.env.ADMIN_INITIAL_PASSWORD||'',
  GEMINI_API_KEY:process.env.GEMINI_API_KEY||'',
  APP_URL:process.env.APP_URL||'',
  GOOGLE_CLIENT_ID:process.env.GOOGLE_CLIENT_ID||'',
  GOOGLE_CLIENT_SECRET:process.env.GOOGLE_CLIENT_SECRET||'',
  AUTH0_DOMAIN:process.env.AUTH0_DOMAIN||'',
  AUTH0_CLIENT_ID:process.env.AUTH0_CLIENT_ID||'',
  AUTH0_CONNECTION_GOOGLE:process.env.AUTH0_CONNECTION_GOOGLE||'',
  AUTH0_CONNECTION_EMAIL:process.env.AUTH0_CONNECTION_EMAIL||'',
  AUTH0_CONNECTION_TWITTER:process.env.AUTH0_CONNECTION_TWITTER||''};
const args=process.argv.slice(2);
const option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const port=Number(option('--port',process.env.PORT||3000)),host=option('--host',process.env.HOST||'0.0.0.0');
http.createServer(async(req,res)=>{
  try{
    const proto=(req.headers['x-forwarded-proto']||'').split(',')[0].trim()||(req.headers.origin?.startsWith('https://')?'https':'http');
    const hostHeader=(req.headers['x-forwarded-host']||'').split(',')[0].trim()||req.headers.host||('localhost:'+port);
    const url=proto+'://'+hostHeader+req.url;
    const headers=new Headers(req.headers);
    for(const name of [...headers.keys()])if(name.startsWith('oai-authenticated-'))headers.delete(name);
    headers.set('cf-connecting-ip',req.socket.remoteAddress||'local');
    const request=new Request(url,{headers,method:req.method,...(['GET','HEAD'].includes(req.method)?{}:{body:req,duplex:'half'})});
    const result=await worker.fetch(request,env);
    const outHeaders=Object.fromEntries(result.headers);
    const setCookies=result.headers.getSetCookie?.();
    if(setCookies?.length)outHeaders['set-cookie']=setCookies;
    res.writeHead(result.status,outHeaders);res.end(Buffer.from(await result.arrayBuffer()));
  }catch{res.writeHead(500);res.end();}
}).listen(port,host,()=>console.log('Workshop preview listening on http://'+host+':'+port));
