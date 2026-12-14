// Dispatch only after the worker validates Seiko     session, password rotation and request origin.
const json = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control':'no-store'}});
const reject = message => { throw new InputError(message); };
class InputError extends Error {}
function field(value, name, max, required = true) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) reject('Check ' + name + '.');
  return value.trim();
}
function money(value, allowZero = false) {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1) || value > 100000000000) reject('Enter a valid whole amount in UGX.');
  return value;
}
function day(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) reject('Choose a valid date.');
  return value;
}
function key(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9-]{12,64}$/.test(value)) reject('Reload the form and try again.');
  return value;
}
function pageOf(rows) { return {rows:rows.slice(0,30),more:rows.length>30}; }
export async function admin(request, env, path) {
  const route = path.replace(/^\/api\/admin\/?/,'').replace(/^\//,'');
  const url = new URL(request.url);
  const db = env.DB;
  const sql = (query, ...args) => args.length ? db.prepare(query).bind(...args) : db.prepare(query);
  const list = async (query,...args) => (await sql(query,...args).all()).results;
  const page = Number(url.searchParams.get('page') || 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 1000000) return json({error:'Invalid page.'},400);
  const offset = page * 30;
  try {
    if (request.method === 'GET') {
      if (route === 'overview') {
        const days = Number(url.searchParams.get('days') || 30);
        if (![7,30,90].includes(days)) reject('Choose a supported date range.');
        const since = new Date(Date.now() - (days-1)*86400000).toISOString().slice(0,10);
        const [activity,daily,popular,sales,quotes] = await Promise.all([
          sql("SELECT COUNT(DISTINCT CASE WHEN kind='visit' THEN visitor END) visitors, COUNT(CASE WHEN kind='visit' THEN 1 END) visits, COUNT(CASE WHEN kind='view' THEN 1 END) views, COUNT(CASE WHEN kind='cart' THEN 1 END) carts FROM events WHERE day>=?",since).first(),
          list("SELECT day, COUNT(*) visits FROM events WHERE kind='visit' AND day>=? GROUP BY day ORDER BY day DESC",since),
          list("SELECT p.name, COUNT(*) views FROM events e JOIN products p ON p.id=e.product WHERE e.kind='view' AND e.day>=? GROUP BY p.id ORDER BY views DESC LIMIT 8",since),
          sql("SELECT COUNT(*) count, COALESCE(SUM(total),0) value FROM orders WHERE substr(created,1,10)>=?",since).first(),
          sql("SELECT COUNT(*) count FROM quotes WHERE substr(created,1,10)>=?",since).first()
        ]);
        return json({activity,daily,popular,sales,quotes});
      }
      if (route === 'catalogue') return json(await list('SELECT * FROM products ORDER BY category,name'));
      if (route === 'settings') return json(await sql('SELECT delivery,checkout,pickup FROM settings WHERE id=1').first());
      if (route === 'quotes') return json(pageOf(await list('SELECT reference,token,name,phone,description,file_key IS NOT NULL AND file_key<>\'\' AS has_file,status,price,expires,order_ref,created FROM quotes ORDER BY created DESC,reference LIMIT 31 OFFSET ?',offset)));
      if (route === 'file') {
        const quote = await sql('SELECT file_key,file_type FROM quotes WHERE reference=?',url.searchParams.get('reference') || '').first();
        const file = quote?.file_key && await env.FILES.get(quote.file_key);
        if (!file) return json({error:'File unavailable.'},404);
        const ext = {'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[quote.file_type] || 'bin';
        return new Response(file.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'attachment; filename="design.'+ext+'"'}});
      }
      if (route === 'orders') return json(pageOf(await list('SELECT o.*,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.reference=o.reference),0) paid FROM orders o ORDER BY created DESC,reference LIMIT 31 OFFSET ?',offset)));
      if (route === 'finance') {
        const [orders,paid,expenses] = await Promise.all([sql('SELECT COALESCE(SUM(total),0) n FROM orders').first(),sql('SELECT COALESCE(SUM(amount),0) n FROM payments').first(),sql('SELECT COALESCE(SUM(amount),0) n FROM expenses').first()]);
        return json({ordered:orders.n,received:paid.n,expenses:expenses.n});
      }
      if (route === 'payments') return json(pageOf(await list('SELECT * FROM payments ORDER BY created DESC,id LIMIT 31 OFFSET ?',offset)));
      if (route === 'expenses') return json(pageOf(await list('SELECT * FROM expenses ORDER BY day DESC,rowid DESC LIMIT 31 OFFSET ?',offset)));
      if (route === 'employees') return json(pageOf(await list('SELECT * FROM employees ORDER BY name,id LIMIT 31 OFFSET ?',offset)));
      if (route === 'leave') return json(pageOf(await list('SELECT l.*,e.name FROM staff_leave l JOIN employees e ON l.employee_id=e.id ORDER BY l.start DESC,l.rowid DESC LIMIT 31 OFFSET ?',offset)));
    }
    if (request.method === 'POST') {
      if (!request.headers.get('content-type')?.includes('application/json')) reject('Expected a JSON submission.');
      let b;
      try {b=await request.json();} catch {reject('Invalid form.');}
      if (!b || Array.isArray(b) || typeof b !== 'object') reject('Invalid form.');
      let result;
      if (route === 'catalogue') {
        result = await sql('UPDATE products SET price=? WHERE id=?',b.price===null ? null : money(b.price),field(b.id,'product',100)).run();
      } else if (route === 'settings') {
        result = await sql('UPDATE settings SET delivery=?,checkout=?,pickup=? WHERE id=1',money(b.delivery,true),field(b.checkout,'checkout instructions',1000,false),field(b.pickup,'pickup details',500,false)).run();
      } else if (route === 'quotes') {
        const expires=day(b.expires);
        if (expires<new Date().toISOString().slice(0,10)) reject('Choose today or a future expiry date.');
        result = await sql("UPDATE quotes SET price=?,expires=?,status='quoted' WHERE reference=? AND (order_ref IS NULL OR order_ref='') AND status<>'accepted'",money(b.price),expires,field(b.reference,'quote',100)).run();
      } else if (route === 'payments') {
        const ref=field(b.reference,'order reference',100), amount=money(b.amount), note=field(b.note,'payment note',250,false), id=key(b.key);
        result=await sql('INSERT OR IGNORE INTO payments(id,reference,amount,note,created) SELECT ?,reference,?,?,? FROM orders o WHERE reference=? AND total-COALESCE((SELECT SUM(amount) FROM payments WHERE reference=o.reference),0)>=?',id,amount,note,new Date().toISOString(),ref,amount).run();
        if (!result.meta.changes) {
          const existing=await sql('SELECT reference,amount,note FROM payments WHERE id=?',id).first();
          if (existing?.reference===ref && existing.amount===amount && existing.note===note) return json({ok:true});
          reject('The payment exceeds the outstanding balance or the order is unavailable.');
        }
      } else if (route === 'expenses') {
        const id=key(b.key),category=field(b.category,'category',80),note=field(b.note,'description',250),amount=money(b.amount),date=day(b.day);
        result=await sql('INSERT OR IGNORE INTO expenses(id,category,note,amount,day) VALUES(?,?,?,?,?)',id,category,note,amount,date).run();
        if (!result.meta.changes) {
          const old=await sql('SELECT * FROM expenses WHERE id=?',id).first();
          if (old?.category===category && old.note===note && old.amount===amount && old.day===date) return json({ok:true});
        }
      } else if (route === 'employees') {
        result=await sql('INSERT OR IGNORE INTO employees(id,name,role,contact) VALUES(?,?,?,?)',key(b.key),field(b.name,'employee name',120),field(b.role,'role',100),field(b.contact,'contact',160,false)).run();
      } else if (route === 'leave') {
        const start=day(b.start),end=day(b.end);
        if (end<start) reject('The end date must follow the start date.');
        result=await sql('INSERT OR IGNORE INTO staff_leave(id,employee_id,start,end,reason) SELECT ?,id,?,?,? FROM employees WHERE id=?',key(b.key),start,end,field(b.reason,'reason',500),field(b.employee_id,'employee',64)).run();
      } else if (route === 'leave-decision') {
        if (!['approved','declined'].includes(b.status)) reject('Invalid decision.');
        result=await sql("UPDATE staff_leave SET status=? WHERE id=? AND status='pending' AND (?='declined' OR NOT EXISTS(SELECT 1 FROM staff_leave a WHERE a.employee_id=staff_leave.employee_id AND a.status='approved' AND a.start<=staff_leave.end AND a.end>=staff_leave.start))",b.status,key(b.id),b.status).run();
      } else return json({error:'Unknown action.'},404);
      if (!result.meta.changes) return json({error:route === 'leave-decision' ? 'The leave request was already reviewed or overlaps approved leave.' : 'This record changed or is unavailable. Refresh the section and try again.'},409);
      return json({ok:true});
    }
    return json({error:'Unknown action.'},404);
  } catch (error) {
    if (error instanceof InputError) return json({error:error.message},400);
    throw error;
  }
}
