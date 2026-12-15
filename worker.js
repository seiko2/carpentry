import {customer} from './customer.js';
import {shop,seed} from './shop.js';
import {auth,json,fail} from './auth.js';
import {admin} from './admin.js';
import {gmail} from './gmail.js';
import {asset} from './assets.js';

async function limitedRequest(req,limit){
  if(Number(req.headers.get('Content-Length'))>limit) fail('Request is too large.',413);
  const reader=req.body?.getReader();if(!reader)return req;
  const chunks=[];let size=0;
  for(;;){
    const {done,value}=await reader.read();if(done)break;
    size+=value.length;if(size>limit){await reader.cancel();fail('Request is too large.',413);}chunks.push(value);
  }
  return new Request(req.url,{method:req.method,headers:req.headers,body:new Blob(chunks)});
}
export default {async fetch(request,env){
  const {pathname:path,origin}=new URL(request.url);
  try{
    if(path==='/auth/callback'||path==='/auth/callback/'){
      return await customer(request,env,path);
    }
    if(!path.startsWith('/api/')){
      if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
      if(path.startsWith('/assets/uploads/')){
        const name=path.slice('/assets/uploads/'.length);
        if(!/^[a-zA-Z0-9._-]+$/.test(name))return new Response('Page not found',{status:404});
        const file=(await env.FILES.get('catalogue/'+name))||(await env.FILES.get(name));
        if(!file||!file.body)return new Response('Page not found',{status:404});
        const ext=name.split('.').pop().toLowerCase();
        const ct=ext==='png'?'image/png':ext==='webp'?'image/webp':'image/jpeg';
        return new Response(request.method==='HEAD'?null:file.body,{headers:{'Content-Type':ct,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
      }
      return asset(path,request.method);
    }
    if(request.method==='POST'||request.method==='PATCH'||request.method==='PUT'||request.method==='DELETE'){
      const source=request.headers.get('Origin');
      if(source && source!==origin)fail('Cross-site submission rejected.',403);
      if(!source && request.headers.get('sec-fetch-site')==='cross-site')fail('Cross-site submission rejected.',403);
      request=await limitedRequest(request,(path==='/api/quote'||path==='/api/design-brief'||path==='/api/admin/product-image')?4300000:65536);
    }
    if(path.startsWith('/api/customer/') && !['/api/customer/orders','/api/customer/quotes','/api/customer/claim','/api/customer/notifications','/api/customer/notifications/read'].includes(path))return await customer(request,env,path);
    if(path.startsWith('/api/gmail/'))return await gmail(request,env,path);
    if(path.startsWith('/api/admin/')){
      const result=await auth(request,env,path);if(result)return result;
      await seed(env.DB);
      return await admin(request,env,path);
    }
    await seed(env.DB);
    return await shop(request,env,path);
  }catch(error){
    if(!error.status && !(error instanceof SyntaxError))console.error('Workshop request failed:',path,error.name);
    return json({error:error.status?error.message:error instanceof SyntaxError?'Invalid request body.':'The workshop service could not complete this request.'},error.status|| (error instanceof SyntaxError?400:500));
  }
}};
