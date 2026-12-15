import {
  getAuthSnapshot,
  initGmailAuth,
  gmailSignIn,
  gmailSignOut,
  listGmailMessages,
  readGmailMessage,
  sendGmailMessage,
} from '/admin/gmail-client.js';

const workspace = document.querySelector('#workspace');
const side = document.querySelector('#sidebar');
const notice = document.querySelector('#notice');
const syncChannel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('dvd-workshop-sync') : null;
function broadcastWorkshopUpdate(detail) {
  try { syncChannel?.postMessage({ type: 'workshop_update', at: Date.now(), ...detail }); } catch {}
}

const ICONS = {
  overview: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>',
  catalogue: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>',
  settings: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
  quotes: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/></svg>',
  orders: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  gmail: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
  finance: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>',
  employees: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  security: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><rect width="6" height="5" x="9" y="11" rx="1"/><path d="M10 11V9a2 2 0 1 1 4 0v2"/></svg>',
  lock: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  eye: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>',
  alert: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  warn: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  check: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  clock: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  download: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>',
  copy: '<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>'
};

const sections = {
  overview: 'Dashboard overview',
  catalogue: 'Catalogue & prices',
  settings: 'Checkout settings',
  quotes: 'Design requests',
  orders: 'Orders',
  gmail: 'Gmail inbox',
  finance: 'Finance',
  employees: 'People & leave',
  security: 'Security & password'
};

const currency = n => 'UGX ' + Number(n || 0).toLocaleString('en-UG');
const compactCurrency = n => {
  const num = Number(n || 0);
  if (Math.abs(num) >= 1_000_000) return 'UGX ' + (num / 1_000_000).toFixed(1) + 'M';
  if (Math.abs(num) >= 1_000) return 'UGX ' + Math.round(num / 1_000) + 'k';
  return 'UGX ' + num;
};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const empty = label => `<p class="empty">${esc(label)}</p>`;
const intro = (title, subtitle, more = '') => `<div class="intro"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${more}</div>`;
const stat = (label, val, iconKey = 'overview', delta = '') => `<div class="stat"><div class="stat-top"><span>${esc(label)}</span>${ICONS[iconKey] || ''}</div><strong>${esc(val)}</strong>${delta ? `<span class="stat-delta ${delta.cls || ''}">${esc(delta.text)}</span>` : ''}</div>`;
const today = () => new Date().toISOString().slice(0, 10);

function calcDelta(curr, prev, label) {
  const c = Number(curr || 0), p = Number(prev || 0);
  if (p <= 0 && c <= 0) return { text: 'No change vs prior ' + label, cls: '' };
  if (p <= 0) return { text: 'New in current ' + label, cls: 'up' };
  const pct = Math.round(((c - p) / p) * 100);
  if (pct === 0) return { text: 'Flat vs prior ' + label, cls: '' };
  return { text: `${pct > 0 ? '+' : ''}${pct}% vs prior ${label}`, cls: pct > 0 ? 'up' : 'down' };
}

function csvCell(v) {
  let s = String(v ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
function downloadCsv(filename, headers, rows) {
  const lines = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let access = 'loading', days = 30, serial = 0, noticeTimer, sessionToken = '';
let autoRefreshSec = 0, refreshTimer = null, chartMode = 'revenue', lastOverviewData = null;
let lastOrdersRows = [], lastFinanceExport = null, lastCatalogueRows = [], pendingProductUpload = null;
let pages = {};
let authState = { maxAttempts: 3, attemptsRemaining: 3, locked: false, retryAfter: 0 };
let orderFilter = 'all', orderSearch = '';
let quoteFilter = 'all', quoteSearch = '';
let gmailState = {
  search: '',
  messages: [],
  nextPageToken: null,
  loading: false,
  loadingMessage: false,
  signingIn: false,
  error: '',
  authNotice: '',
  selected: null,
  composeOpen: false,
  draft: { to: '', subject: '', body: '', threadId: '' },
  pendingConfirm: null,
  sending: false,
  loadedOnce: false,
};

function message(text, error = false) {
  clearTimeout(noticeTimer);
  notice.hidden = false;
  notice.textContent = text;
  notice.className = error ? 'error' : '';
  noticeTimer = setTimeout(() => { notice.hidden = true; }, error ? 10000 : 4500);
}

async function api(path, body) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (sessionToken) headers['Authorization'] = 'Bearer ' + sessionToken;
  const r = await fetch('/api/admin/' + path, {
    method: body ? 'POST' : 'GET',
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store'
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (typeof data.attemptsRemaining === 'number') {
      authState = {
        maxAttempts: data.maxAttempts || 3,
        attemptsRemaining: data.attemptsRemaining,
        locked: Boolean(data.locked),
        retryAfter: Number(data.retryAfter || 0)
      };
    }
    if (r.status === 401 && access === 'ready') { sessionToken = ''; access = 'login'; renderAccess(); }
    throw new Error(data.error || 'Request failed. Try again.');
  }
  return data;
}

function input(label, name, type = 'text', value = '', extra = '') {
  if (type === 'password') {
    return `<label>${esc(label)}<div class="pw-wrap"><input type="password" name="${name}" value="${esc(value)}" ${extra}><button type="button" class="pw-toggle" data-toggle-pw aria-label="Show password">${ICONS.eye}</button></div></label>`;
  }
  return `<label>${esc(label)}<input type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;
}
function area(label, name, value = '', extra = '') {
  return `<label>${esc(label)}<textarea name="${name}" rows="3" ${extra}>${esc(value)}</textarea></label>`;
}
function form(action, fields, buttonText, attrs = '', btnDisabled = false) {
  return `<form data-action="${action}" ${attrs}>${fields}<button type="submit" ${btnDisabled ? 'disabled' : ''}>${esc(buttonText)}</button><span class="errors" role="alert"></span></form>`;
}
function bounded(label, name, value = '', optional = false) {
  return input(label, name, 'number', value, `min="1" max="100000000000" step="1" inputmode="numeric" ${optional ? '' : 'required'}`);
}
function pageList(data, key) {
  const page = pages[key] || 0;
  if (!(page || data.more)) return '';
  return `<div class="pager" aria-label="${esc(key)} pages">${page ? `<button type="button" class="secondary" data-page="${key}" data-index="${page - 1}">Previous</button>` : ''}<span class="num">Page ${page + 1}</span>${data.more ? `<button type="button" class="secondary" data-page="${key}" data-index="${page + 1}">Next</button>` : ''}</div>`;
}
const getPage = key => api(key + '?page=' + (pages[key] || 0));
function showTable(heads, rows, placeholder) {
  if (!rows.length) return empty(placeholder);
  return `<div class="tablewrap"><table><thead><tr>${heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function renderAccess() {
  side.hidden = access !== 'ready';
  if (access === 'ready') { render(); return; }
  const rotate = access === 'rotate';
  const locked = !rotate && authState.locked;
  const rem = authState.attemptsRemaining;
  const max = authState.maxAttempts || 3;

  let attemptHtml = '';
  if (!rotate) {
    if (locked) {
      const mins = Math.max(1, Math.ceil((authState.retryAfter || 900) / 60));
      attemptHtml = `<div class="attempt-banner locked">${ICONS.alert}<span>Login locked after ${max} failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.</span></div>`;
    } else if (rem < max) {
      attemptHtml = `<div class="attempt-banner warn">${ICONS.alert}<span>${rem} of ${max} login attempt${rem === 1 ? '' : 's'} remaining before temporary lockout.</span></div>`;
    } else {
      attemptHtml = `<div class="attempt-banner">${ICONS.security}<span>Protected admin access · ${max} sign-in attempts permitted.</span></div>`;
    }
  }

  const fields = rotate
    ? input('Current password', 'current', 'password', '', 'required autocomplete="current-password"') +
      input('New password', 'password', 'password', '', 'required minlength="12" maxlength="256" autocomplete="new-password"')
    : input('Username', 'username', 'text', 'seiko', 'required autocomplete="username"') +
      input('Password', 'password', 'password', '', 'required autocomplete="current-password"');

  workspace.innerHTML = `<section class="panel auth">
    <div class="auth-head">
      <div class="auth-badge">${ICONS.lock}</div>
      <div>
        <h1>${rotate ? 'Set your new password' : 'Workshop sign-in'}</h1>
        <p class="muted">${rotate ? 'Choose a private password to open the workshop office.' : 'Sign in to manage orders, commissions, and workshop analytics.'}</p>
      </div>
    </div>
    ${attemptHtml}
    ${form(rotate ? 'password' : 'login', fields, rotate ? 'Save password' : 'Sign in', '', locked)}
  </section>`;
}

async function checkAccess() {
  try {
    const state = await api('session');
    authState = {
      maxAttempts: state.maxAttempts || 3,
      attemptsRemaining: typeof state.attemptsRemaining === 'number' ? state.attemptsRemaining : 3,
      locked: Boolean(state.locked),
      retryAfter: Number(state.retryAfter || 0)
    };
    access = state.authenticated ? (state.rotate ? 'rotate' : 'ready') : 'login';
    renderAccess();
  } catch (e) {
    workspace.innerHTML = '<h1>Office unavailable</h1><p>Refresh to try again.</p>';
    message(e.message, true);
  }
}

/* SVG Chart Builders */
function buildLineAreaChart(points, seriesConfig, formatVal = v => String(v)) {
  if (!points.length) return empty('Activity data will plot here as visitors browse the storefront.');
  const W = 640, H = 220, padL = 56, padR = 16, padT = 16, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxVal = Math.max(1, ...points.flatMap(pt => seriesConfig.map(s => Number(pt[s.key] || 0))));
  const niceMax = maxVal <= 5 ? 5 : Math.ceil(maxVal / 5) * 5;
  const xAt = i => points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
  const yAt = val => padT + plotH - (val / niceMax) * plotH;

  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const val = Math.round((niceMax / 4) * g);
    const y = yAt(val);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e3e7de" stroke-width="1"/>
             <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#56635c" font-size="11" font-family="JetBrains Mono, monospace">${esc(formatVal(val))}</text>`;
  }

  let xLabels = '';
  const step = Math.max(1, Math.ceil(points.length / 6));
  points.forEach((pt, i) => {
    if (i % step === 0 || i === points.length - 1) {
      xLabels += `<text x="${xAt(i)}" y="${H - 8}" text-anchor="middle" fill="#56635c" font-size="11" font-family="JetBrains Mono, monospace">${esc(pt.day.slice(5))}</text>`;
    }
  });

  let paths = '';
  seriesConfig.forEach(s => {
    const coords = points.map((pt, i) => [xAt(i), yAt(Number(pt[s.key] || 0)), pt]);
    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c[0].toFixed(1)},${c[1].toFixed(1)}`).join(' ');
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
    paths += `<path d="${areaPath}" fill="${s.color}" fill-opacity="0.12"/>`;
    paths += `<path d="${linePath}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    coords.forEach(([cx, cy, pt]) => {
      const tip = `${pt.day} · ${s.label}: ${formatVal(pt[s.key] || 0)}`;
      paths += `<circle class="chart-point" tabindex="0" data-tip="${esc(tip)}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.2" fill="#fff" stroke="${s.color}" stroke-width="2.2"><title>${esc(tip)}</title></circle>`;
    });
  });

  const legend = `<div class="chart-legend">${seriesConfig.map(s => `<span class="legend-item"><span class="legend-swatch" style="background:${s.color}"></span>${esc(s.label)}</span>`).join('')}</div>`;
  return `${legend}<div class="chart-wrap"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Workshop analytics trend chart">${grid}${xLabels}${paths}</svg></div>`;
}

function buildRevenueBarChart(points) {
  if (!points.length) return empty('Daily order revenue will plot here as customers check out.');
  const W = 640, H = 220, padL = 62, padR = 16, padT = 16, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxVal = Math.max(1000, ...points.map(p => Number(p.revenue || 0)));
  const yAt = v => padT + plotH - (v / maxVal) * plotH;

  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const val = Math.round((maxVal / 4) * g);
    const y = yAt(val);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e3e7de" stroke-width="1"/>
             <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#56635c" font-size="10.5" font-family="JetBrains Mono, monospace">${esc(compactCurrency(val).replace('UGX ', ''))}</text>`;
  }

  const slotW = plotW / points.length;
  const barW = Math.max(8, Math.min(34, slotW * 0.58));
  const step = Math.max(1, Math.ceil(points.length / 7));
  let bars = '';
  points.forEach((pt, i) => {
    const val = Number(pt.revenue || 0);
    const h = Math.max(2, (val / maxVal) * plotH);
    const x = padL + i * slotW + (slotW - barW) / 2;
    const y = padT + plotH - h;
    const tip = `${pt.day} · ${currency(val)} (${pt.orders} order${pt.orders === 1 ? '' : 's'})`;
    bars += `<rect class="chart-bar" tabindex="0" data-tip="${esc(tip)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="#20372d"><title>${esc(tip)}</title></rect>`;
    if (i % step === 0 || i === points.length - 1) {
      bars += `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#56635c" font-size="11" font-family="JetBrains Mono, monospace">${esc(pt.day.slice(5))}</text>`;
    }
  });
  return `<div class="chart-legend"><span class="legend-item"><span class="legend-swatch" style="background:#20372d"></span>Daily order revenue (UGX)</span></div>
    <div class="chart-wrap"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily order revenue bar chart">${grid}${bars}</svg></div>`;
}

