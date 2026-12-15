'use strict';
const $ = id => document.getElementById(id);
const money = value => new Intl.NumberFormat('en-UG', { style: 'currency', currency: 'UGX', maximumFractionDigits: 0 }).format(value);
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function svgIcon(paths, size = 16) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('width', String(size));
  s.setAttribute('height', String(size));
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.8');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.innerHTML = paths;
  return s;
}
const ICONS = {
  all: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  table: '<path d="M3 9h18"/><path d="M4 9v10"/><path d="M20 9v10"/><path d="M6 13h12"/>',
  cabinetry: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v18"/><path d="M9 11v2"/><path d="M15 11v2"/>',
  doors: '<path d="M18 20V4a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v16"/><path d="M2 20h20"/><path d="M14 12h.01"/>',
  built: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M3 11h18"/><path d="M9 4v7"/><path d="M15 11v7"/>',
  cart: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  pickup: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  pack: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>'
};
function categoryIcon(cat) {
  if (!cat) return ICONS.all;
  const low = cat.toLowerCase();
  if (low.includes('dining') || low.includes('table')) return ICONS.table;
  if (low.includes('cabinet')) return ICONS.cabinetry;
  if (low.includes('door')) return ICONS.doors;
  return ICONS.built;
}
function button(text, action, className, iconSvg) {
  const node = make('button', undefined, className);
  node.type = 'button';
  if (iconSvg) node.append(svgIcon(iconSvg, 15));
  if (text) node.append(make('span', text));
  node.addEventListener('click', action);
  return node;
}
function stored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage disabled */ }
}
function image(src, alt, lazy = true) {
  const img = make('img');
  if (src && src.startsWith('/assets/')) img.src = src;
  img.alt = alt;
  img.referrerPolicy = 'no-referrer';
  if (lazy) img.loading = 'lazy';
  return img;
}
async function api(path, data) {
  const multipart = data instanceof FormData;
  const options = data === undefined ? {} : {
    method: 'POST',
    headers: multipart ? {} : { 'Content-Type': 'application/json' },
    body: multipart ? data : JSON.stringify(data)
  };
  const response = await fetch('/api/' + path, { ...options, credentials: 'include', cache: 'no-store' });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'The workshop could not complete that request. Please try again.');
  return result;
}

let products = [], settings = {}, loaded = false, activeCategory = null, searchQuery = '', sortMode = 'featured';
let signedInCustomer = null;
function recordLocalRef(kind, entry) {
  const cur = stored('dvd.myRefs', { orders: [], quotes: [] });
  const list = Array.isArray(cur[kind]) ? cur[kind] : [];
  const next = [entry, ...list.filter(x => x.reference !== entry.reference)].slice(0, 25);
  save('dvd.myRefs', {
    orders: kind === 'orders' ? next : (Array.isArray(cur.orders) ? cur.orders : []),
    quotes: kind === 'quotes' ? next : (Array.isArray(cur.quotes) ? cur.quotes : [])
  });
}
let cart = stored('dvd.cart', []);
if (!Array.isArray(cart)) cart = [];
let wishlist = stored('dvd.wishlist', []);
if (!Array.isArray(wishlist)) wishlist = [];
const isSaved = id => wishlist.includes(id);
function toggleSaved(id) {
  if (isSaved(id)) {
    wishlist = wishlist.filter(x => x !== id);
    announce('Removed from saved pieces.');
  } else {
    wishlist = [...wishlist, id];
    announce('Saved to your shortlist.');
  }
  save('dvd.wishlist', wishlist);
  renderCatalogue();
}
const visitor = stored('dvd.visitor', '') || crypto.randomUUID();
save('dvd.visitor', visitor);
function event(kind, product) {
  api('event', { kind, product: product ?? '', visitor }).catch(() => {});
}
function errorMessage(container, error) {
  container.replaceChildren(make('p', error.message || 'Please try again.', 'notice error'));
}
function showDialog(id) {
  const dialog = $(id);
  if (!dialog.open) dialog.showModal();
}
document.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', () => el.closest('dialog').close()));

/* Hero carousel */
const photos = [
  ['dining', 'Live-edge dining', 'Live-edge hardwood dining table beneath a timber pendant'],
  ['carbins', 'Fitted cabinetry', 'Warm wood wardrobe with illuminated shelves'],
  ['built', 'Architectural joinery', 'Hardwood media wall with circular display opening'],
  ['hero', 'Display shelving', 'Curved timber display shelves with integrated lighting']
];
let selectedPhoto = 0;
function showPhoto(delta) {
  selectedPhoto = (selectedPhoto + delta + photos.length) % photos.length;
  const [src, caption, alt] = photos[selectedPhoto];
  const img = $('hero-image');
  img.classList.add('is-switching');
  setTimeout(() => {
    img.src = '/assets/' + src + '.webp';
    img.alt = alt;
    img.classList.remove('is-switching');
  }, 140);
  $('photo-counter').textContent = String(selectedPhoto + 1).padStart(2, '0') + ' / ' + String(photos.length).padStart(2, '0');
  $('photo-caption').textContent = caption;
}
$('prev-photo').onclick = () => showPhoto(-1);
$('next-photo').onclick = () => showPhoto(1);

/* Scroll reveal & progressive body/footer animations */
let revealObserver = null;
function observeReveals(root = document) {
  const targets = root.querySelectorAll('.reveal-up:not(.in-view)');
  if (!targets.length) return;
  if (!revealObserver) {
    for (const el of targets) el.classList.add('in-view');
    return;
  }
  for (const el of targets) revealObserver.observe(el);
}
if (typeof IntersectionObserver !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.documentElement.classList.add('anim-ready');
  revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        revealObserver.unobserve(entry.target);
      }
    }
  }, { threshold: 0.04, rootMargin: '60px 0px' });
  observeReveals();
  window.addEventListener('hashchange', () => {
    document.querySelectorAll('.reveal-up').forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight + 120) el.classList.add('in-view');
    });
  });
}

let toastTimer;
function announce(message, durationMs = 2700) {
  $('toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, durationMs);
}
function priced(product) { return product.price != null && Number.isSafeInteger(Number(product.price)) && Number(product.price) > 0; }

/* Catalogue filtering, sorting & cards */
function renderCatalogue() {
  const categories = [...new Set(products.map(p => p.category).filter(Boolean))];
  const savedCount = products.filter(p => isSaved(p.id)).length;
  const filters = $('filters');
  filters.replaceChildren();
  for (const category of [null, ...categories]) {
    const filter = button(category || 'All pieces', () => { activeCategory = category; renderCatalogue(); }, '', categoryIcon(category));
    filter.setAttribute('aria-pressed', String(category === activeCategory));
    filters.append(filter);
  }
  const savedFilter = button(`Saved (${savedCount})`, () => { activeCategory = '__saved__'; renderCatalogue(); }, '', ICONS.heart);
  savedFilter.setAttribute('aria-pressed', String(activeCategory === '__saved__'));
  filters.append(savedFilter);

  let list = products.filter(p => {
    if (activeCategory === '__saved__') return isSaved(p.id);
    return !activeCategory || p.category === activeCategory;
  });
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(p => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
  }
  if (sortMode === 'price-asc') {
    list = [...list].sort((a, b) => (priced(a) ? a.price : Number.MAX_SAFE_INTEGER) - (priced(b) ? b.price : Number.MAX_SAFE_INTEGER));
  } else if (sortMode === 'price-desc') {
    list = [...list].sort((a, b) => (priced(b) ? b.price : -1) - (priced(a) ? a.price : -1));
  } else if (sortMode === 'name') {
    list = [...list].sort((a, b) => a.name.localeCompare(b.name));
  }

  const grid = $('products');
  grid.replaceChildren();
  list.forEach((product, idx) => {
    const article = make('article', undefined, 'product reveal-up');
    article.style.setProperty('--stagger', String(idx % 6));
    const photoWrap = make('div', undefined, 'photo-wrap');
    const photo = button('', () => details(product), 'photo');
    photo.setAttribute('aria-label', 'View ' + product.name);
    photo.append(image(product.image, product.name));
    const saved = isSaved(product.id);
    const wishBtn = button('', () => toggleSaved(product.id), 'wishlist-btn', ICONS.heart);
    wishBtn.setAttribute('aria-pressed', String(saved));
    wishBtn.setAttribute('aria-label', (saved ? 'Remove ' : 'Save ') + product.name + (saved ? ' from shortlist' : ' to shortlist'));
    photoWrap.append(photo, wishBtn);

    const isPriced = priced(product);
    const body = make('div', undefined, 'product-body');
    const priceRow = make('div', undefined, 'product-price-row');
    priceRow.append(make('span', isPriced ? money(product.price) : 'Price on request', isPriced ? 'price' : 'price muted-price'));

    const actions = make('div', undefined, 'card-actions');
    if (isPriced) {
      const addBtn = button('Add to cart', () => {
        const defaultSpec = TIMBER_CHOICES[0] + ' · ' + FINISH_CHOICES[0];
        addToCart(product, defaultSpec, 1);
        addBtn.classList.add('is-added');
        addBtn.replaceChildren(svgIcon(ICONS.check, 15), make('span', 'Added'));
        setTimeout(() => {
          addBtn.classList.remove('is-added');
          addBtn.replaceChildren(svgIcon(ICONS.cart, 15), make('span', 'Add to cart'));
        }, 1200);
      }, 'add-btn', ICONS.cart);
      const cfgBtn = button('Configure', () => details(product), 'quick-btn', ICONS.eye);
      actions.append(addBtn, cfgBtn);
    } else {
      actions.append(button('Request quote', () => details(product), 'quick-btn', ICONS.eye));
    }

    const footer = make('div', undefined, 'product-footer');
    footer.append(priceRow, actions);

    body.append(
      make('p', `${product.category} · ${isPriced ? 'Made to order' : 'Custom quote'}`, 'category'),
      make('h3', product.name),
      make('p', product.description, 'desc-snippet'),
      footer
    );
    article.append(photoWrap, body);
    grid.append(article);
  });
  observeReveals(grid);
  if (!grid.children.length) {
    const msg = activeCategory === '__saved__'
      ? 'No saved pieces yet. Tap the heart icon on any piece to build your shortlist.'
      : 'No pieces match your filter. Try clearing your search or request a custom commission below.';
    grid.append(make('p', msg));
  }
}

$('search-input').addEventListener('input', e => { searchQuery = e.target.value.trim(); renderCatalogue(); });
$('sort-select').addEventListener('change', e => { sortMode = e.target.value; renderCatalogue(); });

/* Product Detail Modal with Timber & Finish variants */
const TIMBER_CHOICES = ['Mvule (Iroko)', 'Ugandan Mahogany', 'Elgon Teak', 'White Oak'];
const FINISH_CHOICES = ['Natural Oil', 'Matte Lacquer', 'Hand-Rubbed Wax'];

function selectDesign(product, specNote = '') {
  if ($('product-dialog').open) $('product-dialog').close();
  const form = $('design-form');
  const note = specNote ? ' (' + specNote + ')' : '';
  form.description.value = 'I would like a quote for ' + product.name + note + '. ';
  location.hash = 'design';
  form.description.focus();
}

function details(product) {
  event('view', product.id);
  const detail = $('detail'), isPriced = priced(product);
  let chosenTimber = TIMBER_CHOICES[0];
  let chosenFinish = FINISH_CHOICES[0];
  let qty = 1;

  const wrap = make('div', undefined, 'pdp-grid');
  wrap.append(image(product.image, product.name, false));

  const info = make('div', undefined, 'pdp-info');
  const priceEl = make('p', isPriced ? money(product.price) : 'Custom quotation upon dimension review', 'pdp-price');
  info.append(
    make('h2', product.name),
    priceEl,
    make('p', product.description)
  );

  const timberGroup = make('div', undefined, 'variant-group');
  timberGroup.append(make('span', 'Timber species'));
  const timberPills = make('div', undefined, 'variant-pills');
  for (const t of TIMBER_CHOICES) {
    const btn = button(t, () => {
      chosenTimber = t;
      timberPills.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === t)));
    }, 'variant-btn');
    btn.setAttribute('aria-pressed', String(t === chosenTimber));
    timberPills.append(btn);
  }
  timberGroup.append(timberPills);

  const finishGroup = make('div', undefined, 'variant-group');
  finishGroup.append(make('span', 'Surface finish'));
  const finishPills = make('div', undefined, 'variant-pills');
  for (const f of FINISH_CHOICES) {
    const btn = button(f, () => {
      chosenFinish = f;
      finishPills.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === f)));
    }, 'variant-btn');
    btn.setAttribute('aria-pressed', String(f === chosenFinish));
    finishPills.append(btn);
  }
  finishGroup.append(finishPills);

  const action = button(
    isPriced ? `Add to cart · ${money(product.price)}` : 'Request custom quote',
    () => {
      const notes = chosenTimber + ' · ' + chosenFinish;
      if (!isPriced) return selectDesign(product, notes);
      addToCart(product, notes, qty);
      $('product-dialog').close();
    },
    'button primary',
    isPriced ? ICONS.cart : ICONS.plus
  );

  let qtyGroup = null;
  if (isPriced) {
    qtyGroup = make('div', undefined, 'variant-group');
    qtyGroup.append(make('span', 'Quantity'));
    const qtyBox = make('div', undefined, 'quantity');
    const qtyText = make('span', '1', 'mono');
    const minus = button('', () => setQty(qty - 1), '', ICONS.minus);
    const plus = button('', () => setQty(qty + 1), '', ICONS.plus);
    minus.setAttribute('aria-label', 'Decrease quantity');
    plus.setAttribute('aria-label', 'Increase quantity');
    minus.disabled = true;
    function setQty(next) {
      qty = Math.max(1, Math.min(99, next));
      qtyText.textContent = String(qty);
      minus.disabled = qty <= 1;
      plus.disabled = qty >= 99;
      action.querySelector('span').textContent = `Add to cart · ${money(product.price * qty)}`;
    }
    qtyBox.append(minus, qtyText, plus);
    qtyGroup.append(qtyBox);
  }

  const saveBtn = button(isSaved(product.id) ? 'Saved' : 'Save piece', () => {
    toggleSaved(product.id);
    const saved = isSaved(product.id);
    saveBtn.setAttribute('aria-pressed', String(saved));
    saveBtn.querySelector('span').textContent = saved ? 'Saved' : 'Save piece';
  }, 'pdp-save-btn', ICONS.heart);
  saveBtn.setAttribute('aria-pressed', String(isSaved(product.id)));

  const actionBar = make('div', undefined, 'pdp-actions');
  actionBar.append(action, saveBtn);

  info.append(timberGroup, finishGroup);
  if (qtyGroup) info.append(qtyGroup);
  info.append(actionBar);
  wrap.append(info);
  detail.replaceChildren(wrap);
  $('product-dialog').setAttribute('aria-label', product.name);
  showDialog('product-dialog');
}

