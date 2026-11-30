const workspace = document.querySelector('#workspace');
const side = document.querySelector('#sidebar');
const notice = document.querySelector('#notice');
const sections = {overview:'Visitor analytics',catalogue:'Catalogue & prices',settings:'Checkout settings',quotes:'Design requests',orders:'Orders',finance:'Finance',employees:'People & leave'};
const currency = n => 'UGX ' + Number(n || 0).toLocaleString('en-UG');
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const empty = label => `<p class="empty">${esc(label)}</p>`;
const intro = (title,subtitle,more='') => `<div class="intro"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${more}</div>`;
const stat = (label,val) => `<div class="stat"><strong>${esc(val)}</strong><span>${esc(label)}</span></div>`;
const today = () => new Date().toISOString().slice(0,10);
let access = 'loading', days = 30, serial = 0, noticeTimer;
let pages = {};
function message(text,error=false) {
  clearTimeout(noticeTimer);notice.hidden=false;notice.textContent=text;notice.className=error?'error':'';
  noticeTimer=setTimeout(()=>{notice.hidden=true},error?10000:4500);
}
async function api(path,body) {
  const r=await fetch('/api/admin/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const data=await r.json();
  if (!r.ok) {
    if (r.status===401 && access==='ready') {access='login';renderAccess();}
    throw new Error(data.error || 'Request failed. Try again.');
  }
  return data;
}
function input(label,name,type='text',value='',extra='') {
  return `<label>${esc(label)}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;
}
function area(label,name,value='',extra='') {
  return `<label>${esc(label)}<textarea name="${name}" rows="3" ${extra}>${esc(value)}</textarea></label>`;
}
function form(action,fields,button,attrs='') {
  return `<form data-action="${action}" ${attrs}>${fields}<button>${esc(button)}</button><span class="errors" role="alert"></span></form>`;
}
function bounded(label,name,value='',optional=false) {
  return input(label,name,'number',value,`min="1" max="100000000000" step="1" inputmode="numeric" ${optional?'':'required'}`);
}
function pageList(data,key) {
  const page=pages[key]||0;
  if (!(page || data.more)) return '';
  return `<div class="pager" aria-label="${esc(key)} pages">${page?`<button class="secondary" data-page="${key}" data-index="${page-1}">Previous</button>`:''}<span>Page ${page+1}</span>${data.more?`<button class="secondary" data-page="${key}" data-index="${page+1}">Next</button>`:''}</div>`;
}
const getPage=key=>api(key+'?page='+(pages[key]||0));
function showTable(heads,rows,placeholder) {
  if (!rows.length) return empty(placeholder);
  return `<div class="tablewrap"><table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function renderAccess() {
  side.hidden=access!=='ready';
  if (access==='ready') {render();return;}
  const rotate=access==='rotate';
  const fields=rotate?
    input('Current password','current','password','','required autocomplete="current-password"')+input('New password','password','password','','required minlength="12" maxlength="256" autocomplete="new-password"'):
    input('Username','username','text','seiko','required autocomplete="username"')+input('Password','password','password','','required autocomplete="current-password"');
  workspace.innerHTML=`<section class="panel auth"><h1>${rotate?'Set your new password':'Workshop sign-in'}</h1><p>${rotate?'Choose a private password to open the workshop office.':'Manage orders, commissions, and workshop records.'}</p>${form(rotate?'password':'login',fields,rotate?'Save password':'Sign in')}</section>`;
}
async function checkAccess() {
  try {const state=await api('session');access=state.authenticated?(state.rotate?'rotate':'ready'):'login';renderAccess();}
  catch(e){workspace.innerHTML='<h1>Office unavailable</h1><p>Refresh to try again.</p>';message(e.message,true);}
}
async function overview() {
  const d=await api('overview?days='+days), max=Math.max(1,...d.daily.map(a=>a.visits));
  const range=`<label>Period<select id="period">${[7,30,90].map(n=>`<option value="${n}" ${n===days?'selected':''}>Last ${n} days</option>`).join('')}</select></label>`;
  return intro(sections.overview,'Store activity and customer enquiries during the selected period.',range)+
  `<div class="stats">${[ ['Unique browsers',d.activity.visitors],['Page visits',d.activity.visits],['Product views',d.activity.views],['Cart additions',d.activity.carts],['Orders placed',d.sales.count],['Design requests',d.quotes.count]].map(([k,v])=>stat(k,v)).join('')}</div>
  <div class="grid"><section class="panel"><h2>Daily visits</h2>${d.daily.map(x=>`<div class="barrow"><span>${esc(x.day)}</span><progress value="${Number(x.visits)}" max="${max}" aria-label="Visits on ${esc(x.day)}"></progress><b>${esc(x.visits)}</b></div>`).join('')||empty('Visits appear here as customers browse.')}</section><section class="panel"><h2>Most viewed pieces</h2>${showTable(['Piece','Views'],d.popular.map(x=>[x.name,x.views]),'No product views in this period.')}</section></div>`;
}
async function catalogue() {
  const rows=await api('catalogue');
  return intro(sections.catalogue,'Set each selling price in Uganda shillings. Leave a price blank to accept quote requests only.')+`<div class="grid">${rows.map(x=>`<article class="card"><div class="product"><img src="${esc(x.image)}" alt=""><div><p class="kicker">${esc(x.category)}</p><h3>${esc(x.name)}</h3></div></div>${form('catalogue',bounded('Price (UGX)','price',x.price ?? '',true),'Save price',`class="inline" data-id="${esc(x.id)}"`)}</article>`).join('')}</div>`;
}
async function settings() {
  const s=await api('settings');
  return intro(sections.settings,'These details appear during customer checkout.')+`<section class="panel wide">${form('settings',input('Delivery fee (UGX, leave blank for pickup only)','delivery','number',s.delivery ?? '','min="0" max="100000000000" step="1"')+area('Pickup address and hours','pickup',s.pickup,'maxlength="500"')+area('Payment and checkout instructions','checkout',s.checkout,'maxlength="1000"'),'Save checkout settings')}</section>`;
}
async function quotes() {
  const data=await getPage('quotes');
  return intro(sections.quotes,'Review a design, set a price and expiry, then share the client’s private quote link.')+data.rows.map(q=>{
    const accepted=Boolean(q.order_ref)||q.status==='accepted',url='/#quote='+encodeURIComponent(q.token);
    return `<article class="panel"><div class="line"><h2>${esc(q.name)}</h2><span class="tag">${esc(q.status)}</span></div><p class="details">${esc(q.reference)} · ${esc(q.phone)} · ${esc(q.created?.slice(0,10))}</p><p class="bodycopy">${esc(q.description)}</p><div class="actions">${q.has_file?`<a class="button secondary" href="/api/admin/file?reference=${encodeURIComponent(q.reference)}" download>Download design</a>`:''}${q.token?`<a class="copylink" href="${esc(url)}" target="_blank" rel="noopener">Open client quote</a><button class="secondary" data-copy="${esc(url)}">Copy client link</button>`:''}</div>${accepted?`<p>Order ${esc(q.order_ref)} · ${currency(q.price)}</p>`:form('quotes',bounded('Quoted price (UGX)','price',q.price??'')+input('Valid through','expires','date',q.expires ?? '',`required min="${today()}"`),'Save quote',`class="inline" data-ref="${esc(q.reference)}"`)}</article>`;
  }).join('')+(data.rows.length?'':empty('Design requests will appear here.'))+pageList(data,'quotes');
}
function orderLines(raw) {
  try {
    const rows=JSON.parse(raw);
    if (!Array.isArray(rows)) return '';
    return rows.map(x=>[x.name || x.id || 'Custom piece',x.quantity || x.qty || 1].map(esc).join(' × ')).join(' · ');
  } catch {return '';}
}
async function orders() {
  const data=await getPage('orders');
  return intro(sections.orders,'Review fulfilment details and record payments against each order.')+data.rows.map(o=>{
    const owing=o.total-o.paid;
    return `<article class="panel"><div class="line"><h2>${esc(o.reference)}</h2><span class="tag">${owing===0?'Paid':o.paid?'Part paid':'Unpaid'}</span></div><p>${esc(o.name)} · ${esc(o.phone)} · ${esc(o.created?.slice(0,10))}</p><p class="bodycopy">${esc(o.fulfilment)} ${esc(o.address)}</p><p class="bodycopy">${orderLines(o.items)}</p><p><strong>${currency(o.total)}</strong> total · ${currency(o.paid)} received · ${currency(owing)} outstanding</p>${owing>0?form('payments',input('Payment received (UGX)','amount','number','',`required min="1" max="${Number(owing)}" step="1"`)+input('Payment note or receipt','note','text','','maxlength="250"'),'Record payment',`class="inline" data-ref="${esc(o.reference)}"`):''}</article>`;
  }).join('')+(data.rows.length?'':empty('Orders placed at checkout will appear here.'))+pageList(data,'orders');
}
async function finance() {
  const [f,p,e]=await Promise.all([api('finance'),getPage('payments'),getPage('expenses')]);
  return intro(sections.finance,'Amounts reflect payments and expenses recorded by the workshop.')+`<div class="stats">${[['Order value',f.ordered],['Received',f.received],['Outstanding',f.ordered-f.received],['Expenses',f.expenses],['Net cash',f.received-f.expenses]].map(([k,v])=>stat(k,currency(v))).join('')}</div><details><summary>Record an expense</summary>${form('expenses',input('Category','category','text','','required maxlength="80"')+input('Expense description','note','text','','required maxlength="250"')+bounded('Amount (UGX)','amount')+input('Date','day','date',today(),'required'),'Save expense','class="wide"')}</details><section class="panel"><h2>Payments received</h2>${showTable(['Date','Order','Amount','Note'],p.rows.map(x=>[x.created?.slice(0,10),x.reference,currency(x.amount),x.note]),'No payments recorded. Record a deposit or final payment in Orders.')}${pageList(p,'payments')}</section><section class="panel"><h2>Expenses</h2>${showTable(['Date','Category','Description','Amount'],e.rows.map(x=>[x.day,x.category,x.note,currency(x.amount)]),'No expenses recorded.')}${pageList(e,'expenses')}</section>`;
}
async function employees() {
  const [people,leave]=await Promise.all([getPage('employees'),getPage('leave')]);
  return intro(sections.employees,'Manage staff details, leave requests, and approvals.')+`<details><summary>Add an employee</summary>${form('employees',input('Full name','name','text','','required maxlength="120"')+input('Role','role','text','','required maxlength="100"')+input('Contact details','contact','text','','maxlength="160"'),'Save employee','class="wide"')}</details><section class="panel"><h2>Employees</h2>${people.rows.map(x=>`<details><summary>${esc(x.name)} · ${esc(x.role)}</summary><p class="bodycopy">${esc(x.contact)}</p>${form('leave',input('First day','start','date','','required')+input('Last day','end','date','','required')+input('Leave reason','reason','text','','required maxlength="500"'),'Request leave',`class="inline" data-id="${esc(x.id)}"`)}</details>`).join('')||empty('Add your first employee to record leave requests.')}${pageList(people,'employees')}</section><section class="panel"><h2>Leave requests</h2>${leave.rows.map(x=>`<article class="card"><div class="line"><h3>${esc(x.name)}</h3><span class="tag">${esc(x.status)}</span></div><p>${esc(x.start)} – ${esc(x.end)}</p><p class="bodycopy">${esc(x.reason)}</p>${x.status==='pending'?`<form data-action="leave-decision" data-id="${esc(x.id)}"><div class="actions"><button name="decision" value="approved">Approve</button><button class="secondary" name="decision" value="declined">Decline</button></div><span class="errors" role="alert"></span></form>`:''}</article>`).join('')||empty('Leave requests will appear here.')}${pageList(leave,'leave')}</section>`;
}
const views={overview,catalogue,settings,quotes,orders,finance,employees};
async function render() {
  if (access!=='ready') return;
  const name=location.hash.slice(1) || 'overview',selected=Object.hasOwn(views,name)?name:'overview',current=++serial;
  side.querySelector('nav').innerHTML=Object.entries(sections).map(([id,title])=>`<a href="#${id}" ${selected===id?'aria-current="page"':''}>${esc(title)}</a>`).join('');
  workspace.setAttribute('aria-busy','true');
  try {const html=await views[selected]();if(current===serial && access==='ready') workspace.innerHTML=html;}
  catch(e){if(current===serial && access==='ready'){workspace.innerHTML=empty('This section could not load.')+'<button data-retry>Try again</button>';message(e.message,true);}}
  finally {if(current===serial) workspace.removeAttribute('aria-busy');}
}
workspace.addEventListener('submit',async event=>{
  event.preventDefault();
  const f=event.target,action=f.dataset.action,b=Object.fromEntries(new FormData(f)),button=event.submitter;
  if (!action || f.dataset.busy) return;
  f.dataset.busy='1';if(button)button.disabled=true;
  f.querySelector('.errors').textContent='';
  try {
    if (action==='catalogue') {b.id=f.dataset.id;b.price=b.price===''?null:Number(b.price);}
    if (action==='settings') b.delivery=b.delivery===''?null:Number(b.delivery);
    if (action==='quotes') {b.reference=f.dataset.ref;b.price=Number(b.price);}
    if (['payments','expenses','employees','leave'].includes(action)) {f.dataset.key ||= crypto.randomUUID();b.key=f.dataset.key;}
    if (action==='payments') b.reference=f.dataset.ref;
    if (action==='payments' || action==='expenses') b.amount=Number(b.amount);
    if (action==='leave') b.employee_id=f.dataset.id;
    if (action==='leave-decision') {b.id=f.dataset.id;b.status=button.value;}
    await api(action,b);
    if (action==='login' || action==='password') {await checkAccess();return;}
    message('Changes saved.');await render();
  } catch(e){f.querySelector('.errors').textContent=e.message;message(e.message,true);}
  finally{delete f.dataset.busy;if(button)button.disabled=false;}
});
workspace.addEventListener('click',async e=>{
  const button=e.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-retry')) await render();
  if (button.dataset.page) {pages[button.dataset.page]=Number(button.dataset.index);await render();}
  if (button.dataset.copy) {
    try{await navigator.clipboard.writeText(new URL(button.dataset.copy,location.origin).href);message('Private quote link copied.');}
    catch{message('Open the client quote and copy the address from your browser.',true);}
  }
});
document.querySelector('#logout').addEventListener('click',async()=>{try{await api('logout',{});access='login';pages={};renderAccess();}catch(e){message(e.message,true);}});
workspace.addEventListener('change',e=>{if(e.target.id==='period'){days=Number(e.target.value);render();}});
window.addEventListener('hashchange',()=>{pages={};render();});
checkAccess();
