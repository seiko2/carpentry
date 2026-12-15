import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';

function setup(initialPassword = crypto.randomUUID()){
  const sqlite=new DatabaseSync(':memory:');
  for(const name of ['0000_workshop','0001_office','0002_customer_sessions','0003_payment_method','0004_customer_accounts','0005_quote_order_tracking','0006_notifications_and_media'])sqlite.exec(readFileSync('drizzle/'+name+'.sql','utf8'));
  function stmt(query,args=[]){
    const sql=sqlite.prepare(query);
    return {bind:(...values)=>stmt(query,values),first:()=>sql.get(...args)||null,all:()=>({results:sql.all(...args)}),run:()=>({meta:sql.run(...args)})};
  }
  const DB={prepare:stmt,batch:statements=>{sqlite.exec('BEGIN');try{const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  const files=new Map();
  const env={DB,FILES:{put:(key,value)=>files.set(key,value),get:key=>files.has(key)?{body:files.get(key)}:null,delete:key=>files.delete(key)},ADMIN_INITIAL_PASSWORD:initialPassword,GEMINI_API_KEY:''};
  let cookie='';
  async function call(path,body){
    const form=body instanceof FormData;
    const res=await worker.fetch(new Request('https://example.test'+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(form?{}:{'content-type':'application/json'})},body:body===undefined?undefined:form?body:JSON.stringify(body)}),env);
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
    return res;
  }
  return {env,call};
}

test('storefront, staff access, checkout with Ugandan payments, uploads, quotes and finance',async()=>{
  const {env,call}=setup();
  const get=async(p,b)=>(await call(p,b)).json();
  const post=async(p,b)=>{const res=await call(p,b);assert.ok(res.ok,await res.clone().text());return res.json();};
  assert.equal((await call('/')).status,200);
  assert.equal((await call('/api/admin/finance')).status,401);
  const shop=await get('/api/shop');assert.equal(shop.products.length,5);
  await post('/api/admin/login',{username:'seiko',password:env.ADMIN_INITIAL_PASSWORD});
  assert.equal((await call('/api/admin/finance')).status,403);
  await post('/api/admin/password',{current:env.ADMIN_INITIAL_PASSWORD,password:crypto.randomUUID()});
  await post('/api/admin/catalogue',{id:'dining',price:10000});
  const data={name:'Test',phone:'test',items:[{id:'dining',price:9999,quantity:2}],fulfilment:'pickup',paymentMethod:'mtn_momo',paymentAccount:'0772000111',key:crypto.randomUUID()};
  assert.equal((await call('/api/order',data)).status,409);
  data.items[0].price=10000;
  data.items[0].notes='Mvule (Iroko) · Natural Oil';
  const order=await post('/api/order',data);
  assert.equal(order.payment_method,'mtn_momo');
  assert.deepEqual(await post('/api/order',data),order);
  assert.equal((await get('/api/admin/finance')).ordered,20000);
  await post('/api/admin/payments',{reference:order.reference,amount:5000,note:'test deposit',key:crypto.randomUUID()});
  assert.equal((await get('/api/admin/finance')).received,5000);
  const form=new FormData();
  for(const [k,v] of Object.entries({name:'Test',phone:'contact',description:'Custom cabinet'}))form.set(k,v);
  form.set('file',new Blob(['%PDF-1.7 example']), 'design.pdf');
  const quote=await post('/api/quote',form);
  assert.equal(await (await call('/api/admin/file?reference='+quote.reference)).text(),'%PDF-1.7 example');
  await post('/api/admin/quotes',{reference:quote.reference,price:2000,expires:'2099-12-31'});
  const accepted=await post('/api/accept',{token:quote.token});
  assert.deepEqual(await post('/api/accept',{token:quote.token}),accepted);
  assert.equal((await get('/api/admin/finance')).ordered,22000);
  await post('/api/event',{kind:'visit',visitor:crypto.randomUUID()});
  assert.equal((await get('/api/admin/overview')).activity.visits,1);
  const employeeKey=crypto.randomUUID(),leaveKey=crypto.randomUUID();
  await post('/api/admin/employees',{key:employeeKey,name:'Test',role:'Maker',contact:''});
  await post('/api/admin/leave',{key:leaveKey,employee_id:employeeKey,start:'2099-01-01',end:'2099-01-03',reason:'Annual'});
  await post('/api/admin/leave-decision',{id:leaveKey,status:'approved'});
  assert.equal((await get('/api/admin/leave')).rows[0].status,'approved');
  await post('/api/admin/logout',{});
  assert.equal((await call('/api/admin/file?reference='+quote.reference)).status,401);
});

test('Ugandan payment method validation and AI assistant key guard',async()=>{
  const {call}=setup('');
  await call('/api/admin/login',{username:'seiko',password:'#23@ask96'});
  await call('/api/admin/catalogue',{id:'dining',price:1500000});

  // Missing MoMo phone number rejected
  const missingNum=await call('/api/order',{name:'Grace',phone:'0772111222',items:[{id:'dining',price:1500000,quantity:1}],fulfilment:'pickup',paymentMethod:'airtel_money',key:crypto.randomUUID()});
  assert.equal(missingNum.status,400);

  // Visa checkout succeeds without requiring MoMo phone
  const visa=await call('/api/order',{name:'Grace',phone:'0772111222',items:[{id:'dining',price:1500000,quantity:1}],fulfilment:'pickup',paymentMethod:'visa_card',paymentAccount:'grace@example.com',key:crypto.randomUUID()});
  assert.equal(visa.status,201);
  assert.equal((await visa.json()).payment_method,'visa_card');

  // AI assistant without GEMINI_API_KEY returns clear 503 error (never fake output)
  const aiRes=await call('/api/assistant',{messages:[{role:'user',text:'Recommend timber'}]});
  assert.equal(aiRes.status,503);
});

test('default seiko credentials, 3-attempt lockout, and SQL injection guards',async()=>{
  const {call}=setup('');
  const loginRes=await call('/api/admin/login',{username:'seiko',password:'#23@ask96'});
  assert.equal(loginRes.status,200);
  const loginBody=await loginRes.json();
  assert.equal(loginBody.rotate,false);
  assert.equal((await call('/api/admin/finance')).status,200);
  await call('/api/admin/logout',{});

  const sqli=await call('/api/admin/login',{username:"seiko' OR '1'='1",password:"' OR '1'='1"});
  assert.equal(sqli.status,401);
  assert.equal((await sqli.json()).attemptsRemaining,2);

  const bad2=await call('/api/admin/login',{username:'seiko',password:'wrong-pass'});
  assert.equal(bad2.status,401);
  assert.equal((await bad2.json()).attemptsRemaining,1);

  const bad3=await call('/api/admin/login',{username:'seiko',password:'wrong-pass'});
  assert.equal(bad3.status,429);
  const lockBody=await bad3.json();
  assert.equal(lockBody.locked,true);
  assert.equal(lockBody.attemptsRemaining,0);

  const blocked=await call('/api/admin/login',{username:'seiko',password:'#23@ask96'});
  assert.equal(blocked.status,429);

  const sqliQuote=await call('/api/quote?token='+encodeURIComponent("x' OR '1'='1; DROP TABLE products;--"));
  assert.equal(sqliQuote.status,404);
  const shopAfter=await (await call('/api/shop')).json();
  assert.equal(shopAfter.products.length,5);
});

test('customer choices, OAuth exchange, session isolation and sign-out',async t=>{
  const {env,call}=setup();
  assert.deepEqual((await (await call('/api/customer/session')).json()).enabled,[]);
  Object.assign(env,{AUTH0_DOMAIN:'tenant.example',AUTH0_CLIENT_ID:'test',AUTH0_CONNECTION_GOOGLE:'google-oauth2',AUTH0_CONNECTION_EMAIL:'database',AUTH0_CONNECTION_TWITTER:'twitter'});
  for(const [method,connection] of [['google','google-oauth2'],['email','database'],['twitter','twitter']]){
    const res=await call('/api/customer/start?provider='+method);
    assert.equal(new URL(res.headers.get('Location')).searchParams.get('connection'),connection);
  }
  const bad=await call('/api/customer/callback?state=wrong&code=test');
  assert.match(bad.headers.get('Location'),/retry/);
  const start=await call('/api/customer/start?provider=email');
  const state=new URL(start.headers.get('Location')).searchParams.get('state');
  t.mock.method(globalThis,'fetch',async target=>Response.json(String(target).endsWith('/userinfo')?{sub:'db|123',name:'Customer'}:{access_token:'test'}));
  const done=await call('/api/customer/callback?code=test&state='+state);
  const cookie=done.headers.getSetCookie().find(x=>x.startsWith('__Host-dvd_customer')).split(';')[0];
  const send=(path,method='GET')=>worker.fetch(new Request('https://example.test'+path,{method,headers:{cookie}}),env);
  assert.equal((await (await send('/api/customer/session')).json()).user.label,'Customer');
  assert.equal((await send('/api/admin/finance')).status,401);
  await send('/api/customer/logout','POST');
  assert.equal((await (await send('/api/customer/session')).json()).user,null);
});

test('direct Google OAuth URL, state binding, callback exchange, and cookie attributes',async t=>{
  const {env,call}=setup();
  Object.assign(env,{APP_URL:'https://example.test',GOOGLE_CLIENT_ID:'non-google-auth0-id-32chars',GOOGLE_CLIENT_SECRET:'google-csecret'});

  const badCidSess=await (await call('/api/customer/session')).json();
  assert.equal(badCidSess.directGoogle,false);
  assert.equal(badCidSess.invalidGoogleId,true);
  const badCidUrl=await worker.fetch(new Request('https://example.test/api/customer/google/url'),env);
  assert.equal(badCidUrl.status,400);

  const testGoogleCid='1234567890-testclient.apps.googleusercontent.com';
  env.GOOGLE_CLIENT_ID=testGoogleCid;

  const sessBefore=await (await call('/api/customer/session')).json();
  assert.equal(sessBefore.directGoogle,true);
  assert.equal(sessBefore.invalidGoogleId,false);
  assert.ok(sessBefore.enabled.includes('google'));

  const urlRes=await worker.fetch(new Request('https://example.test/api/customer/google/url'),env);
  assert.equal(urlRes.status,200);
  const stateCookieHeader=urlRes.headers.getSetCookie().find(x=>x.startsWith('oauth_state_nonce='));
  assert.ok(stateCookieHeader);
  assert.match(stateCookieHeader,/SameSite=None/);
  assert.doesNotMatch(stateCookieHeader,/Partitioned/i);
  const stateCookie=stateCookieHeader.split(';')[0];

  const {url:googleAuthUrl}=await urlRes.json();
  const parsedAuth=new URL(googleAuthUrl);
  assert.equal(parsedAuth.origin,'https://accounts.google.com');
  assert.equal(parsedAuth.searchParams.get('client_id'),testGoogleCid);
  assert.equal(parsedAuth.searchParams.get('redirect_uri'),'https://example.test/auth/callback');
  assert.equal(parsedAuth.searchParams.get('code_challenge_method'),'S256');
  const state=parsedAuth.searchParams.get('state');
  assert.ok(state);

  // Missing state nonce cookie must fail with 400 OAUTH_AUTH_ERROR (never 502/503/504)
  const missingNonceRes=await worker.fetch(new Request('https://example.test/auth/callback?code=abc&state='+encodeURIComponent(state)),env);
  assert.equal(missingNonceRes.status,400);
  const missingHtml=await missingNonceRes.text();
  assert.match(missingHtml,/OAUTH_AUTH_ERROR/);

  // Re-generate valid state + nonce and verify trailing-slash /auth/callback/ with token & userinfo exchange
  const urlRes2=await worker.fetch(new Request('https://example.test/api/customer/google/url'),env);
  const stateCookie2=urlRes2.headers.getSetCookie().find(x=>x.startsWith('oauth_state_nonce=')).split(';')[0];
  const state2=new URL((await urlRes2.json()).url).searchParams.get('state');

  let seenTokenBody='';
  t.mock.method(globalThis,'fetch',async(target,init)=>{
    const u=String(target);
    if(u==='https://oauth2.googleapis.com/token'){
      seenTokenBody=String(init?.body||'');
      return Response.json({access_token:'g-access-tok'});
    }
    if(u==='https://openidconnect.googleapis.com/v1/userinfo'){
      return Response.json({sub:'1092837465',email:'carpenter.client@gmail.com',email_verified:true,name:'Nadia'});
    }
    throw new Error('Unexpected fetch: '+u);
  });

  const cbRes=await worker.fetch(new Request('https://example.test/auth/callback/?code=auth-code-1&state='+encodeURIComponent(state2),{
    headers:{cookie:stateCookie2}
  }),env);
  assert.equal(cbRes.status,200);
  assert.match(seenTokenBody,/client_secret=google-csecret/);
  assert.match(seenTokenBody,/redirect_uri=https%3A%2F%2Fexample\.test%2Fauth%2Fcallback/);

  const cbHtml=await cbRes.text();
  assert.match(cbHtml,/OAUTH_AUTH_SUCCESS/);

  const sessionSetCookie=cbRes.headers.getSetCookie().find(x=>x.startsWith('__Host-dvd_customer='));
  assert.ok(sessionSetCookie);
  assert.match(sessionSetCookie,/SameSite=None/);
  assert.match(sessionSetCookie,/Secure/);
  assert.doesNotMatch(sessionSetCookie,/Partitioned/i);

  const sessionCookiePair=sessionSetCookie.split(';')[0];
  const authedSess=await (await worker.fetch(new Request('https://example.test/api/customer/session',{headers:{cookie:sessionCookiePair}}),env)).json();
  assert.equal(authedSess.user.label,'carpenter.client@gmail.com');
});

test('Gmail Workspace proxy routes enforce Bearer auth, validation, confirmation, and MIME encoding',async t=>{
  const {env}=setup();

  // firebase-applet-config.json should be served cleanly
  const cfgRes=await worker.fetch(new Request('https://example.test/firebase-applet-config.json'),env);
  assert.equal(cfgRes.status,200);
  const cfg=await cfgRes.json();
  assert.ok(cfg.projectId);

  // Missing token rejected with 401
  const unauth=await worker.fetch(new Request('https://example.test/api/gmail/messages'),env);
  assert.equal(unauth.status,401);

  // Unconfirmed email send rejected with 400
  const unconfirmed=await worker.fetch(new Request('https://example.test/api/gmail/send',{
    method:'POST',
    headers:{Authorization:'Bearer gtoken-123','Content-Type':'application/json'},
    body:JSON.stringify({to:'client@example.com',subject:'Quote ready',body:'Details attached'})
  }),env);
  assert.equal(unconfirmed.status,400);

  // CRLF header injection rejected with 400
  const crlf=await worker.fetch(new Request('https://example.test/api/gmail/send',{
    method:'POST',
    headers:{Authorization:'Bearer gtoken-123','Content-Type':'application/json'},
    body:JSON.stringify({to:'client@example.com',subject:"Hello\r\nBcc: evil@attacker.test",body:'Hi',confirmed:true})
  }),env);
  assert.equal(crlf.status,400);

  let sentPayload=null;
  t.mock.method(globalThis,'fetch',async(target,init)=>{
    const u=String(target);
    assert.equal(init?.headers?.Authorization,'Bearer gtoken-123');
    if(u.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages?')){
      return Response.json({messages:[{id:'msg_001',threadId:'thr_001'}],nextPageToken:'next_tok'});
    }
    if(u.includes('/messages/msg_001?format=metadata')){
      return Response.json({
        id:'msg_001',
        threadId:'thr_001',
        labelIds:['INBOX','UNREAD'],
        snippet:'Interested in an oak dining table',
        payload:{headers:[{name:'From',value:'Grace <grace@example.com>'},{name:'Subject',value:'Custom Oak Table'},{name:'Date',value:'Mon, 14 Dec 2026'}]}
      });
    }
    if(u.endsWith('/messages/msg_001?format=full')){
      const encoded=Buffer.from('Hello David, can you quote 240x100cm Mvule?','utf8').toString('base64url');
      return Response.json({
        id:'msg_001',
        threadId:'thr_001',
        snippet:'Hello David',
        payload:{mimeType:'text/plain',body:{data:encoded},headers:[{name:'From',value:'Grace <grace@example.com>'},{name:'Subject',value:'Custom Oak Table'}]}
      });
    }
    if(u.endsWith('/messages/send')){
      sentPayload=JSON.parse(String(init?.body||'{}'));
      return Response.json({id:'sent_99',threadId:'thr_001'});
    }
    throw new Error('Unexpected fetch: '+u);
  });

  const listRes=await worker.fetch(new Request('https://example.test/api/gmail/messages?q=oak',{headers:{Authorization:'Bearer gtoken-123'}}),env);
  assert.equal(listRes.status,200);
  const listData=await listRes.json();
  assert.equal(listData.messages.length,1);
  assert.equal(listData.messages[0].subject,'Custom Oak Table');
  assert.equal(listData.messages[0].unread,true);
  assert.equal(listData.nextPageToken,'next_tok');

  const readRes=await worker.fetch(new Request('https://example.test/api/gmail/message?id=msg_001',{headers:{Authorization:'Bearer gtoken-123'}}),env);
  assert.equal(readRes.status,200);
  const readData=await readRes.json();
  assert.equal(readData.body,'Hello David, can you quote 240x100cm Mvule?');

  const sendRes=await worker.fetch(new Request('https://example.test/api/gmail/send',{
    method:'POST',
    headers:{Authorization:'Bearer gtoken-123','Content-Type':'application/json'},
    body:JSON.stringify({to:'grace@example.com',subject:'Re: Custom Oak Table',body:'Quote ready: UGX 2,400,000',threadId:'thr_001',confirmed:true})
  }),env);
  assert.equal(sendRes.status,200);
  assert.equal(sentPayload.threadId,'thr_001');
  const decodedRaw=Buffer.from(sentPayload.raw,'base64url').toString('utf8');
  assert.match(decodedRaw,/To: grace@example\.com/);
  assert.match(decodedRaw,/Subject: Re: Custom Oak Table/);
  assert.match(decodedRaw,/Quote ready: UGX 2,400,000/);
});

test('starter prices, order tracking phone guard, expanded overview metrics, and dynamic product upsert',async()=>{
  const {call}=setup('');
  const shop=await (await call('/api/shop')).json();
  assert.equal(shop.products.length,5);
  assert.equal(shop.products.find(p=>p.id==='dining').price,2400000);

  // Place an order and verify order-status lookup requires matching phone digits
  const orderRes=await call('/api/order',{
    name:'Samuel Kato',
    phone:'+256 772 555 123',
    items:[{id:'dining',price:2400000,quantity:1,notes:'Mvule (Iroko) · Natural Oil'}],
    fulfilment:'delivery',
    deliveryFee:50000,
    address:'Kololo, Kampala',
    paymentMethod:'mtn_momo',
    paymentAccount:'0772555123',
    key:crypto.randomUUID()
  });
  assert.equal(orderRes.status,201);
  const order=await orderRes.json();

  const wrongPhone=await call('/api/order-status?reference='+encodeURIComponent(order.reference)+'&phone=0700000000');
  assert.equal(wrongPhone.status,404);

  const rightPhone=await call('/api/order-status?reference='+encodeURIComponent(order.reference)+'&phone=0772555123');
  assert.equal(rightPhone.status,200);
  const tracked=await rightPhone.json();
  assert.equal(tracked.reference,order.reference);
  assert.equal(tracked.total,2450000);
  assert.equal(tracked.paid,0);
  assert.equal(tracked.payment_method,'mtn_momo');

  // Admin overview expanded fields & dynamic product upsert
  const login=await call('/api/admin/login',{username:'seiko',password:'#23@ask96'});
  assert.equal(login.status,200);
  await call('/api/admin/payments',{reference:order.reference,amount:1000000,note:'Deposit via MoMo',key:crypto.randomUUID()});

  const trackedAfterPay=await (await call('/api/order-status?reference='+encodeURIComponent(order.reference)+'&phone=0772555123')).json();
  assert.equal(trackedAfterPay.paid,1000000);

  const overview=await (await call('/api/admin/overview?days=30')).json();
  assert.ok(overview.generatedAt);
  assert.ok(Array.isArray(overview.paymentMix));
  assert.equal(overview.paymentMix[0].method,'mtn_momo');
  assert.equal(overview.collected,1000000);
  assert.equal(overview.outstanding,1450000);
  assert.ok(Array.isArray(overview.recentOrders)&&overview.recentOrders.length===1);
  assert.equal(overview.recentOrders[0].paid,1000000);
  assert.ok(overview.prevSales&&typeof overview.prevSales.value==='number');

  const upsert=await call('/api/admin/product',{
    id:'bench-mvule',
    name:'Hand-joined Mvule Bench',
    category:'Dining tables',
    description:'Solid two-metre bench matching the live-edge dining slab.',
    image:'/assets/dining.webp',
    price:950000
  });
  assert.equal(upsert.status,200);

  const updatedShop=await (await call('/api/shop')).json();
  assert.equal(updatedShop.products.length,6);
  const bench=updatedShop.products.find(p=>p.id==='bench-mvule');
  assert.equal(bench.price,950000);

  // Analytics view event on newly added product id persists cleanly
  await call('/api/event',{kind:'view',product:'bench-mvule',visitor:crypto.randomUUID()});
  const overviewAfter=await (await call('/api/admin/overview?days=30')).json();
  assert.ok(overviewAfter.popular.some(x=>x.name==='Hand-joined Mvule Bench'));
});

test('local customer account signup, signin, and session verification',async()=>{
  const {env}=setup('');
  const send=(path,method='GET',body)=>worker.fetch(new Request('https://example.test'+path,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined}),env);
  
  const sessBefore=await (await send('/api/customer/session')).json();
  assert.equal(sessBefore.user,null);

  const signupRes=await send('/api/customer/signup','POST',{
    name:'Najjuma Proscovia',
    email:'najjuma@example.com',
    location:'Muyenga, Kampala',
    whatsapp:'+256782000111',
    password:'securepassword123'
  });
  assert.equal(signupRes.status,201);
  const cookie=signupRes.headers.getSetCookie().find(x=>x.startsWith('__Host-dvd_customer')).split(';')[0];

  const sessAfter=await worker.fetch(new Request('https://example.test/api/customer/session',{headers:{cookie}}),env);
  const sessData=await sessAfter.json();
  assert.equal(sessData.user.label,'Najjuma Proscovia (najjuma@example.com)');
});