function buildGroupedBarChart(labels, seriesA, seriesB) {
  if (!labels.length) return empty('Record payments or expenses to view the cashflow trend.');
  const W = 640, H = 220, padL = 62, padR = 14, padT = 18, padB = 30;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const maxVal = Math.max(1000, ...seriesA.data, ...seriesB.data);
  const yAt = v => padT + plotH - (v / maxVal) * plotH;

  let grid = '';
  for (let g = 0; g <= 4; g++) {
    const val = Math.round((maxVal / 4) * g);
    const y = yAt(val);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e3e7de" stroke-width="1"/>
             <text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="#56635c" font-size="10" font-family="JetBrains Mono, monospace">${esc(compactCurrency(val).replace('UGX ', ''))}</text>`;
  }

  const slotW = plotW / labels.length;
  const barW = Math.max(5, Math.min(18, slotW * 0.34));
  let bars = '';
  const labelStep = Math.max(1, Math.ceil(labels.length / 7));
  labels.forEach((dayLabel, i) => {
    const cx = padL + i * slotW + slotW / 2;
    const va = seriesA.data[i] || 0;
    const vb = seriesB.data[i] || 0;
    const ha = (va / maxVal) * plotH;
    const hb = (vb / maxVal) * plotH;
    bars += `<rect x="${(cx - barW - 1).toFixed(1)}" y="${(padT + plotH - ha).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, ha).toFixed(1)}" rx="2" fill="${seriesA.color}"><title>${esc(dayLabel)} · ${esc(seriesA.label)}: ${esc(currency(va))}</title></rect>`;
    bars += `<rect x="${(cx + 1).toFixed(1)}" y="${(padT + plotH - hb).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, hb).toFixed(1)}" rx="2" fill="${seriesB.color}"><title>${esc(dayLabel)} · ${esc(seriesB.label)}: ${esc(currency(vb))}</title></rect>`;
    if (i % labelStep === 0 || i === labels.length - 1) {
      bars += `<text x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#56635c" font-size="10.5" font-family="JetBrains Mono, monospace">${esc(dayLabel.slice(5))}</text>`;
    }
  });

  const legend = `<div class="chart-legend">
    <span class="legend-item"><span class="legend-swatch" style="background:${seriesA.color}"></span>${esc(seriesA.label)}</span>
    <span class="legend-item"><span class="legend-swatch" style="background:${seriesB.color}"></span>${esc(seriesB.label)}</span>
  </div>`;
  return `${legend}<div class="chart-wrap"><svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cashflow comparison chart">${grid}${bars}</svg></div>`;
}

function renderOverviewChartBody(d) {
  if (chartMode === 'revenue') {
    return buildRevenueBarChart(d.dailyOrders || []);
  }
  if (chartMode === 'orders') {
    return buildLineAreaChart(d.dailyOrders || [], [{ key: 'orders', label: 'Orders placed', color: '#20372d' }]);
  }
  return buildLineAreaChart(d.daily || [], [
    { key: 'visits', label: 'Page visits', color: '#20372d' },
    { key: 'views', label: 'Product views', color: '#8a5e34' },
    { key: 'carts', label: 'Cart additions', color: '#3b82f6' }
  ]);
}

