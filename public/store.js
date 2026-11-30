'use strict';
const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat('en-UG', {style:'currency',currency:'UGX',maximumFractionDigits:0}).format(value);
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function button(text, action, className) {
  const node = make('button', text, className);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function stored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be disabled. */ }
}
function image(src, alt, lazy = true) {
  const img = make('img');
  if (src && src.startsWith('/assets/')) img.src = src;
  img.alt = alt;
  if (lazy) img.loading = 'lazy';
  return img;
}
async function api(path, data) {
  const multipart = data instanceof FormData;
  const options = data === undefined ? {} : {
    method:'POST',
    headers: multipart ? {} : {'Content-Type':'application/json'},
    body: multipart ? data : JSON.stringify(data)
  };
  const response = await fetch('/api/' + path, { ...options, cache:'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The workshop could not complete that request. Please try again.');
  return result;
}
let products = [], settings = {}, loaded = false, activeCategory = null;
let cart = stored('dvd.cart', []);
if (!Array.isArray(cart)) cart = [];
const visitor = stored('dvd.visitor', '') || crypto.randomUUID();
save('dvd.visitor', visitor);
function event(kind, product) {
  api('event', {kind, product:product ?? '', visitor}).catch(() => {});
}
function errorMessage(container, error) {
  container.replaceChildren(make('p',error.message || 'Please try again.','notice error'));
}
function showDialog(id) {
  const dialog = $(id);
  if (!dialog.open) dialog.showModal();
}
document.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => el.closest('dialog').close()));
const photos = [
  ['dining','Live-edge dining','Live-edge hardwood dining table beneath a timber pendant'],
  ['carbins','Fitted cabinetry','Warm wood wardrobe with illuminated shelves'],
  ['built','Architectural joinery','Hardwood media wall with circular display opening'],
  ['hero','Display shelving','Curved timber display shelves with integrated lighting']
];
let selectedPhoto = 0;
function showPhoto(delta) {
  selectedPhoto = (selectedPhoto + delta + photos.length) % photos.length;
  const [src, caption, alt] = photos[selectedPhoto];
  $('hero-image').src = '/assets/' + src + '.webp';
  $('hero-image').alt = alt;
  $('photo-counter').textContent = String(selectedPhoto+1).padStart(2,'0') + ' / ' + String(photos.length).padStart(2,'0');
  $('photo-caption').textContent = caption;
}
$('prev-photo').onclick = () => showPhoto(-1);
$('next-photo').onclick = () => showPhoto(1);
let toastTimer;
function announce(message) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 2700);
}
function priced(product) { return product.price != null && Number.isSafeInteger(Number(product.price)) && Number(product.price) > 0; }
function selectDesign(product) {
  if ($('product-dialog').open) $('product-dialog').close();
  const form = $('design-form');
  if (!form.description.value.trim()) form.description.value = 'I would like a quote for ' + product.name + '. ';
  location.hash = 'design';
  form.description.focus();
}
function renderCatalogue() {
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  const filters = $('filters');
  filters.replaceChildren();
  for (const category of [null, ...categories]) {
    const filter = button(category || 'All pieces', () => { activeCategory = category; renderCatalogue(); });
    filter.setAttribute('aria-pressed', String(category === activeCategory));
    filters.append(filter);
  }
  const grid = $('products');
  grid.replaceChildren();
  for (const product of products.filter(p => !activeCategory || p.category === activeCategory)) {
    const article = make('article',undefined,'product');
    const photo = button('',() => details(product),'photo');
    photo.setAttribute('aria-label','View ' + product.name);
    photo.append(image(product.image, product.name));
    const row = make('div',undefined,'row');
    row.append(make('span',priced(product) ? money(product.price) : 'Price on request'), button('View piece', () => details(product), 'text-link'));
    article.append(photo,make('p',product.category,'category'),make('h3',product.name),row);
    grid.append(article);
  }
  if (!grid.children.length) grid.append(make('p','No pieces are listed yet. You can request a custom design below.'));
}
function details(product) {
  event('view',product.id);
  const detail = $('detail'), price = priced(product);
  const action = button(price ? 'Add to cart' : 'Request a quote', () => {
    if (!price) return selectDesign(product);
    addToCart(product);
    $('product-dialog').close();
  },'button primary');
  detail.replaceChildren(image(product.image, product.name),make('h2',product.name),make('p',product.description),make('p',price ? money(product.price) : 'Price on request'),action);
  $('product-dialog').setAttribute('aria-label',product.name);
  showDialog('product-dialog');
}
function persistCart() {
  save('dvd.cart',cart);
  $('cart-count').textContent = cart.reduce((sum,item) => sum + item.quantity,0);
}
function addToCart(product) {
  const item = cart.find(x => x.id === product.id);
  if (item && item.quantity >= 99) return announce('Maximum quantity is 99.');
  if (item) item.quantity++;
  else cart.push({id:product.id,quantity:1});
  persistCart();
  event('cart',product.id);
  announce(product.name + ' added to cart.');
}
function signedQuoteLink(token) {
  const url = new URL('/',location.origin);
  url.hash = 'quote=' + encodeURIComponent(token);
  return url.href;
}
function reviewLink(token, text) {
  const a = make('a',text,'text-link');
  a.href = signedQuoteLink(token);
  return a;
}
function renderCart() {
  const content = $('cart-content');
  content.replaceChildren();
  if (!loaded) { content.append(make('p','Loading the collection and current prices…')); return; }
  if (!cart.length) {
    content.append(make('p','Your cart is empty.'),button('Browse the collection',() => { $('cart-dialog').close(); location.hash = 'collection'; },'text-link'));
    return;
  }
  let subtotal = 0;
  for (const item of cart) {
    const product = products.find(p => p.id === item.id);
    if (!product) continue;
    const row = make('article',undefined,'cart-item');
    const info = make('div');
    const changes = make('div',undefined,'row');
    const quantity = make('div',undefined,'quantity');
    const adjust = delta => {
      const target = item.quantity + delta;
      if (target < 1 || target > 99) return;
      item.quantity = target;
      persistCart(); renderCart();
    };
    const minus = button('−',() => adjust(-1));
    minus.disabled = item.quantity <= 1;
    minus.setAttribute('aria-label','Decrease ' + product.name + ' quantity');
    const plus = button('+',() => adjust(1));
    plus.disabled = item.quantity >= 99;
    plus.setAttribute('aria-label','Increase ' + product.name + ' quantity');
    quantity.append(minus,make('span',String(item.quantity)),plus);
    changes.append(quantity,button('Remove', () => {
      cart = cart.filter(x => x.id !== item.id); persistCart(); renderCart();
    },'text-link'));
    info.append(make('h3',product.name),make('p',money(product.price * item.quantity)),changes);
    row.append(image(product.image,product.name),info);
    content.append(row);
    subtotal += product.price * item.quantity;
  }
  const totals = make('div',undefined,'totals');
  const summary = make('div',undefined,'row');
  summary.append(make('strong','Subtotal'),make('strong',money(subtotal)));
  totals.append(summary); content.append(totals);
  const form = make('form');
  // CHECKOUT: displayed pickup, delivery and payment instructions are managed in Admin.
  form.innerHTML = '<h3>Checkout</h3><label>Your name<input name="name" autocomplete="name" maxlength="100" required></label><label>Phone number<input type="tel" name="phone" autocomplete="tel" maxlength="40" required></label><label>Receive your order<select name="fulfilment"><option value="pickup">Workshop pickup</option><option value="delivery">Delivery</option></select></label><label id="address-label" hidden>Delivery address<textarea name="address" autocomplete="street-address" maxlength="300"></textarea></label><p id="delivery-note"></p><p id="checkout-note"></p><div class="row"><strong>Order total</strong><strong id="order-total"></strong></div><div id="order-status" role="status"></div><button class="button primary">Place order</button>';
  content.append(form);
  if (settings.delivery == null) form.fulfilment.querySelector('option[value="delivery"]').remove();
  const updateTotal = () => {
    const delivery = form.fulfilment.value === 'delivery';
    $('address-label').hidden = !delivery;
    form.address.required = delivery;
    const fee = delivery ? Number(settings.delivery || 0) : 0;
    $('delivery-note').textContent = delivery ? 'Delivery fee: ' + money(fee) : settings.pickup || '';
    $('order-total').textContent = money(subtotal + fee);
  };
  form.fulfilment.onchange = updateTotal;
  $('checkout-note').textContent = settings.checkout || '';
  updateTotal();
  form.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.deliveryFee = data.fulfilment === 'delivery' ? Number(settings.delivery) : 0;
    data.items = cart.map(item => ({...item,price:products.find(p => p.id === item.id).price}));
    const signature = JSON.stringify(data);
    const previous = stored('dvd.checkout',null);
    data.key = previous && previous.signature === signature ? previous.key : crypto.randomUUID();
    save('dvd.checkout',{signature,key:data.key});
    const submit = form.querySelector('[type=submit],button');
    submit.disabled = true;
    try {
      const order = await api('order',data);
      cart = []; persistCart(); save('dvd.checkout',null);
      content.replaceChildren(make('h3','Order received'), make('p','Your order reference is ' + order.reference + '.','notice'),make('p',settings.checkout || 'The workshop will contact you about your order.'));
    } catch (err) { errorMessage($('order-status'),err); }
    finally { submit.disabled = false; }
  };
}
$('open-cart').onclick = () => { renderCart(); showDialog('cart-dialog'); };
const designForm = $('design-form');
designForm.addEventListener('submit', async e => {
  e.preventDefault();
  const output = $('quote-result'), data = new FormData(designForm), file = data.get('file');
  output.replaceChildren();
  if (!file || !file.name) data.delete('file');
  else if (file.size > 4*1024*1024 || !/\.(jpe?g|png|pdf)$/i.test(file.name)) {
    errorMessage(output,new Error('Choose a JPG, PNG or PDF of 4 MiB or less.')); return;
  }
  const submit = designForm.querySelector('button');
  submit.disabled = true;
  try {
    const quote = await api('quote',data);
    designForm.reset();
    output.append(make('p','Design request ' + quote.reference + ' received. Save your private link to check the price and accept the quote.','notice'), reviewLink(quote.token,'Open your private quote'));
    const link = signedQuoteLink(quote.token);
    output.append(make('br'),button('Copy quote link',async () => {
      try { await navigator.clipboard.writeText(link); announce('Quote link copied.'); }
      catch { output.append(make('p',link,'notice')); }
    },'text-link'));
  } catch (err) { errorMessage(output,err); }
  finally { submit.disabled = false; }
});
let activeToken = '';
async function showQuote() {
  const token = new URLSearchParams(location.hash.slice(1)).get('quote') || new URLSearchParams(location.search).get('quote');
  if (!token || token === activeToken) return;
  activeToken = token;
  const content = $('status-content');
  content.replaceChildren(make('p','Loading quote…'));
  showDialog('status-dialog');
  try {
    const q = await api('quote?token=' + encodeURIComponent(token));
    content.replaceChildren(make('h3',q.reference),make('p',q.description),make('p','Status: ' + q.status,'notice'));
    if (q.price != null) content.append(make('p','Quoted total: ' + money(q.price)));
    if (q.expires) content.append(make('p','Valid through ' + q.expires));
    if (q.status === 'quoted') {
      const status = make('div'); status.setAttribute('role','status');
      const accept = button('Accept quote & place order',async () => {
        accept.disabled = true;
        try {
          const order = await api('accept',{token});
          content.replaceChildren(make('h3','Quote accepted'),make('p','Order reference: ' + order.reference,'notice'));
        } catch (err) { errorMessage(status,err); accept.disabled = false; }
      },'button primary');
      content.append(accept,status);
    }
  } catch (err) { errorMessage(content,err); }
}
$('status-dialog').addEventListener('close',() => {
  activeToken = '';
  const url = new URL(location.href);
  if (url.hash.startsWith('#quote=')) url.hash = '';
  url.searchParams.delete('quote');
  history.replaceState(null,'',url);
});
window.addEventListener('hashchange',showQuote);
async function boot() {
  event('visit');
  showQuote();
  try {
    const shop = await api('shop');
    products = shop.products;
    settings = shop.settings;
    cart = cart.filter(item => item && Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99 && products.some(p => p.id === item.id && priced(p)));
    loaded = true; persistCart(); renderCatalogue();
    if ($('cart-dialog').open) renderCart();
  } catch (err) {
    errorMessage($('products'),err);
    $('products').append(button('Reload collection',() => location.reload(),'text-link'));
    if ($('cart-dialog').open) errorMessage($('cart-content'),err);
  }
}
boot();