/* Workshop Standards Tabs */
const CRAFT_INFO = {
  joinery: ['Traditional mortise, tenon & dovetail joints', 'Structural frames are locked with pegged hardwood tenons and dovetailed drawer boxes rather than brittle shortcuts, ensuring seasonal stability for decades.'],
  timber: ['Kiln-seasoned Ugandan & East African hardwoods', 'Every board of Mvule, Mahogany, and Elgon Teak is moisture-tested before milling so dining slabs and doors resist warping in humid or dry climates.'],
  finish: ['Food-safe oils & durable architectural lacquers', 'Multi-stage hand sanding up to 320 grit followed by natural tung oil, satin beeswax, or low-sheen polyurethane for daily water and heat protection.'],
  fitting: ['Measured site templating & installation', 'For fitted wardrobes, media walls, and carved entrance doors, our team measures on site across Kampala and Uganda before final fabrication.']
};
document.querySelectorAll('.craft-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const key = tab.dataset.craft;
    document.querySelectorAll('.craft-tab').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    const [title, body] = CRAFT_INFO[key];
    const box = $('craft-detail');
    box.classList.remove('is-switching');
    void box.offsetWidth;
    box.classList.add('is-switching');
    box.replaceChildren(make('strong', title), make('p', body));
  });
});

/* Interactive Carpentry Dimension & Blueprint Configurator */
const TIMBER_META = {
  mvule: { name: 'Mvule (Iroko)', color: '#9c6c39', rate: 1.0, note: 'Golden-brown, dense, termite resistant' },
  mahogany: { name: 'Ugandan Mahogany', color: '#7a3f28', rate: 1.15, note: 'Deep reddish grain, satin lustre' },
  teak: { name: 'Elgon Teak', color: '#8e5f34', rate: 1.28, note: 'Warm honey tones, high natural oils' },
  oak: { name: 'White Oak', color: '#bfa179', rate: 1.35, note: 'Pale architectural grain, crisp lines' }
};
const PIECE_DEFAULTS = {
  table: { len: 220, dep: 100, hei: 76, base: 1850000 },
  wardrobe: { len: 240, dep: 60, hei: 240, base: 2400000 },
  door: { len: 95, dep: 6, hei: 215, base: 1450000 },
  shelving: { len: 260, dep: 38, hei: 220, base: 2100000 }
};

function renderSwatches() {
  const box = $('timber-swatches');
  box.replaceChildren();
  const current = $('cfg-timber').value;
  for (const [id, info] of Object.entries(TIMBER_META)) {
    const btn = make('button', undefined, 'swatch-btn');
    btn.type = 'button';
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(id === current));
    const chip = make('span', undefined, 'swatch-chip');
    chip.style.background = `linear-gradient(120deg, ${info.color}, #5a381d)`;
    btn.append(chip, make('span', info.name.split(' ')[0]));
    btn.onclick = () => {
      $('cfg-timber').value = id;
      renderSwatches();
      updateBlueprint();
    };
    box.append(btn);
  }
}

function updateBlueprint() {
  const type = $('cfg-type').value;
  const timberId = $('cfg-timber').value;
  const timber = TIMBER_META[timberId] || TIMBER_META.mvule;
  const len = Number($('cfg-len').value);
  const dep = Number($('cfg-dep').value);
  const hei = Number($('cfg-hei').value);

  $('lbl-len').textContent = len + ' cm';
  $('lbl-dep').textContent = dep + ' cm';
  $('lbl-hei').textContent = hei + ' cm';

  const area = ((len / 100) * (type === 'door' || type === 'wardrobe' || type === 'shelving' ? hei / 100 : dep / 100)).toFixed(2);
  $('bp-area').textContent = area + ' m²';
  $('bp-timber').textContent = timber.name;

  const base = PIECE_DEFAULTS[type].base;
  const scaleFactor = Math.max(0.7, (len * (type === 'door' ? hei : Math.max(40, dep + hei * 0.4))) / 22000);
  const low = Math.round((base * timber.rate * (0.65 + scaleFactor * 0.35)) / 50000) * 50000;
  const high = Math.round((low * 1.28) / 50000) * 50000;
  $('bp-estimate').textContent = money(low) + ' – ' + money(high);

  const svg = $('blueprint-svg');
  const maxW = 220, maxH = 95;
  const drawW = Math.max(70, Math.min(maxW, (len / 420) * maxW));
  const drawH = Math.max(36, Math.min(maxH, ((type === 'table' ? dep : hei) / 300) * maxH));
  const x = (360 - drawW) / 2;
  const y = 30 + (maxH - drawH) / 2;

  let inner = '';
  if (type === 'table') {
    inner = `<rect x="${x}" y="${y}" width="${drawW}" height="${drawH}" rx="8" fill="${timber.color}" fill-opacity="0.32" stroke="#d8c39e" stroke-width="1.8"/>
             <line x1="${x + 14}" y1="${y + 10}" x2="${x + drawW - 14}" y2="${y + 10}" stroke="#d8c39e" stroke-opacity="0.45" stroke-dasharray="4 3"/>
             <circle cx="${x + 14}" cy="${y + 14}" r="3" fill="#d8c39e"/><circle cx="${x + drawW - 14}" cy="${y + 14}" r="3" fill="#d8c39e"/>
             <circle cx="${x + 14}" cy="${y + drawH - 14}" r="3" fill="#d8c39e"/><circle cx="${x + drawW - 14}" cy="${y + drawH - 14}" r="3" fill="#d8c39e"/>`;
  } else if (type === 'wardrobe') {
    const panels = len > 180 ? 3 : 2;
    const pw = drawW / panels;
    let lines = '';
    for (let i = 1; i < panels; i++) lines += `<line x1="${x + i * pw}" y1="${y}" x2="${x + i * pw}" y2="${y + drawH}" stroke="#d8c39e" stroke-width="1.4"/>`;
    inner = `<rect x="${x}" y="${y}" width="${drawW}" height="${drawH}" rx="6" fill="${timber.color}" fill-opacity="0.3" stroke="#d8c39e" stroke-width="1.8"/>${lines}`;
  } else if (type === 'door') {
    const dw = Math.max(46, Math.min(90, (len / 140) * 80));
    const dx = (360 - dw) / 2;
    inner = `<rect x="${dx}" y="${y}" width="${dw}" height="${drawH}" rx="6" fill="${timber.color}" fill-opacity="0.34" stroke="#d8c39e" stroke-width="1.8"/>
             <rect x="${dx + 8}" y="${y + 8}" width="${dw - 16}" height="${(drawH - 22) * 0.45}" rx="3" stroke="#d8c39e" stroke-opacity="0.6" fill="none"/>
             <rect x="${dx + 8}" y="${y + 14 + (drawH - 22) * 0.45}" width="${dw - 16}" height="${(drawH - 22) * 0.45}" rx="3" stroke="#d8c39e" stroke-opacity="0.6" fill="none"/>
             <circle cx="${dx + dw - 10}" cy="${y + drawH * 0.54}" r="2.5" fill="#e8cfa3"/>`;
  } else {
    let shelves = '';
    for (let i = 1; i <= 3; i++) shelves += `<line x1="${x}" y1="${y + (drawH / 4) * i}" x2="${x + drawW}" y2="${y + (drawH / 4) * i}" stroke="#d8c39e" stroke-width="1.3"/>`;
    inner = `<rect x="${x}" y="${y}" width="${drawW}" height="${drawH}" rx="6" fill="${timber.color}" fill-opacity="0.26" stroke="#d8c39e" stroke-width="1.8"/>${shelves}`;
  }

  svg.innerHTML = `
    <g stroke="rgba(255,255,255,0.08)" stroke-width="1">
      <line x1="20" y1="20" x2="340" y2="20"/><line x1="20" y1="150" x2="340" y2="150"/>
    </g>
    ${inner}
    <line x1="${x}" y1="${y + drawH + 14}" x2="${x + drawW}" y2="${y + drawH + 14}" stroke="#a8834b" stroke-width="1.2"/>
    <text x="180" y="${y + drawH + 28}" text-anchor="middle" fill="#ead7b7" font-size="11" font-family="JetBrains Mono, monospace">${len} cm × ${dep} cm × ${hei} cm</text>
  `;
}

