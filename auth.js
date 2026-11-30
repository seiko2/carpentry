const encoder = new TextEncoder();
export function fail(message,status=400){throw Object.assign(new Error(message),{status});}
export function json(data,status=200,headers={}){
  return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
}
export async function hash(text){
  return hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
}
function hex(bytes){return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}
async function derive(password,salt){
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256));
}
function equal(a,b){let diff=a.length^b.length;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
export async function throttle(req,db,group,max,seconds){
  const now=Math.floor(Date.now()/1000);
  const window=Math.floor(now/seconds);
  const key=await hash(group+':'+window+':'+(req.headers.get('cf-connecting-ip')||'shared'));
  const row=await db.prepare('INSERT INTO limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count').bind(key,(window+1)*seconds).first();
  if(row.count===1) await db.prepare('DELETE FROM limits WHERE expires<=?').bind(now).run();
  if(row.count>max) fail('Too many requests. Please try again later.',429);
}
export async function auth(req,env,path){
  const db=env.DB;
  const cookie=(req.headers.get('cookie')||'').match(/(?:^|;\s*)dvd_session=([a-f0-9-]{36})/);
  const sid=cookie?await hash(cookie[1]):'';
  const now=Math.floor(Date.now()/1000);
  const current=await db.prepare('SELECT rotate FROM sessions,credentials WHERE sessions.hash=? AND sessions.expires>? AND credentials.id=1').bind(sid,now).first();
  const cookieOptions='; Path=/; HttpOnly; Secure; SameSite=Strict';
  if(path==='/api/admin/session' && req.method==='GET')return json({authenticated:!!current,rotate:!!current?.rotate});
  if(path==='/api/admin/login' && req.method==='POST'){
    await throttle(req,db,'login',15,900);
    const {username,password}=await req.json();
    if(typeof password!=='string'||password.length>256||username!=='seiko') fail('Sign-in details were incorrect.',401);
    let cred=await db.prepare('SELECT * FROM credentials WHERE id=1').first();
    if(!cred){
      if(!env.ADMIN_INITIAL_PASSWORD) fail('Admin setup is pending.',503);
      if(!equal(await hash(password),await hash(env.ADMIN_INITIAL_PASSWORD)))fail('Sign-in details were incorrect.',401);
      const salt=crypto.randomUUID();
      await db.prepare('INSERT OR IGNORE INTO credentials VALUES(1,?,?,1)').bind(salt,await derive(password,salt)).run();
      cred=await db.prepare('SELECT * FROM credentials WHERE id=1').first();
    }
    if(!equal(await derive(password,cred.salt),cred.digest))fail('Sign-in details were incorrect.',401);
    const token=crypto.randomUUID();
    const inserted=await db.prepare('INSERT INTO sessions(hash,expires) SELECT ?,? FROM credentials WHERE id=1 AND digest=?').bind(await hash(token),now+28800,cred.digest).run();
    if(!inserted.meta.changes)fail('Sign in again.',401);
    await db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now).run();
    return json({ok:true,rotate:!!cred.rotate},200,{'Set-Cookie':'dvd_session='+token+cookieOptions+'; Max-Age=28800'});
  }
  if(!current)fail('Sign in to continue.',401);
  if(path==='/api/admin/logout'&&req.method==='POST'){
    await db.prepare('DELETE FROM sessions WHERE hash=?').bind(sid).run();
    return json({ok:true},200,{'Set-Cookie':'dvd_session='+cookieOptions+'; Max-Age=0'});
  }
  if(path==='/api/admin/password'&&req.method==='POST'){
    await throttle(req,db,'password',10,900);
    const {current:old,password}=await req.json();
    if(typeof old!=='string'||old.length>256||typeof password!=='string'||password.length<12||password.length>256||old===password) fail('Choose a new password of 12–256 characters.');
    const cred=await db.prepare('SELECT * FROM credentials WHERE id=1').first();
    if(!equal(await derive(old,cred.salt),cred.digest))fail('Current password was incorrect.',403);
    const salt=crypto.randomUUID(),digest=await derive(password,salt);
    const [changed]=await db.batch([db.prepare('UPDATE credentials SET salt=?,digest=?,rotate=0 WHERE id=1 AND digest=?').bind(salt,digest,cred.digest),db.prepare('DELETE FROM sessions WHERE hash<>? AND EXISTS(SELECT 1 FROM credentials WHERE digest=?)').bind(sid,digest)]);
    if(!changed.meta.changes) fail('Sign in again.',409);
    return json({ok:true,rotate:false});
  }
  if(current.rotate)fail('Set a new admin password first.',403);
  return null;
}
