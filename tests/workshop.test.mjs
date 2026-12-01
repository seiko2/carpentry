import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
function setup(){
  const sqlite=new DatabaseSync(':memory:');
  for(const name of ['0000_workshop','0001_office','0002_customer_sessions'])sqlite.exec(readFileSync('drizzle/'+name+'.sql','utf8'));
  function stmt(query,args=[]){
    const sql=sqlite.prepare(query);
    return {bind:(...values)=>stmt(query,values),first:()=>sql.get(...args)||null,all:()=>({results:sql.all(...args)}),run:()=>({meta:sql.run(...args)})};
  }
  const DB={prepare:stmt,batch:statements=>{sqlite.exec('BEGIN');try{const result=statements.map(s=>s.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
  const files=new Map();
  const env={DB,FILES:{put:(key,value)=>files.set(key,value),get:key=>({body:files.get(key)}),delete:key=>files.delete(key)},ADMIN_INITIAL_PASSWORD:crypto.randomUUID()};
  let cookie='';
  async function call(path,body){
    const form=body instanceof FormData;
    const res=await worker.fetch(new Request('https://example.test'+path,{method:body===undefined?'GET':'POST',headers:{cookie,...(form?{}:{'content-type':'application/json'})},body:body===undefined?undefined:form?body:JSON.stringify(body)}),env);
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
    return res;
  }
  return {env,call};
}
test('storefront, staff access, checkout, uploads, quotes and finance',async()=>{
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
  const data={name:'Test',phone:'test',items:[{id:'dining',price:9999,quantity:2}],fulfilment:'pickup',key:crypto.randomUUID()};
  assert.equal((await call('/api/order',data)).status,409);
  data.items[0].price=10000;
  const order=await post('/api/order',data);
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
test('customer choices, OAuth exchange, session isolation and sign-out',async t=>{
  const {env,call}=setup();
  assert.deepEqual((await (await call('/api/customer/session')).json()).enabled,[]);
  Object.assign(env,{AUTH0_DOMAIN:'tenant.example',AUTH0_CLIENT_ID:'test',AUTH0_CLIENT_SECRET:'test',AUTH0_CONNECTION_GOOGLE:'google-oauth2',AUTH0_CONNECTION_EMAIL:'database',AUTH0_CONNECTION_TWITTER:'twitter'});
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
