const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const GMAIL_BASE='https://gmail.googleapis.com/gmail/v1/users/me';
const SAFE_ID=/^[a-zA-Z0-9_-]{4,128}$/;

function bearerToken(req){
  const auth=req.headers.get('Authorization')||'';
  if(!auth.startsWith('Bearer '))return '';
  return auth.slice(7).trim();
}

function decodeBase64Url(input){
  if(typeof input!=='string'||!input)return '';
  const pad=input.length%4===0?'':'='.repeat(4-(input.length%4));
  const b64=input.replaceAll('-','+').replaceAll('_','/')+pad;
  const bin=atob(b64);
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return new TextDecoder('utf-8',{fatal:false}).decode(bytes);
}

function encodeBase64Url(str){
  const bytes=new TextEncoder().encode(str);
  let bin='';
  for(const b of bytes)bin+=String.fromCharCode(b);
  return btoa(bin).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

function encodeRfc2047(text){
  if(/^[\x20-\x7e]*$/.test(text))return text;
  const bytes=new TextEncoder().encode(text);
  let bin='';
  for(const b of bytes)bin+=String.fromCharCode(b);
  return `=?UTF-8?B?${btoa(bin)}?=`;
}

function headerValue(headers,name){
  if(!Array.isArray(headers))return '';
  const target=name.toLowerCase();
  const hit=headers.find(h=>String(h?.name||'').toLowerCase()===target);
  return String(hit?.value||'');
}

function extractBody(payload){
  if(!payload)return '';
  const queue=[payload];
  let htmlFallback='';
  while(queue.length){
    const part=queue.shift();
    const mime=String(part?.mimeType||'').toLowerCase();
    if(mime==='text/plain'&&part?.body?.data){
      return decodeBase64Url(part.body.data);
    }
    if(mime==='text/html'&&part?.body?.data&&!htmlFallback){
      htmlFallback=decodeBase64Url(part.body.data)
        .replace(/<style[\s\S]*?<\/style>/gi,' ')
        .replace(/<script[\s\S]*?<\/script>/gi,' ')
        .replace(/<[^>]+>/g,' ')
        .replace(/\s+/g,' ')
        .trim();
    }
    if(Array.isArray(part?.parts)){
      for(const sub of part.parts)queue.push(sub);
    }
  }
  if(payload?.body?.data)return decodeBase64Url(payload.body.data);
  return htmlFallback;
}

async function gmailFetch(token,subpath,init={}){
  const res=await fetch(GMAIL_BASE+subpath,{
    ...init,
    headers:{
      Authorization:'Bearer '+token,
      Accept:'application/json',
      ...(init.headers||{})
    }
  });
  const data=await res.json().catch(()=>({}));
  return {res,data};
}

export async function gmail(req,_env,path){
  const token=bearerToken(req);
  if(!token)return json({error:'Sign in with Google to connect Gmail.'},401);

  const route=path.replace(/^\/api\/gmail\/?/,'').replace(/\/$/,'');
  const url=new URL(req.url);

  if(req.method==='GET'&&route==='messages'){
    const q=(url.searchParams.get('q')||'').trim().slice(0,200);
    const rawMax=Number(url.searchParams.get('maxResults')||15);
    const maxResults=Number.isFinite(rawMax)?Math.min(30,Math.max(1,Math.trunc(rawMax))):15;
    const pageToken=(url.searchParams.get('pageToken')||'').trim();

    const params=new URLSearchParams({maxResults:String(maxResults)});
    if(q)params.set('q',q);
    if(pageToken)params.set('pageToken',pageToken);

    const {res,data}=await gmailFetch(token,'/messages?'+params);
    if(res.status===401||res.status===403)return json({error:'Gmail access expired or not authorized. Sign in again.'},401);
    if(!res.ok)return json({error:data?.error?.message||'Could not load Gmail messages.'},502);

    const list=Array.isArray(data.messages)?data.messages:[];
    const items=await Promise.all(list.map(async entry=>{
      if(!SAFE_ID.test(String(entry?.id||'')))return null;
      const metaParams=new URLSearchParams({format:'metadata'});
      for(const h of ['From','To','Subject','Date'])metaParams.append('metadataHeaders',h);
      const {res:mRes,data:m}=await gmailFetch(token,`/messages/${encodeURIComponent(entry.id)}?${metaParams}`);
      if(!mRes.ok)return {id:entry.id,threadId:entry.threadId||'',from:'',subject:'(Unable to load subject)',date:'',snippet:'',unread:false};
      const hdrs=m?.payload?.headers;
      return {
        id:m.id,
        threadId:m.threadId||'',
        from:headerValue(hdrs,'From'),
        to:headerValue(hdrs,'To'),
        subject:headerValue(hdrs,'Subject')||'(No subject)',
        date:headerValue(hdrs,'Date'),
        snippet:String(m.snippet||''),
        unread:Array.isArray(m.labelIds)&&m.labelIds.includes('UNREAD')
      };
    }));

    return json({
      messages:items.filter(Boolean),
      nextPageToken:typeof data.nextPageToken==='string'?data.nextPageToken:null
    });
  }

  if(req.method==='GET'&&route==='message'){
    const id=url.searchParams.get('id')||'';
    if(!SAFE_ID.test(id))return json({error:'Invalid message identifier.'},400);
    const {res,data}=await gmailFetch(token,`/messages/${encodeURIComponent(id)}?format=full`);
    if(res.status===401||res.status===403)return json({error:'Gmail access expired or not authorized. Sign in again.'},401);
    if(res.status===404)return json({error:'Email message not found.'},404);
    if(!res.ok)return json({error:data?.error?.message||'Could not open email message.'},502);
    const hdrs=data?.payload?.headers;
    return json({
      id:data.id,
      threadId:data.threadId||'',
      from:headerValue(hdrs,'From'),
      to:headerValue(hdrs,'To'),
      subject:headerValue(hdrs,'Subject')||'(No subject)',
      date:headerValue(hdrs,'Date'),
      snippet:String(data.snippet||''),
      body:extractBody(data.payload)||String(data.snippet||'')
    });
  }

  if(req.method==='POST'&&route==='send'){
    let b;
    try{b=await req.json();}catch{return json({error:'Invalid JSON request.'},400);}
    if(!b||typeof b!=='object'||Array.isArray(b))return json({error:'Invalid email payload.'},400);
    if(b.confirmed!==true)return json({error:'Please confirm before sending this email.'},400);

    const to=typeof b.to==='string'?b.to.trim():'';
    const subject=typeof b.subject==='string'?b.subject.trim():'';
    const body=typeof b.body==='string'?b.body.trim():'';
    const threadId=typeof b.threadId==='string'?b.threadId.trim():'';

    if(!to||to.length>254||/[\r\n\0]/.test(to)||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)){
      return json({error:'Enter a valid recipient email address.'},400);
    }
    if(!subject||subject.length>200||/[\r\n\0]/.test(subject)){
      return json({error:'Enter a valid subject line (1–200 characters).'},400);
    }
    if(!body||body.length>10000||body.includes('\0')){
      return json({error:'Enter an email message (1–10,000 characters).'},400);
    }
    if(threadId&&!SAFE_ID.test(threadId)){
      return json({error:'Invalid thread identifier.'},400);
    }

    const mimeLines=[
      `To: ${to}`,
      `Subject: ${encodeRfc2047(subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      body
    ].join('\r\n');

    const payload={raw:encodeBase64Url(mimeLines)};
    if(threadId)payload.threadId=threadId;

    const {res,data}=await gmailFetch(token,'/messages/send',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload)
    });
    if(res.status===401||res.status===403)return json({error:'Gmail send permission was rejected or expired. Sign in again.'},401);
    if(!res.ok)return json({error:data?.error?.message||'Could not send email via Gmail.'},502);
    return json({ok:true,id:data.id||'',threadId:data.threadId||''});
  }

  return json({error:'Unknown Gmail route.'},404);
}