let activeVisualConcept = null;
let activeVisualView = 'studio';
let attachedVisualFile = null;

$('cfg-type').addEventListener('change', e => {
  const def = PIECE_DEFAULTS[e.target.value];
  $('cfg-len').value = def.len;
  $('cfg-dep').value = def.dep;
  $('cfg-hei').value = def.hei;
  updateBlueprint();
  if (!$('ai-visual-stage').hidden) renderConceptVisual();
});
$('cfg-timber').addEventListener('change', () => {
  renderSwatches();
  updateBlueprint();
  if (!$('ai-visual-stage').hidden) renderConceptVisual();
});
['cfg-len', 'cfg-dep', 'cfg-hei'].forEach(id => $(id).addEventListener('input', () => {
  updateBlueprint();
  if (!$('ai-visual-stage').hidden) renderConceptVisual();
}));
$('apply-specs').addEventListener('click', () => {
  const typeText = $('cfg-type').options[$('cfg-type').selectedIndex].text;
  const timber = TIMBER_META[$('cfg-timber').value].name;
  const len = $('cfg-len').value, dep = $('cfg-dep').value, hei = $('cfg-hei').value;
  const est = $('bp-estimate').textContent;
  const form = $('design-form');
  form.description.value = `Custom ${typeText} in ${timber}\nDimensions: ${len} cm (L) × ${dep} cm (D) × ${hei} cm (H)\nStudio guide estimate: ${est}\nAdditional notes: `;
  form.description.focus();
  announce('Specifications copied into your quote form.');
});
renderSwatches();
updateBlueprint();

/* AI Concept Studio 3D & Elevation Renderer */
const WOOD_PALETTES = {
  mvule: { top: '#bf8544', front: '#9c662e', side: '#73481d', grain: '#573411', hi: '#dca86a' },
  mahogany: { top: '#944a32', front: '#753521', side: '#522214', grain: '#3c150a', hi: '#b86c51' },
  teak: { top: '#a4703c', front: '#84562a', side: '#623d1b', grain: '#482b10', hi: '#c9955e' },
  oak: { top: '#d4b589', front: '#b69466', side: '#8f7046', grain: '#725631', hi: '#ead1ab' }
};
const HARDWARE_COLORS = {
  brushed_brass: { main: '#d8aa58', dark: '#926922' },
  matte_black: { main: '#2b2b2b', dark: '#141414' },
  concealed_timber: { main: '#6b4a2b', dark: '#4b321b' },
  carved_relief: { main: '#d4b37f', dark: '#6d4c26' }
};

