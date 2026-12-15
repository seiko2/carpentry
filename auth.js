const encoder = new TextEncoder();
const MAX_LOGIN_ATTEMPTS = 3;
const LOGIN_LOCK_SECONDS = 900;
const DEFAULT_CREDENTIAL = {
  salt: 'dvd-workshop-seiko-v1',
  digest: 'a9e67076cb2afcb3041a83b1306eab94b65e1bdac7e785a72f49f29a04207e6b'
};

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

async function loginFailureKey(req){
  return hash('admin-login-fail:'+(req.headers.get('cf-connecting-ip')||'shared'));
}

async function getLoginStatus(req,db,now){
  const key=await loginFailureKey(req);
  const row=await db.prepare('SELECT count,expires FROM limits WHERE key=? AND expires>?').bind(key,now).first();
  const count=row?row.count:0;
  const attemptsRemaining=Math.max(0,MAX_LOGIN_ATTEMPTS-count);
  const locked=count>=MAX_LOGIN_ATTEMPTS;
  const retryAfter=locked&&row?Math.max(1,row.expires-now):0;
  return {key,count,attemptsRemaining,locked,retryAfter};
}

async function recordFailedLogin(key,db,now){
  const nextExpiry=now+LOGIN_LOCK_SECONDS;
  const row=await db.prepare(
    'INSERT INTO limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN limits.expires<=? THEN 1 ELSE limits.count+1 END, expires=CASE WHEN limits.expires<=? THEN ? ELSE limits.expires END RETURNING count,expires'
  ).bind(key,nextExpiry,now,now,nextExpiry).first();
  const attemptsRemaining=Math.max(0,MAX_LOGIN_ATTEMPTS-row.count);
  const locked=row.count>=MAX_LOGIN_ATTEMPTS;
  const retryAfter=locked?Math.max(1,row.expires-now):0;
  return {count:row.count,attemptsRemaining,locked,retryAfter};
}

function lockMessage(retryAfter){
  const mins=Math.max(1,Math.ceil(retryAfter/60));
  return `Maximum login attempts (${MAX_LOGIN_ATTEMPTS}) reached. Admin login is locked for ${mins} minute${mins===1?'':'s'}.`;
}

export async function auth(req,env,path){
  const db=env.DB;
  const cookie=(req.headers.get('cookie')||'').match(/(?:^|;\s*)dvd_session=([a-f0-9-]{36})/);
  const bearer=(req.headers.get('authorization')||'').match(/^Bearer\s+([a-f0-9-]{36})$/i);
  const rawToken=cookie?.[1]||bearer?.[1]||'';
  const sid=rawToken?await hash(rawToken):'';
  const now=Math.floor(Date.now()/1000);
  const current=await db.prepare('SELECT rotate FROM sessions,credentials WHERE sessions.hash=? AND sessions.expires>? AND credentials.id=1').bind(sid,now).first();
  const isHttps=req.url.startsWith('https://');
  const cookieOptions='; Path=/; HttpOnly'+(isHttps?'; Secure; SameSite=None; Partitioned':'; SameSite=Lax');

  if(path==='/api/admin/session' && req.method==='GET'){
    const lock=await getLoginStatus(req,db,now);
    return json({
      authenticated:!!current,
      rotate:!!current?.rotate,
      maxAttempts:MAX_LOGIN_ATTEMPTS,
      attemptsRemaining:lock.attemptsRemaining,
      locked:lock.locked,
      retryAfter:lock.retryAfter
    });
  }

  if(path==='/api/admin/login' && req.method==='POST'){
    const status=await getLoginStatus(req,db,now);
    if(status.locked){
      return json({
        error:lockMessage(status.retryAfter),
        locked:true,
        attemptsRemaining:0,
        maxAttempts:MAX_LOGIN_ATTEMPTS,
        retryAfter:status.retryAfter
      },429);
    }

    let body;
    try{body=await req.json();}catch{fail('Invalid login submission.',400);}
    if(!body||typeof body!=='object'||Array.isArray(body))fail('Invalid login submission.',400);
    const {username,password}=body;

    const failLogin=async()=>{
      const next=await recordFailedLogin(status.key,db,now);
      const msg=next.locked
        ?lockMessage(next.retryAfter)
        :`Sign-in details were incorrect. ${next.attemptsRemaining} attempt${next.attemptsRemaining===1?'':'s'} remaining.`;
      return json({
        error:msg,
        locked:next.locked,
        attemptsRemaining:next.attemptsRemaining,
        maxAttempts:MAX_LOGIN_ATTEMPTS,
        retryAfter:next.retryAfter
      },next.locked?429:401);
    };

    if(typeof username!=='string'||typeof password!=='string'||username.includes('\0')||password.includes('\0')||password.length>256||username!=='seiko'){
      return failLogin();
    }

    let cred=await db.prepare('SELECT * FROM credentials WHERE id=1').first();
    if(!cred){
      if(env.ADMIN_INITIAL_PASSWORD){
        if(!equal(await hash(password),await hash(env.ADMIN_INITIAL_PASSWORD)))return failLogin();
        const salt=crypto.randomUUID();
        await db.prepare('INSERT OR IGNORE INTO credentials VALUES(1,?,?,1)').bind(salt,await derive(password,salt)).run();
      }else{
        if(!equal(await derive(password,DEFAULT_CREDENTIAL.salt),DEFAULT_CREDENTIAL.digest))return failLogin();
        await db.prepare('INSERT OR IGNORE INTO credentials VALUES(1,?,?,0)').bind(DEFAULT_CREDENTIAL.salt,DEFAULT_CREDENTIAL.digest).run();
      }
      cred=await db.prepare('SELECT * FROM credentials WHERE id=1').first();
    }else{
      if(!equal(await derive(password,cred.salt),cred.digest))return failLogin();
    }

    await db.prepare('DELETE FROM limits WHERE key=?').bind(status.key).run();
    const token=crypto.randomUUID();
    const inserted=await db.prepare('INSERT INTO sessions(hash,expires) SELECT ?,? FROM credentials WHERE id=1 AND digest=?').bind(await hash(token),now+28800,cred.digest).run();
    if(!inserted.meta.changes)fail('Sign in again.',401);
    await db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now).run();
    return json({ok:true,token,rotate:!!cred.rotate,attemptsRemaining:MAX_LOGIN_ATTEMPTS,maxAttempts:MAX_LOGIN_ATTEMPTS},200,{'Set-Cookie':'dvd_session='+token+cookieOptions+'; Max-Age=28800'});
  }

  if(!current)fail('Sign in to continue.',401);
  if(path==='/api/admin/logout'&&req.method==='POST'){
    await db.prepare('DELETE FROM sessions WHERE hash=?').bind(sid).run();
    return json({ok:true},200,{'Set-Cookie':'dvd_session='+cookieOptions+'; Max-Age=0'});
  }
  if(path==='/api/admin/password'&&req.method==='POST'){
    await throttle(req,db,'password',10,900);
    let body;
    try{body=await req.json();}catch{fail('Invalid request body.',400);}
    if(!body||typeof body!=='object'||Array.isArray(body))fail('Invalid request body.',400);
    const {current:old,password}=body;
    if(typeof old!=='string'||old.includes('\0')||old.length>256||typeof password!=='string'||password.includes('\0')||password.length<12||password.length>256||old===password) fail('Choose a new password of 12–256 characters.');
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