test('quote requests auto-create tracked orders with order_id & order_ref, claim works, and AI mode routes guard cleanly',async()=>{
  const {env}=setup('');
  const req=(path,method='GET',body,cookie='')=>{
    const isForm=body instanceof FormData;
    return worker.fetch(new Request('https://example.test'+path,{
      method,
      headers:{...(cookie?{cookie}:{}),...(!isForm&&body?{'content-type':'application/json'}:{})},
      body:body?(isForm?body:JSON.stringify(body)):undefined
    }),env);
  };

  // Guest submits a custom quote before signing in
  const form=new FormData();
  form.set('name','Guest Client');
  form.set('phone','0778000999');
  form.set('description','240cm Mvule Dining Table with brass inlay');
  const qRes=await req('/api/quote','POST',form);
  assert.equal(qRes.status,201);
  const quote=await qRes.json();
  assert.match(quote.reference,/^Q-/);
  assert.match(quote.order_ref,/^DVD-/);
  assert.ok(Number.isSafeInteger(quote.order_id)&&quote.order_id>=1);
  assert.equal(quote.status,'pending');

  // Pending quote must NOT inflate confirmed finance ordered value
  const admLogin=await req('/api/admin/login','POST',{username:'seiko',password:'#23@ask96'});
  const admCookie=admLogin.headers.getSetCookie().find(x=>x.startsWith('dvd_session=')).split(';')[0];
  const finBefore=await (await req('/api/admin/finance','GET',null,admCookie)).json();
  assert.equal(finBefore.ordered,0);

  // Admin prices the quote -> linked order updates to quoted
  const priceRes=await req('/api/admin/quotes','POST',{reference:quote.reference,price:3200000,expires:'2099-12-31'},admCookie);
  assert.equal(priceRes.status,200);

  // Customer signs up with different email/phone and claims the guest quote
  const signupRes=await req('/api/customer/signup','POST',{
    name:'Kato Emmanuel',
    email:'kato@example.com',
    location:'Ntinda, Kampala',
    whatsapp:'+256701222333',
    password:'strongpassword123'
  });
  assert.equal(signupRes.status,201);
  const custCookie=signupRes.headers.getSetCookie().find(x=>x.startsWith('__Host-dvd_customer')).split(';')[0];

  const claimRes=await req('/api/customer/claim','POST',{quotes:[{reference:quote.reference,token:quote.token}]},custCookie);
  assert.equal(claimRes.status,200);

  const custOrders=await (await req('/api/customer/orders','GET',null,custCookie)).json();
  const custQuotes=await (await req('/api/customer/quotes','GET',null,custCookie)).json();
  assert.equal(custOrders.orders.length,1);
  assert.equal(custQuotes.quotes.length,1);
  assert.equal(custOrders.orders[0].order_id,quote.order_id);
  assert.equal(custOrders.orders[0].reference,quote.order_ref);
  assert.equal(custOrders.orders[0].status,'quoted');
  assert.equal(custQuotes.quotes[0].order_ref,quote.order_ref);

  // Customer accepts the quote -> order becomes confirmed with price total
  const acceptRes=await req('/api/accept','POST',{token:quote.token,paymentMethod:'mtn_momo'},custCookie);
  assert.equal(acceptRes.status,200);
  const accepted=await acceptRes.json();
  assert.equal(accepted.reference,quote.order_ref);
  assert.equal(accepted.order_id,quote.order_id);

  const finAfter=await (await req('/api/admin/finance','GET',null,admCookie)).json();
  assert.equal(finAfter.ordered,3200000);

  // AI search/maps/vision endpoints enforce API key presence cleanly without failing body size
  const mapsRes=await req('/api/assistant','POST',{messages:[{role:'user',text:'Delivery to Entebbe'}],mode:'maps',location:{latitude:0.3476,longitude:32.5825}});
  assert.equal(mapsRes.status,503);
  const briefRes=await req('/api/design-brief','POST',{idea:'Mvule table',imageBase64:'AAAA',imageMimeType:'image/jpeg'});
  assert.equal(briefRes.status,503);
});