function roundPolyPath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function paintWoodGrain(ctx, x, y, w, h, grainColor, seedOffset = 0) {
  ctx.save();
  ctx.strokeStyle = grainColor;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    const gy = y + ((i + 0.5) / 14) * h;
    ctx.beginPath();
    ctx.moveTo(x, gy);
    for (let sx = 0; sx <= w; sx += 36) {
      const wave = Math.sin((sx * 0.025) + i * 1.1 + seedOffset) * 3.5;
      ctx.lineTo(x + sx, gy + wave);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function fillIsoBox(ctx, originX, originY, dx, dy, dz, wood, hardwareColor, bevel = false) {
  const isoX = (x, y) => originX + (x - y) * 0.86;
  const isoY = (x, y, z) => originY + (x + y) * 0.42 - z;

  const p000 = [isoX(0, 0), isoY(0, 0, 0)];
  const p100 = [isoX(dx, 0), isoY(dx, 0, 0)];
  const p110 = [isoX(dx, dy), isoY(dx, dy, 0)];
  const p010 = [isoX(0, dy), isoY(0, dy, 0)];

  const p001 = [isoX(0, 0), isoY(0, 0, dz)];
  const p101 = [isoX(dx, 0), isoY(dx, 0, dz)];
  const p111 = [isoX(dx, dy), isoY(dx, dy, dz)];
  const p011 = [isoX(0, dy), isoY(0, dy, dz)];

  // Top face
  ctx.save();
  roundPolyPath(ctx, [p001, p101, p111, p011]);
  ctx.fillStyle = wood.top;
  ctx.fill();
  ctx.clip();
  const minX = Math.min(p001[0], p011[0]), maxX = Math.max(p101[0], p111[0]);
  const minY = p001[1], maxY = p111[1];
  paintWoodGrain(ctx, minX - 10, minY - 10, maxX - minX + 20, maxY - minY + 20, wood.grain, 0.4);
  if (bevel) {
    const sheen = ctx.createLinearGradient(minX, minY, maxX, maxY);
    sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
    sheen.addColorStop(0.55, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fill();
  }
  ctx.restore();

  // Left-front face (along x: 0 -> dx at y = dy)
  ctx.save();
  roundPolyPath(ctx, [p011, p111, p110, p010]);
  ctx.fillStyle = wood.front;
  ctx.fill();
  ctx.clip();
  paintWoodGrain(ctx, p011[0] - 10, p011[1] - 10, p111[0] - p011[0] + 20, p110[1] - p011[1] + 20, wood.grain, 1.8);
  ctx.restore();

  // Right-side face (along y: 0 -> dy at x = dx)
  ctx.save();
  roundPolyPath(ctx, [p101, p111, p110, p100]);
  ctx.fillStyle = wood.side;
  ctx.fill();
  ctx.clip();
  paintWoodGrain(ctx, p111[0] - 10, p101[1] - 10, p101[0] - p111[0] + 20, p110[1] - p101[1] + 20, wood.grain, 3.1);
  ctx.restore();

  // Subtle top-edge highlight
  ctx.save();
  ctx.strokeStyle = wood.hi;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(p011[0], p011[1]);
  ctx.lineTo(p111[0], p111[1]);
  ctx.lineTo(p101[0], p101[1]);
  ctx.stroke();
  ctx.restore();

  void p000;
  void hardwareColor;
  return { p000, p100, p110, p010, p001, p101, p111, p011, isoX, isoY };
}

function drawSceneBackdrop(ctx, w, h, mood) {
  const isEvening = mood === 'evening_gallery';
  const isBright = mood === 'bright_studio';

  // Wall
  const wallGrad = ctx.createLinearGradient(0, 0, 0, h * 0.68);
  if (isEvening) {
    wallGrad.addColorStop(0, '#262d26');
    wallGrad.addColorStop(1, '#191d19');
  } else if (isBright) {
    wallGrad.addColorStop(0, '#fcfaf4');
    wallGrad.addColorStop(1, '#eee7d9');
  } else {
    wallGrad.addColorStop(0, '#f5efe2');
    wallGrad.addColorStop(1, '#e6dac3');
  }
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, w, h * 0.68);

  // Architectural wall molding / shadow line
  ctx.fillStyle = isEvening ? 'rgba(255,255,255,0.06)' : 'rgba(27,24,20,0.06)';
  ctx.fillRect(0, h * 0.68 - 2, w, 2);

  // Floor
  const floorGrad = ctx.createLinearGradient(0, h * 0.68, 0, h);
  if (isEvening) {
    floorGrad.addColorStop(0, '#191612');
    floorGrad.addColorStop(1, '#100e0c');
  } else if (isBright) {
    floorGrad.addColorStop(0, '#e6dfd0');
    floorGrad.addColorStop(1, '#d9d0be');
  } else {
    floorGrad.addColorStop(0, '#dfd3bd');
    floorGrad.addColorStop(1, '#cbbca0');
  }
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Sunlit window / gallery glow
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.44, 40, w * 0.5, h * 0.48, w * 0.48);
  glow.addColorStop(0, isEvening ? 'rgba(231, 186, 109, 0.22)' : 'rgba(255, 251, 238, 0.72)');
  glow.addColorStop(1, 'rgba(255, 251, 238, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  if (!isEvening) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 235, 0.24)';
    ctx.beginPath();
    ctx.moveTo(w * 0.14, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(w * 0.74, h * 0.78);
    ctx.lineTo(w * 0.36, h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawStudioSpecBar(ctx, w, h, title, timberName, dimsText, styleLabel, isDark) {
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(18, 21, 18, 0.86)' : 'rgba(28, 24, 19, 0.88)';
  ctx.fillRect(0, h - 72, w, 72);
  ctx.fillStyle = 'rgba(216, 170, 88, 0.45)';
  ctx.fillRect(0, h - 72, w, 1.5);

  ctx.fillStyle = '#e7ba6d';
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('DVD FURNITURE WORKSHOP · UGANDA', 36, h - 43);

  ctx.fillStyle = '#fbf6eb';
  ctx.font = '600 18px "Fraunces", Georgia, serif';
  ctx.fillText(title.slice(0, 48), 36, h - 18);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#d9d0be';
  ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`${timberName} · ${styleLabel}`, w - 36, h - 43);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText(dimsText, w - 36, h - 18);
  ctx.restore();
}

function renderConceptVisual() {
  const canvas = $('ai-concept-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const type = $('cfg-type').value;
  const timberId = $('cfg-timber').value;
  const timber = TIMBER_META[timberId] || TIMBER_META.mvule;
  const wood = WOOD_PALETTES[timberId] || WOOD_PALETTES.mvule;
  const len = Number($('cfg-len').value) || 220;
  const dep = Number($('cfg-dep').value) || 100;
  const hei = Number($('cfg-hei').value) || 76;

  const concept = activeVisualConcept || {
    title: `Custom ${$('cfg-type').options[$('cfg-type').selectedIndex].text}`,
    style: 'live_edge',
    baseDesign: 'trestle',
    edgeProfile: 'rounded_bullnose',
    accentHardware: 'brushed_brass',
    seatingOrBays: type === 'table' ? 6 : 3,
    lightingMood: 'warm_sunlit',
    visualSummary: `${len} × ${dep} × ${hei} cm crafted in kiln-seasoned ${timber.name}.`
  };
  const hw = HARDWARE_COLORS[concept.accentHardware] || HARDWARE_COLORS.brushed_brass;
  const isEvening = concept.lightingMood === 'evening_gallery';

  $('ai-visual-title').textContent = concept.title || 'Custom Hardwood Piece';
  $('ai-visual-meta').textContent = `${timber.name} · ${len} × ${dep} × ${hei} cm`;
  $('ai-visual-caption').textContent = concept.visualSummary || '';

  ctx.clearRect(0, 0, w, h);

  if (activeVisualView === 'elevation') {
    // Architectural Front Elevation View
    ctx.fillStyle = '#f8f3e7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(31, 81, 59, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = 40; gx < w; gx += 40) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h - 72); ctx.stroke();
    }
    for (let gy = 40; gy < h - 72; gy += 40) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    const availW = 760, availH = 420;
    const scale = Math.min(availW / Math.max(len, 90), availH / Math.max(hei, 65));
    const dw = Math.max(150, len * scale);
    const dh = Math.max(120, hei * scale);
    const left = (w - dw) / 2;
    const bottom = 540;
    const top = bottom - dh;

    // Ground baseline
    ctx.strokeStyle = '#6c6558';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(150, bottom); ctx.lineTo(w - 150, bottom); ctx.stroke();

    if (type === 'table') {
      const topH = Math.max(18, dh * 0.14);
      // Legs
      ctx.fillStyle = wood.side;
      if (concept.baseDesign === 'pedestal') {
        ctx.fillRect(left + dw * 0.22, top + topH, dw * 0.12, dh - topH);
        ctx.fillRect(left + dw * 0.66, top + topH, dw * 0.12, dh - topH);
      } else {
        ctx.fillRect(left + 32, top + topH, 24, dh - topH);
        ctx.fillRect(left + dw - 56, top + topH, 24, dh - topH);
        if (concept.baseDesign === 'trestle') {
          ctx.fillStyle = wood.front;
          ctx.fillRect(left + 56, bottom - dh * 0.34, dw - 112, 16);
        }
      }
      // Tabletop
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left, top, dw, topH, 8);
      ctx.fillStyle = wood.top;
      ctx.fill();
      ctx.clip();
      paintWoodGrain(ctx, left, top, dw, topH, wood.grain);
      ctx.restore();
    } else if (type === 'door') {
      const doorW = Math.max(180, Math.min(340, dw));
      const dLeft = (w - doorW) / 2;
      ctx.fillStyle = wood.side;
      ctx.fillRect(dLeft - 14, top - 14, doorW + 28, dh + 14);
      ctx.save();
      ctx.fillStyle = wood.top;
      ctx.fillRect(dLeft, top, doorW, dh);
      ctx.clip();
      paintWoodGrain(ctx, dLeft, top, doorW, dh, wood.grain);
      ctx.restore();
      ctx.strokeStyle = wood.grain;
      ctx.lineWidth = 2;
      ctx.strokeRect(dLeft + 22, top + 24, doorW - 44, dh * 0.38);
      ctx.strokeRect(dLeft + 22, top + 40 + dh * 0.38, doorW - 44, dh * 0.44);
      ctx.fillStyle = hw.main;
      ctx.fillRect(dLeft + doorW - 46, top + dh * 0.52, 26, 8);
    } else {
      const bays = Math.max(2, Math.min(5, Number(concept.seatingOrBays) || 3));
      const bayW = dw / bays;
      ctx.save();
      ctx.fillStyle = wood.front;
      ctx.fillRect(left, top, dw, dh);
      ctx.clip();
      paintWoodGrain(ctx, left, top, dw, dh, wood.grain);
      ctx.restore();
      ctx.fillStyle = wood.side;
      ctx.fillRect(left + 6, bottom - 22, dw - 12, 22);
      for (let i = 0; i < bays; i++) {
        const bx = left + i * bayW;
        ctx.strokeStyle = '#3a2a19';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 4, top + 6, bayW - 8, dh - 32);
        if (type === 'wardrobe') {
          ctx.fillStyle = hw.main;
          ctx.fillRect(bx + bayW - 18, top + dh * 0.42, 6, 56);
        } else {
          for (let s = 1; s <= 3; s++) {
            ctx.fillStyle = wood.top;
            ctx.fillRect(bx + 6, top + (dh / 4) * s, bayW - 12, 12);
          }
        }
      }
    }

    // Dimension lines
    ctx.strokeStyle = '#1f513b';
    ctx.fillStyle = '#1f513b';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(left, bottom + 36); ctx.lineTo(left + dw, bottom + 36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(left, bottom + 28); ctx.lineTo(left, bottom + 44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(left + dw, bottom + 28); ctx.lineTo(left + dw, bottom + 44); ctx.stroke();
    ctx.font = '600 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${len} cm (Width)`, w / 2, bottom + 58);

    const dimX = (type === 'door' ? (w + Math.max(180, Math.min(340, dw))) / 2 : left + dw) + 46;
    ctx.beginPath(); ctx.moveTo(dimX, top); ctx.lineTo(dimX, bottom); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dimX - 8, top); ctx.lineTo(dimX + 8, top); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(dimX - 8, bottom); ctx.lineTo(dimX + 8, bottom); ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillText(`${hei} cm (H)`, dimX + 14, (top + bottom) / 2 + 5);
  } else {
    // 3D Studio Visual View
    drawSceneBackdrop(ctx, w, h, concept.lightingMood);

    // Soft cast floor shadow
    ctx.save();
    ctx.fillStyle = isEvening ? 'rgba(0, 0, 0, 0.55)' : 'rgba(42, 31, 18, 0.22)';
    ctx.filter = 'blur(18px)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.72, 285, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (type === 'table') {
      const dx = Math.max(190, Math.min(340, (len / 420) * 340));
      const dy = Math.max(95, Math.min(185, (dep / 150) * 185));
      const legH = Math.max(90, Math.min(130, (hei / 110) * 115));
      const topZ = 22;
      const baseOriginX = w * 0.5 - (dx - dy) * 0.43;
      const floorY = h * 0.7 - (dx + dy) * 0.21;

      // Subtle dining chairs behind table if dining/conference
      const seats = Math.max(2, Math.min(8, Number(concept.seatingOrBays) || 6));
      const backSeats = Math.max(1, Math.floor(seats / 2));
      for (let i = 0; i < backSeats; i++) {
        const cx = ((i + 0.5) / backSeats) * dx - 18;
        fillIsoBox(ctx, baseOriginX + (cx - (-24)) * 0.86, floorY + (cx + (-24)) * 0.42, 34, 30, 86, { ...wood, top: wood.side, front: wood.side }, hw);
      }

      // Legs / Trestle / Pedestal
      const legWood = { top: wood.side, front: wood.side, side: wood.grain, grain: wood.grain, hi: wood.front };
      if (concept.baseDesign === 'pedestal') {
        fillIsoBox(ctx, baseOriginX + (dx * 0.2 - dy * 0.2) * 0.86, floorY + (dx * 0.2 + dy * 0.2) * 0.42, 42, dy * 0.6, legH, legWood, hw);
        fillIsoBox(ctx, baseOriginX + (dx * 0.68 - dy * 0.2) * 0.86, floorY + (dx * 0.68 + dy * 0.2) * 0.42, 42, dy * 0.6, legH, legWood, hw);
      } else {
        const inset = 22;
        const corners = [
          [inset, inset],
          [dx - inset - 22, inset],
          [inset, dy - inset - 22],
          [dx - inset - 22, dy - inset - 22]
        ];
        for (const [lx, ly] of corners) {
          fillIsoBox(ctx, baseOriginX + (lx - ly) * 0.86, floorY + (lx + ly) * 0.42, 20, 20, legH, legWood, hw);
        }
        if (concept.baseDesign === 'trestle') {
          fillIsoBox(ctx, baseOriginX + (inset - (dy * 0.46)) * 0.86, floorY + (inset + dy * 0.46) * 0.42, dx - inset * 2, 16, 18, legWood, hw);
        }
      }

      // Solid Tabletop Slab
      const slabOriginY = floorY - legH;
      const slab = fillIsoBox(ctx, baseOriginX, slabOriginY, dx, dy, topZ, wood, hw, true);

      // Butterfly key / brass inlay detail on live-edge or brass concept
      if (concept.accentHardware === 'brushed_brass' || concept.style === 'live_edge') {
        const midX = (slab.p001[0] + slab.p111[0]) / 2;
        const midY = (slab.p001[1] + slab.p111[1]) / 2;
        ctx.save();
        ctx.fillStyle = hw.main;
        ctx.beginPath();
        ctx.moveTo(midX - 10, midY - 4);
        ctx.lineTo(midX + 10, midY + 4);
        ctx.lineTo(midX + 6, midY + 10);
        ctx.lineTo(midX - 6, midY - 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (type === 'door') {
      const dx = Math.max(125, Math.min(180, (len / 140) * 165));
      const dy = 22;
      const dz = Math.max(240, Math.min(315, (hei / 250) * 290));
      const baseOriginX = w * 0.5 - (dx - dy) * 0.43;
      const floorY = h * 0.72;

      // Outer Frame
      fillIsoBox(ctx, baseOriginX - 18, floorY + 6, dx + 28, dy + 16, dz + 14, { ...wood, top: wood.side, front: wood.side }, hw);
      const door = fillIsoBox(ctx, baseOriginX, floorY, dx, dy, dz, wood, hw, true);

      // Door panels or carved relief
      ctx.save();
      ctx.strokeStyle = wood.grain;
      ctx.lineWidth = 2.2;
      const pTop = [door.isoX(18, dy), door.isoY(18, dy, dz - 24)];
      const pTopR = [door.isoX(dx - 18, dy), door.isoY(dx - 18, dy, dz - 24)];
      const pBotR = [door.isoX(dx - 18, dy), door.isoY(dx - 18, dy, 26)];
      const pBot = [door.isoX(18, dy), door.isoY(18, dy, 26)];
      roundPolyPath(ctx, [pTop, pTopR, pBotR, pBot]);
      ctx.stroke();

      if (concept.style === 'architectural_slatted') {
        for (let s = 1; s < 6; s++) {
          const sx = 18 + ((dx - 36) / 6) * s;
          ctx.beginPath();
          ctx.moveTo(door.isoX(sx, dy), door.isoY(sx, dy, dz - 24));
          ctx.lineTo(door.isoX(sx, dy), door.isoY(sx, dy, 26));
          ctx.stroke();
        }
      } else {
        const cx = door.isoX(dx * 0.5, dy);
        const cy = door.isoY(dx * 0.5, dy, dz * 0.58);
        ctx.strokeStyle = hw.main;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 28); ctx.lineTo(cx + 22, cy);
        ctx.lineTo(cx, cy + 28); ctx.lineTo(cx - 22, cy);
        ctx.closePath();
        ctx.stroke();
      }

      // Lever handle
      const hx = door.isoX(dx - 24, dy);
      const hy = door.isoY(dx - 24, dy, dz * 0.48);
      ctx.fillStyle = hw.main;
      ctx.beginPath();
      ctx.roundRect(hx - 22, hy - 4, 24, 7, 3);
      ctx.fill();
      ctx.restore();
    } else {
      // Wardrobe or Shelving / Media Wall
      const dx = Math.max(220, Math.min(340, (len / 340) * 330));
      const dy = Math.max(55, Math.min(110, (dep / 100) * 90));
      const dz = Math.max(210, Math.min(295, (hei / 260) * 280));
      const baseOriginX = w * 0.5 - (dx - dy) * 0.43;
      const floorY = h * 0.72 - (dx + dy) * 0.16;

      // Recessed plinth
      fillIsoBox(ctx, baseOriginX + 8, floorY, dx - 16, dy - 10, 18, { ...wood, top: wood.side, front: wood.side }, hw);
      const body = fillIsoBox(ctx, baseOriginX, floorY - 18, dx, dy, dz, wood, hw, true);

      const bays = Math.max(2, Math.min(5, Number(concept.seatingOrBays) || 3));
      ctx.save();
      if (type === 'wardrobe') {
        for (let i = 1; i < bays; i++) {
          const sx = (dx / bays) * i;
          ctx.strokeStyle = wood.grain;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(body.isoX(sx, dy), body.isoY(sx, dy, dz - 8));
          ctx.lineTo(body.isoX(sx, dy), body.isoY(sx, dy, 8));
          ctx.stroke();
        }
        // Illuminated dressing niche in middle/last bay
        if (concept.style === 'modern_minimal' || concept.style === 'architectural_slatted') {
          const nx1 = (dx / bays) * (bays - 1) + 8;
          const nx2 = dx - 8;
          const np = [
            [body.isoX(nx1, dy), body.isoY(nx1, dy, dz * 0.78)],
            [body.isoX(nx2, dy), body.isoY(nx2, dy, dz * 0.78)],
            [body.isoX(nx2, dy), body.isoY(nx2, dy, dz * 0.34)],
            [body.isoX(nx1, dy), body.isoY(nx1, dy, dz * 0.34)]
          ];
          roundPolyPath(ctx, np);
          const glowNiche = ctx.createLinearGradient(np[0][0], np[0][1], np[2][0], np[2][1]);
          glowNiche.addColorStop(0, '#f3d49b');
          glowNiche.addColorStop(1, '#875b2b');
          ctx.fillStyle = glowNiche;
          ctx.fill();
        }
        // Handles
        ctx.strokeStyle = hw.main;
        ctx.lineWidth = 3.5;
        for (let i = 0; i < bays; i++) {
          const hx = (dx / bays) * (i + 0.85);
          ctx.beginPath();
          ctx.moveTo(body.isoX(hx, dy), body.isoY(hx, dy, dz * 0.56));
          ctx.lineTo(body.isoX(hx, dy), body.isoY(hx, dy, dz * 0.36));
          ctx.stroke();
        }
      } else {
        // Shelving / Media wall with open backlit bays + credenza drawers
        for (let s = 1; s <= 3; s++) {
          const sz = (dz * 0.28) + (dz * 0.62) * (s / 3);
          ctx.strokeStyle = '#f5da9f';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(body.isoX(14, dy), body.isoY(14, dy, sz));
          ctx.lineTo(body.isoX(dx - 14, dy), body.isoY(dx - 14, dy, sz));
          ctx.stroke();
        }
        // Signature circular display opening
        const cx = body.isoX(dx * 0.68, dy);
        const cy = body.isoY(dx * 0.68, dy, dz * 0.56);
        const rGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 48);
        rGrad.addColorStop(0, '#ffe9bd');
        rGrad.addColorStop(1, wood.side);
        ctx.fillStyle = rGrad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 44, 52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hw.main;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawStudioSpecBar(
    ctx, w, h,
    concept.title || 'Custom Hardwood Piece',
    timber.name,
    `${len} × ${dep} × ${hei} cm`,
    concept.style.replace(/_/g, ' '),
    isEvening
  );
}

document.querySelectorAll('.ai-view-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    activeVisualView = tab.dataset.view;
    document.querySelectorAll('.ai-view-tab').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    renderConceptVisual();
  });
});

document.querySelectorAll('.ai-mood-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const mood = tab.dataset.mood;
    if (!activeVisualConcept) {
      activeVisualConcept = {
        title: `Custom ${$('cfg-type').options[$('cfg-type').selectedIndex].text}`,
        style: 'live_edge',
        baseDesign: 'trestle',
        edgeProfile: 'rounded_bullnose',
        accentHardware: 'brushed_brass',
        seatingOrBays: $('cfg-type').value === 'table' ? 6 : 3,
        lightingMood: mood,
        visualSummary: `${$('cfg-len').value} × ${$('cfg-dep').value} × ${$('cfg-hei').value} cm crafted in ${(TIMBER_META[$('cfg-timber').value] || TIMBER_META.mvule).name}.`
      };
    } else {
      activeVisualConcept.lightingMood = mood;
    }
    document.querySelectorAll('.ai-mood-tab').forEach(t => t.setAttribute('aria-pressed', String(t === tab)));
    renderConceptVisual();
  });
});

