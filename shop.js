import {json, fail, throttle, hash} from './auth.js';
import {assistantChat, refineDesignBrief} from './ai.js';

const SESSION_COOKIE='__Host-dvd_customer';
function cookie(req,name){return (req.headers.get('Cookie')||'').split('; ').find(x=>x.startsWith(name+'='))?.slice(name.length+1)||'';}
function normPhone(v){const d=String(v||'').replace(/\D/g,'');return d.length>=7?d.slice(-9):d;}

async function getSessionCustomer(req,db){
  const previous=cookie(req,SESSION_COOKIE);
  if(!previous)return null;
  const sess=await db.prepare('SELECT label,identity FROM customer_sessions WHERE hash=? AND expires>?').bind(await hash(previous),Math.floor(Date.now()/1000)).first();
  if(!sess)return null;
  let email='',phone='',name='';
  if(sess.identity.startsWith('local|')){
    const acct=await db.prepare('SELECT name,email,whatsapp FROM customer_accounts WHERE id=?').bind(sess.identity.slice(6)).first();
    if(acct){email=acct.email||'';phone=acct.whatsapp||'';name=acct.name||'';}
  }
  if(!email){
    const emailMatch=sess.label.match(/\(([^)]+)\)/);
    email=emailMatch?emailMatch[1]:(sess.label.includes('@')?sess.label:'');
    name=emailMatch?sess.label.slice(0,emailMatch.index).trim():(sess.label.split(' (')[0]||'');
  }
  return {identity:sess.identity,email:email.trim().toLowerCase(),phone:phone.trim(),name:name.trim()};
}

// PRODUCT PRICE DEFAULTS: seeded with realistic UGX starter prices; editable anytime in Admin > Catalogue.
const catalogue=[
  ['dining','Live-edge dining table','Dining tables','Solid live-edge Mvule slab dining table with hand-rubbed natural oil finish and pegged mortise joinery.','/assets/dining.webp',2400000],
  ['cabinetry','Fitted wardrobe','Cabinetry','Full-height fitted hardwood wardrobe with illuminated dressing niche and soft-close brass hardware.','/assets/carbins.webp',3200000],
  ['doors','Carved entrance door','Doors','Architectural solid timber entrance door with hand-carved relief panels and coordinated frame trim.','/assets/int.webp',1850000],
  ['built','Hardwood media wall','Built-ins','Bespoke hardwood living room media wall with recessed shelving and signature circular display alcove.','/assets/built.webp',3600000],
  ['shelves','Curved display shelving','Built-ins','Open architectural display shelving with steam-bent curved edges and vertical slatted timber backing.','/assets/hero.webp',1650000]
];
const PAYMENT_METHODS = ['mtn_momo', 'airtel_money', 'visa_card', 'bank_transfer', 'flexipay_pesapal', 'cash'];