/* Section Renderers */
async function overview() {
  const d = await api('overview?days=' + days);
  lastOverviewData = d;
  const syncTime = d.generatedAt ? new Date(d.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
  const toolbar = `<div class="live-toolbar">
    <label>Period<select id="period">${[7, 30, 90].map(n => `<option value="${n}" ${n === days ? 'selected' : ''}>Last ${n} days</option>`).join('')}</select></label>
    <label>Auto-refresh<select id="auto-refresh">${[[0, 'Manual'], [15, 'Every 15s'], [30, 'Every 30s']].map(([sec, lbl]) => `<option value="${sec}" ${sec === autoRefreshSec ? 'selected' : ''}>${lbl}</option>`).join('')}</select></label>
    <button type="button" class="secondary" id="refresh-overview">Refresh</button>
    ${syncTime ? `<span class="sync-stamp">Synced ${esc(syncTime)}</span>` : ''}
  </div>`;

  const visitors = Number(d.activity?.visitors || 0);
  const convRate = visitors > 0 ? ((Number(d.sales?.count || 0) / visitors) * 100).toFixed(1) + '%' : '0.0%';
  const collectedShare = Number(d.sales?.value || 0) > 0 ? Math.round((Number(d.collected || 0) / d.sales.value) * 100) + '% collected in window' : 'Outstanding: ' + compactCurrency(d.outstanding);

  const funnelSteps = [
    { label: 'Unique browsers', val: d.activity.visitors || 0 },
    { label: 'Product detail views', val: d.activity.views || 0 },
    { label: 'Cart additions', val: d.activity.carts || 0 },
    { label: 'Orders placed', val: d.sales.count || 0 }
  ];
  const funnelMax = Math.max(1, ...funnelSteps.map(s => s.val));
  const funnelHtml = `<div class="funnel-list">${funnelSteps.map(s => `
    <div class="funnel-row">
      <div class="funnel-meta"><span>${esc(s.label)}</span><strong class="funnel-val">${esc(s.val)}</strong></div>
      <div class="funnel-track"><div class="funnel-fill" style="width:${Math.round((s.val / funnelMax) * 100)}%"></div></div>
    </div>`).join('')}</div>`;

  const popMax = Math.max(1, ...d.popular.map(x => Number(x.views || 0)));
  const popHtml = d.popular.length
    ? `<div class="hbar-list">${d.popular.map(x => `
        <div class="hbar-row">
          <div class="hbar-meta"><span>${esc(x.name)}</span><strong class="chart-val">${esc(x.views)} views</strong></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${Math.round((x.views / popMax) * 100)}%"></div></div>
        </div>`).join('')}</div>`
    : empty('No product views recorded in this period.');

  const payMix = d.paymentMix || [];
  const payMax = Math.max(1, ...payMix.map(m => Number(m.total || 0)));
  const payMixHtml = payMix.length
    ? `<div class="hbar-list">${payMix.map(m => `
        <div class="hbar-row">
          <div class="hbar-meta"><span>${esc(PAYMENT_LABELS[m.method] || m.method)} (${esc(m.count)})</span><strong class="chart-val">${esc(compactCurrency(m.total))}</strong></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${Math.round((Number(m.total || 0) / payMax) * 100)}%;background:#20372d"></div></div>
        </div>`).join('')}</div>`
    : empty('Payment method breakdown will appear as orders arrive.');

  const recentOrdersHtml = (d.recentOrders || []).length
    ? `<div class="feed-list">${d.recentOrders.map(o => {
        const owing = Number(o.total || 0) - Number(o.paid || 0);
        const stCls = owing === 0 ? 'good' : o.paid > 0 ? 'warn' : '';
        const stTxt = owing === 0 ? 'Paid in full' : o.paid > 0 ? 'Part paid' : 'Unpaid';
        return `<div class="feed-row">
          <div class="feed-main"><strong>${esc(o.reference)} · ${esc(o.name)}</strong><small>${esc(o.fulfilment)} · ${esc(PAYMENT_LABELS[o.payment_method] || o.payment_method || 'Cash')} · ${esc((o.created || '').slice(0, 10))}</small></div>
          <div class="feed-side"><strong>${esc(compactCurrency(o.total))}</strong><small class="${stCls}">${stTxt}</small></div>
        </div>`;
      }).join('')}</div>`
    : empty('No orders recorded yet.');

  const recentQuotesHtml = (d.recentQuotes || []).length
    ? `<div class="feed-list">${d.recentQuotes.map(q => {
        const stCls = q.status === 'accepted' ? 'good' : q.status === 'quoted' ? 'warn' : '';
        return `<div class="feed-row">
          <div class="feed-main"><strong>${esc(q.reference)} · ${esc(q.name)}</strong><small>${esc((q.created || '').slice(0, 10))}</small></div>
          <div class="feed-side"><strong>${q.price ? esc(compactCurrency(q.price)) : 'Awaiting quote'}</strong><small class="${stCls}">${esc(q.status)}</small></div>
        </div>`;
      }).join('')}</div>`
    : empty('Custom design requests will appear here.');

  return intro(sections.overview, 'Live workshop revenue, customer demand, and order fulfilment.', toolbar) +
    `<div class="stats">
      ${stat('Order revenue', compactCurrency(d.sales.value), 'finance', calcDelta(d.sales.value, d.prevSales?.value, days + 'd'))}
      ${stat('Orders placed', d.sales.count, 'orders', calcDelta(d.sales.count, d.prevSales?.count, days + 'd'))}
      ${stat('Cash collected', compactCurrency(d.collected), 'finance', { text: collectedShare, cls: 'good' })}
      ${stat('Unique browsers', d.activity.visitors, 'employees', calcDelta(d.activity.visitors, d.prevActivity?.visitors, days + 'd'))}
      ${stat('Product views', d.activity.views, 'catalogue', calcDelta(d.activity.views, d.prevActivity?.views, days + 'd'))}
      ${stat('Conversion rate', convRate, 'overview', { text: `${d.activity.carts || 0} cart additions · ${d.quotes?.count || 0} quotes`, cls: '' })}
    </div>
    <section class="panel">
      <div class="panel-head">
        <h2>Performance trend</h2>
        <div class="chart-tabs" role="tablist" aria-label="Dashboard chart metric">
          <button type="button" class="chart-tab" role="tab" data-chart-mode="revenue" aria-selected="${chartMode === 'revenue'}">Revenue (UGX)</button>
          <button type="button" class="chart-tab" role="tab" data-chart-mode="orders" aria-selected="${chartMode === 'orders'}">Orders</button>
          <button type="button" class="chart-tab" role="tab" data-chart-mode="traffic" aria-selected="${chartMode === 'traffic'}">Traffic</button>
        </div>
      </div>
      <div id="chart-readout" class="chart-readout">Hover or focus any chart bar or point for exact daily numbers.</div>
      <div id="overview-chart-body">${renderOverviewChartBody(d)}</div>
    </section>
    <div class="grid">
      <section class="panel"><h2>Payment method mix</h2>${payMixHtml}</section>
      <section class="panel"><h2>Most viewed pieces</h2>${popHtml}</section>
      <section class="panel"><h2>Conversion funnel</h2>${funnelHtml}</section>
    </div>
    <div class="grid" style="margin-top:1rem">
      <section class="panel">
        <div class="panel-head"><h2>Recent orders</h2><a class="copylink" href="#orders">Manage all orders</a></div>
        ${recentOrdersHtml}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Recent design requests</h2><a class="copylink" href="#quotes">Review all quotes</a></div>
        ${recentQuotesHtml}
      </section>
    </div>`;
}

const IMAGE_ASSETS = [
  ['/assets/dining.webp', 'Live-edge dining table'],
  ['/assets/carbins.webp', 'Fitted wardrobe / cabinetry'],
  ['/assets/int.webp', 'Carved entrance door'],
  ['/assets/built.webp', 'Hardwood media wall'],
  ['/assets/hero.webp', 'Curved display shelving'],
  ['/assets/potrait.webp', 'Workshop craft portrait']
];

async function catalogue() {
  const rows = await api('catalogue');
  lastCatalogueRows = rows;
  const customImages = [...new Set(rows.map(r => r.image).filter(img => img && !IMAGE_ASSETS.some(([src]) => src === img)))];
  const allOptions = [...IMAGE_ASSETS, ...customImages.map(src => [src, 'Uploaded: ' + src.split('/').pop()])];
  const imageOptions = allOptions.map(([src, lbl]) => `<option value="${esc(src)}">${esc(lbl)}</option>`).join('');
  const addForm = `<details id="product-editor">
    <summary>Add or update catalogue piece</summary>
    <p class="details" style="margin-bottom:0.85rem">Create a new storefront piece, upload a photo from your computer into workshop storage, or update an existing item by matching its slug ID.</p>
    ${form('product',
      input('Product ID slug', 'id', 'text', '', 'required maxlength="60" placeholder="e.g. bench-mvule"') +
      input('Piece name', 'name', 'text', '', 'required maxlength="120" placeholder="e.g. Hand-joined Mvule Bench"') +
      input('Category', 'category', 'text', '', 'required maxlength="80" placeholder="Dining tables, Cabinetry, Doors, Built-ins"') +
      `<div class="media-upload-box">
        <img id="product-image-preview" src="${esc(IMAGE_ASSETS[0][0])}" alt="Selected piece preview">
        <div class="media-upload-controls">
          <input type="hidden" name="image" id="product-image-value" value="${esc(IMAGE_ASSETS[0][0])}">
          <div class="media-upload-row">
            <label class="file-pick-btn">
              <span>Upload photo from drive</span>
              <input type="file" id="product-image-file" accept="image/jpeg,image/png,image/webp" hidden>
            </label>
            <select id="product-image-preset" aria-label="Choose preset workshop photo" style="flex:1;min-width:170px">${imageOptions}</select>
          </div>
          <span id="product-upload-status" class="media-upload-status">JPG, PNG, or WebP up to 4 MiB · Saved in workshop uploads folder</span>
        </div>
      </div>` +
      bounded('Selling price (UGX, optional)', 'price', '', true) +
      area('Description', 'description', '', 'required maxlength="600" placeholder="Timber species, joinery details, and standard finish…"'),
      'Save catalogue piece', 'class="wide"'
    )}
  </details>`;

  return intro(sections.catalogue, 'Set each selling price in Uganda shillings or add new hardwood pieces with photos from your device.') +
    addForm +
    `<div class="grid">${rows.map(x => `<article class="card">
      <div class="product"><img src="${esc(x.image)}" alt=""><div><p class="kicker">${esc(x.category)}</p><h3>${esc(x.name)}</h3></div></div>
      <p class="details">${esc(x.description)}</p>
      ${form('catalogue', bounded('Price (UGX)', 'price', x.price ?? '', true), 'Save price', `class="inline" data-id="${esc(x.id)}"`)}
      <div class="actions" style="margin-bottom:0"><button type="button" class="secondary" data-edit-product="${esc(x.id)}">Edit details</button></div>
    </article>`).join('')}</div>`;
}

async function settings() {
  const s = await api('settings');
  return intro(sections.settings, 'These delivery and pickup details appear during customer checkout.') +
    `<section class="panel wide">${form('settings', input('Delivery fee (UGX, leave blank for pickup only)', 'delivery', 'number', s.delivery ?? '', 'min="0" max="100000000000" step="1"') + area('Pickup address and hours', 'pickup', s.pickup, 'maxlength="500"') + area('Payment and checkout instructions', 'checkout', s.checkout, 'maxlength="1000"'), 'Save checkout settings')}</section>`;
}

async function quotes() {
  const data = await getPage('quotes');
  const q = quoteSearch.toLowerCase();
  const filtered = data.rows.filter(item => {
    const matchStatus = quoteFilter === 'all' || item.status === quoteFilter;
    const matchText = !q || item.name.toLowerCase().includes(q) || item.reference.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
    return matchStatus && matchText;
  });

  const toolbar = `<div class="filter-bar">
    <input type="search" id="quote-search" value="${esc(quoteSearch)}" placeholder="Search quotes by client or reference…">
    <div class="filter-pills">
      ${['all', 'pending', 'quoted', 'accepted', 'declined'].map(st => `<button type="button" class="filter-pill" data-qfilter="${st}" aria-pressed="${quoteFilter === st}">${esc(st[0].toUpperCase() + st.slice(1))}</button>`).join('')}
    </div>
  </div>`;

  return intro(sections.quotes, 'Review client designs, set pricing with an expiry date, and share their private quote link.') +
    toolbar +
    filtered.map(qRow => {
      const accepted = qRow.status === 'accepted';
      const isDeclined = qRow.status === 'declined';
      const url = '/#quote=' + encodeURIComponent(qRow.token);
      const tagClass = qRow.status === 'accepted' ? 'good' : qRow.status === 'quoted' ? 'warn' : isDeclined ? 'bad' : '';
      const tagIcon = qRow.status === 'accepted' ? ICONS.check : isDeclined ? ICONS.warn : ICONS.clock;
      const orderMeta = qRow.order_ref ? ` · Order ${qRow.order_id ? `#ORD-${qRow.order_id} ` : ''}(${esc(qRow.order_ref)})` : '';
      return `<article class="panel">
        <div class="line">
          <div><h2>${esc(qRow.name)}</h2><p class="details">${esc(qRow.reference)}${orderMeta} · ${esc(qRow.phone)} · ${esc(qRow.created?.slice(0, 10))}</p></div>
          <span class="tag ${tagClass}">${tagIcon}<span>${esc(qRow.status)}</span></span>
        </div>
        <p class="bodycopy">${esc(qRow.description)}</p>
        <div class="actions">
          ${qRow.has_file ? `<a class="button secondary" href="/api/admin/file?reference=${encodeURIComponent(qRow.reference)}" download>${ICONS.download}<span>Download design</span></a>` : ''}
          ${qRow.token ? `<a class="copylink" href="${esc(url)}" target="_blank" rel="noopener">Open client quote</a><button type="button" class="secondary" data-copy="${esc(url)}">${ICONS.copy}<span>Copy link</span></button>` : ''}
          <button type="button" class="secondary" data-draft-email data-subject="${esc(`Quote ${qRow.reference} · DVD Furniture Workshop`)}" data-body="${esc(`Hello ${qRow.name},\n\nThank you for your custom carpentry request (${qRow.reference}${qRow.order_ref ? ' / Order ' + qRow.order_ref : ''}).\n${qRow.price ? `Quoted price: ${currency(qRow.price)} (valid through ${qRow.expires || 'TBD'}).` : isDeclined ? 'We are unable to undertake this custom design specification at this time.' : 'Our master carpenter is reviewing your dimensions.'}\n${qRow.token ? `View your private quote here: ${location.origin}${url}` : ''}\n\nWarm regards,\nDVD Furniture Workshop`)}">${ICONS.gmail}<span>Email via Gmail</span></button>
        </div>
        ${qRow.admin_reply ? `<div class="reply-preview-box"><strong>Latest reply sent to client (${esc((qRow.admin_reply_at || '').slice(0, 16).replace('T', ' '))})</strong>${esc(qRow.admin_reply)}</div>` : ''}
        ${accepted ? `<p class="num">Order ${qRow.order_id ? `#ORD-${esc(qRow.order_id)} ` : ''}<strong>${esc(qRow.order_ref)}</strong> · ${currency(qRow.price)}</p>` : isDeclined ? `<div class="line"><p class="num" style="color:var(--c-bad,#b3261e)">Quote Declined</p><button type="button" class="secondary" data-reopen-quote="${esc(qRow.reference)}">Re-price &amp; Quote</button></div>` : `<div class="line" style="align-items:flex-end;gap:0.75rem;">${form('quotes', bounded('Quoted price (UGX)', 'price', qRow.price ?? '') + input('Valid through', 'expires', 'date', qRow.expires ?? '', `required min="${today()}"`), 'Save quote', `class="inline" data-ref="${esc(qRow.reference)}" data-inline`)}<button type="button" class="secondary" style="color:var(--c-bad,#b3261e);border-color:#e8b4b0;min-height:42px;" data-decline-quote="${esc(qRow.reference)}">${ICONS.warn}<span>Decline quote</span></button></div>`}
        <form class="reply-form" data-action="reply" data-ref="${esc(qRow.reference)}">
          <label>Message / reply to client dashboard<input type="text" name="message" required maxlength="800" placeholder="e.g. Timber slab selected; please confirm delivery district…"></label>
          <button type="submit" class="secondary">Send reply</button>
          <span class="errors" role="alert"></span>
        </form>
      </article>`;
    }).join('') +
    (filtered.length ? '' : empty('No matching design requests found.')) +
    pageList(data, 'quotes');
}

function orderLines(raw) {
  try {
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows)) return '';
    return rows.map(x => {
      const base = `${esc(x.name || x.id || 'Custom piece')} × ${esc(x.quantity || x.qty || 1)}`;
      return x.notes ? `${base} (${esc(x.notes)})` : base;
    }).join(' · ');
  } catch { return ''; }
}