let aiRoomImage = null;
function readCompressedImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, 0.82);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ base64, mimeType, name: file.name });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

$('ai-room-photo').addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    aiRoomImage = await readCompressedImage(file);
    $('ai-photo-name').textContent = file.name;
    $('ai-photo-clear').hidden = false;
  } catch (err) {
    aiRoomImage = null;
    errorMessage($('ai-brief-status'), err);
  }
});

$('ai-photo-clear').addEventListener('click', () => {
  aiRoomImage = null;
  $('ai-room-photo').value = '';
  $('ai-photo-name').textContent = '';
  $('ai-photo-clear').hidden = true;
});

$('ai-download-visual').addEventListener('click', () => {
  const canvas = $('ai-concept-canvas');
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = ($('cfg-type').value || 'furniture') + '-concept.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('Concept visual PNG downloaded.');
  }, 'image/png');
});

$('ai-attach-visual').addEventListener('click', () => {
  const canvas = $('ai-concept-canvas');
  canvas.toBlob(blob => {
    if (!blob) return;
    const name = ($('cfg-type').value || 'furniture') + '-ai-concept.png';
    attachedVisualFile = new File([blob], name, { type: 'image/png' });
    const fileInput = $('design-form').querySelector('input[name="file"]');
    try {
      const dt = new DataTransfer();
      dt.items.add(attachedVisualFile);
      fileInput.files = dt.files;
    } catch { /* Handled on submit via attachedVisualFile fallback */ }
    announce('AI concept visual attached to your quote request.');
    location.hash = 'design-form';
    $('design-form').name.focus();
  }, 'image/png');
});

function renderSpecBreakdown(spec) {
  const box = $('ai-spec-breakdown');
  if (!box) return;
  box.replaceChildren();
  if (!spec || (!spec.estimatedPriceRangeUgx && !spec.leadTimeWeeks && !spec.hardwareSummary)) {
    box.hidden = true;
    return;
  }
  const addCell = (lbl, val) => {
    const cell = make('div', undefined, 'ai-spec-cell');
    cell.append(make('span', lbl), make('strong', val));
    box.append(cell);
  };
  if (spec.estimatedPriceRangeUgx) addCell('Workshop Estimate', spec.estimatedPriceRangeUgx);
  if (spec.leadTimeWeeks) addCell('Estimated Build Time', `${spec.leadTimeWeeks} weeks`);
  if (spec.hardwareSummary) addCell('Hardware & Fittings', spec.hardwareSummary);
  if (Array.isArray(spec.materialsList) && spec.materialsList.length) {
    const matRow = make('div', undefined, 'ai-materials-row');
    for (const m of spec.materialsList) {
      matRow.append(make('span', m, 'ai-material-tag'));
    }
    box.append(matRow);
  }
  box.hidden = false;
}

/* AI Carpentry Brief Planner */
$('ai-refine-btn').addEventListener('click', async () => {
  const idea = $('ai-idea-input').value.trim();
  const status = $('ai-brief-status');
  const stage = $('ai-visual-stage');
  status.replaceChildren();
  if (!idea && !aiRoomImage) {
    errorMessage(status, new Error('Enter a room idea or attach a room photo/sketch first.'));
    $('ai-idea-input').focus();
    return;
  }
  const btn = $('ai-refine-btn');
  btn.disabled = true;
  stage.hidden = false;
  stage.classList.add('is-generating');
  renderConceptVisual();
  status.append(make('p', aiRoomImage ? 'Analyzing your room photo & drafting workshop specs with Gemini…' : 'Drafting workshop specifications and product visual with Gemini…', 'notice'));
  try {
    const spec = await api('design-brief', {
      idea: idea || 'Recommend furniture dimensions and timber from my attached room photo/sketch.',
      type: $('cfg-type').value,
      timber: $('cfg-timber').value,
      len: Number($('cfg-len').value),
      dep: Number($('cfg-dep').value),
      hei: Number($('cfg-hei').value),
      ...(aiRoomImage ? { imageBase64: aiRoomImage.base64, imageMimeType: aiRoomImage.mimeType } : {})
    });
    if (PIECE_DEFAULTS[spec.recommendedType]) $('cfg-type').value = spec.recommendedType;
    if (TIMBER_META[spec.recommendedTimber]) $('cfg-timber').value = spec.recommendedTimber;
    if (Number.isFinite(spec.lengthCm)) $('cfg-len').value = Math.max(60, Math.min(420, spec.lengthCm));
    if (Number.isFinite(spec.depthCm)) $('cfg-dep').value = Math.max(4, Math.min(150, spec.depthCm));
    if (Number.isFinite(spec.heightCm)) $('cfg-hei').value = Math.max(45, Math.min(300, spec.heightCm));
    activeVisualConcept = spec.visualConcept || null;
    if (activeVisualConcept?.lightingMood) {
      document.querySelectorAll('.ai-mood-tab').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.mood === activeVisualConcept.lightingMood)));
    }
    renderSwatches();
    updateBlueprint();
    renderConceptVisual();
    renderSpecBreakdown(spec);
    $('design-form').description.value = spec.quoteDescription;
    status.replaceChildren(make('p', `${spec.joineryNotes} ${spec.finishSuggestion}`, 'notice'));
    announce('AI carpentry brief & product visual generated.');
  } catch (err) {
    errorMessage(status, err);
  } finally {
    stage.classList.remove('is-generating');
    btn.disabled = false;
  }
});

/* AI Workshop Assistant Chat Drawer */
const chatHistory = [];
let assistantMode = 'workshop';
const PROMPTS_BY_MODE = {
  workshop: [
    'Which Ugandan hardwood lasts best for a dining table?',
    'Draft a 240cm Mvule dining table for 8 people',
    'How do MTN MoMo, Airtel Money & Visa payments work?'
  ],
  search: [
    'Best wood oils vs matte lacquer in humid Kampala weather',
    'Current hardwood dining room trends 2026',
    'How often should solid Iroko furniture be re-oiled?'
  ],
  maps: [
    'Delivery coverage and directions around Kololo & Nakasero Kampala',
    'Route and delivery planning to Entebbe or Wakiso',
    'Nearby home interior & timber hubs in Kampala'
  ]
};

function renderAssistantMessages() {
  const box = $('assistant-messages');
  box.replaceChildren();
  if (!chatHistory.length) {
    const welcome = make('div', 'Hello! I am David’s Workshop Guide. Switch between Workshop & Quote, Live Search, or Delivery & Map above to plan custom timberwork, look up wood care, or check Kampala delivery routes.', 'ai-msg assistant');
    box.append(welcome);
  }
  for (const item of chatHistory) {
    const bubble = make('div', item.text, 'ai-msg ' + (item.error ? 'error' : item.role));
    if (Array.isArray(item.sources) && item.sources.length) {
      const sourcesWrap = make('div', undefined, 'ai-sources');
      for (const s of item.sources) {
        if (!s?.uri) continue;
        const link = make('a', (s.kind === 'maps' ? '📍 ' : '🔗 ') + (s.title || 'Source'), 'ai-source-link');
        link.href = s.uri;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        sourcesWrap.append(link);
        if (Array.isArray(s.snippets) && s.snippets.length) {
          bubble.append(make('p', '“' + s.snippets[0] + '”', 'ai-source-snippet'));
        }
      }
      bubble.append(sourcesWrap);
    }
    if (item.draft && item.draft.hasDraft && item.draft.quoteDraft) {
      const wrap = make('div', undefined, 'ai-draft-action');
      wrap.append(button('Apply to Studio & Quote', () => {
        if (PIECE_DEFAULTS[item.draft.recommendedType]) $('cfg-type').value = item.draft.recommendedType;
        if (TIMBER_META[item.draft.timber]) $('cfg-timber').value = item.draft.timber;
        if (Number.isFinite(item.draft.lengthCm)) $('cfg-len').value = Math.max(60, Math.min(420, item.draft.lengthCm));
        if (Number.isFinite(item.draft.depthCm)) $('cfg-dep').value = Math.max(4, Math.min(150, item.draft.depthCm));
        if (Number.isFinite(item.draft.heightCm)) $('cfg-hei').value = Math.max(45, Math.min(300, item.draft.heightCm));
        renderSwatches();
        updateBlueprint();
        $('design-form').description.value = item.draft.quoteDraft;
        $('assistant-dialog').close();
        location.hash = 'design';
        $('design-form').description.focus();
        announce('Assistant specifications applied to studio & quote form.');
      }, 'quick-btn', ICONS.check));
      bubble.append(wrap);
    }
    box.append(bubble);
  }
  box.scrollTop = box.scrollHeight;
}

