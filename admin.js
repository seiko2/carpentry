// Dispatch only after the worker validates Seiko session, password rotation and request origin.
const json = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control':'no-store'}});
const reject = message => { throw new InputError(message); };
class InputError extends Error {}
function field(value, name, max, required = true) {
  if (typeof value !== 'string' || value.includes('\0') || value.trim().length > max || (required && !value.trim())) reject('Check ' + name + '.');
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
  const rawPage = url.searchParams.get('page');
  const page = rawPage === null ? 0 : Number(rawPage);
  if (!Number.isSafeInteger(page) || page < 0 || page > 1000000) return json({error:'Invalid page.'},400);
  const offset = page * 30;
  try {
    if (request.method === 'GET') {
      if (route === 'overview') {
        const days = Number(url.searchParams.get('days') || 30);
        if (![7,30,90].includes(days)) reject('Choose a supported date range.');
        const since = new Date(Date.now() - (days-1)*86400000).toISOString().slice(0,10);
        const prevStart = new Date(Date.now() - (days*2-1)*86400000).toISOString().slice(0,10);
        const [activity,prevActivity,daily,dailyOrders,popular,sales,prevSales,collected,outstanding,paymentMix,quotes,quoteStatuses,recentOrders,recentQuotes] = await Promise.all([
          sql("SELECT COUNT(DISTINCT CASE WHEN kind='visit' THEN visitor END) visitors, COUNT(CASE WHEN kind='visit' THEN 1 END) visits, COUNT(CASE WHEN kind='view' THEN 1 END) views, COUNT(CASE WHEN kind='cart' THEN 1 END) carts FROM events WHERE day>=?",since).first(),
          sql("SELECT COUNT(DISTINCT CASE WHEN kind='visit' THEN visitor END) visitors, COUNT(CASE WHEN kind='visit' THEN 1 END) visits, COUNT(CASE WHEN kind='view' THEN 1 END) views, COUNT(CASE WHEN kind='cart' THEN 1 END) carts FROM events WHERE day>=? AND day<?",prevStart,since).first(),
          list("SELECT day, COUNT(CASE WHEN kind='visit' THEN 1 END) visits, COUNT(CASE WHEN kind='view' THEN 1 END) views, COUNT(CASE WHEN kind='cart' THEN 1 END) carts FROM events WHERE day>=? GROUP BY day ORDER BY day ASC",since),
          list("SELECT substr(created,1,10) day, COUNT(*) orders, COALESCE(SUM(total),0) revenue FROM orders WHERE status='confirmed' AND substr(created,1,10)>=? GROUP BY substr(created,1,10) ORDER BY day ASC",since),
          list("SELECT p.name, COUNT(*) views FROM events e JOIN products p ON p.id=e.product WHERE e.kind='view' AND e.day>=? GROUP BY p.id ORDER BY views DESC LIMIT 8",since),
          sql("SELECT COUNT(*) count, COALESCE(SUM(total),0) value FROM orders WHERE status='confirmed' AND substr(created,1,10)>=?",since).first(),
          sql("SELECT COUNT(*) count, COALESCE(SUM(total),0) value FROM orders WHERE status='confirmed' AND substr(created,1,10)>=? AND substr(created,1,10)<?",prevStart,since).first(),
          sql("SELECT COALESCE(SUM(amount),0) total FROM payments WHERE substr(created,1,10)>=?",since).first(),
          sql("SELECT COALESCE(SUM(o.total-COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.reference=o.reference),0)),0) total FROM orders o WHERE o.status='confirmed'").first(),
          list("SELECT COALESCE(NULLIF(payment_method,''),'cash') method, COUNT(*) count, COALESCE(SUM(total),0) total FROM orders WHERE status='confirmed' AND substr(created,1,10)>=? GROUP BY method ORDER BY total DESC",since),
          sql("SELECT COUNT(*) count FROM quotes WHERE substr(created,1,10)>=?",since).first(),
          list("SELECT status, COUNT(*) count FROM quotes GROUP BY status"),
          list("SELECT o.rowid AS order_id,o.reference,o.name,o.total,o.payment_method,o.fulfilment,o.status,o.quote_ref,o.created,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.reference=o.reference),0) paid FROM orders o ORDER BY created DESC,o.rowid DESC LIMIT 6"),
          list("SELECT reference,name,status,price,order_ref,created FROM quotes ORDER BY created DESC,reference LIMIT 5")
        ]);
        return json({activity,prevActivity,daily,dailyOrders,popular,sales,prevSales,collected:collected?.total||0,outstanding:outstanding?.total||0,paymentMix,quotes,quoteStatuses,recentOrders,recentQuotes,generatedAt:new Date().toISOString()});
      }
      if (route === 'catalogue') return json(await list('SELECT * FROM products ORDER BY category,name'));
      if (route === 'settings') return json(await sql('SELECT delivery,checkout,pickup FROM settings WHERE id=1').first());
      if (route === 'quotes') return json(pageOf(await list('SELECT rowid AS quote_id,reference,token,name,phone,description,file_key IS NOT NULL AND file_key<>\'\' AS has_file,status,price,expires,order_ref,created,(SELECT o.rowid FROM orders o WHERE o.reference=quotes.order_ref OR o.quote_ref=quotes.reference LIMIT 1) AS order_id FROM quotes ORDER BY created DESC,rowid DESC LIMIT 31 OFFSET ?',offset)));
      if (route === 'file') {
        const refParam = url.searchParams.get('reference') || '';
        if (typeof refParam !== 'string' || refParam.includes('\0') || refParam.length > 64) return json({error:'File unavailable.'},404);
        const quote = await sql('SELECT file_key,file_type FROM quotes WHERE reference=?',refParam).first();
        const file = quote?.file_key && await env.FILES.get(quote.file_key);
        if (!file) return json({error:'File unavailable.'},404);
        const ext = {'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'}[quote.file_type] || 'bin';
        return new Response(file.body,{headers:{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'attachment; filename="design.'+ext+'"'}});
      }
      if (route === 'orders') return json(pageOf(await list('SELECT o.rowid AS order_id,o.*,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.reference=o.reference),0) paid FROM orders o ORDER BY created DESC,o.rowid DESC LIMIT 31 OFFSET ?',offset)));
      if (route === 'finance') {
        const [orders,paid,expenses,paymentsSeries,expensesSeries,expenseCategories] = await Promise.all([
          sql("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status='confirmed'").first(),
          sql('SELECT COALESCE(SUM(amount),0) n FROM payments').first(),
          sql('SELECT COALESCE(SUM(amount),0) n FROM expenses').first(),
          list('SELECT substr(created,1,10) day, COALESCE(SUM(amount),0) total FROM payments GROUP BY substr(created,1,10) ORDER BY day ASC LIMIT 30'),
          list('SELECT day, COALESCE(SUM(amount),0) total FROM expenses GROUP BY day ORDER BY day ASC LIMIT 30'),
          list('SELECT category, COALESCE(SUM(amount),0) total FROM expenses GROUP BY category ORDER BY total DESC LIMIT 8')
        ]);
        return json({ordered:orders.n,received:paid.n,expenses:expenses.n,paymentsSeries,expensesSeries,expenseCategories});
      }
      if (route === 'payments') return json(pageOf(await list('SELECT * FROM payments ORDER BY created DESC,id LIMIT 31 OFFSET ?',offset)));
      if (route === 'expenses') return json(pageOf(await list('SELECT * FROM expenses ORDER BY day DESC,rowid DESC LIMIT 31 OFFSET ?',offset)));
      if (route === 'employees') return json(pageOf(await list('SELECT * FROM employees ORDER BY name,id LIMIT 31 OFFSET ?',offset)));
      if (route === 'leave') return json(pageOf(await list('SELECT l.*,e.name FROM staff_leave l JOIN employees e ON l.employee_id=e.id ORDER BY l.start DESC,l.rowid DESC LIMIT 31 OFFSET ?',offset)));
    }
    if (request.method === 'POST') {
      if (route === 'product-image') {
        const ctype = request.headers.get('content-type') || '';
        if (!ctype.includes('multipart/form-data')) reject('Upload a JPG, PNG, or WebP image file.');
        const form = await request.formData();
        const file = form.get('file');
        if (!file || typeof file === 'string' || !file.size) reject('Choose a product photo from your device.');
        if (file.size > 4194304) return json({ error: 'Choose an image smaller than 4 MiB.' }, 413);
        const bytes = new Uint8Array(await file.arrayBuffer());
        const matchAt = (offset, sig) => sig.every((v, i) => bytes[offset + i] === v);
        let ext = '', contentType = '';
        if (matchAt(0, [255, 216, 255])) { ext = 'jpg'; contentType = 'image/jpeg'; }
        else if (matchAt(0, [137, 80, 78, 71, 13, 10, 26, 10])) { ext = 'png'; contentType = 'image/png'; }
        else if (bytes.length >= 12 && matchAt(0, [82, 73, 70, 70]) && matchAt(8, [87, 69, 66, 80])) { ext = 'webp'; contentType = 'image/webp'; }
        else reject('Unsupported image format. Choose a JPG, PNG, or WebP photo.');
        const filename = 'catalogue-' + crypto.randomUUID() + '.' + ext;
        await env.FILES.put('catalogue/' + filename, bytes, { httpMetadata: { contentType } });
        return json({ ok: true, image: '/assets/uploads/' + filename });
      }
      if (!request.headers.get('content-type')?.includes('application/json')) reject('Expected a JSON submission.');
      let b;
      try {b=await request.json();} catch {reject('Invalid form.');}
      if (!b || Array.isArray(b) || typeof b !== 'object') reject('Invalid form.');
      const notifyCustomer = async ({ identity = '', email = '', phone = '', orderRef = '', quoteRef = '', orderId = null, kind = 'status_change', title, message }) => {
        await sql(
          'INSERT INTO customer_notifications(id,customer_identity,customer_email,phone,order_ref,quote_ref,order_id,kind,title,message,read,created) VALUES(?,?,?,?,?,?,?,?,?,?,0,?)',
          crypto.randomUUID(),
          String(identity || ''),
          String(email || '').toLowerCase(),
          String(phone || ''),
          String(orderRef || ''),
          String(quoteRef || ''),
          orderId ?? null,
          kind,
          String(title || 'Workshop update').slice(0, 160),
          String(message || '').slice(0, 1000),
          new Date().toISOString()
        ).run();
      };
      let result;
      if (route === 'catalogue') {
        result = await sql('UPDATE products SET price=? WHERE id=?',b.price===null ? null : money(b.price),field(b.id,'product',100)).run();
      } else if (route === 'product') {
        const id = field(b.id,'product slug',60).toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-+|-+$/g,'');
        if (id.length < 2) reject('Enter a valid product ID.');
        const name = field(b.name,'product name',120);
        const category = field(b.category,'category',80);
        const description = field(b.description,'description',600);
        const image = typeof b.image === 'string' && b.image.startsWith('/assets/') && !b.image.includes('\0') ? b.image.slice(0,200) : '/assets/dining.webp';
        const price = b.price === null || b.price === '' ? null : money(b.price);
        result = await sql('INSERT INTO products(id,name,category,description,image,price) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,category=excluded.category,description=excluded.description,image=excluded.image,price=excluded.price',id,name,category,description,image,price).run();
      } else if (route === 'settings') {
        result = await sql('UPDATE settings SET delivery=?,checkout=?,pickup=? WHERE id=1',b.delivery===null ? null : money(b.delivery,true),field(b.checkout,'checkout instructions',1000,false),field(b.pickup,'pickup details',500,false)).run();
      } else if (route === 'quotes') {
        const qRef = field(b.reference,'quote',100);
        const meta = await sql('SELECT q.reference,q.order_ref,q.phone,q.customer_identity,q.customer_email,(SELECT o.rowid FROM orders o WHERE o.reference=q.order_ref OR o.quote_ref=q.reference LIMIT 1) AS order_id FROM quotes q WHERE q.reference=?',qRef).first();
        if (b.status === 'declined') {
          result = await sql("UPDATE quotes SET status='declined' WHERE reference=? AND status<>'accepted'",qRef).run();
          if (result.meta.changes) {
            await sql("UPDATE orders SET status='declined',total=0 WHERE quote_ref=? OR reference=(SELECT order_ref FROM quotes WHERE reference=?)",qRef,qRef).run();
            await notifyCustomer({
              identity: meta?.customer_identity,
              email: meta?.customer_email,
              phone: meta?.phone,
              orderRef: meta?.order_ref,
              quoteRef: qRef,
              orderId: meta?.order_id,
              kind: 'status_change',
              title: 'Quote declined by workshop',
              message: `Quote ${qRef}${meta?.order_ref ? ' (' + meta.order_ref + ')' : ''} was marked as unavailable for this specification.`
            });
          }
        } else if (b.status === 'pending') {
          result = await sql("UPDATE quotes SET status='pending',price=NULL,expires=NULL WHERE reference=? AND status<>'accepted'",qRef).run();
          if (result.meta.changes) {
            await sql("UPDATE orders SET status='pending',total=0 WHERE quote_ref=? OR reference=(SELECT order_ref FROM quotes WHERE reference=?)",qRef,qRef).run();
            await notifyCustomer({
              identity: meta?.customer_identity,
              email: meta?.customer_email,
              phone: meta?.phone,
              orderRef: meta?.order_ref,
              quoteRef: qRef,
              orderId: meta?.order_id,
              kind: 'status_change',
              title: 'Quote reopened for pricing',
              message: `Quote ${qRef}${meta?.order_ref ? ' (' + meta.order_ref + ')' : ''} is back under workshop review.`
            });
          }
        } else {
          const expires=day(b.expires);
          if (expires<new Date().toISOString().slice(0,10)) reject('Choose today or a future expiry date.');
          const priceVal = money(b.price);
          result = await sql("UPDATE quotes SET price=?,expires=?,status='quoted' WHERE reference=? AND status<>'accepted'",priceVal,expires,qRef).run();
          if (result.meta.changes) {
            await sql("UPDATE orders SET status='quoted',total=?,items=json_array(json_object('name',(SELECT description FROM quotes WHERE reference=?),'quantity',1,'price',?,'notes','Quote '||?)) WHERE quote_ref=? OR reference=(SELECT order_ref FROM quotes WHERE reference=?)",priceVal,qRef,priceVal,qRef,qRef,qRef).run();
            await notifyCustomer({
              identity: meta?.customer_identity,
              email: meta?.customer_email,
              phone: meta?.phone,
              orderRef: meta?.order_ref,
              quoteRef: qRef,
              orderId: meta?.order_id,
              kind: 'status_change',
              title: 'Custom quote approved & priced',
              message: `Quote ${qRef}${meta?.order_ref ? ' (' + meta.order_ref + ')' : ''} is ready at UGX ${priceVal.toLocaleString('en-UG')} (valid through ${expires}).`
            });
          }
        }
      } else if (route === 'reply') {
        const ref = field(b.reference,'reference',100);
        const msg = field(b.message,'reply message',800);
        const statusTitle = typeof b.title === 'string' && b.title.trim() ? b.title.trim().slice(0, 120) : 'Reply from DVD Workshop';
        const stamp = new Date().toISOString();
        let ord = await sql('SELECT rowid AS order_id,reference,quote_ref,phone,customer_identity,customer_email FROM orders WHERE reference=? OR quote_ref=?',ref,ref).first();
        let qt = await sql('SELECT reference,order_ref,phone,customer_identity,customer_email FROM quotes WHERE reference=? OR order_ref=?',ref,ref).first();
        if (!ord && !qt) return json({ error: 'Order or quote not found.' }, 404);
        if (ord) {
          await sql('UPDATE orders SET admin_reply=?,admin_reply_at=? WHERE reference=?',msg,stamp,ord.reference).run();
        }
        if (qt) {
          await sql('UPDATE quotes SET admin_reply=?,admin_reply_at=? WHERE reference=?',msg,stamp,qt.reference).run();
        }
        await notifyCustomer({
          identity: ord?.customer_identity || qt?.customer_identity || '',
          email: ord?.customer_email || qt?.customer_email || '',
          phone: ord?.phone || qt?.phone || '',
          orderRef: ord?.reference || qt?.order_ref || '',
          quoteRef: qt?.reference || ord?.quote_ref || '',
          orderId: ord?.order_id ?? null,
          kind: 'admin_reply',
          title: statusTitle,
          message: msg
        });
        return json({ ok: true, admin_reply: msg, admin_reply_at: stamp });
      } else if (route === 'payments') {
        const ref=field(b.reference,'order reference',100), amount=money(b.amount), note=field(b.note,'payment note',250,false), id=key(b.key);
        result=await sql('INSERT OR IGNORE INTO payments(id,reference,amount,note,created) SELECT ?,reference,?,?,? FROM orders o WHERE reference=? AND total-COALESCE((SELECT SUM(amount) FROM payments WHERE reference=o.reference),0)>=?',id,amount,note,new Date().toISOString(),ref,amount).run();
        if (!result.meta.changes) {
          const existing=await sql('SELECT reference,amount,note FROM payments WHERE id=?',id).first();
          if (existing?.reference===ref && existing.amount===amount && existing.note===note) return json({ok:true});
          reject('The payment exceeds the outstanding balance or the order is unavailable.');
        }
        const ordMeta = await sql('SELECT o.rowid AS order_id,o.reference,o.quote_ref,o.total,o.phone,o.customer_identity,o.customer_email,COALESCE((SELECT SUM(amount) FROM payments p WHERE p.reference=o.reference),0) paid FROM orders o WHERE o.reference=?',ref).first();
        if (ordMeta) {
          const balance = Math.max(0, Number(ordMeta.total || 0) - Number(ordMeta.paid || 0));
          await notifyCustomer({
            identity: ordMeta.customer_identity,
            email: ordMeta.customer_email,
            phone: ordMeta.phone,
            orderRef: ordMeta.reference,
            quoteRef: ordMeta.quote_ref,
            orderId: ordMeta.order_id,
            kind: 'status_change',
            title: balance === 0 ? 'Payment confirmed · Paid in full' : 'Payment deposit recorded',
            message: `Received UGX ${amount.toLocaleString('en-UG')} for ${ordMeta.reference}${ordMeta.order_id ? ' (#ORD-' + ordMeta.order_id + ')' : ''}. ${balance === 0 ? 'Balance cleared.' : 'Remaining balance: UGX ' + balance.toLocaleString('en-UG') + '.'}`
          });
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