const PAYMENT_LABELS = {
  mtn_momo: 'MTN MoMo',
  airtel_money: 'Airtel Money',
  visa_card: 'Visa / Mastercard',
  bank_transfer: 'Bank Transfer',
  flexipay_pesapal: 'FlexiPay / Pesapal',
  cash: 'Cash',
  pending: 'Pending selection'
};

async function orders() {
  const data = await getPage('orders');
  const q = orderSearch.toLowerCase();
  const filtered = data.rows.filter(o => {
    const orderStatus = o.status || 'confirmed';
    const owing = o.total - o.paid;
    const state = orderStatus !== 'confirmed' ? orderStatus : (owing === 0 ? 'paid' : o.paid ? 'part' : 'unpaid');
    const matchState = orderFilter === 'all' || state === orderFilter || (orderFilter === 'unpaid' && (orderStatus === 'pending' || orderStatus === 'quoted'));
    const matchText = !q || o.reference.toLowerCase().includes(q) || (o.quote_ref || '').toLowerCase().includes(q) || String(o.order_id || '').includes(q) || o.name.toLowerCase().includes(q) || o.phone.toLowerCase().includes(q);
    return matchState && matchText;
  });
  lastOrdersRows = filtered;

  const toolbar = `<div class="filter-bar">
    <input type="search" id="order-search" value="${esc(orderSearch)}" placeholder="Search orders by reference, ID, or client…">
    <div class="filter-pills">
      ${[['all', 'All'], ['paid', 'Paid'], ['part', 'Part paid'], ['unpaid', 'Unpaid'], ['pending', 'Pending'], ['quoted', 'Quoted'], ['declined', 'Declined']].map(([k, lbl]) => `<button type="button" class="filter-pill" data-ofilter="${k}" aria-pressed="${orderFilter === k}">${esc(lbl)}</button>`).join('')}
    </div>
    <button type="button" class="secondary" id="export-orders-csv">${ICONS.download}<span>Export CSV</span></button>
  </div>`;

  return intro(sections.orders, 'Review fulfilment details, linked custom quotes, and record customer deposits or final payments.') +
    toolbar +
    filtered.map(o => {
      const orderStatus = o.status || 'confirmed';
      const owing = o.total - o.paid;
      const isConfirmed = orderStatus === 'confirmed';
      const statusCls = orderStatus === 'declined' ? 'bad' : orderStatus === 'pending' || orderStatus === 'quoted' ? 'warn' : owing === 0 ? 'good' : o.paid ? 'warn' : 'bad';
      const statusLabel = orderStatus === 'declined' ? 'Declined' : orderStatus === 'pending' ? 'Pending Quote' : orderStatus === 'quoted' ? 'Quoted · Awaiting Client' : (owing === 0 ? 'Paid' : o.paid ? 'Part paid' : 'Unpaid');
      const statusIcon = (isConfirmed && owing === 0) ? ICONS.check : orderStatus === 'declined' ? ICONS.warn : ICONS.clock;
      const payLabel = PAYMENT_LABELS[o.payment_method] || o.payment_method || 'Cash';
      const idBadge = o.order_id ? `#ORD-${o.order_id} · ` : '';
      const quoteMeta = o.quote_ref ? ` · Quote ${esc(o.quote_ref)}` : '';
      return `<article class="panel">
        <div class="line">
          <div><h2>${esc(idBadge)}${esc(o.reference)}</h2><p class="details">${esc(o.name)} · ${esc(o.phone)}${quoteMeta} · ${esc(o.created?.slice(0, 10))}</p></div>
          <span class="tag ${statusCls}">${statusIcon}<span>${esc(statusLabel)}</span></span>
        </div>
        <p class="bodycopy"><strong>Fulfilment:</strong> ${esc(o.fulfilment)} ${o.address ? '· ' + esc(o.address) : ''} · <strong>Payment:</strong> ${esc(payLabel)}${o.payment_account ? ' (' + esc(o.payment_account) + ')' : ''}</p>
        <p class="bodycopy">${orderLines(o.items)}</p>
        <p class="num"><strong>${currency(o.total)}</strong> total · ${currency(o.paid)} received · ${currency(owing)} outstanding</p>
        ${o.admin_reply ? `<div class="reply-preview-box"><strong>Latest reply sent to client (${esc((o.admin_reply_at || '').slice(0, 16).replace('T', ' '))})</strong>${esc(o.admin_reply)}</div>` : ''}
        <div class="actions">
          <button type="button" class="secondary" data-draft-email data-to="${esc(o.payment_account && o.payment_account.includes('@') ? o.payment_account : '')}" data-subject="${esc(`Order ${o.reference} update · DVD Furniture Workshop`)}" data-body="${esc(`Hello ${o.name},\n\nHere is an update on your DVD Furniture Workshop order (${o.reference}${o.order_id ? ' / #ORD-' + o.order_id : ''}).\nStatus: ${statusLabel}\nTotal: ${currency(o.total)} | Received: ${currency(o.paid)} | Balance: ${currency(owing)}\nFulfilment: ${o.fulfilment}${o.address ? ' (' + o.address + ')' : ''}\n\nWarm regards,\nDVD Furniture Workshop`)}">${ICONS.gmail}<span>Email client via Gmail</span></button>
        </div>
        ${isConfirmed && owing > 0 ? form('payments', input('Payment received (UGX)', 'amount', 'number', '', `required min="1" max="${Number(owing)}" step="1"`) + input('Payment note or receipt', 'note', 'text', '', 'maxlength="250"'), 'Record payment', `class="inline" data-ref="${esc(o.reference)}"`) : ''}
        <form class="reply-form" data-action="reply" data-ref="${esc(o.reference)}">
          <label>Send workshop update / reply to customer dashboard<input type="text" name="message" required maxlength="800" placeholder="e.g. Joinery complete, polishing begins tomorrow…"></label>
          <button type="submit" class="secondary">Send update</button>
          <span class="errors" role="alert"></span>
        </form>
      </article>`;
    }).join('') +
    (filtered.length ? '' : empty('No matching orders found.')) +
    pageList(data, 'orders');
}

