import {hash,json,throttle} from './auth.js';

const choices={google:'GOOGLE',email:'EMAIL',twitter:'TWITTER'};
const account='/account/';
const callback='/api/customer/callback';
const googleCallback='/auth/callback';
const STATE_COOKIE='oauth_state_nonce';
const SESSION_COOKIE='__Host-dvd_customer';
const LOCAL_SESSION_COOKIE='dvd_customer';
const STATE_TTL_MS=10*60*1000;
const MAX_PENDING_STATES=1000;
const stateStore=(globalThis.__googleOAuthStates??=new Map());

function cookie(req,name){return (req.headers.get('Cookie')||'').split('; ').find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';}
function cookieAttrs(isHttps,path='/'){
  return `; Path=${path}; HttpOnly; SameSite=${isHttps?'None; Secure':'Lax'}`;
}
function setCookie(name,value,age,isHttps=true,path='/'){
  return `${name}=${value}${cookieAttrs(isHttps,path)}; Max-Age=${age}`;
}
function redirect(location,cookies=[]){
  const headers=new Headers({Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  for(const c of cookies)headers.append('Set-Cookie',c);
  return new Response(null,{status:303,headers});
}
function htmlResponse(html,status=200,cookies=[]){
  const headers=new Headers({'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  for(const c of cookies)headers.append('Set-Cookie',c);
  return new Response(html,{status,headers});
}
function config(env){
  const domain=env.AUTH0_DOMAIN||'';
  if(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(domain)||!env.AUTH0_CLIENT_ID)return null;
  return 'https://'+domain;
}
const GOOGLE_CID_RE=/^[0-9]+-[a-z0-9_.-]+\.apps\.googleusercontent\.com$/i;
function directGoogleRaw(env){
  const clientId=String(env.GOOGLE_CLIENT_ID??(typeof process!=='undefined'?process.env?.GOOGLE_CLIENT_ID:'')??'').trim();
  const clientSecret=String(env.GOOGLE_CLIENT_SECRET??(typeof process!=='undefined'?process.env?.GOOGLE_CLIENT_SECRET:'')??'').trim();
  return {clientId,clientSecret};
}
function directGoogleConfig(env){
  const {clientId,clientSecret}=directGoogleRaw(env);
  if(!clientId||!clientSecret||!GOOGLE_CID_RE.test(clientId))return null;
  return {clientId,clientSecret};
}
function getAppOrigin(env,reqUrl){
  const raw=String(env.APP_URL??(typeof process!=='undefined'?process.env?.APP_URL:'')??'').trim().replace(/\/+$/,'');
  if(raw&&raw!=='MY_APP_URL'){
    try{return new URL(raw).origin;}catch{}
  }
  return new URL(reqUrl).origin;
}
async function challenge(value){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function timingSafeEqualStr(a,b){
  const ab=new TextEncoder().encode(a),bb=new TextEncoder().encode(b);
  if(ab.length!==bb.length)return false;
  let diff=0;
  for(let i=0;i<ab.length;i++)diff|=ab[i]^bb[i];
  return diff===0;
}
async function createGoogleState(){
  const now=Date.now();
  for(const [k,v] of stateStore.entries()){
    if(v.expiresAt<=now)stateStore.delete(k);
  }
  while(stateStore.size>=MAX_PENDING_STATES){
    const oldest=stateStore.keys().next().value;
    if(!oldest)break;
    stateStore.delete(oldest);
  }
  const state=crypto.randomUUID()+crypto.randomUUID().replaceAll('-','');
  const nonce=crypto.randomUUID()+crypto.randomUUID().replaceAll('-','');
  const verifier=crypto.randomUUID()+crypto.randomUUID();
  stateStore.set(state,{nonceHash:await hash(nonce),verifier,expiresAt:now+STATE_TTL_MS});
  return {state,nonce,verifier};
}
async function consumeGoogleState(incomingState,cookieNonce){
  if(!incomingState||!cookieNonce)return null;
  const entry=stateStore.get(incomingState);
  if(!entry)return null;
  stateStore.delete(incomingState);
  if(entry.expiresAt<=Date.now())return null;
  const actualHash=await hash(cookieNonce);
  if(!timingSafeEqualStr(entry.nonceHash,actualHash))return null;
  return entry;
}
function renderOAuthCallbackHtml(success,errorMessage){
  const payload=success?{type:'OAUTH_AUTH_SUCCESS'}:{type:'OAUTH_AUTH_ERROR',error:errorMessage||'Google sign-in failed.'};
  const safeJson=JSON.stringify(payload).replace(/</g,'\\u003c');
  const statusText=success
    ?'Signed in to DVD Furniture Workshop. This window will close automatically.'
    :'Google sign-in could not be completed. You can close this window and try again.';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sign-in · DVD Furniture Workshop</title></head>
<body style="font-family:system-ui,sans-serif;padding:2rem;text-align:center;color:#1b1814;background:#f7f2e7;">
<script>
(function(){
  var msg=${safeJson};
  if(window.opener){
    window.opener.postMessage(msg,window.location.origin);
    window.close();
  }else{
    window.location.href='/account/'+(msg.type==='OAUTH_AUTH_SUCCESS'?'':'?status=retry');
  }
})();
</script>
<p>${statusText}</p>
</body></html>`;
}
async function session(db,identity,label,previous,isHttps=true){
  const key=crypto.randomUUID();
  const now=Math.floor(Date.now()/1000);
  await db.batch([db.prepare('DELETE FROM customer_sessions WHERE expires<=? OR hash=?').bind(now,await hash(previous)),db.prepare('INSERT INTO customer_sessions VALUES(?,?,?,?)').bind(await hash(key),identity,label,now+86400*7)]);
  return setCookie(isHttps?SESSION_COOKIE:LOCAL_SESSION_COOKIE,key,604800,isHttps,'/');
}
const FIREBASE_PROJECT_ID='gen-lang-client-0030166188';
const FIREBASE_JWK_URL='https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let cachedJwks=null,cachedJwksAt=0;

function b64UrlDecode(str){
  const pad='='.repeat((4-(str.length%4))%4);
  const bin=atob(str.replaceAll('-','+').replaceAll('_','/')+pad);
  const out=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);
  return out;
}

async function getFirebaseJwks(){
  if(cachedJwks && Date.now()-cachedJwksAt<3600*1000)return cachedJwks;
  const res=await fetch(FIREBASE_JWK_URL);
  if(!res.ok)throw new Error('Could not load Firebase signing keys.');
  const data=await res.json();
  cachedJwks=data.keys||[];
  cachedJwksAt=Date.now();
  return cachedJwks;
}

async function verifyFirebaseIdToken(idToken,projectId=FIREBASE_PROJECT_ID){
  if(typeof idToken!=='string'||idToken.split('.').length!==3)throw new Error('Invalid Firebase token.');
  const [hdrB64,payB64,sigB64]=idToken.split('.');
  const header=JSON.parse(new TextDecoder().decode(b64UrlDecode(hdrB64)));
  const payload=JSON.parse(new TextDecoder().decode(b64UrlDecode(payB64)));
  if(header.alg!=='RS256'||!header.kid)throw new Error('Unsupported token signature.');
  const nowSec=Math.floor(Date.now()/1000);
  if(payload.aud!==projectId)throw new Error('Invalid token audience.');
  if(payload.iss!=='https://securetoken.google.com/'+projectId)throw new Error('Invalid token issuer.');
  if(!payload.sub||typeof payload.sub!=='string')throw new Error('Missing token subject.');
  if(typeof payload.exp!=='number'||payload.exp<=nowSec)throw new Error('Expired token.');
  const keys=await getFirebaseJwks();
  const jwk=keys.find(k=>k.kid===header.kid);
  if(!jwk)throw new Error('Matching Firebase signing key not found.');
  const cryptoKey=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  const valid=await crypto.subtle.verify('RSASSA-PKCS1-v1_5',cryptoKey,b64UrlDecode(sigB64),new TextEncoder().encode(hdrB64+'.'+payB64));
  if(!valid)throw new Error('Invalid token signature.');
  return payload;
}

export async function customer(req,env,path){
  const url=new URL(req.url),issuer=config(env),google=directGoogleConfig(env);
  const appOrigin=getAppOrigin(env,req.url);
  const isHttps=url.protocol==='https:';
  const flowCookie=isHttps?'__Host-dvd_flow':'dvd_flow';
  const previous=cookie(req,isHttps?SESSION_COOKIE:LOCAL_SESSION_COOKIE)||cookie(req,isHttps?LOCAL_SESSION_COOKIE:SESSION_COOKIE);

  if(path==='/api/customer/session'&&req.method==='GET'){
    const sess=previous?await env.DB.prepare('SELECT identity,label FROM customer_sessions WHERE hash=? AND expires>?').bind(await hash(previous),Math.floor(Date.now()/1000)).first():null;
    let user=null;
    if(sess){
      if(sess.identity.startsWith('local|')){
        const acct=await env.DB.prepare('SELECT id,name,email,location,whatsapp FROM customer_accounts WHERE id=?').bind(sess.identity.slice(6)).first();
        if(acct){
          user={id:acct.id,identity:sess.identity,label:sess.label,name:acct.name,email:acct.email,location:acct.location,whatsapp:acct.whatsapp};
        }
      }
      if(!user){
        const emailMatch=sess.label.match(/\(([^)]+)\)/);
        const parsedEmail=emailMatch?emailMatch[1]:(sess.label.includes('@')?sess.label:'');
        const parsedName=emailMatch?sess.label.slice(0,emailMatch.index).trim():sess.label.split(' (')[0];
        user={identity:sess.identity,label:sess.label,name:parsedName||'Workshop Client',email:parsedEmail,location:'',whatsapp:''};
      }
    }
    const rawGoogle=directGoogleRaw(env);
    const invalidGoogleId=Boolean(rawGoogle.clientId&&!GOOGLE_CID_RE.test(rawGoogle.clientId));
    const enabled=Object.keys(choices).filter(k=>(k==='google'&&google)||(issuer&&env['AUTH0_CONNECTION_'+choices[k]]));
    return json({user,enabled,directGoogle:Boolean(google),invalidGoogleId});
  }
  if(path==='/api/customer/firebase-session'&&req.method==='POST'){
    const reqOrigin=req.headers.get('Origin');
    if(reqOrigin&&reqOrigin!==appOrigin&&reqOrigin!==url.origin)return json({error:'Forbidden origin.'},403);
    const body=await req.json().catch(()=>({}));
    try{
      const payload=await verifyFirebaseIdToken(body.idToken,env.FIREBASE_PROJECT_ID||FIREBASE_PROJECT_ID);
      const email=String(payload.email||'').trim().toLowerCase();
      const name=String(payload.name||email.split('@')[0]||'Workshop Client').trim().slice(0,120);
      const label=email?`${name} (${email})`:name;
      const sessionCookie=await session(env.DB,'firebase|'+payload.sub,label.slice(0,200),previous,isHttps);
      return json({ok:true,user:{uid:payload.sub,identity:'firebase|'+payload.sub,name,email,label}},200,{'Set-Cookie':sessionCookie});
    }catch(err){
      return json({error:err instanceof Error?err.message:'Could not verify Google session.'},401);
    }
  }
  if(path==='/api/customer/profile'&&req.method==='POST'){
    const reqOrigin=req.headers.get('Origin');
    if(reqOrigin&&reqOrigin!==appOrigin&&reqOrigin!==url.origin)return json({error:'Forbidden origin.'},403);
    const sess=previous?await env.DB.prepare('SELECT identity,label FROM customer_sessions WHERE hash=? AND expires>?').bind(await hash(previous),Math.floor(Date.now()/1000)).first():null;
    if(!sess)return json({error:'Sign in required.'},401);
    const body=await req.json().catch(()=>({}));
    const name=String(body.name||'').trim();
    const location=String(body.location||'').trim();
    const whatsapp=String(body.whatsapp||'').trim();
    const password=String(body.password||'');
    if(!name||name.length>120)return json({error:'Enter your full name.'},400);
    if(!location||location.length>160)return json({error:'Enter your delivery location.'},400);
    if(!whatsapp||whatsapp.length>40)return json({error:'Enter your WhatsApp phone number.'},400);

    if(sess.identity.startsWith('local|')){
      const acctId=sess.identity.slice(6);
      if(password){
        if(password.length<8||password.length>256)return json({error:'Password must be at least 8 characters.'},400);
        const passwordHash=await hash(password);
        await env.DB.prepare('UPDATE customer_accounts SET name=?,location=?,whatsapp=?,password_hash=? WHERE id=?').bind(name,location,whatsapp,passwordHash,acctId).run();
      }else{
        await env.DB.prepare('UPDATE customer_accounts SET name=?,location=?,whatsapp=? WHERE id=?').bind(name,location,whatsapp,acctId).run();
      }
      const acct=await env.DB.prepare('SELECT email FROM customer_accounts WHERE id=?').bind(acctId).first();
      const newLabel=name+' ('+(acct?.email||'')+')';
      await env.DB.prepare('UPDATE customer_sessions SET label=? WHERE hash=?').bind(newLabel,await hash(previous)).run();
    }else{
      const emailMatch=sess.label.match(/\(([^)]+)\)/);
      const existingEmail=emailMatch?emailMatch[1]:'';
      const newLabel=existingEmail?`${name} (${existingEmail})`:name;
      await env.DB.prepare('UPDATE customer_sessions SET label=? WHERE hash=?').bind(newLabel.slice(0,200),await hash(previous)).run();
    }
    return json({ok:true});
  }
  if(path==='/api/customer/logout'&&req.method==='POST'){
    const reqOrigin=req.headers.get('Origin');
    if(reqOrigin&&reqOrigin!==appOrigin&&reqOrigin!==url.origin)return json({error:'Forbidden origin.'},403);
    await env.DB.prepare('DELETE FROM customer_sessions WHERE hash=?').bind(await hash(previous)).run();
    return json({ok:true},200,{'Set-Cookie':setCookie(isHttps?SESSION_COOKIE:LOCAL_SESSION_COOKIE,'',0,isHttps,'/')});
  }
  if(path==='/api/customer/signup'&&req.method==='POST'){
    const reqOrigin=req.headers.get('Origin');
    if(reqOrigin&&reqOrigin!==appOrigin&&reqOrigin!==url.origin)return json({error:'Forbidden origin.'},403);
    const body=await req.json().catch(()=>({}));
    const name=String(body.name||'').trim();
    const email=String(body.email||'').trim().toLowerCase();
    const location=String(body.location||'').trim();
    const whatsapp=String(body.whatsapp||'').trim();
    const password=String(body.password||'');
    if(!name||name.length>120)return json({error:'Enter your full name.'},400);
    if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>160)return json({error:'Enter a valid email address.'},400);
    if(!location||location.length>160)return json({error:'Enter your delivery location.'},400);
    if(!whatsapp||whatsapp.length>40)return json({error:'Enter your WhatsApp phone number.'},400);
    if(!password||password.length<8||password.length>256)return json({error:'Password must be at least 8 characters.'},400);

    const existing=await env.DB.prepare('SELECT id FROM customer_accounts WHERE email=?').bind(email).first();
    if(existing)return json({error:'An account with that email already exists. Sign in instead.'},409);

    const id=crypto.randomUUID();
    const passwordHash=await hash(password);
    const created=new Date().toISOString();
    await env.DB.prepare('INSERT INTO customer_accounts VALUES(?,?,?,?,?,?,?)').bind(id,email,name,location,whatsapp,passwordHash,created).run();
    const sessionCookie=await session(env.DB,'local|'+id,name+' ('+email+')',previous,isHttps);
    return json({ok:true},201,{'Set-Cookie':sessionCookie});
  }
  if(path==='/api/customer/signin'&&req.method==='POST'){
    const reqOrigin=req.headers.get('Origin');
    if(reqOrigin&&reqOrigin!==appOrigin&&reqOrigin!==url.origin)return json({error:'Forbidden origin.'},403);
    const body=await req.json().catch(()=>({}));
    const username=String(body.username||body.email||'').trim().toLowerCase();
    const password=String(body.password||'');
    if(!username||!password)return json({error:'Enter your email and password.'},400);

    const acct=await env.DB.prepare('SELECT id,name,email,password_hash FROM customer_accounts WHERE email=?').bind(username).first();
    if(!acct||acct.password_hash!==await hash(password)){
      return json({error:'Incorrect email or password.'},401);
    }
    const sessionCookie=await session(env.DB,'local|'+acct.id,acct.name+' ('+acct.email+')',previous,isHttps);
    return json({ok:true},200,{'Set-Cookie':sessionCookie});
  }
  if(req.method!=='GET')return json({error:'Method unavailable.'},405);

  if(path==='/api/customer/google/url'){
    const rawGoogle=directGoogleRaw(env);
    if(rawGoogle.clientId&&!GOOGLE_CID_RE.test(rawGoogle.clientId)){
      return json({error:'GOOGLE_CLIENT_ID must be a Google Cloud OAuth Client ID ending in .apps.googleusercontent.com (not an Auth0 Client ID).'},400);
    }
    if(!google)return json({error:'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in Settings > Secrets.'},400);
    await throttle(req,env.DB,'customer-login',30,300);
    const {state,nonce,verifier}=await createGoogleState();
    const redirectUri=appOrigin+googleCallback;
    const query=new URLSearchParams({
      client_id:google.clientId,
      redirect_uri:redirectUri,
      response_type:'code',
      scope:'openid email profile',
      state,
      code_challenge:await challenge(verifier),
      code_challenge_method:'S256',
      prompt:'select_account'
    });
    return json(
      {url:'https://accounts.google.com/o/oauth2/v2/auth?'+query},
      200,
      {'Set-Cookie':setCookie(STATE_COOKIE,nonce,600,isHttps,googleCallback)}
    );
  }

  if(path===googleCallback||path===googleCallback+'/'){
    const errParam=url.searchParams.get('error');
    const code=url.searchParams.get('code');
    const state=url.searchParams.get('state');
    const stateNonce=cookie(req,STATE_COOKIE);
    const clearNonce=setCookie(STATE_COOKIE,'',0,isHttps,googleCallback);
    const entry=await consumeGoogleState(state,stateNonce);
    if(errParam||!code||!entry){
      return htmlResponse(renderOAuthCallbackHtml(false,errParam||'Invalid sign-in state.'),400,[clearNonce]);
    }
    if(!google){
      return htmlResponse(renderOAuthCallbackHtml(false,'Google Sign-In is not configured.'),500,[clearNonce]);
    }
    try{
      const tokenRes=await fetch('https://oauth2.googleapis.com/token',{
        method:'POST',
        headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},
        body:new URLSearchParams({
          grant_type:'authorization_code',
          client_id:google.clientId,
          client_secret:google.clientSecret,
          code,
          redirect_uri:appOrigin+googleCallback,
          code_verifier:entry.verifier
        })
      });
      const tokenData=await tokenRes.json().catch(()=>({}));
      if(!tokenRes.ok||!tokenData.access_token){
        return htmlResponse(renderOAuthCallbackHtml(false,'Could not verify your Google sign-in.'),500,[clearNonce]);
      }
      const infoRes=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{
        headers:{Authorization:'Bearer '+tokenData.access_token,Accept:'application/json'}
      });
      const u=await infoRes.json().catch(()=>({}));
      if(!infoRes.ok||typeof u.sub!=='string'||!u.sub){
        return htmlResponse(renderOAuthCallbackHtml(false,'Could not load your Google account profile.'),500,[clearNonce]);
      }
      const label=(u.email_verified===true&&u.email)||u.name||'Google customer';
      const sessionCookie=await session(env.DB,'google|'+u.sub,String(label).slice(0,200),previous,isHttps);
      return htmlResponse(renderOAuthCallbackHtml(true),200,[clearNonce,sessionCookie]);
    }catch{
      return htmlResponse(renderOAuthCallbackHtml(false,'Google authentication encountered a temporary error.'),500,[clearNonce]);
    }
  }

  const provider=url.searchParams.get('provider');
  if(path==='/api/customer/chatgpt'){
    const id=req.headers.get('oai-authenticated-user-id');
    if(!id)return redirect('/signin-with-chatgpt?return_to='+encodeURIComponent('/api/customer/chatgpt'));
    return redirect(account,[await session(env.DB,'chatgpt:'+id,req.headers.get('oai-authenticated-user-email')||'ChatGPT customer',previous,isHttps)]);
  }
  if(path==='/api/customer/start'){
    if(!issuer||!Object.hasOwn(choices,provider)||!env['AUTH0_CONNECTION_'+choices[provider]])return redirect(account+'?status=unavailable');
    await throttle(req,env.DB,'customer-login',30,300);
    const verifier=crypto.randomUUID()+crypto.randomUUID(),state=crypto.randomUUID();
    const query=new URLSearchParams({client_id:env.AUTH0_CLIENT_ID,response_type:'code',scope:'openid profile email',connection:env['AUTH0_CONNECTION_'+choices[provider]],redirect_uri:appOrigin+callback,code_challenge:await challenge(verifier),code_challenge_method:'S256',state,prompt:'login'});
    return redirect(issuer+'/authorize?'+query,[setCookie(flowCookie,state+'.'+verifier,600,isHttps,'/')]);
  }
  if(path===callback){
    const [state,verifier]=cookie(req,flowCookie).split('.');
    const clear=setCookie(flowCookie,'',0,isHttps,'/');
    const failure=()=>redirect(account+'?status=retry',[clear]);
    if(!issuer||!state||!verifier||url.searchParams.get('state')!==state||!url.searchParams.get('code'))return failure();
    try{
      const token=await fetch(issuer+'/oauth/token',{method:'POST',redirect:'error',body:new URLSearchParams({grant_type:'authorization_code',client_id:env.AUTH0_CLIENT_ID,redirect_uri:appOrigin+callback,code:url.searchParams.get('code'),code_verifier:verifier})});
      if(!token.ok)return failure();
      const {access_token:access}=await token.json();if(!access)return failure();
      const info=await fetch(issuer+'/userinfo',{redirect:'error',headers:{Authorization:'Bearer '+access}});
      if(!info.ok)return failure();
      const u=await info.json();if(typeof u.sub!=='string'||!u.sub)return failure();
      const label=(u.email_verified===true && u.email)||u.name||u.nickname||'Workshop customer';
      return redirect(account,[clear,await session(env.DB,issuer+'|'+u.sub,String(label).slice(0,200),previous,isHttps)]);
    }catch{return failure();}
  }
  return json({error:'Unknown sign-in route.'},404);
}