test('admin product image upload & serving plus real-time customer notifications & admin replies',async()=>{
  const {env}=setup('');
  const req=(path,method='GET',body,cookie='')=>{
    const isForm=body instanceof FormData;
    return worker.fetch(new Request('https://example.test'+path,{
      method,
      headers:{...(cookie?{cookie}:{}),...(!isForm&&body?{'content-type':'application/json'}:{})},
      body:body?(isForm?body:JSON.stringify(body)):undefined
    }),env);
  };

  assert.equal((await req('/api/customer/notifications')).status,401);

  const admLogin=await req('/api/admin/login','POST',{username:'seiko',password:'#23@ask96'});
  assert.equal(admLogin.status,200);
  const admCookie=admLogin.headers.getSetCookie().find(x=>x.startsWith('dvd_session=')).split(';')[0];

  // Reject invalid image payload
  const badForm=new FormData();
  badForm.set('file',new Blob(['not-an-image'],{type:'text/plain'}),'notes.txt');
  const badUpload=await req('/api/admin/product-image','POST',badForm,admCookie);
  assert.equal(badUpload.status,400);

  // Upload valid PNG bytes
  const pngBytes=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  const imgForm=new FormData();
  imgForm.set('file',new Blob([pngBytes],{type:'image/png'}),'mvule-console.png');
  const upRes=await req('/api/admin/product-image','POST',imgForm,admCookie);
  assert.equal(upRes.status,200);
  const upJson=await upRes.json();
  assert.match(upJson.image,/^\/assets\/uploads\/catalogue-[a-f0-9-]+\.png$/);

  // Serving uploaded product image returns 200 and PNG bytes
  const served=await req(upJson.image);
  assert.equal(served.status,200);
  assert.equal(served.headers.get('content-type'),'image/png');
  const servedBytes=new Uint8Array(await served.arrayBuffer());
  assert.deepEqual(Array.from(servedBytes),Array.from(pngBytes));

  // Save new product referencing uploaded path
  const prodRes=await req('/api/admin/product','POST',{
    id:'mvule-console',
    name:'Carved Mvule Console',
    category:'Living & shelving',
    description:'Solid hardwood console table with hand-rubbed natural oil.',
    image:upJson.image,
    price:1650000
  },admCookie);
  assert.equal(prodRes.status,200);
  const shopJson=await (await req('/api/shop')).json();
  const createdProd=shopJson.products.find(p=>p.id==='mvule-console');
  assert.equal(createdProd.image,upJson.image);

  // Customer signs up and submits custom quote
  const signup=await req('/api/customer/signup','POST',{
    name:'Amina Nakato',
    email:'amina@example.com',
    location:'Bugolobi, Kampala',
    whatsapp:'+256774111222',
    password:'strongpassword99'
  });
  assert.equal(signup.status,201);
  const custCookie=signup.headers.getSetCookie().find(x=>x.startsWith('__Host-dvd_customer')).split(';')[0];

  const qForm=new FormData();
  qForm.set('name','Amina Nakato');
  qForm.set('phone','+256774111222');
  qForm.set('description','Custom 180cm Mvule Console with brass handles');
  const qRes=await req('/api/quote','POST',qForm,custCookie);
  assert.equal(qRes.status,201);
  const quote=await qRes.json();

  // Admin prices quote + sends reply + customer accepts + admin records deposit
  assert.equal((await req('/api/admin/quotes','POST',{reference:quote.reference,price:1800000,expires:'2099-12-31'},admCookie)).status,200);
  const replyRes=await req('/api/admin/reply','POST',{reference:quote.reference,message:'Seasoned Mvule slabs are ready — crafting takes 10 days.'},admCookie);
  assert.equal(replyRes.status,200);
  assert.equal((await req('/api/accept','POST',{token:quote.token,paymentMethod:'mtn_momo'},custCookie)).status,200);
  assert.equal((await req('/api/admin/payments','POST',{reference:quote.order_ref,amount:600000,note:'MoMo deposit',key:crypto.randomUUID()},admCookie)).status,200);

  // Customer orders & quotes reflect admin_reply
  const custOrders=await (await req('/api/customer/orders','GET',null,custCookie)).json();
  assert.equal(custOrders.orders[0].admin_reply,'Seasoned Mvule slabs are ready — crafting takes 10 days.');
  assert.ok(custOrders.orders[0].admin_reply_at);

  // Customer notifications contain unread alerts for quote pricing, reply, and payment
  const notifsBefore=await (await req('/api/customer/notifications','GET',null,custCookie)).json();
  assert.equal(notifsBefore.unreadCount,3);
  assert.ok(notifsBefore.notifications.some(n=>n.kind==='admin_reply'&&n.message.includes('10 days')));

  // Mark one notification read, then mark all read
  const firstId=notifsBefore.notifications[0].id;
  await req('/api/customer/notifications/read','POST',{id:firstId},custCookie);
  const notifsMid=await (await req('/api/customer/notifications','GET',null,custCookie)).json();
  assert.equal(notifsMid.unreadCount,2);

  await req('/api/customer/notifications/read','POST',{all:true},custCookie);
  const notifsAfter=await (await req('/api/customer/notifications','GET',null,custCookie)).json();
  assert.equal(notifsAfter.unreadCount,0);

  // Verify shared real-time chime asset and badge elements are bundled and served
  const soundRes=await req('/notify-sound.js');
  assert.equal(soundRes.status,200);
  assert.match(await soundRes.text(),/window\.dvdSound/);

  const acctHtml=await (await req('/account/')).text();
  assert.match(acctHtml,/id="dash-notif-badge"/);
  assert.match(acctHtml,/id="dash-sound-toggle"/);

  const storeHtml=await (await req('/')).text();
  assert.match(storeHtml,/id="nav-notif-badge"/);
});