async function finance() {
  const [f, p, e] = await Promise.all([api('finance'), getPage('payments'), getPage('expenses')]);
  lastFinanceExport = { payments: p.rows, expenses: e.rows };

  const allDays = [...new Set([...(f.paymentsSeries || []).map(x => x.day), ...(f.expensesSeries || []).map(x => x.day)])].sort();
  const payMap = Object.fromEntries((f.paymentsSeries || []).map(x => [x.day, x.total]));
  const expMap = Object.fromEntries((f.expensesSeries || []).map(x => [x.day, x.total]));

  const summaryMax = Math.max(1, f.ordered, f.received, f.expenses);
  const breakdownBars = [
    ['Total ordered value', f.ordered, '#20372d'],
    ['Payments received', f.received, '#15803d'],
    ['Outstanding receivable', Math.max(0, f.ordered - f.received), '#b45309'],
    ['Workshop expenses', f.expenses, '#8a5e34']
  ];

  const catMax = Math.max(1, ...(f.expenseCategories || []).map(c => c.total));
  const catHtml = (f.expenseCategories || []).length
    ? `<div class="hbar-list">${f.expenseCategories.map(c => `
        <div class="hbar-row">
          <div class="hbar-meta"><span>${esc(c.category)}</span><strong class="chart-val">${esc(currency(c.total))}</strong></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${Math.round((c.total / catMax) * 100)}%"></div></div>
        </div>`).join('')}</div>`
    : empty('Log expenses below to see category totals.');

  return intro(sections.finance, 'Cashflow overview, recorded payments, and workshop operating expenses.', `<button type="button" class="secondary" id="export-finance-csv">${ICONS.download}<span>Export ledger CSV</span></button>`) +
    `<div class="stats">
      ${stat('Order value', currency(f.ordered), 'orders')}
      ${stat('Received', currency(f.received), 'finance')}
      ${stat('Outstanding', currency(f.ordered - f.received), 'quotes')}
      ${stat('Expenses', currency(f.expenses), 'catalogue')}
      ${stat('Net cash', currency(f.received - f.expenses), 'overview')}
    </div>
    <div class="grid">
      <section class="panel">
        <h2>Daily payments vs. expenses</h2>
        ${buildGroupedBarChart(allDays, { label: 'Payments received', color: '#15803d', data: allDays.map(d => payMap[d] || 0) }, { label: 'Expenses', color: '#b45309', data: allDays.map(d => expMap[d] || 0) })}
      </section>
      <section class="panel">
        <h2>Financial position &amp; expense mix</h2>
        <div class="funnel-list" style="margin-bottom:1.25rem">${breakdownBars.map(([lbl, val, color]) => `
          <div class="funnel-row">
            <div class="funnel-meta"><span>${esc(lbl)}</span><strong class="funnel-val">${esc(currency(val))}</strong></div>
            <div class="funnel-track"><div class="funnel-fill" style="width:${Math.round((val / summaryMax) * 100)}%;background:${color}"></div></div>
          </div>`).join('')}</div>
        <h3 style="margin-bottom:0.65rem">Expenses by category</h3>
        ${catHtml}
      </section>
    </div>
    <details><summary>Record an expense</summary>${form('expenses', input('Category', 'category', 'text', '', 'required maxlength="80" placeholder="Timber, Hardware, Transport…"') + input('Expense description', 'note', 'text', '', 'required maxlength="250"') + bounded('Amount (UGX)', 'amount') + input('Date', 'day', 'date', today(), 'required'), 'Save expense', 'class="wide"')}</details>
    <section class="panel"><h2>Payments received</h2>${showTable(['Date', 'Order', 'Amount', 'Note'], p.rows.map(x => [x.created?.slice(0, 10), x.reference, currency(x.amount), x.note]), 'No payments recorded. Record a deposit or final payment in Orders.')}${pageList(p, 'payments')}</section>
    <section class="panel"><h2>Expenses</h2>${showTable(['Date', 'Category', 'Description', 'Amount'], e.rows.map(x => [x.day, x.category, x.note, currency(x.amount)]), 'No expenses recorded.')}${pageList(e, 'expenses')}</section>`;
}

async function employees() {
  const [people, leave] = await Promise.all([getPage('employees'), getPage('leave')]);
  return intro(sections.employees, 'Manage workshop staff records, leave requests, and approvals.') +
    `<details><summary>Add an employee</summary>${form('employees', input('Full name', 'name', 'text', '', 'required maxlength="120"') + input('Role', 'role', 'text', '', 'required maxlength="100"') + input('Contact details', 'contact', 'text', '', 'maxlength="160"'), 'Save employee', 'class="wide"')}</details>
    <section class="panel"><h2>Employees</h2>${people.rows.map(x => `<details><summary>${esc(x.name)} · ${esc(x.role)}</summary><p class="bodycopy">${esc(x.contact || 'No contact listed')}</p>${form('leave', input('First day', 'start', 'date', '', 'required') + input('Last day', 'end', 'date', '', 'required') + input('Leave reason', 'reason', 'text', '', 'required maxlength="500"'), 'Request leave', `class="inline" data-id="${esc(x.id)}"`)}</details>`).join('') || empty('Add your first employee to record leave requests.')}${pageList(people, 'employees')}</section>
    <section class="panel"><h2>Leave requests</h2>${leave.rows.map(x => {
      const cls = x.status === 'approved' ? 'good' : x.status === 'declined' ? 'bad' : 'warn';
      return `<article class="card"><div class="line"><h3>${esc(x.name)}</h3><span class="tag ${cls}">${esc(x.status)}</span></div><p class="num">${esc(x.start)} – ${esc(x.end)}</p><p class="bodycopy">${esc(x.reason)}</p>${x.status === 'pending' ? `<form data-action="leave-decision" data-id="${esc(x.id)}"><div class="actions"><button name="decision" value="approved">Approve</button><button class="secondary" name="decision" value="declined">Decline</button></div><span class="errors" role="alert"></span></form>` : ''}</article>`;
    }).join('') || empty('Leave requests will appear here.')}${pageList(leave, 'leave')}</section>`;
}

