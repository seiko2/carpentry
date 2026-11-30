import {json, fail, throttle} from './auth.js';

// PRODUCT PRICE DEFAULTS: enter live UGX amounts in Admin > Catalogue.
// An unpriced design remains available for a custom quotation.
const catalogue=[
  ['dining','Live-edge dining table','Dining tables','A live-edge top with a river detail. Request your preferred length and seating capacity.','/assets/dining.webp'],
  ['cabinetry','Fitted wardrobe','Cabinetry','Full-height cabinetry with a dressing niche and coordinated doors.','/assets/carbins.webp'],
  ['doors','Carved entrance door','Doors','A timber entrance with carved details and matching trim.','/assets/int.webp'],
  ['built','Hardwood media wall','Built-ins','A timber media wall with a circular display opening.','/assets/built.webp'],
  ['shelves','Curved display shelving','Built-ins','Open display shelves with curved edges and a slatted timber panel.','/assets/hero.webp']
];
export async function seed(db){
  // CHECKOUT SETTINGS: change delivery fees and instructions in the admin dashboard.
  if(await db.prepare('SELECT id FROM settings WHERE id=1').first())return;
  await db.batch([...catalogue.map(row=>db.prepare('INSERT OR IGNORE INTO products VALUES(?,?,?,?,?,NULL)').bind(...row)),
    db.prepare('INSERT OR IGNORE INTO settings VALUES(1,NULL,?,?)').bind('The workshop will contact you to confirm your order and arrange payment.','Contact the workshop to arrange pickup.')]);
}
function field(x,label,max=150){
  if(typeof x!=='string'||!x.trim()||x.length>max)fail('Enter a valid '+label+'.');
  return x.trim();
}
const reference=prefix=>prefix+'-'+crypto.randomUUID().slice(0,13).replace('-','').toUpperCase();
const now=()=>new Date().toISOString();
async function order(req,db){
  const data=await req.json();
  const key=field(data.key,'order key',100);
  if(key.length<16)fail('Refresh the cart and retry.');
  const prior=()=>db.prepare('SELECT reference FROM orders WHERE request_key=?').bind(key).first();
  const done=await prior();if(done)return json(done);
  const name=field(data.name,'name'),phone=field(data.phone,'phone number',40);
  if(!['pickup','delivery'].includes(data.fulfilment))fail('Choose pickup or delivery.');
  const address=data.fulfilment==='delivery'?field(data.address,'delivery address',500):'';
  if(!Array.isArray(data.items)||!data.items.length||data.items.length>40)fail('Review your cart.');
  const products=(await db.prepare('SELECT * FROM products').all()).results;
  const {delivery}=await db.prepare('SELECT delivery FROM settings WHERE id=1').first();
  if(data.fulfilment==='delivery' && (delivery===null || delivery!==data.deliveryFee))fail('Delivery options changed. Refresh your cart before ordering.',409);
  let total=data.fulfilment==='delivery'?delivery:0;
  const ids=new Set();
  const items=data.items.map(line=>{
    const p=products.find(p=>p.id===line.id);
    if(!p||p.price===null||p.price!==line.price)fail('The catalogue price changed. Refresh and review your cart.',409);
    if(ids.has(p.id)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>99)fail('Review the quantities in your cart.');
    ids.add(p.id);total+=line.quantity*p.price;
    return {id:p.id,name:p.name,quantity:line.quantity,price:p.price};
  });
  if(!Number.isSafeInteger(total))fail('Order total exceeds the supported range.');
  await db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(request_key) DO NOTHING').bind(reference('DVD'),name,phone,data.fulfilment,address,JSON.stringify(items),total,now(),key).run();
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
  const ref=reference('Q'),token=crypto.randomUUID();
  try{await env.DB.prepare("INSERT INTO quotes(reference,token,name,phone,description,file_key,file_type,status,created) VALUES(?,?,?,?,?,?,?,'pending',?)").bind(ref,token,name,phone,description,fileKey,type,now()).run();}
  catch(error){if(fileKey)await env.FILES.delete(fileKey);throw error;}
  return json({reference:ref,token},201);
}
async function accept(req,db){
  const token=field((await req.json()).token,'quote link',80);
  const ref=reference('DVD'),date=now(),day=date.slice(0,10);
  const key='quote:'+token;
  await db.batch([db.prepare(`INSERT INTO orders SELECT ?,name,phone,'custom','',json_array(json_object('name',description,'quantity',1,'price',price)),price,?,? FROM quotes WHERE token=? AND status='quoted' AND price>0 AND expires>=? ON CONFLICT(request_key) DO NOTHING`).bind(ref,date,key,token,day),
    db.prepare("UPDATE quotes SET status='accepted',order_ref=(SELECT reference FROM orders WHERE request_key=?) WHERE token=? AND order_ref IS NULL AND EXISTS(SELECT 1 FROM orders WHERE request_key=?)").bind(key,token,key)]);
  const row=await db.prepare('SELECT reference FROM orders WHERE request_key=?').bind(key).first();
  if(!row)fail('This quote is unavailable or has expired.',409);return json(row);
}
export async function shop(req,env,path){
  const db=env.DB;
  if(path==='/api/shop'&&req.method==='GET'){
    const [catalogue,settings]=await Promise.all([db.prepare('SELECT * FROM products ORDER BY rowid').all(),db.prepare('SELECT delivery,checkout,pickup FROM settings WHERE id=1').first()]);
    return json({products:catalogue.results,settings});
  }
  if(path==='/api/quote'&&req.method==='GET'){
    const row=await db.prepare('SELECT reference,description,status,price,expires,order_ref FROM quotes WHERE token=?').bind(new URL(req.url).searchParams.get('token')||'').first();
    if(!row)fail('Quote link not found.',404);return json(row);
  }
  if(req.method!=='POST')fail('Page not found.',404);
  if(path==='/api/event'){
    await throttle(req,db,'analytics',300,60);
    const {visitor,kind,product}=await req.json();
    if(!['visit','view','cart'].includes(kind)||typeof visitor!=='string'||visitor.length<8||visitor.length>80)fail('Invalid event.');
    await db.prepare('INSERT INTO events VALUES(?,?,?,?)').bind(now().slice(0,10),kind,catalogue.some(p=>p[0]===product)?product:'',visitor).run();
    return json({ok:true});
  }
  await throttle(req,db,'submission',30,600);
  if(path==='/api/order')return order(req,db);
  if(path==='/api/quote')return quote(req,env);
  if(path==='/api/accept')return accept(req,db);
  fail('Page not found.',404);
}