function renderStarterPrompts() {
  const box = $('assistant-prompts');
  box.replaceChildren();
  const list = PROMPTS_BY_MODE[assistantMode] || PROMPTS_BY_MODE.workshop;
  for (const prompt of list) {
    box.append(button(prompt, () => sendAssistantMessage(prompt), 'prompt-chip'));
  }
}

document.querySelectorAll('.ai-mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    assistantMode = btn.dataset.aimode || 'workshop';
    document.querySelectorAll('.ai-mode-btn').forEach(b => b.setAttribute('aria-selected', String(b === btn)));
    const placeholders = {
      workshop: 'Ask about custom sizes, timber, or drafts…',
      search: 'Search timber care, finishes, or trends…',
      maps: 'Ask about Kampala, Entebbe, or Wakiso delivery…'
    };
    $('assistant-input').placeholder = placeholders[assistantMode] || placeholders.workshop;
    renderStarterPrompts();
  });
});

function getOptionalGeoLocation() {
  return new Promise(resolve => {
    if (!navigator.geolocation) return resolve(null);
    const timer = setTimeout(() => resolve(null), 1600);
    navigator.geolocation.getCurrentPosition(
      pos => {
        clearTimeout(timer);
        resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      },
      () => { clearTimeout(timer); resolve(null); },
      { maximumAge: 300000, timeout: 1500 }
    );
  });
}

async function sendAssistantMessage(text) {
  const clean = text.trim();
  if (!clean) return;
  chatHistory.push({ role: 'user', text: clean });
  renderAssistantMessages();
  const input = $('assistant-input');
  const submit = $('assistant-form').querySelector('button[type="submit"]');
  input.value = '';
  submit.disabled = true;

  const loadingText = assistantMode === 'maps' ? 'Checking delivery map routes…' : assistantMode === 'search' ? 'Searching live timber & design info…' : 'Thinking…';
  const loading = make('div', loadingText, 'ai-msg assistant');
  $('assistant-messages').append(loading);
  $('assistant-messages').scrollTop = $('assistant-messages').scrollHeight;

  try {
    const payload = chatHistory.filter(m => !m.error).map(m => ({ role: m.role, text: m.text }));
    const location = assistantMode === 'maps' ? await getOptionalGeoLocation() : null;
    const res = await api('assistant', { messages: payload, mode: assistantMode, ...(location ? { location } : {}) });
    chatHistory.push({ role: 'assistant', text: res.reply, draft: res.suggestedSpec, sources: res.sources || [] });
  } catch (err) {
    chatHistory.push({ role: 'assistant', text: err.message || 'Assistant unavailable.', error: true });
  } finally {
    submit.disabled = false;
    renderAssistantMessages();
    input.focus();
  }
}

function openAssistant() {
  renderAssistantMessages();
  renderStarterPrompts();
  showDialog('assistant-dialog');
}
$('open-assistant').addEventListener('click', openAssistant);
$('hero-ai-btn').addEventListener('click', openAssistant);
$('assistant-form').addEventListener('submit', e => {
  e.preventDefault();
  sendAssistantMessage($('assistant-input').value);
});

/* Ugandan Payment Methods */
const UG_PAYMENTS = [
  { id: 'mtn_momo', badge: 'MTN', logo: '/assets/aistudio/image_a9da3535.png', cls: 'mtn', title: 'MTN MoMo', sub: 'Mobile Money UG', accountLabel: 'MTN MoMo phone number', placeholder: '077X XXX XXX or 078X XXX XXX', needsAccount: true, note: 'Our workshop sends an MTN MoMo prompt or merchant code after confirming stock & delivery schedule.' },
  { id: 'airtel_money', badge: 'AIR', logo: '/assets/aistudio/image_ef46c855.png', cls: 'airtel', title: 'Airtel Money', sub: 'Mobile Money UG', accountLabel: 'Airtel Money phone number', placeholder: '070X XXX XXX or 075X XXX XXX', needsAccount: true, note: 'Our workshop confirms your order and shares the Airtel Money Pay / merchant reference.' },
  { id: 'visa_card', badge: 'VISA', cls: 'visa', title: 'Visa / Mastercard', sub: 'Debit & credit card', accountLabel: 'Email or phone for secure card link', placeholder: 'name@example.com or +256…', needsAccount: false, note: 'Pay via secure hosted Visa/Mastercard payment link or portable card POS upon confirmation.' },
  { id: 'bank_transfer', badge: 'BANK', cls: 'bank', title: 'Bank Transfer', sub: 'Stanbic · Centenary · Equity', accountLabel: 'Bank name or payer reference (optional)', placeholder: 'e.g. Stanbic Uganda EFT', needsAccount: false, note: 'Direct EFT / RTGS transfer to DVD Furniture Workshop; account details shared with your order confirmation.' },
  { id: 'flexipay_pesapal', badge: 'PAY', cls: 'flexipay', title: 'FlexiPay / Pesapal', sub: 'PayWay & wallets', accountLabel: 'Wallet phone or email (optional)', placeholder: 'Phone or email for payment link', needsAccount: false, note: 'Supports Stanbic FlexiPay, Pesapal, and PayWay kiosks across Uganda.' },
  { id: 'cash', badge: 'UGX', cls: 'cash', title: 'Cash', sub: 'On delivery or pickup', accountLabel: '', placeholder: '', needsAccount: false, note: 'Settle in Ugandan Shillings in person at the workshop or upon delivery.' }
];

/* Cart & Checkout Drawer */
function persistCart() {
  save('dvd.cart', cart);
  $('cart-count').textContent = cart.reduce((sum, item) => sum + item.quantity, 0);
}
function addToCart(product, notes = '', qty = 1) {
  const addQty = Math.max(1, Math.min(99, Number(qty) || 1));
  const item = cart.find(x => x.id === product.id && (x.notes || '') === notes);
  if (item && item.quantity >= 99) return announce('Maximum quantity is 99.');
  if (item) item.quantity = Math.min(99, item.quantity + addQty);
  else cart.push({ id: product.id, quantity: addQty, ...(notes ? { notes } : {}) });
  persistCart();
  event('cart', product.id);
  announce(`${product.name}${addQty > 1 ? ' × ' + addQty : ''} added to cart.`);
}
function signedQuoteLink(token) {
  const url = new URL('/', location.origin);
  url.hash = 'quote=' + encodeURIComponent(token);
  return url.href;
}
function reviewLink(token, text) {
  const a = make('a', text, 'text-link');
  a.href = signedQuoteLink(token);
  return a;
}

function renderCart() {
  const content = $('cart-content');
  content.replaceChildren();
  if (!loaded) { content.append(make('p', 'Loading the collection and current prices…')); return; }
  if (!cart.length) {
    const empty = make('div', undefined, 'notice');
    empty.append(make('p', 'Your cart is currently empty.'));
    content.append(empty, button('Browse the collection', () => { $('cart-dialog').close(); location.hash = 'collection'; }, 'button primary'));
    return;
  }

  let subtotal = 0;
  for (const item of cart) {
    const product = products.find(p => p.id === item.id);
    if (!product) continue;
    const row = make('article', undefined, 'cart-item');
    const info = make('div');
    const changes = make('div', undefined, 'row');
    const quantity = make('div', undefined, 'quantity');
    const adjust = delta => {
      const target = item.quantity + delta;
      if (target < 1 || target > 99) return;
      item.quantity = target;
      persistCart(); renderCart();
    };
    const minus = button('', () => adjust(-1), '', ICONS.minus);
    minus.disabled = item.quantity <= 1;
    minus.setAttribute('aria-label', 'Decrease ' + product.name + ' quantity');
    const plus = button('', () => adjust(1), '', ICONS.plus);
    plus.disabled = item.quantity >= 99;
    plus.setAttribute('aria-label', 'Increase ' + product.name + ' quantity');
    quantity.append(minus, make('span', String(item.quantity), 'mono'), plus);

    const remove = button('Remove', () => {
      cart = cart.filter(x => !(x.id === item.id && (x.notes || '') === (item.notes || '')));
      persistCart(); renderCart();
    }, 'remove-btn', ICONS.trash);
    changes.append(quantity, remove);

    info.append(make('h3', product.name));
    if (item.notes) info.append(make('p', item.notes, 'cart-notes'));
    info.append(make('p', money(product.price * item.quantity), 'cart-price-line mono'), changes);
    row.append(image(product.image, product.name, false), info);
    content.append(row);
    subtotal += product.price * item.quantity;
  }

  const totals = make('div', undefined, 'totals');
  const summary = make('div', undefined, 'row');
  summary.append(make('strong', 'Subtotal'), make('strong', money(subtotal), 'mono'));
  totals.append(summary);
  content.append(totals);

  const form = make('form');
  form.innerHTML = `
    <h3>Checkout &amp; payment</h3>
    <label>Your name<input name="name" autocomplete="name" maxlength="100" required placeholder="Full name"></label>
    <label>Phone number<input type="tel" name="phone" autocomplete="tel" maxlength="40" required placeholder="+256 7XX XXX XXX"></label>
    <div class="variant-group">
      <span>Receive your order</span>
      <div class="fulfilment-options" id="fulfilment-cards"></div>
      <input type="hidden" name="fulfilment" value="pickup">
    </div>
    <label id="address-label" hidden>Delivery address<textarea name="address" autocomplete="street-address" maxlength="300" placeholder="District, street, or landmark"></textarea></label>
    <p id="delivery-note" class="notice"></p>
    <div class="variant-group">
      <span>Payment method (Uganda)</span>
      <div class="payment-grid" id="payment-cards"></div>
      <input type="hidden" name="paymentMethod" value="mtn_momo">
    </div>
    <label id="pay-account-label">
      <span id="pay-account-title">MTN MoMo phone number</span>
      <input name="paymentAccount" maxlength="80" placeholder="077X XXX XXX or 078X XXX XXX">
    </label>
    <p id="pay-method-note" class="cart-notes"></p>
    <p id="checkout-note" class="cart-notes"></p>
    <div class="row totals"><strong>Order total</strong><strong id="order-total" class="mono"></strong></div>
    <div id="order-status" role="status"></div>
    <button class="button primary" type="submit">Place order</button>
  `;
  content.append(form);
  if (signedInCustomer) {
    if (signedInCustomer.name || signedInCustomer.label) {
      form.name.value = signedInCustomer.name || signedInCustomer.label.split(' (')[0];
    }
    if (signedInCustomer.whatsapp) {
      form.phone.value = signedInCustomer.whatsapp;
    }
  }

  const fCards = $('fulfilment-cards');
  const pickupBtn = button('Workshop pickup', () => setFulfilment('pickup'), 'fulfilment-card', ICONS.pickup);
  fCards.append(pickupBtn);
  let deliveryBtn = null;
  if (settings.delivery != null) {
    deliveryBtn = button('Delivery', () => setFulfilment('delivery'), 'fulfilment-card', ICONS.truck);
    fCards.append(deliveryBtn);
  }

  const pCards = $('payment-cards');
  const payButtons = {};
  for (const pm of UG_PAYMENTS) {
    const btn = make('button', undefined, 'pay-card');
    btn.type = 'button';
    const icon = make('span', pm.logo ? undefined : pm.badge, 'pay-icon ' + pm.cls);
    if (pm.logo) {
      const img = make('img');
      img.src = pm.logo;
      img.alt = pm.title;
      img.referrerPolicy = 'no-referrer';
      icon.append(img);
    }
    const meta = make('div', undefined, 'pay-meta');
    meta.append(make('strong', pm.title), make('small', pm.sub));
    btn.append(icon, meta);
    btn.onclick = () => {
      form.paymentMethod.value = pm.id;
      updatePayment();
    };
    payButtons[pm.id] = btn;
    pCards.append(btn);
  }

  function updatePayment() {
    const chosenId = form.paymentMethod.value;
    const pm = UG_PAYMENTS.find(p => p.id === chosenId) || UG_PAYMENTS[0];
    for (const [id, b] of Object.entries(payButtons)) {
      b.setAttribute('aria-pressed', String(id === pm.id));
    }
    const accLabel = $('pay-account-label');
    if (pm.accountLabel) {
      accLabel.hidden = false;
      $('pay-account-title').textContent = pm.accountLabel;
      form.paymentAccount.placeholder = pm.placeholder;
      form.paymentAccount.required = pm.needsAccount;
    } else {
      accLabel.hidden = true;
      form.paymentAccount.required = false;
      form.paymentAccount.value = '';
    }
    $('pay-method-note').textContent = pm.note;
  }

  const updateTotal = () => {
    const isDelivery = form.fulfilment.value === 'delivery';
    pickupBtn.setAttribute('aria-pressed', String(!isDelivery));
    if (deliveryBtn) deliveryBtn.setAttribute('aria-pressed', String(isDelivery));
    $('address-label').hidden = !isDelivery;
    form.address.required = isDelivery;
    const fee = isDelivery ? Number(settings.delivery || 0) : 0;
    $('delivery-note').textContent = isDelivery ? 'Delivery fee: ' + money(fee) : (settings.pickup || 'Contact the workshop to arrange pickup.');
    $('order-total').textContent = money(subtotal + fee);
  };
  function setFulfilment(mode) {
    form.fulfilment.value = mode;
    updateTotal();
  }
  $('checkout-note').textContent = settings.checkout || '';
  updateTotal();
  updatePayment();

  form.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    data.deliveryFee = data.fulfilment === 'delivery' ? Number(settings.delivery) : 0;
    data.items = cart.map(item => ({ id: item.id, quantity: item.quantity, price: products.find(p => p.id === item.id).price, ...(item.notes ? { notes: item.notes } : {}) }));
    const signature = JSON.stringify(data);
    const previous = stored('dvd.checkout', null);
    data.key = previous && previous.signature === signature ? previous.key : crypto.randomUUID();
    save('dvd.checkout', { signature, key: data.key });
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      const order = await api('order', data);
      recordLocalRef('orders', { reference: order.reference, key: data.key });
      const pm = UG_PAYMENTS.find(p => p.id === data.paymentMethod);
      cart = []; persistCart(); save('dvd.checkout', null);
      const doneBox = make('div', undefined, 'notice');
      const idLabel = order.order_id ? `Order ID #ORD-${order.order_id} · ` : '';
      doneBox.append(svgIcon(ICONS.check, 18), make('strong', ` ${idLabel}Order reference: ${order.reference}`));
      const payInfo = make('p', 'Selected payment: ' + (pm ? pm.title : data.paymentMethod) + (data.paymentAccount ? ' (' + data.paymentAccount + ')' : ''), 'notice');
      const trackBtn = button('Track this order', () => {
        $('cart-dialog').close();
        openOrderTracker(order.reference, data.phone);
      }, 'button secondary-btn', ICONS.pack);
      const acctLink = make('a', 'View in My Account', 'text-link');
      acctLink.href = '/account/?tab=orders';
      content.replaceChildren(make('h3', 'Order received'), doneBox, payInfo, make('p', settings.checkout || 'The workshop will contact you about your order.'), trackBtn, make('br'), acctLink);
    } catch (err) { errorMessage($('order-status'), err); }
    finally { submit.disabled = false; }
  };
}
$('open-cart').onclick = () => { renderCart(); showDialog('cart-dialog'); };