async function security() {
  return intro(sections.security, 'Update your Workshop Office password or review login protection settings.') +
    `<section class="panel wide">
      <div class="attempt-banner" style="margin-top:0;margin-bottom:1.25rem">${ICONS.security}<span>Admin account <strong>seiko</strong> is protected with a 3-attempt lockout and parameterized SQL queries.</span></div>
      <h2>Change admin password</h2>
      ${form('password', input('Current password', 'current', 'password', '', 'required autocomplete="current-password"') + input('New password (12–256 characters)', 'password', 'password', '', 'required minlength="12" maxlength="256" autocomplete="new-password"'), 'Update password')}
    </section>`;
}

function gsiButtonHtml(disabled = false, label = 'Sign in with Google') {
  return `<button type="button" class="gsi-material-button" id="gmail-signin-btn" ${disabled ? 'disabled' : ''}>
    <div class="gsi-material-button-state"></div>
    <div class="gsi-material-button-content-wrapper">
      <div class="gsi-material-button-icon">
        <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style="display: block;">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
          <path fill="none" d="M0 0h48v48H0z"></path>
        </svg>
      </div>
      <span class="gsi-material-button-contents">${esc(label)}</span>
    </div>
  </button>`;
}

function extractEmailAddress(raw) {
  const m = String(raw || '').match(/<([^>\s]+@[^>\s]+)>/);
  if (m) return m[1];
  const plain = String(raw || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(plain) ? plain : '';
}

async function loadGmailMessages(append = false, pageToken = '') {
  gmailState.loading = true;
  gmailState.error = '';
  if ((location.hash.slice(1) || 'overview') === 'gmail' && access === 'ready') {
    workspace.innerHTML = await gmailSection();
  }
  try {
    const res = await listGmailMessages(gmailState.search, pageToken);
    gmailState.messages = append ? [...gmailState.messages, ...res.messages] : res.messages;
    gmailState.nextPageToken = res.nextPageToken;
    gmailState.loadedOnce = true;
  } catch (err) {
    gmailState.error = err instanceof Error ? err.message : 'Could not load Gmail messages.';
  } finally {
    gmailState.loading = false;
    if ((location.hash.slice(1) || 'overview') === 'gmail' && access === 'ready') {
      workspace.innerHTML = await gmailSection();
    }
  }
}

async function gmailSection() {
  try {
    await initGmailAuth();
  } catch (err) {
    return intro(sections.gmail, 'Read workshop inquiries and send client quote or order updates via Gmail.') +
      `<section class="panel wide"><div class="attempt-banner warn">${ICONS.alert}<span>${esc(err instanceof Error ? err.message : 'Could not initialize Gmail.')}</span></div></section>`;
  }

  const snap = getAuthSnapshot();

  if (snap.isCheckingAuth) {
    return intro(sections.gmail, 'Checking your Gmail connection…') +
      `<section class="panel"><div class="skeleton-list"><div class="skeleton-row"></div><div class="skeleton-row"></div><div class="skeleton-row"></div></div></section>`;
  }

  if (snap.needsAuth) {
    return intro(sections.gmail, 'Connect your Google account to read customer inquiries and send workshop updates.') +
      `<section class="panel gmail-connect-card">
        <div class="auth-head">
          <div class="auth-badge">${ICONS.gmail}</div>
          <div>
            <h2>Connect Gmail to Workshop Office</h2>
            <p class="muted">View live inbox emails, reply to clients, and send quote or order confirmations with explicit approval before every send.</p>
          </div>
        </div>
        ${gmailState.authNotice ? `<div class="attempt-banner warn">${ICONS.alert}<span>${esc(gmailState.authNotice)}</span></div>` : ''}
        <div class="actions" style="margin-top:1.25rem">
          ${gsiButtonHtml(gmailState.signingIn, gmailState.signingIn ? 'Connecting…' : 'Sign in with Google')}
        </div>
      </section>`;
  }

  if (!gmailState.loadedOnce && !gmailState.loading && !gmailState.error) {
    queueMicrotask(() => loadGmailMessages(false, ''));
  }

  const headerActions = `<div class="actions" style="margin:0">
    <span class="tag good">${ICONS.check}<span>${esc(snap.user?.email || 'Gmail connected')}</span></span>
    <button type="button" class="secondary" id="gmail-refresh">${gmailState.loading ? 'Refreshing…' : 'Refresh'}</button>
    <button type="button" id="gmail-compose-toggle">${gmailState.composeOpen ? 'Hide composer' : 'Compose email'}</button>
    <button type="button" class="secondary" id="gmail-signout">Disconnect Gmail</button>
  </div>`;

  const searchBar = `<form data-action="gmail-search" class="filter-bar">
    <input type="search" id="gmail-search-input" value="${esc(gmailState.search)}" placeholder="Search Gmail messages (sender, subject, quote ref)…">
    <button type="submit" class="secondary">Search</button>
    ${gmailState.search ? `<button type="button" class="secondary" id="gmail-clear-search">Clear</button>` : ''}
  </form>`;

  const composeHtml = gmailState.composeOpen ? `<section class="panel gmail-compose">
    <div class="panel-head"><h2>${gmailState.draft.threadId ? 'Reply via Gmail' : 'New Gmail message'}</h2><button type="button" class="secondary" id="gmail-compose-close">Cancel</button></div>
    <form data-action="gmail-prepare-send">
      ${input('To (recipient email)', 'to', 'email', gmailState.draft.to, 'required maxlength="254" placeholder="customer@example.com"')}
      ${input('Subject', 'subject', 'text', gmailState.draft.subject, 'required maxlength="200" placeholder="Workshop quote or order update"')}
      ${area('Message', 'body', gmailState.draft.body, 'required maxlength="10000" placeholder="Write your message to the client…"')}
      <button type="submit">Review &amp; send email</button>
    </form>
  </section>` : '';

  const errorHtml = gmailState.error
    ? `<div class="attempt-banner warn" style="margin-bottom:1rem">${ICONS.alert}<span>${esc(gmailState.error)}</span><button type="button" class="secondary" id="gmail-retry" style="margin-left:auto">Retry</button></div>`
    : '';

  let listHtml = '';
  if (gmailState.loading && !gmailState.messages.length) {
    listHtml = `<div class="skeleton-list"><div class="skeleton-row"></div><div class="skeleton-row"></div><div class="skeleton-row"></div><div class="skeleton-row"></div></div>`;
  } else if (!gmailState.messages.length && !gmailState.error) {
    listHtml = empty(gmailState.search ? `No Gmail messages matched "${gmailState.search}".` : 'Your Gmail inbox has no messages.');
  } else {
    listHtml = `<div class="gmail-list">${gmailState.messages.map(m => {
      const active = gmailState.selected?.id === m.id;
      return `<button type="button" class="gmail-row ${active ? 'is-active' : ''} ${m.unread ? 'is-unread' : ''}" data-gmail-open="${esc(m.id)}">
        <div class="gmail-row-top">
          <strong>${esc(m.from || 'Unknown sender')}</strong>
          <span class="details">${esc((m.date || '').slice(0, 22))}</span>
        </div>
        <div class="gmail-row-subject">${m.unread ? '<span class="unread-dot" aria-label="Unread"></span>' : ''}${esc(m.subject)}</div>
        <div class="gmail-row-snippet">${esc(m.snippet)}</div>
      </button>`;
    }).join('')}</div>` +
    (gmailState.nextPageToken ? `<div class="actions"><button type="button" class="secondary" id="gmail-load-more" ${gmailState.loading ? 'disabled' : ''}>${gmailState.loading ? 'Loading…' : 'Load more messages'}</button></div>` : '');
  }

  let readerHtml = '';
  if (gmailState.loadingMessage) {
    readerHtml = `<div class="skeleton-list"><div class="skeleton-row"></div><div class="skeleton-row"></div></div>`;
  } else if (gmailState.selected) {
    const sel = gmailState.selected;
    readerHtml = `<div class="gmail-reader">
      <div class="panel-head">
        <div>
          <h2>${esc(sel.subject)}</h2>
          <p class="details">From: ${esc(sel.from)} ${sel.to ? '· To: ' + esc(sel.to) : ''} ${sel.date ? '· ' + esc(sel.date) : ''}</p>
        </div>
        <button type="button" id="gmail-reply">Reply</button>
      </div>
      <pre class="gmail-body">${esc(sel.body || sel.snippet)}</pre>
    </div>`;
  } else {
    readerHtml = empty('Select a message to read its full contents or reply.');
  }

  const confirmModalHtml = gmailState.pendingConfirm ? `<div class="gmail-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gmail-confirm-title">
    <div class="gmail-modal">
      <h2 id="gmail-confirm-title">Confirm sending email via Gmail</h2>
      <p class="details">Please verify the recipient and message details before sending from <strong>${esc(snap.user?.email || 'your Gmail account')}</strong>.</p>
      <dl class="gmail-confirm-meta">
        <dt>To</dt><dd>${esc(gmailState.pendingConfirm.to)}</dd>
        <dt>Subject</dt><dd>${esc(gmailState.pendingConfirm.subject)}</dd>
        <dt>Message</dt><dd><pre class="gmail-confirm-preview">${esc(gmailState.pendingConfirm.body)}</pre></dd>
      </dl>
      <div class="actions">
        <button type="button" id="gmail-confirm-send" ${gmailState.sending ? 'disabled' : ''}>${gmailState.sending ? 'Sending…' : 'Confirm & send email'}</button>
        <button type="button" class="secondary" id="gmail-confirm-cancel" ${gmailState.sending ? 'disabled' : ''}>Cancel</button>
      </div>
    </div>
  </div>` : '';

  return intro(sections.gmail, 'Live workshop Gmail inbox and client email composer.', headerActions) +
    composeHtml +
    searchBar +
    errorHtml +
    `<div class="gmail-split">
      <section class="panel gmail-pane-list">${listHtml}</section>
      <section class="panel gmail-pane-read">${readerHtml}</section>
    </div>` +
    confirmModalHtml;
}

const views = { overview, catalogue, settings, quotes, orders, gmail: gmailSection, finance, employees, security };

async function render() {
  if (access !== 'ready') return;
  const name = location.hash.slice(1) || 'overview';
  const selected = Object.hasOwn(views, name) ? name : 'overview';
  const current = ++serial;
  side.querySelector('nav').innerHTML = Object.entries(sections)
    .map(([id, title]) => `<a href="#${id}" ${selected === id ? 'aria-current="page"' : ''}>${ICONS[id] || ''}<span>${esc(title)}</span></a>`)
    .join('');
  workspace.setAttribute('aria-busy', 'true');
  try {
    const html = await views[selected]();
    if (current === serial && access === 'ready') workspace.innerHTML = html;
  } catch (e) {
    if (current === serial && access === 'ready') {
      workspace.innerHTML = empty('This section could not load.') + '<button type="button" data-retry>Try again</button>';
      message(e.message, true);
    }
  } finally {
    if (current === serial) workspace.removeAttribute('aria-busy');
  }
}

workspace.addEventListener('submit', async event => {
  event.preventDefault();
  const f = event.target, action = f.dataset.action, b = Object.fromEntries(new FormData(f)), btn = event.submitter;
  if (!action || f.dataset.busy) return;

  if (action === 'gmail-search') {
    gmailState.search = String(b.q ?? workspace.querySelector('#gmail-search-input')?.value ?? '').trim();
    await loadGmailMessages(false, '');
    return;
  }

  if (action === 'gmail-prepare-send') {
    gmailState.draft = {
      to: String(b.to || '').trim(),
      subject: String(b.subject || '').trim(),
      body: String(b.body || '').trim(),
      threadId: gmailState.draft.threadId || ''
    };
    gmailState.pendingConfirm = { ...gmailState.draft };
    await render();
    return;
  }

  f.dataset.busy = '1';
  if (btn) btn.disabled = true;
  const errBox = f.querySelector('.errors');
  if (errBox) errBox.textContent = '';

  try {
    if (action === 'catalogue') { b.id = f.dataset.id; b.price = b.price === '' ? null : Number(b.price); }
    if (action === 'product') {
      if (pendingProductUpload) await pendingProductUpload;
      b.image = f.querySelector('#product-image-value')?.value || b.image || '/assets/dining.webp';
      b.price = b.price === '' ? null : Number(b.price);
    }
    if (action === 'settings') b.delivery = b.delivery === '' ? null : Number(b.delivery);
    if (action === 'quotes') { b.reference = f.dataset.ref; b.price = Number(b.price); }
    if (action === 'reply') { b.reference = f.dataset.ref; }
    if (['payments', 'expenses', 'employees', 'leave'].includes(action)) { f.dataset.key ||= crypto.randomUUID(); b.key = f.dataset.key; }
    if (action === 'payments') b.reference = f.dataset.ref;
    if (action === 'payments' || action === 'expenses') b.amount = Number(b.amount);
    if (action === 'leave') b.employee_id = f.dataset.id;
    if (action === 'leave-decision') { b.id = f.dataset.id; b.status = btn.value; }
    const res = await api(action, b);
    if (['quotes', 'payments', 'reply'].includes(action)) {
      broadcastWorkshopUpdate({ action, reference: b.reference || '' });
    }
    if (action === 'login') {
      if (res && typeof res.token === 'string') sessionToken = res.token;
      await checkAccess();
      return;
    }
    if (action === 'password') {
      message('Password updated.');
      f.reset();
      if (access === 'rotate') { await checkAccess(); return; }
      return;
    }
    message(action === 'reply' ? 'Reply sent to customer dashboard.' : 'Changes saved.');
    await render();
  } catch (e) {
    if (action === 'login') {
      renderAccess();
      const refreshedErr = workspace.querySelector('.errors');
      if (refreshedErr) refreshedErr.textContent = e.message;
      message(e.message, true);
      return;
    }
    if (errBox) errBox.textContent = e.message;
    message(e.message, true);
  } finally {
    delete f.dataset.busy;
    if (btn && !authState.locked) btn.disabled = false;
  }
});

workspace.addEventListener('click', async e => {
  const pwBtn = e.target.closest('[data-toggle-pw]');
  if (pwBtn) {
    const inp = pwBtn.parentElement.querySelector('input');
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    pwBtn.innerHTML = show ? ICONS.eyeOff : ICONS.eye;
    pwBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    return;
  }
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.id === 'gmail-signin-btn') {
    gmailState.signingIn = true;
    gmailState.authNotice = '';
    await render();
    try {
      await gmailSignIn();
      gmailState.loadedOnce = false;
      gmailState.error = '';
      await render();
    } catch (err) {
      gmailState.authNotice = 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.';
      message(err instanceof Error ? err.message : gmailState.authNotice, true);
    } finally {
      gmailState.signingIn = false;
      await render();
    }
    return;
  }
  if (btn.id === 'gmail-signout') {
    await gmailSignOut();
    gmailState.messages = [];
    gmailState.selected = null;
    gmailState.loadedOnce = false;
    gmailState.nextPageToken = null;
    await render();
    return;
  }
  if (btn.id === 'gmail-refresh' || btn.id === 'gmail-retry') {
    await loadGmailMessages(false, '');
    return;
  }
  if (btn.id === 'gmail-clear-search') {
    gmailState.search = '';
    await loadGmailMessages(false, '');
    return;
  }
  if (btn.id === 'gmail-load-more' && gmailState.nextPageToken) {
    await loadGmailMessages(true, gmailState.nextPageToken);
    return;
  }
  if (btn.id === 'gmail-compose-toggle') {
    gmailState.composeOpen = !gmailState.composeOpen;
    if (gmailState.composeOpen && !gmailState.draft.subject) {
      gmailState.draft = { to: '', subject: '', body: '', threadId: '' };
    }
    await render();
    return;
  }
  if (btn.id === 'gmail-compose-close') {
    gmailState.composeOpen = false;
    gmailState.draft = { to: '', subject: '', body: '', threadId: '' };
    await render();
    return;
  }
  if (btn.dataset.gmailOpen) {
    gmailState.loadingMessage = true;
    gmailState.error = '';
    await render();
    try {
      gmailState.selected = await readGmailMessage(btn.dataset.gmailOpen);
    } catch (err) {
      gmailState.error = err instanceof Error ? err.message : 'Could not open message.';
    } finally {
      gmailState.loadingMessage = false;
      await render();
    }
    return;
  }
  if (btn.id === 'gmail-reply' && gmailState.selected) {
    const sel = gmailState.selected;
    const replyTo = extractEmailAddress(sel.from);
    const subj = /^re:/i.test(sel.subject) ? sel.subject : 'Re: ' + sel.subject;
    gmailState.composeOpen = true;
    gmailState.draft = { to: replyTo, subject: subj, body: '', threadId: sel.threadId || '' };
    await render();
    return;
  }
  if (btn.id === 'gmail-confirm-cancel') {
    gmailState.pendingConfirm = null;
    await render();
    return;
  }
  if (btn.id === 'gmail-confirm-send' && gmailState.pendingConfirm) {
    gmailState.sending = true;
    await render();
    try {
      await sendGmailMessage({ ...gmailState.pendingConfirm, confirmed: true });
      gmailState.pendingConfirm = null;
      gmailState.composeOpen = false;
      gmailState.draft = { to: '', subject: '', body: '', threadId: '' };
      message('Email sent via Gmail.');
      await loadGmailMessages(false, '');
    } catch (err) {
      gmailState.pendingConfirm = null;
      message(err instanceof Error ? err.message : 'Could not send email.', true);
    } finally {
      gmailState.sending = false;
      await render();
    }
    return;
  }
  if (btn.hasAttribute('data-draft-email')) {
    gmailState.composeOpen = true;
    gmailState.draft = {
      to: btn.dataset.to || '',
      subject: btn.dataset.subject || '',
      body: btn.dataset.body || '',
      threadId: ''
    };
    location.hash = '#gmail';
    return;
  }
  if (btn.dataset.declineQuote) {
    const qRef = btn.dataset.declineQuote;
    if (!confirm('Mark quote ' + qRef + ' as declined/unavailable?')) return;
    try {
      await api('quotes', { reference: qRef, status: 'declined' });
      broadcastWorkshopUpdate({ action: 'quotes', reference: qRef });
      message('Quote ' + qRef + ' marked as declined.');
      await render();
    } catch (err) {
      message(err.message, true);
    }
    return;
  }
  if (btn.dataset.reopenQuote) {
    const qRef = btn.dataset.reopenQuote;
    try {
      await api('quotes', { reference: qRef, status: 'pending' });
      broadcastWorkshopUpdate({ action: 'quotes', reference: qRef });
      message('Quote ' + qRef + ' reopened for pricing.');
      await render();
    } catch (err) {
      message(err.message, true);
    }
    return;
  }
  if (btn.id === 'refresh-overview') { await render(); return; }
  if (btn.dataset.chartMode && lastOverviewData) {
    chartMode = btn.dataset.chartMode;
    workspace.querySelectorAll('[data-chart-mode]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.chartMode === chartMode)));
    const body = workspace.querySelector('#overview-chart-body');
    if (body) body.innerHTML = renderOverviewChartBody(lastOverviewData);
    return;
  }
  if (btn.dataset.editProduct) {
    const item = lastCatalogueRows.find(p => p.id === btn.dataset.editProduct);
    const editor = workspace.querySelector('#product-editor');
    if (item && editor) {
      editor.open = true;
      const f = editor.querySelector('form');
      if (f) {
        f.id.value = item.id;
        f.name.value = item.name;
        f.category.value = item.category;
        const imgVal = f.querySelector('#product-image-value');
        const imgPrev = f.querySelector('#product-image-preview');
        const imgSel = f.querySelector('#product-image-preset');
        if (imgVal) imgVal.value = item.image;
        if (imgPrev) imgPrev.src = item.image;
        if (imgSel && [...imgSel.options].some(o => o.value === item.image)) imgSel.value = item.image;
        f.price.value = item.price ?? '';
        f.description.value = item.description;
        f.name.focus();
      }
      editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    return;
  }
  if (btn.id === 'export-orders-csv') {
    downloadCsv('dvd-orders-' + today() + '.csv',
      ['Reference', 'Client', 'Phone', 'Fulfilment', 'Address', 'Payment Method', 'Total UGX', 'Paid UGX', 'Balance UGX', 'Date'],
      lastOrdersRows.map(o => [o.reference, o.name, o.phone, o.fulfilment, o.address || '', PAYMENT_LABELS[o.payment_method] || o.payment_method || 'Cash', o.total, o.paid, Number(o.total || 0) - Number(o.paid || 0), (o.created || '').slice(0, 10)])
    );
    message('Orders CSV exported.');
    return;
  }
  if (btn.id === 'export-finance-csv' && lastFinanceExport) {
    const rows = [
      ...(lastFinanceExport.payments || []).map(p => ['Payment', (p.created || '').slice(0, 10), p.reference, p.note || '', p.amount]),
      ...(lastFinanceExport.expenses || []).map(e => ['Expense', e.day, e.category, e.note || '', -Number(e.amount || 0)])
    ];
    downloadCsv('dvd-ledger-' + today() + '.csv', ['Type', 'Date', 'Reference/Category', 'Note', 'Amount UGX'], rows);
    message('Finance ledger CSV exported.');
    return;
  }
  if (btn.hasAttribute('data-retry')) await render();
  if (btn.dataset.page) { pages[btn.dataset.page] = Number(btn.dataset.index); await render(); }
  if (btn.dataset.ofilter) { orderFilter = btn.dataset.ofilter; await render(); }
  if (btn.dataset.qfilter) { quoteFilter = btn.dataset.qfilter; await render(); }
  if (btn.dataset.copy) {
    try { await navigator.clipboard.writeText(new URL(btn.dataset.copy, location.origin).href); message('Private quote link copied.'); }
    catch { message('Open the client quote and copy the address from your browser.', true); }
  }
});

function showChartTip(e) {
  const el = e.target.closest('[data-tip]');
  const readout = workspace.querySelector('#chart-readout');
  if (el && readout) readout.textContent = el.dataset.tip;
}
workspace.addEventListener('mouseover', showChartTip);
workspace.addEventListener('focusin', showChartTip);

function syncAutoRefreshTimer() {
  clearInterval(refreshTimer);
  refreshTimer = null;
  const activeHash = location.hash.slice(1) || 'overview';
  if (access === 'ready' && activeHash === 'overview' && autoRefreshSec > 0) {
    refreshTimer = setInterval(() => {
      if (access === 'ready' && (location.hash.slice(1) || 'overview') === 'overview') render();
    }, autoRefreshSec * 1000);
  }
}

workspace.addEventListener('input', async e => {
  if (e.target.id === 'order-search' || e.target.id === 'quote-search') {
    const id = e.target.id;
    const pos = e.target.selectionStart ?? e.target.value.length;
    if (id === 'order-search') orderSearch = e.target.value;
    else quoteSearch = e.target.value;
    await render();
    const nextInput = document.getElementById(id);
    if (nextInput) {
      nextInput.focus();
      try { nextInput.setSelectionRange(pos, pos); } catch {}
    }
  }
});
workspace.addEventListener('change', async e => {
  if (e.target.id === 'period') { days = Number(e.target.value); render(); }
  if (e.target.id === 'auto-refresh') { autoRefreshSec = Number(e.target.value) || 0; syncAutoRefreshTimer(); }
  if (e.target.id === 'product-image-preset') {
    const valEl = workspace.querySelector('#product-image-value');
    const prevEl = workspace.querySelector('#product-image-preview');
    const stEl = workspace.querySelector('#product-upload-status');
    if (valEl) valEl.value = e.target.value;
    if (prevEl) prevEl.src = e.target.value;
    if (stEl) { stEl.className = 'media-upload-status'; stEl.textContent = 'Using selected workshop photo.'; }
  }
  if (e.target.id === 'product-image-file') {
    const file = e.target.files?.[0];
    if (!file) return;
    const valEl = workspace.querySelector('#product-image-value');
    const prevEl = workspace.querySelector('#product-image-preview');
    const stEl = workspace.querySelector('#product-upload-status');
    const selEl = workspace.querySelector('#product-image-preset');
    if (file.size > 4194304) {
      if (stEl) { stEl.className = 'media-upload-status bad'; stEl.textContent = 'Choose an image smaller than 4 MiB.'; }
      return;
    }
    const localUrl = URL.createObjectURL(file);
    if (prevEl) prevEl.src = localUrl;
    if (stEl) { stEl.className = 'media-upload-status'; stEl.textContent = 'Uploading photo to workshop data folder…'; }
    const fd = new FormData();
    fd.set('file', file);
    const headers = sessionToken ? { Authorization: 'Bearer ' + sessionToken } : {};
    pendingProductUpload = fetch('/api/admin/product-image', { method: 'POST', headers, body: fd, cache: 'no-store' })
      .then(async r => {
        const res = await r.json().catch(() => ({}));
        if (!r.ok || !res.image) throw new Error(res.error || 'Could not upload image.');
        if (valEl) valEl.value = res.image;
        if (prevEl) prevEl.src = res.image;
        if (selEl) {
          const opt = document.createElement('option');
          opt.value = res.image;
          opt.textContent = 'Uploaded: ' + res.image.split('/').pop();
          selEl.append(opt);
          selEl.value = res.image;
        }
        if (stEl) { stEl.className = 'media-upload-status good'; stEl.textContent = 'Saved in workshop data folder: ' + res.image; }
        message('Product photo uploaded to workshop data folder.');
      })
      .catch(err => {
        if (stEl) { stEl.className = 'media-upload-status bad'; stEl.textContent = err instanceof Error ? err.message : 'Upload failed.'; }
        message(err instanceof Error ? err.message : 'Could not upload product photo.', true);
      })
      .finally(() => {
        URL.revokeObjectURL(localUrl);
        pendingProductUpload = null;
      });
    await pendingProductUpload;
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  try {
    await api('logout', {});
    sessionToken = '';
    access = 'login';
    pages = {};
    clearInterval(refreshTimer);
    refreshTimer = null;
    await checkAccess();
  } catch (e) {
    message(e.message, true);
  }
});

window.addEventListener('hashchange', () => { pages = {}; syncAutoRefreshTimer(); render(); });
checkAccess();