export async function seed(db){
  // CHECKOUT SETTINGS: change delivery fees and instructions in the admin dashboard.
  if(await db.prepare('SELECT id FROM settings WHERE id=1').first())return;
  await db.batch([...catalogue.map(row=>db.prepare('INSERT OR IGNORE INTO products VALUES(?,?,?,?,?,?)').bind(...row)),
    db.prepare('INSERT OR IGNORE INTO settings VALUES(1,50000,?,?)').bind('The workshop will contact you with payment details for MTN MoMo, Airtel Money, Visa, or bank transfer to confirm your order.','Workshop pickup in Kampala (free). Delivery across Kampala & Wakiso available.')]);
}
function field(x,label,max=150){
  if(typeof x!=='string'||x.includes('\0')||!x.trim()||x.length>max)fail('Enter a valid '+label+'.');
  return x.trim();
}
function optionalField(x,max=160){
  if(x===undefined||x===null||x==='')return '';
  if(typeof x!=='string'||x.includes('\0')||x.length>max)fail('Invalid item notes.');
  return x.trim();
}
const reference=prefix=>prefix+'-'+crypto.randomUUID().slice(0,13).replace('-','').toUpperCase();
const now=()=>new Date().toISOString();
async function order(req,db){
  const data=await req.json();
  if(!data||typeof data!=='object'||Array.isArray(data))fail('Review your cart.');
  const key=field(data.key,'order key',100);
  if(key.length<16||!/^[a-zA-Z0-9-]+$/.test(key))fail('Refresh the cart and retry.');
  const prior=()=>db.prepare('SELECT rowid AS order_id, reference, payment_method FROM orders WHERE request_key=?').bind(key).first();
  const done=await prior();if(done)return json(done);
  const name=field(data.name,'name'),phone=field(data.phone,'phone number',40);
  if(!['pickup','delivery'].includes(data.fulfilment))fail('Choose pickup or delivery.');
  const paymentMethod = data.paymentMethod === undefined ? 'cash' : data.paymentMethod;
  if(!PAYMENT_METHODS.includes(paymentMethod))fail('Choose a supported Ugandan payment method.');
  const paymentAccount = optionalField(data.paymentAccount, 80);
  if(['mtn_momo','airtel_money'].includes(paymentMethod) && !paymentAccount){
    fail('Enter your Mobile Money phone number for payment confirmation.');
  }
  const address=data.fulfilment==='delivery'?field(data.address,'delivery address',500):'';
  if(!Array.isArray(data.items)||!data.items.length||data.items.length>40)fail('Review your cart.');
  const products=(await db.prepare('SELECT * FROM products').all()).results;
  const {delivery}=await db.prepare('SELECT delivery FROM settings WHERE id=1').first();
  if(data.fulfilment==='delivery' && (delivery===null || delivery!==data.deliveryFee))fail('Delivery options changed. Refresh your cart before ordering.',409);
  let total=data.fulfilment==='delivery'?delivery:0;
  const seen=new Set();
  const items=data.items.map(line=>{
    if(!line||typeof line!=='object'||Array.isArray(line))fail('Review your cart.');
    if(typeof line.id!=='string'||line.id.includes('\0'))fail('Review your cart.');
    const p=products.find(p=>p.id===line.id);
    if(!p||p.price===null||p.price!==line.price)fail('The catalogue price changed. Refresh and review your cart.',409);
    if(!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>99)fail('Review the quantities in your cart.');
    const notes=optionalField(line.notes,160);
    const dedupKey=p.id+'|'+notes;
    if(seen.has(dedupKey))fail('Review the quantities in your cart.');
    seen.add(dedupKey);
    total+=line.quantity*p.price;
    return notes?{id:p.id,name:p.name,quantity:line.quantity,price:p.price,notes}:{id:p.id,name:p.name,quantity:line.quantity,price:p.price};
  });
  if(!Number.isSafeInteger(total))fail('Order total exceeds the supported range.');
  const sessCust=await getSessionCustomer(req,db);
  await db.prepare('INSERT INTO orders(reference,name,phone,fulfilment,address,items,total,created,request_key,payment_method,payment_account,status,quote_ref,customer_identity,customer_email) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING').bind(reference('DVD'),name,phone,data.fulfilment,address,JSON.stringify(items),total,now(),key,paymentMethod,paymentAccount,'confirmed','',sessCust?.identity||'',sessCust?.email||'').run();
  return json(await prior(),201);
}
async function quote(req,env){
  const form=await req.formData();
  const name=field(form.get('name'),'name'),phone=field(form.get('phone'),'phone number',40),description=field(form.get('description'),'design description',5000);
  const file=form.get('file');let fileKey=null,type=null;
  if(file && typeof file!=='string' && file.size){
    if(file.size>4194304)fail('Choose a file smaller than 4 MiB.',413);
    const bytes=new Uint8Array(await file.arrayBuffer());
    const match=sig=>sig.every((v,i)=>bytes[i]===v);
    if(match([255,216,255]))type='image/jpeg';
    else if(match([137,80,78,71,13,10,26,10]))type='image/png';
    else if(match([37,80,68,70,45]))type='application/pdf';
    else fail('Choose a JPG, PNG or PDF design.');
    fileKey=crypto.randomUUID();
    await env.FILES.put(fileKey,bytes,{httpMetadata:{contentType:type}});
  }
  const sessCust=await getSessionCustomer(req,env.DB);
  const ref=reference('Q'),orderRef=reference('DVD'),token=crypto.randomUUID(),date=now();
  const key='quote:'+token;
  const itemsJson=JSON.stringify([{id:'custom-quote',name:description.slice(0,140),quantity:1,price:0,notes:'Quote '+ref}]);
  try{
    await env.DB.batch([
      env.DB.prepare("INSERT INTO quotes(reference,token,name,phone,description,file_key,file_type,status,order_ref,created,customer_identity,customer_email) VALUES(?,?,?,?,?,?,?,'pending',?,?,?,?)").bind(ref,token,name,phone,description,fileKey,type,orderRef,date,sessCust?.identity||'',sessCust?.email||''),
      env.DB.prepare("INSERT INTO orders(reference,name,phone,fulfilment,address,items,total,created,request_key,payment_method,payment_account,status,quote_ref,customer_identity,customer_email) VALUES(?,?,?,'custom','',?,0,?,?,'pending','','pending',?,?,?)").bind(orderRef,name,phone,itemsJson,date,key,ref,sessCust?.identity||'',sessCust?.email||'')
    ]);
  }
  catch(error){if(fileKey)await env.FILES.delete(fileKey);throw error;}
  const orderRow=await env.DB.prepare('SELECT rowid AS order_id, reference FROM orders WHERE reference=?').bind(orderRef).first();
  return json({reference:ref,order_ref:orderRef,order_id:orderRow?.order_id??null,token,status:'pending'},201);
}
async function accept(req,db){
  const body=await req.json();
  if(!body||typeof body!=='object'||Array.isArray(body))fail('Invalid quote request.');
  const token=field(body.token,'quote link',80);
  if(!/^[a-zA-Z0-9-]+$/.test(token))fail('Invalid quote link.');
  const paymentMethod=body.paymentMethod||'cash';
  if(!PAYMENT_METHODS.includes(paymentMethod))fail('Choose a supported Ugandan payment method.');
  const date=now(),day=date.slice(0,10);
  const key='quote:'+token;
  const q=await db.prepare('SELECT * FROM quotes WHERE token=?').bind(token).first();
  if(!q)fail('This quote is unavailable or has expired.',409);
  if(q.status==='accepted'&&q.order_ref){
    const existingOrder=await db.prepare('SELECT rowid AS order_id, reference FROM orders WHERE reference=?').bind(q.order_ref).first();
    if(existingOrder)return json({reference:existingOrder.reference,order_id:existingOrder.order_id});
  }
  if(q.status!=='quoted'||!(q.price>0)||q.expires<day){
    fail('This quote is unavailable or has expired.',409);
  }
  const sessCust=await getSessionCustomer(req,db);
  const orderRef=q.order_ref||reference('DVD');
  const existingOrder=await db.prepare('SELECT rowid AS order_id, reference FROM orders WHERE request_key=? OR reference=?').bind(key,orderRef).first();
  const itemsJson=JSON.stringify([{name:q.description,quantity:1,price:q.price,notes:'Quote '+q.reference}]);
  if(existingOrder){
    await db.batch([
      db.prepare("UPDATE orders SET total=?,status='confirmed',payment_method=?,items=?,created=?,customer_identity=CASE WHEN customer_identity='' THEN ? ELSE customer_identity END,customer_email=CASE WHEN customer_email='' THEN ? ELSE customer_email END WHERE reference=?").bind(q.price,paymentMethod,itemsJson,date,sessCust?.identity||'',sessCust?.email||'',existingOrder.reference),
      db.prepare("UPDATE quotes SET status='accepted',order_ref=? WHERE token=?").bind(existingOrder.reference,token)
    ]);
  }else{
    await db.batch([
      db.prepare("INSERT INTO orders(reference,name,phone,fulfilment,address,items,total,created,request_key,payment_method,payment_account,status,quote_ref,customer_identity,customer_email) VALUES(?,?,?,'custom','',?,?,?,?,?,'','confirmed',?,?,?) ON CONFLICT(request_key) DO NOTHING").bind(orderRef,q.name,q.phone,itemsJson,q.price,date,key,paymentMethod,q.reference,q.customer_identity||sessCust?.identity||'',q.customer_email||sessCust?.email||''),
      db.prepare("UPDATE quotes SET status='accepted',order_ref=? WHERE token=?").bind(orderRef,token)
    ]);
  }
  const row=await db.prepare('SELECT rowid AS order_id, reference FROM orders WHERE request_key=? OR reference=?').bind(key,orderRef).first();
  if(!row)fail('This quote is unavailable or has expired.',409);
  return json({reference:row.reference,order_id:row.order_id});
}
export async function shop(req,env,path){
  const db=env.DB;
  if(path==='/api/shop'&&req.method==='GET'){
    const [catalogueRows,settings]=await Promise.all([db.prepare('SELECT * FROM products ORDER BY rowid').all(),db.prepare('SELECT delivery,checkout,pickup FROM settings WHERE id=1').first()]);
    return json({products:catalogueRows.results,settings});
  }
  if(path==='/api/quote'&&req.method==='GET'){
    const token=new URL(req.url).searchParams.get('token')||'';
    if(typeof token!=='string'||token.includes('\0')||token.length>80)fail('Quote link not found.',404);
    const row=await db.prepare('SELECT reference,name,description,status,price,expires,order_ref FROM quotes WHERE token=?').bind(token).first();
    if(!row)fail('Quote link not found.',404);return json(row);
  }
  if(path==='/api/customer/orders'&&req.method==='GET'){
    const sessCust=await getSessionCustomer(req,db);
    if(!sessCust)return json({error:'Sign in required.'},401);
    const emailArg=sessCust.email||'__NO_MATCH__';
    const phoneDigits=normPhone(sessCust.phone);
    const phonePattern=phoneDigits.length>=7?'%'+phoneDigits:'__NO_MATCH__';
    const nameArg=sessCust.name&&sessCust.name.length>=3?sessCust.name.toLowerCase():'__NO_MATCH__';
    const rows=(await db.prepare(`SELECT o.rowid AS order_id, o.*, COALESCE((SELECT SUM(amount) FROM payments p WHERE p.reference=o.reference),0) paid
      FROM orders o
      WHERE (o.customer_identity<>'' AND o.customer_identity=?)
         OR (o.customer_email<>'' AND lower(o.customer_email)=?)
         OR (o.payment_account<>'' AND lower(o.payment_account)=?)
         OR (o.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(o.phone,' ',''),'-',''),'+',''),'(','') LIKE ?)
         OR (o.payment_account<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(o.payment_account,' ',''),'-',''),'+',''),'(','') LIKE ?)
         OR (o.name<>'' AND lower(trim(o.name))=?)
      ORDER BY o.created DESC, o.rowid DESC`).bind(sessCust.identity,emailArg,emailArg,phonePattern,phonePattern,nameArg).all()).results;
    return json({orders:rows});
  }
  if(path==='/api/customer/quotes'&&req.method==='GET'){
    const sessCust=await getSessionCustomer(req,db);
    if(!sessCust)return json({error:'Sign in required.'},401);
    const emailArg=sessCust.email||'__NO_MATCH__';
    const phoneDigits=normPhone(sessCust.phone);
    const phonePattern=phoneDigits.length>=7?'%'+phoneDigits:'__NO_MATCH__';
    const nameArg=sessCust.name&&sessCust.name.length>=3?sessCust.name.toLowerCase():'__NO_MATCH__';
    const rows=(await db.prepare(`SELECT q.rowid AS quote_id, q.reference,q.token,q.name,q.phone,q.description,q.status,q.price,q.expires,q.order_ref,q.admin_reply,q.admin_reply_at,q.created,
      (SELECT o.rowid FROM orders o WHERE o.reference=q.order_ref OR o.quote_ref=q.reference LIMIT 1) AS order_id
      FROM quotes q
      WHERE (q.customer_identity<>'' AND q.customer_identity=?)
         OR (q.customer_email<>'' AND lower(q.customer_email)=?)
         OR (q.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(q.phone,' ',''),'-',''),'+',''),'(','') LIKE ?)
         OR (q.name<>'' AND lower(trim(q.name))=?)
         OR q.description LIKE ?
      ORDER BY q.created DESC, q.rowid DESC`).bind(sessCust.identity,emailArg,phonePattern,nameArg,sessCust.email?'%'+sessCust.email+'%':'__NO_MATCH__').all()).results;
    return json({quotes:rows});
  }
  if(path==='/api/customer/notifications'&&req.method==='GET'){
    const sessCust=await getSessionCustomer(req,db);
    if(!sessCust)return json({error:'Sign in required.'},401);
    const emailArg=sessCust.email||'__NO_MATCH__';
    const phoneDigits=normPhone(sessCust.phone);
    const phonePattern=phoneDigits.length>=7?'%'+phoneDigits:'__NO_MATCH__';
    const nameArg=sessCust.name&&sessCust.name.length>=3?sessCust.name.toLowerCase():'__NO_MATCH__';
    const rows=(await db.prepare(`SELECT DISTINCT n.* FROM customer_notifications n
      WHERE (n.customer_identity<>'' AND n.customer_identity=?)
         OR (n.customer_email<>'' AND lower(n.customer_email)=?)
         OR (n.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(n.phone,' ',''),'-',''),'+',''),'(','') LIKE ?)
         OR (n.order_ref<>'' AND n.order_ref IN (
           SELECT o.reference FROM orders o
           WHERE (o.customer_identity<>'' AND o.customer_identity=?)
              OR (o.customer_email<>'' AND lower(o.customer_email)=?)
              OR (o.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(o.phone,' ',''),'-',''),'+',''),'(','') LIKE ?)
              OR (o.name<>'' AND lower(trim(o.name))=?)
         ))
         OR (n.quote_ref<>'' AND n.quote_ref IN (
           SELECT q.reference FROM quotes q
           WHERE (q.customer_identity<>'' AND q.customer_identity=?)
              OR (q.customer_email<>'' AND lower(q.customer_email)=?)
              OR (q.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(q.phone,' ',''),'-',''),'+',''),'(','') LIKE ?)
              OR (q.name<>'' AND lower(trim(q.name))=?)
         ))
      ORDER BY n.created DESC LIMIT 40`).bind(
        sessCust.identity,emailArg,phonePattern,
        sessCust.identity,emailArg,phonePattern,nameArg,
        sessCust.identity,emailArg,phonePattern,nameArg
      ).all()).results;
    const unreadCount=rows.filter(r=>!r.read).length;
    return json({notifications:rows,unreadCount});
  }
  if(path==='/api/customer/notifications/read'&&req.method==='POST'){
    const sessCust=await getSessionCustomer(req,db);
    if(!sessCust)return json({error:'Sign in required.'},401);
    const body=await req.json().catch(()=>({}));
    const emailArg=sessCust.email||'__NO_MATCH__';
    const phoneDigits=normPhone(sessCust.phone);
    const phonePattern=phoneDigits.length>=7?'%'+phoneDigits:'__NO_MATCH__';
    const nameArg=sessCust.name&&sessCust.name.length>=3?sessCust.name.toLowerCase():'__NO_MATCH__';
    const ownershipFilter=`(
      (customer_identity<>'' AND customer_identity=?)
      OR (customer_email<>'' AND lower(customer_email)=?)
      OR (phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(phone,' ',''),'-',''),'+',''),'(','') LIKE ?)
      OR (order_ref<>'' AND order_ref IN (SELECT o.reference FROM orders o WHERE (o.customer_identity<>'' AND o.customer_identity=?) OR (o.customer_email<>'' AND lower(o.customer_email)=?) OR (o.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(o.phone,' ',''),'-',''),'+',''),'(','') LIKE ?) OR (o.name<>'' AND lower(trim(o.name))=?)))
      OR (quote_ref<>'' AND quote_ref IN (SELECT q.reference FROM quotes q WHERE (q.customer_identity<>'' AND q.customer_identity=?) OR (q.customer_email<>'' AND lower(q.customer_email)=?) OR (q.phone<>'' AND REPLACE(REPLACE(REPLACE(REPLACE(q.phone,' ',''),'-',''),'+',''),'(','') LIKE ?) OR (q.name<>'' AND lower(trim(q.name))=?)))
    )`;
    if(body&&typeof body.id==='string'&&body.id.length>0&&body.id.length<=120){
      await db.prepare(`UPDATE customer_notifications SET read=1 WHERE id=? AND ${ownershipFilter}`).bind(
        body.id,
        sessCust.identity,emailArg,phonePattern,
        sessCust.identity,emailArg,phonePattern,nameArg,
        sessCust.identity,emailArg,phonePattern,nameArg
      ).run();
    }else if(body&&body.all){
      await db.prepare(`UPDATE customer_notifications SET read=1 WHERE read=0 AND ${ownershipFilter}`).bind(
        sessCust.identity,emailArg,phonePattern,
        sessCust.identity,emailArg,phonePattern,nameArg,
        sessCust.identity,emailArg,phonePattern,nameArg
      ).run();
    }
    return json({ok:true});
  }
  if(path==='/api/customer/claim'&&req.method==='POST'){
    const sessCust=await getSessionCustomer(req,db);
    if(!sessCust)return json({error:'Sign in required.'},401);
    const body=await req.json().catch(()=>({}));
    const orderRefs=Array.isArray(body.orders)?body.orders.slice(0,25):[];
    const quoteRefs=Array.isArray(body.quotes)?body.quotes.slice(0,25):[];
    for(const item of orderRefs){
      if(item&&typeof item.reference==='string'&&typeof item.key==='string'&&item.key.length>=16){
        await db.prepare("UPDATE orders SET customer_identity=?,customer_email=? WHERE reference=? AND request_key=? AND customer_identity=''").bind(sessCust.identity,sessCust.email,item.reference,item.key).run();
        await db.prepare("UPDATE customer_notifications SET customer_identity=?,customer_email=? WHERE order_ref=? AND customer_identity=''").bind(sessCust.identity,sessCust.email,item.reference).run();
      }
    }
    for(const item of quoteRefs){
      if(item&&typeof item.reference==='string'&&typeof item.token==='string'&&item.token.length>=16){
        await db.prepare("UPDATE quotes SET customer_identity=?,customer_email=? WHERE reference=? AND token=? AND customer_identity=''").bind(sessCust.identity,sessCust.email,item.reference,item.token).run();
        await db.prepare("UPDATE orders SET customer_identity=?,customer_email=? WHERE request_key=? AND customer_identity=''").bind(sessCust.identity,sessCust.email,'quote:'+item.token).run();
        await db.prepare("UPDATE customer_notifications SET customer_identity=?,customer_email=? WHERE quote_ref=? AND customer_identity=''").bind(sessCust.identity,sessCust.email,item.reference).run();
      }
    }
    return json({ok:true});
  }
  if(path==='/api/order-status'&&req.method==='GET'){
    await throttle(req,db,'order-lookup',30,300);
    const params=new URL(req.url).searchParams;
    const ref=(params.get('reference')||'').trim();
    const phone=(params.get('phone')||'').trim();
    if(!ref||ref.length>40||ref.includes('\0')||!phone||phone.length>40||phone.includes('\0'))fail('Enter your order reference and phone number.');
    const row=await db.prepare('SELECT o.rowid AS order_id,o.reference,o.name,o.phone,o.fulfilment,o.address,o.items,o.total,o.payment_method,o.status,o.quote_ref,o.created,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.reference=o.reference),0) paid FROM orders o WHERE upper(o.reference)=upper(?)').bind(ref).first();
    const norm=v=>String(v||'').replace(/\D/g,'');
    const a=norm(row?.phone),b=norm(phone);
    if(!row||!b||(a!==b&&!(b.length>=7&&a.endsWith(b.slice(-7))))){
      fail('Order not found. Check your reference and phone number.',404);
    }
    return json({
      order_id:row.order_id,
      reference:row.reference,
      name:row.name,
      fulfilment:row.fulfilment,
      address:row.address,
      items:row.items,
      total:row.total,
      paid:row.paid,
      payment_method:row.payment_method,
      status:row.status,
      quote_ref:row.quote_ref,
      created:row.created
    });
  }
  if(req.method!=='POST')fail('Page not found.',404);
  if(path==='/api/assistant'){
    await throttle(req,db,'ai-assistant',40,300);
    return assistantChat(req,env);
  }
  if(path==='/api/design-brief'){
    await throttle(req,db,'ai-brief',40,300);
    return refineDesignBrief(req,env);
  }
  if(path==='/api/event'){
    await throttle(req,db,'analytics',300,60);
    const body=await req.json();
    if(!body||typeof body!=='object'||Array.isArray(body))fail('Invalid event.');
    const {visitor,kind,product}=body;
    let validProduct = '';
    if (product && typeof product === 'string' && !product.includes('\0') && product.length <= 100) {
      const found = await db.prepare('SELECT id FROM products WHERE id=?').bind(product).first();
      if (found) validProduct = found.id;
    }
    await db.prepare('INSERT INTO events VALUES(?,?,?,?)').bind(now().slice(0,10),kind,validProduct,visitor).run();
    return json({ok:true});
  }
  await throttle(req,db,'submission',30,600);
  if(path==='/api/order')return order(req,db);
  if(path==='/api/quote')return quote(req,env);
  if(path==='/api/accept')return accept(req,db);
  fail('Page not found.',404);
}