/* Order Tracking Modal */
async function lookupOrderStatus(reference, phone) {
  const out = $('track-result');
  out.replaceChildren(make('p', 'Checking workshop order records…', 'notice'));
  try {
    const o = await api(`order-status?reference=${encodeURIComponent(reference)}&phone=${encodeURIComponent(phone)}`);
    const paid = Number(o.paid || 0);
    const total = Number(o.total || 0);
    const balance = Math.max(0, total - paid);
    const statusText = balance === 0 ? 'Paid in full' : paid > 0 ? 'Deposit received' : 'Awaiting payment confirmation';
    const statusCls = balance === 0 ? '' : paid > 0 ? 'part' : 'unpaid';
    const pm = UG_PAYMENTS.find(p => p.id === o.payment_method);

    const card = make('div', undefined, 'track-card');
    const head = make('div', undefined, 'track-head');
    const titleBox = make('div');
    titleBox.append(make('h3', o.reference), make('p', `${o.name} · Placed ${(o.created || '').slice(0, 10)}`, 'track-meta'));
    head.append(titleBox, make('span', statusText, 'track-status-label ' + statusCls));

    const meta = make('p', `Fulfilment: ${o.fulfilment}${o.address ? ' (' + o.address + ')' : ''} · Payment: ${pm ? pm.title : (o.payment_method || 'Cash')}`, 'track-meta');

    const itemsWrap = make('div', undefined, 'track-items');
    let parsedItems = [];
    try { parsedItems = JSON.parse(o.items || '[]'); } catch { parsedItems = []; }
    if (Array.isArray(parsedItems) && parsedItems.length) {
      for (const line of parsedItems) {
        const qty = line.quantity || line.qty || 1;
        const label = `${line.name || line.id || 'Custom piece'} × ${qty}${line.notes ? ' (' + line.notes + ')' : ''}`;
        const row = make('div', undefined, 'track-item-row');
        row.append(make('span', label), make('span', money((line.price || 0) * qty), 'mono'));
        itemsWrap.append(row);
      }
    }

    const totalsWrap = make('div', undefined, 'track-totals');
    const addMetric = (lbl, val) => {
      const box = make('div');
      box.append(make('span', lbl), make('strong', money(val), 'mono'));
      totalsWrap.append(box);
    };
    addMetric('Order total', total);
    addMetric('Paid', paid);
    addMetric('Balance due', balance);

    card.append(head, meta, itemsWrap, totalsWrap);
    out.replaceChildren(card);
  } catch (err) {
    errorMessage(out, err);
  }
}

function openOrderTracker(ref = '', phone = '') {
  const form = $('track-form');
  if (ref) form.reference.value = ref;
  if (phone) form.phone.value = phone;
  if (!ref && !phone) $('track-result').replaceChildren();
  showDialog('track-dialog');
  if (ref && phone) lookupOrderStatus(ref, phone);
}

$('open-track').addEventListener('click', () => openOrderTracker());
$('track-form').addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  lookupOrderStatus(form.reference.value.trim(), form.phone.value.trim());
});

/* Quote request form + Optional Account Prompt / WhatsApp Fallback */
const WORKSHOP_WHATSAPP_NUMBER = '256778676138';
const BASE_STORE_TITLE = document.title;
let pendingQuoteSubmission = null;
let knownStorefrontUnreadIds = new Set();
let storefrontNotifReady = false;
let storefrontNotifTimer = null;
let storefrontSyncChannel = null;

function updateStorefrontBadge(unreadCount) {
  const count = Math.max(0, Number(unreadCount || 0));
  const badge = $('nav-notif-badge');
  const link = $('nav-account-link');
  const label = count > 9 ? '9+' : String(count);

  if (badge) {
    badge.textContent = label;
    badge.hidden = count === 0;
    badge.classList.toggle('is-live', count > 0);
  }
  if (link) {
    link.classList.toggle('has-unread', count > 0);
    link.setAttribute('aria-label', count > 0 ? `Account (${count} unread workshop updates)` : 'Account');
  }
  document.title = count > 0 ? `(${count}) ${BASE_STORE_TITLE}` : BASE_STORE_TITLE;
}

async function pollStorefrontNotifications() {
  if (!signedInCustomer) return;
  try {
    const res = await fetch('/api/customer/notifications', { credentials: 'include', cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const list = Array.isArray(data.notifications) ? data.notifications : [];
    const unread = list.filter(n => !n.read);

    if (!storefrontNotifReady) {
      knownStorefrontUnreadIds = new Set(unread.map(n => String(n.id)));
      storefrontNotifReady = true;
      updateStorefrontBadge(unread.length);
      return;
    }

    const newlyArrived = unread.filter(n => !knownStorefrontUnreadIds.has(String(n.id)));
    knownStorefrontUnreadIds = new Set(unread.map(n => String(n.id)));
    updateStorefrontBadge(unread.length);

    if (newlyArrived.length > 0) {
      const top = newlyArrived[0];
      window.dvdSound?.playChime?.(top.kind);
      announce(`${top.title || 'Workshop update'}: ${top.message || 'Check your account dashboard.'}`, 4800);
    }
  } catch {}
}

function startStorefrontNotifWatcher() {
  if (storefrontNotifTimer) clearInterval(storefrontNotifTimer);
  pollStorefrontNotifications();

  if (!storefrontSyncChannel && 'BroadcastChannel' in window) {
    storefrontSyncChannel = new BroadcastChannel('dvd-workshop-sync');
    storefrontSyncChannel.onmessage = evt => {
      if (evt?.data?.type === 'workshop_update' || evt?.data?.type === 'workshop-update') {
        pollStorefrontNotifications();
      }
    };
  }
  if (!window.__dvdStorefrontFocusHooked) {
    window.__dvdStorefrontFocusHooked = true;
    window.addEventListener('focus', () => pollStorefrontNotifications());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) pollStorefrontNotifications();
    });
  }
  storefrontNotifTimer = setInterval(() => {
    if (!document.hidden && signedInCustomer) pollStorefrontNotifications();
  }, 6000);
}

function applyCustomerSessionToUI(user) {
  if (!user) return;
  signedInCustomer = user;
  const myRefs = stored('dvd.myRefs', null);
  if (myRefs && ((myRefs.orders?.length || 0) + (myRefs.quotes?.length || 0)) > 0) {
    api('customer/claim', myRefs).catch(() => {});
  }
  const avatar = localStorage.getItem('dvd.avatar');
  const navImg = $('nav-account-avatar');
  const navIcon = $('nav-account-icon');
  const navText = $('nav-account-text');
  if (avatar && navImg) {
    navImg.src = avatar;
    navImg.hidden = false;
    if (navIcon) navIcon.hidden = true;
  }
  if (navText && (user.name || user.label)) {
    navText.textContent = (user.name || user.label.split(' ')[0]);
  }
  const form = $('design-form');
  if (form) {
    if (!form.name.value && (user.name || user.label)) {
      form.name.value = user.name || user.label.split(' ')[0];
    }
    if (!form.phone.value && user.whatsapp) {
      form.phone.value = user.whatsapp;
    }
  }
  startStorefrontNotifWatcher();
}

