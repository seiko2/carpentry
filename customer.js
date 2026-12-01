import {hash,json,throttle} from './auth.js';

const choices={google:'GOOGLE',email:'EMAIL',twitter:'TWITTER'};
const account='/account/';
const callback='/api/customer/callback';
const options='; Path=/; Secure; HttpOnly; SameSite=Lax';
function cookie(req,name){return (req.headers.get('Cookie')||'').split('; ').find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';}
function setCookie(name,value,age){return name+'='+value+options+'; Max-Age='+age;}
function redirect(location,cookies=[]){
  const headers=new Headers({Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  for(const c of cookies)headers.append('Set-Cookie',c);
  return new Response(null,{status:303,headers});
}
function config(env){
  const domain=env.AUTH0_DOMAIN||'';
  if(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(domain)||!env.AUTH0_CLIENT_ID||!env.AUTH0_CLIENT_SECRET)return null;
  return 'https://'+domain;
}
async function challenge(value){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
async function session(db,identity,label,previous){
  const key=crypto.randomUUID();
  const now=Math.floor(Date.now()/1000);
  await db.batch([db.prepare('DELETE FROM customer_sessions WHERE expires<=? OR hash=?').bind(now,await hash(previous)),db.prepare('INSERT INTO customer_sessions VALUES(?,?,?,?)').bind(await hash(key),identity,label,now+86400*7)]);
  return setCookie('__Host-dvd_customer',key,604800);
}
export async function customer(req,env,path){
  const url=new URL(req.url),issuer=config(env);
  const previous=cookie(req,'__Host-dvd_customer');
  if(path==='/api/customer/session'&&req.method==='GET'){
    const user=previous?await env.DB.prepare('SELECT label FROM customer_sessions WHERE hash=? AND expires>?').bind(await hash(previous),Math.floor(Date.now()/1000)).first():null;
    const enabled=Object.keys(choices).filter(k=>issuer && env['AUTH0_CONNECTION_'+choices[k]]);
    return json({user,enabled});
  }
  if(path==='/api/customer/logout'&&req.method==='POST'){
    await env.DB.prepare('DELETE FROM customer_sessions WHERE hash=?').bind(await hash(previous)).run();
    return json({ok:true},200,{'Set-Cookie':setCookie('__Host-dvd_customer','',0)});
  }
  if(req.method!=='GET')return json({error:'Method unavailable.'},405);
  const provider=url.searchParams.get('provider');
  if(path==='/api/customer/chatgpt'){
    const id=req.headers.get('oai-authenticated-user-id');
    if(!id)return redirect('/signin-with-chatgpt?return_to='+encodeURIComponent('/api/customer/chatgpt'));
    return redirect(account,[await session(env.DB,'chatgpt:'+id,req.headers.get('oai-authenticated-user-email')||'ChatGPT customer',previous)]);
  }
  if(path==='/api/customer/start'){
    if(!issuer||!Object.hasOwn(choices,provider)||!env['AUTH0_CONNECTION_'+choices[provider]])return redirect(account+'?status=unavailable');
    await throttle(req,env.DB,'customer-login',30,300);
    const verifier=crypto.randomUUID()+crypto.randomUUID(),state=crypto.randomUUID();
    const query=new URLSearchParams({client_id:env.AUTH0_CLIENT_ID,response_type:'code',scope:'openid profile email',connection:env['AUTH0_CONNECTION_'+choices[provider]],redirect_uri:url.origin+callback,code_challenge:await challenge(verifier),code_challenge_method:'S256',state,prompt:'login'});
    return redirect(issuer+'/authorize?'+query,[setCookie('__Host-dvd_flow',state+'.'+verifier,600)]);
  }
  if(path===callback){
    const [state,verifier]=cookie(req,'__Host-dvd_flow').split('.');
    const clear=setCookie('__Host-dvd_flow','',0);
    const failure=()=>redirect(account+'?status=retry',[clear]);
    if(!issuer||!state||!verifier||url.searchParams.get('state')!==state||!url.searchParams.get('code'))return failure();
    try{
      const token=await fetch(issuer+'/oauth/token',{method:'POST',redirect:'error',body:new URLSearchParams({grant_type:'authorization_code',client_id:env.AUTH0_CLIENT_ID,client_secret:env.AUTH0_CLIENT_SECRET,redirect_uri:url.origin+callback,code:url.searchParams.get('code'),code_verifier:verifier})});
      if(!token.ok)return failure();
      const {access_token:access}=await token.json();if(!access)return failure();
      const info=await fetch(issuer+'/userinfo',{redirect:'error',headers:{Authorization:'Bearer '+access}});
      if(!info.ok)return failure();
      const u=await info.json();if(typeof u.sub!=='string'||!u.sub)return failure();
      const label=(u.email_verified===true && u.email)||u.name||u.nickname||'Workshop customer';
      return redirect(account,[clear,await session(env.DB,issuer+'|'+u.sub,String(label).slice(0,200),previous)]);
    }catch{return failure();}
  }
  return json({error:'Unknown sign-in route.'},404);
}