function buildWhatsAppQuoteUrl(snapshot, quote) {
  const lines = [
    'Hello DVD Furniture Workshop, I would like to request a custom furniture quotation:',
    `Name: ${snapshot.name}`,
    `Phone: ${snapshot.phone}`,
    quote?.reference ? `Quote Ref: ${quote.reference}` : '',
    quote?.order_ref ? `Order Ref: ${quote.order_ref}${quote.order_id ? ' (#ORD-' + quote.order_id + ')' : ''}` : '',
    `Request: ${snapshot.description}`
  ].filter(Boolean);
  return `https://wa.me/${WORKSHOP_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function triggerExternalWhatsApp(url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  setTimeout(() => a.remove(), 250);
}

async function submitQuoteRequest(formData, { redirectToWhatsapp = false, snapshot = null } = {}) {
  const output = $('quote-result');
  const submit = designForm.querySelector('button[type="submit"]');
  output.replaceChildren();
  submit.disabled = true;
  try {
    const quote = await api('quote', formData);
    recordLocalRef('quotes', { reference: quote.reference, token: quote.token });
    designForm.reset();
    if (signedInCustomer) {
      if (signedInCustomer.name || signedInCustomer.label) {
        designForm.name.value = signedInCustomer.name || signedInCustomer.label.split(' (')[0];
      }
      if (signedInCustomer.whatsapp) {
        designForm.phone.value = signedInCustomer.whatsapp;
      }
    }
    attachedVisualFile = null;

    if (redirectToWhatsapp && !signedInCustomer) {
      const waUrl = buildWhatsAppQuoteUrl(snapshot || {
        name: String(formData.get('name') || ''),
        phone: String(formData.get('phone') || ''),
        description: String(formData.get('description') || '')
      }, quote);
      triggerExternalWhatsApp(waUrl);

      const waCard = make('div', undefined, 'notice');
      waCard.append(
        make('strong', `Quote ${quote.reference} prepared for WhatsApp`),
        make('p', quote.order_ref ? `Order ID ${quote.order_id ? `#ORD-${quote.order_id} ` : ''}(${quote.order_ref})` : '')
      );
      const waAnchor = make('a', 'Continue to WhatsApp Chat (+256 778 676 138)', 'button whatsapp-btn');
      waAnchor.href = waUrl;
      waAnchor.target = '_blank';
      waAnchor.rel = 'noopener noreferrer';
      output.append(waCard, waAnchor, make('br'), reviewLink(quote.token, 'Open private quote summary'));
      announce('Directing your quotation request to WhatsApp.');
      return;
    }

    const orderInfo = quote.order_ref
      ? ` · Order ID ${quote.order_id ? `#ORD-${quote.order_id} ` : ''}(${quote.order_ref}) automatically saved under Quotes & Orders.`
      : '';
    const acctLink = make('a', 'Track in My Account', 'text-link');
    acctLink.href = '/account/?tab=orders';
    output.append(
      make('p', `Quote ${quote.reference} received${orderInfo}`, 'notice'),
      reviewLink(quote.token, 'Open your private quote'),
      make('br'),
      acctLink
    );
    const link = signedQuoteLink(quote.token);
    output.append(make('br'), button('Copy quote link', async () => {
      try { await navigator.clipboard.writeText(link); announce('Quote link copied.'); }
      catch { output.append(make('p', link, 'notice')); }
    }, 'text-link', ICONS.copy));
  } catch (err) {
    errorMessage(output, err);
  } finally {
    submit.disabled = false;
  }
}

const designForm = $('design-form');
designForm.querySelector('input[name="file"]').addEventListener('change', () => {
  attachedVisualFile = null;
});
designForm.addEventListener('submit', async e => {
  e.preventDefault();
  const output = $('quote-result'), data = new FormData(designForm);
  let file = data.get('file');
  if ((!file || !file.name) && attachedVisualFile) {
    data.set('file', attachedVisualFile);
    file = attachedVisualFile;
  }
  output.replaceChildren();
  if (!file || !file.name) data.delete('file');
  else if (file.size > 4 * 1024 * 1024 || !/\.(jpe?g|png|pdf)$/i.test(file.name)) {
    errorMessage(output, new Error('Choose a JPG, PNG or PDF of 4 MiB or less.')); return;
  }

  if (signedInCustomer) {
    await submitQuoteRequest(data, { redirectToWhatsapp: false });
    return;
  }

  pendingQuoteSubmission = {
    formData: data,
    snapshot: {
      name: String(data.get('name') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      description: String(data.get('description') || '').trim()
    }
  };
  const qaSignup = $('quote-quick-signup');
  const qaSignin = $('quote-quick-signin');
  if (qaSignup) {
    qaSignup.reset();
    qaSignup.name.value = pendingQuoteSubmission.snapshot.name;
    qaSignup.whatsapp.value = pendingQuoteSubmission.snapshot.phone;
    qaSignup.hidden = false;
  }
  if (qaSignin) {
    qaSignin.reset();
    qaSignin.hidden = true;
  }
  document.querySelectorAll('.qa-tab').forEach(tab => {
    tab.setAttribute('aria-selected', String(tab.dataset.qatab === 'signup'));
  });
  $('qa-signup-error').hidden = true;
  $('qa-signin-error').hidden = true;
  showDialog('quote-account-dialog');
});

document.querySelectorAll('.qa-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const mode = tab.dataset.qatab;
    document.querySelectorAll('.qa-tab').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    $('quote-quick-signup').hidden = mode !== 'signup';
    $('quote-quick-signin').hidden = mode !== 'signin';
  });
});

$('quote-quick-signup')?.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const errEl = $('qa-signup-error');
  errEl.hidden = true;
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    const payload = Object.fromEntries(new FormData(form));
    await api('customer/signup', payload);
    const sess = await api('customer/session');
    if (sess?.user) applyCustomerSessionToUI(sess.user);
    $('quote-account-dialog').close();
    const pending = pendingQuoteSubmission;
    pendingQuoteSubmission = null;
    if (pending) await submitQuoteRequest(pending.formData, { redirectToWhatsapp: false });
  } catch (err) {
    errEl.textContent = err.message || 'Could not create workshop account.';
    errEl.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
});

$('quote-quick-signin')?.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const errEl = $('qa-signin-error');
  errEl.hidden = true;
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  try {
    const payload = Object.fromEntries(new FormData(form));
    await api('customer/signin', payload);
    const sess = await api('customer/session');
    if (sess?.user) applyCustomerSessionToUI(sess.user);
    $('quote-account-dialog').close();
    const pending = pendingQuoteSubmission;
    pendingQuoteSubmission = null;
    if (pending) await submitQuoteRequest(pending.formData, { redirectToWhatsapp: false });
  } catch (err) {
    errEl.textContent = err.message || 'Sign in failed.';
    errEl.hidden = false;
  } finally {
    submitBtn.disabled = false;
  }
});

$('quote-skip-wa-btn')?.addEventListener('click', async () => {
  $('quote-account-dialog').close();
  const pending = pendingQuoteSubmission;
  pendingQuoteSubmission = null;
  if (pending) {
    await submitQuoteRequest(pending.formData, { redirectToWhatsapp: true, snapshot: pending.snapshot });
  }
});

/* Private Quote Review Modal */
let activeToken = '';
async function showQuote() {
  const token = new URLSearchParams(location.hash.slice(1)).get('quote') || new URLSearchParams(location.search).get('quote');
  if (!token || token === activeToken) return;
  activeToken = token;
  const content = $('status-content');
  content.replaceChildren(make('p', 'Loading quote…'));
  showDialog('status-dialog');
  try {
    const q = await api('quote?token=' + encodeURIComponent(token));
    content.replaceChildren(make('h3', q.reference), make('p', q.description), make('p', 'Status: ' + q.status, 'notice'));
    const savedAvatar = localStorage.getItem('dvd.avatar');
    if (savedAvatar) {
      const clientCard = make('div', undefined, 'quote-client-card');
      const avatarWrap = make('div', undefined, 'quote-client-avatar');
      const img = make('img'); img.src = savedAvatar; img.alt = '';
      avatarWrap.append(img);
      const info = make('div', undefined, 'quote-client-info');
      info.append(make('strong', q.name || 'Workshop Client'), make('small', 'Commissioned by verified workshop member'));
      clientCard.append(avatarWrap, info);
      content.prepend(clientCard);
    }
    if (q.price != null) content.append(make('p', 'Quoted total: ' + money(q.price), 'mono'));
    if (q.expires) content.append(make('p', 'Valid through ' + q.expires));
    if (q.status === 'quoted') {
      const status = make('div'); status.setAttribute('role', 'status');
      const payBox = make('div', undefined, 'variant-group');
      payBox.style.marginTop = '1rem';
      payBox.append(make('span', 'Choose payment method'));
      const payGrid = make('div', undefined, 'payment-grid');
      let chosenPay = 'mtn_momo';
      const payButtons = {};
      for (const pm of UG_PAYMENTS) {
        const btn = make('button', undefined, 'pay-card');
        btn.type = 'button';
        const icon = make('span', pm.logo ? undefined : pm.badge, 'pay-icon ' + pm.cls);
        if (pm.logo) {
          const img = make('img');
          img.src = pm.logo;
          img.alt = pm.title;
          img.referrerPolicy = 'no-referrer';
          icon.append(img);
        }
        const meta = make('div', undefined, 'pay-meta');
        meta.append(make('strong', pm.title), make('small', pm.sub));
        btn.append(icon, meta);
        btn.onclick = () => {
          chosenPay = pm.id;
          for (const [id, b] of Object.entries(payButtons)) {
            b.setAttribute('aria-pressed', String(id === chosenPay));
          }
        };
        btn.setAttribute('aria-pressed', String(pm.id === chosenPay));
        payButtons[pm.id] = btn;
        payGrid.append(btn);
      }
      payBox.append(payGrid);

      const accept = button('Accept quote & place order', async () => {
        accept.disabled = true;
        try {
          const order = await api('accept', { token, paymentMethod: chosenPay });
          content.replaceChildren(make('h3', 'Quote accepted'), make('p', 'Order reference: ' + order.reference, 'notice'), make('p', 'Selected payment method: ' + chosenPay));
        } catch (err) { errorMessage(status, err); accept.disabled = false; }
      }, 'button primary', ICONS.check);
      content.append(payBox, accept, status);
    }
  } catch (err) { errorMessage(content, err); }
}
$('status-dialog').addEventListener('close', () => {
  activeToken = '';
  const url = new URL(location.href);
  if (url.hash.startsWith('#quote=')) url.hash = '';
  url.searchParams.delete('quote');
  history.replaceState(null, '', url);
});
window.addEventListener('hashchange', showQuote);

async function boot() {
  event('visit');
  showQuote();
  const params = new URLSearchParams(location.search);
  if (params.get('status') === 'signed_in') {
    announce('Welcome back to DVD Furniture Workshop!');
    params.delete('status');
    history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash);
  }
  try {
    const sess = await api('customer/session');
    if (sess && sess.user) {
      applyCustomerSessionToUI(sess.user);
    }
  } catch {}

  try {
    const shop = await api('shop');
    products = shop.products;
    settings = shop.settings;
    cart = cart.filter(item => item && Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99 && products.some(p => p.id === item.id && priced(p)));
    loaded = true; persistCart(); renderCatalogue();
    if ($('cart-dialog').open) renderCart();
  } catch (err) {
    errorMessage($('products'), err);
    $('products').append(button('Reload collection', () => location.reload(), 'text-link'));
    if ($('cart-dialog').open) errorMessage($('cart-content'), err);
  }
}
boot();
