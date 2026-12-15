import {
  initFirebase,
  waitForAuthReady,
  establishServerSession,
  getUserProfile,
  saveUserProfile,
  syncUserOrderToFirestore,
  getUserOrdersFromFirestore,
  syncUserNotificationToFirestore,
  markFirestoreNotificationRead,
  subscribeUserNotifications,
  subscribeUserOrders,
  resizeAndCompressAvatar,
  signInWithGoogle,
  signOutFirebase
} from './firebase.js';

const accountShell = document.querySelector('#account-shell');
const statusLine = document.querySelector('#status');
const statusBanner = document.querySelector('#status-banner');
const statusIcon = document.querySelector('#status-icon');
const options = document.querySelector('#options');
const logout = document.querySelector('#logout');
const dashboardView = document.querySelector('#dashboard-view');
const accountHeading = document.querySelector('#account-heading');
const accountSubtitle = document.querySelector('#account-subtitle');

const STATUS_ICONS = {
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>'
};

const SOUND_ICONS = {
  on: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  off: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>'
};

const BASE_PORTAL_TITLE = document.title;
const money = value => new Intl.NumberFormat('en-UG', { style: 'currency', currency: 'UGX', maximumFractionDigits: 0 }).format(Number(value || 0));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let connecting = false;
let currentProfile = null;
let allUnifiedEntries = [];
let liveNotifications = [];
let expandedNotifications = false;
let activeOrderFilter = 'all';
let realtimeTimer = null;
let broadcastChan = null;
let unsubNotifs = null;
let unsubOrders = null;
let lastOrderSnapshotKey = '';
let lastNotifSnapshotKey = '';
let activeFbUid = '';
let knownUnreadIds = new Set();
let locallyReadIds = new Set();
let notifsBaselineReady = false;

function showStatus(variant, iconKey, message) {
  statusBanner.classList.remove('is-signed', 'is-warn');
  if (variant) statusBanner.classList.add(variant);
  statusIcon.innerHTML = STATUS_ICONS[iconKey] || STATUS_ICONS.info;
  statusLine.textContent = message;
}

function resetGoogleMeta() {
  const meta = options.querySelector('[data-provider="google"] [data-meta]');
  if (meta) meta.textContent = connecting ? 'Connecting…' : 'Ready';
}

function updateAvatarUI(avatarUrl, name) {
  const img = document.querySelector('#avatar-img');
  const initials = document.querySelector('#avatar-initials');
  const removeBtn = document.querySelector('#remove-avatar-btn');
  const firstLetter = (name || 'U').trim()[0].toUpperCase();

  if (avatarUrl) {
    img.src = avatarUrl;
    img.hidden = false;
    initials.hidden = true;
    if (removeBtn) removeBtn.hidden = false;
    localStorage.setItem('dvd.avatar', avatarUrl);
  } else {
    img.removeAttribute('src');
    img.hidden = true;
    initials.textContent = firstLetter;
    initials.hidden = false;
    if (removeBtn) removeBtn.hidden = true;
    localStorage.removeItem('dvd.avatar');
  }
}

async function handleAvatarSelection(file) {
  if (!file) return;
  try {
    showStatus('is-signed', 'info', 'Optimizing profile photo…');
    const compressedDataUrl = await resizeAndCompressAvatar(file, 256, 0.85);
    updateAvatarUI(compressedDataUrl, currentProfile?.displayName || currentProfile?.name);

    const fb = await initFirebase();
    const fbUid = fb?.auth?.currentUser?.uid;
    if (fbUid) {
      await saveUserProfile(fbUid, {
        ...currentProfile,
        avatarUrl: compressedDataUrl
      }).catch(err => console.warn('Could not persist avatar to Firestore:', err));
    }

    showStatus('is-signed', 'check', 'Profile picture updated successfully.');
    setTimeout(() => {
      showStatus('is-signed', 'check', 'Signed in as ' + (currentProfile?.name || currentProfile?.displayName || 'Workshop Client'));
    }, 2500);
  } catch (err) {
    showStatus('is-warn', 'warn', err instanceof Error ? err.message : 'Could not process avatar image.');
  }
}

function setActivePaymentReference(refText) {
  const cleanRef = refText || 'DVD-...';
  const activeRefEl = document.querySelector('#user-active-ref');
  if (activeRefEl) activeRefEl.textContent = cleanRef;
  document.querySelectorAll('.js-active-ref-inline').forEach(el => {
    el.textContent = cleanRef;
  });
  const select = document.querySelector('#pay-order-select');
  if (select && [...select.options].some(o => o.value === cleanRef)) {
    select.value = cleanRef;
  }
}

function buildUnifiedEntries(orders, quotes, firestoreOrders) {
  const quoteByRef = new Map();
  const quoteByOrderRef = new Map();
  for (const q of quotes) {
    if (q.reference) quoteByRef.set(q.reference, q);
    if (q.order_ref) quoteByOrderRef.set(q.order_ref, q);
  }

  const entries = [];
  const usedQuotes = new Set();

  for (const o of orders) {
    const linkedQuote = (o.quote_ref && quoteByRef.get(o.quote_ref)) || quoteByOrderRef.get(o.reference) || null;
    if (linkedQuote) usedQuotes.add(linkedQuote.reference);

    const rawStatus = o.status || (linkedQuote ? (linkedQuote.status === 'accepted' ? 'confirmed' : linkedQuote.status) : 'confirmed');
    const normalizedStatus = rawStatus === 'accepted' ? 'confirmed' : rawStatus;

    let parsedItems = '';
    try {
      const itemsArr = JSON.parse(o.items || '[]');
      if (Array.isArray(itemsArr)) {
        parsedItems = itemsArr.map(x => `${x.name || 'Custom piece'} × ${x.quantity || 1}`).join(', ');
      }
    } catch {}

    const description = linkedQuote?.description || parsedItems || (o.fulfilment === 'delivery' ? 'Delivery to ' + (o.address || 'Uganda') : 'Workshop pickup');
    const total = normalizedStatus === 'quoted' && linkedQuote?.price != null ? Number(linkedQuote.price) : Number(o.total || 0);
    const paid = Number(o.paid || 0);

    entries.push({
      kind: linkedQuote ? 'quote_order' : 'order',
      orderId: o.order_id ?? linkedQuote?.order_id ?? null,
      orderRef: o.reference,
      quoteRef: o.quote_ref || linkedQuote?.reference || '',
      quoteToken: linkedQuote?.token || '',
      expires: linkedQuote?.expires || '',
      status: normalizedStatus,
      description,
      total,
      paid,
      fulfilment: o.fulfilment || 'custom',
      address: o.address || '',
      adminReply: o.admin_reply || linkedQuote?.admin_reply || '',
      adminReplyAt: o.admin_reply_at || linkedQuote?.admin_reply_at || '',
      created: o.created || linkedQuote?.created || ''
    });
  }

  for (const q of quotes) {
    if (usedQuotes.has(q.reference)) continue;
    const normalizedStatus = q.status === 'accepted' ? 'confirmed' : (q.status || 'pending');
    entries.push({
      kind: 'quote',
      orderId: q.order_id ?? null,
      orderRef: q.order_ref || '',
      quoteRef: q.reference,
      quoteToken: q.token || '',
      expires: q.expires || '',
      status: normalizedStatus,
      description: q.description,
      total: Number(q.price || 0),
      paid: 0,
      fulfilment: 'custom',
      address: '',
      adminReply: q.admin_reply || '',
      adminReplyAt: q.admin_reply_at || '',
      created: q.created || ''
    });
  }

  const seenRefs = new Set(entries.map(e => e.orderRef || e.quoteRef).filter(Boolean));
  for (const fo of firestoreOrders) {
    if (!fo?.orderRef || seenRefs.has(fo.orderRef)) continue;
    entries.push({
      kind: fo.quoteRef ? 'quote_order' : 'order',
      orderId: fo.orderId ?? null,
      orderRef: fo.orderRef,
      quoteRef: fo.quoteRef || '',
      quoteToken: '',
      expires: '',
      status: fo.status === 'accepted' ? 'confirmed' : (fo.status || 'pending'),
      description: fo.description || 'Commissioned piece',
      total: Number(fo.total || 0),
      paid: Number(fo.paid || 0),
      fulfilment: fo.fulfilment || 'custom',
      address: '',
      adminReply: fo.adminReply || '',
      adminReplyAt: fo.adminReplyAt || '',
      created: fo.createdAt || ''
    });
  }

  return entries.sort((a, b) => String(b.created).localeCompare(String(a.created)));
}

function renderEntryCard(e) {
  const total = Number(e.total || 0);
  const paid = Number(e.paid || 0);
  const balance = Math.max(0, total - paid);
  const isConfirmed = e.status === 'confirmed';
  const isQuoted = e.status === 'quoted';
  const isDeclined = e.status === 'declined';
  const isPaid = isConfirmed && total > 0 && paid >= total;
  const isPartial = isConfirmed && paid > 0 && !isPaid;

  let badgeHtml = '<span class="dash-status-badge status-pending">Pending Workshop Review</span>';
  if (isPaid) {
    badgeHtml = '<span class="dash-status-badge status-accepted">Paid in Full · Crafting</span>';
  } else if (isPartial) {
    badgeHtml = `<span class="dash-status-badge status-quoted">Deposit Paid (${money(paid)})</span>`;
  } else if (isConfirmed) {
    badgeHtml = '<span class="dash-status-badge status-accepted">Confirmed · Awaiting Payment</span>';
  } else if (isQuoted) {
    badgeHtml = '<span class="dash-status-badge status-quoted">Approved &amp; Quoted</span>';
  } else if (isDeclined) {
    badgeHtml = '<span class="dash-status-badge status-declined">Declined by Workshop</span>';
  }

  const primaryRef = e.orderRef || e.quoteRef;
  const badges = [];
  if (e.orderId) {
    badges.push(`<div class="order-ref-badge id-badge"><span class="ref-label">Order ID</span><strong class="ref-code">#ORD-${esc(e.orderId)}</strong></div>`);
  }
  if (e.orderRef) {
    badges.push(`<div class="order-ref-badge created-ref"><span class="ref-label">Order Ref</span><strong class="ref-code">${esc(e.orderRef)}</strong><button type="button" class="dash-copy-btn" data-copy="${esc(e.orderRef)}" title="Copy order reference">Copy</button></div>`);
  }
  if (e.quoteRef) {
    badges.push(`<div class="order-ref-badge"><span class="ref-label">Quote Ref</span><strong class="ref-code">${esc(e.quoteRef)}</strong><button type="button" class="dash-copy-btn" data-copy="${esc(e.quoteRef)}" title="Copy quote reference">Copy</button></div>`);
  }

  let financialsHtml = '';
  if (isConfirmed) {
    financialsHtml = `<div class="dash-card-financials">
      <div><span>Order Total</span><strong>${money(total)}</strong></div>
      <div><span>Paid</span><strong class="${isPaid ? 'color-success' : ''}">${money(paid)}</strong></div>
      <div><span>Balance Due</span><strong class="${balance > 0 ? 'color-warn' : ''}">${money(balance)}</strong></div>
    </div>`;
  } else if (isQuoted && total > 0) {
    financialsHtml = `<div class="dash-card-financials">
      <div><span>Quoted Price</span><strong>${money(total)}</strong></div>
      ${e.expires ? `<div><span>Valid Through</span><strong>${esc(e.expires)}</strong></div>` : ''}
    </div>`;
  }

  let actionsHtml = '';
  if (isConfirmed && balance > 0) {
    actionsHtml = `<button type="button" class="button primary sm pay-order-btn" data-order-ref="${esc(primaryRef)}">Pay Workshop</button>`;
  } else if (isQuoted && e.quoteToken) {
    actionsHtml = `<a href="/#quote=${encodeURIComponent(e.quoteToken)}" class="button primary sm">Review &amp; Accept Quote</a>`;
  } else if (isDeclined) {
    actionsHtml = `<span class="declined-note">Unable to undertake this specification</span>`;
  } else if (e.status === 'pending') {
    actionsHtml = `<span class="pending-note">Workshop reviewing dimensions &amp; timber estimate</span>`;
  }

  const replyHtml = e.adminReply
    ? `<div class="admin-reply-callout">
        <div class="admin-reply-callout-head">
          <span>Workshop Office Reply</span>
          ${e.adminReplyAt ? `<span>${esc(e.adminReplyAt.slice(0, 10))}</span>` : ''}
        </div>
        <p>${esc(e.adminReply)}</p>
      </div>`
    : '';

  const card = document.createElement('article');
  card.className = 'dash-order-card';
  card.innerHTML = `
    <div class="dash-card-header">
      <div>
        <div class="ref-badges-row">${badges.join('')}</div>
        <p class="dash-item-desc">${esc(e.description)}</p>
      </div>
      ${badgeHtml}
    </div>
    ${financialsHtml}
    ${replyHtml}
    <div class="dash-card-footer">
      <span class="dash-meta-note">${e.fulfilment === 'delivery' ? 'Delivery to ' + esc(e.address || 'Uganda') : e.fulfilment === 'pickup' ? 'Workshop pickup' : 'Custom commission'} · ${esc((e.created || '').slice(0, 10))}</span>
      <div class="dash-card-actions">
        ${actionsHtml}
        ${primaryRef ? `<button type="button" class="button secondary-btn sm" data-copy="${esc(primaryRef)}">Copy Ref</button>` : ''}
      </div>
    </div>
  `;
  return card;
}

function renderOrdersAndOverview() {
  const listEl = document.querySelector('#dash-orders-list');
  const recentEl = document.querySelector('#dash-overview-recent');
  if (!listEl || !recentEl) return;

  listEl.replaceChildren();
  recentEl.replaceChildren();

  const filtered = allUnifiedEntries.filter(e => activeOrderFilter === 'all' || e.status === activeOrderFilter);

  if (!filtered.length) {
    const emptyMsg = activeOrderFilter === 'all'
      ? 'No quotes or orders found yet. Request a custom quote or add pieces from the collection.'
      : `No ${activeOrderFilter} quotes or orders yet.`;
    listEl.innerHTML = `<p class="dash-empty">${esc(emptyMsg)}</p>`;
  } else {
    for (const entry of filtered) {
      listEl.append(renderEntryCard(entry));
    }
  }

  if (!allUnifiedEntries.length) {
    recentEl.innerHTML = '<p class="dash-empty">Your submitted custom quotes and shop orders will appear here with live Order IDs and references.</p>';
  } else {
    for (const entry of allUnifiedEntries.slice(0, 3)) {
      recentEl.append(renderEntryCard(entry));
    }
  }

  // Update counts & KPIs
  const pendingOrQuoted = allUnifiedEntries.filter(e => e.status === 'pending' || e.status === 'quoted').length;
  const totalOwing = allUnifiedEntries
    .filter(e => e.status === 'confirmed')
    .reduce((sum, e) => sum + Math.max(0, Number(e.total || 0) - Number(e.paid || 0)), 0);

  const countBadge = document.querySelector('#dash-orders-count');
  if (countBadge) countBadge.textContent = String(allUnifiedEntries.length);
  const kpiTotal = document.querySelector('#kpi-total');
  const kpiPending = document.querySelector('#kpi-pending');
  const kpiBalance = document.querySelector('#kpi-balance');
  if (kpiTotal) kpiTotal.textContent = String(allUnifiedEntries.length);
  if (kpiPending) kpiPending.textContent = String(pendingOrQuoted);
  if (kpiBalance) kpiBalance.textContent = money(totalOwing);

  // Populate Pay Workshop selector
  const select = document.querySelector('#pay-order-select');
  if (select) {
    const prevSelected = select.value;
    select.replaceChildren();
    const withRefs = allUnifiedEntries.filter(e => e.orderRef || e.quoteRef);
    if (!withRefs.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No active order reference yet';
      select.append(opt);
      setActivePaymentReference('DVD-...');
    } else {
      for (const e of withRefs) {
        const ref = e.orderRef || e.quoteRef;
        const opt = document.createElement('option');
        opt.value = ref;
        const idPart = e.orderId ? `#ORD-${e.orderId} · ` : '';
        const bal = e.status === 'confirmed' ? Math.max(0, Number(e.total || 0) - Number(e.paid || 0)) : 0;
        opt.textContent = `${idPart}${ref} (${e.status}${bal > 0 ? ' · Due ' + money(bal) : ''})`;
        select.append(opt);
      }
      const keepPrev = prevSelected && withRefs.some(e => (e.orderRef || e.quoteRef) === prevSelected);
      const priority = keepPrev
        ? prevSelected
        : (withRefs.find(e => e.status === 'confirmed' && (e.total - e.paid) > 0)?.orderRef || withRefs[0].orderRef || withRefs[0].quoteRef);
      setActivePaymentReference(priority);
    }
  }
}

function normalizeNotification(n) {
  if (!n || !n.id) return null;
  return {
    id: String(n.id),
    kind: String(n.kind || 'status_change'),
    title: String(n.title || 'Workshop update'),
    message: String(n.message || ''),
    orderRef: String(n.order_ref ?? n.orderRef ?? ''),
    quoteRef: String(n.quote_ref ?? n.quoteRef ?? ''),
    orderId: n.order_id ?? n.orderId ?? null,
    read: Boolean(n.read),
    created: String(n.created ?? n.createdAt ?? '')
  };
}

function mergeNotifications(primaryList, secondaryList = []) {
  const map = new Map();
  for (const raw of [...secondaryList, ...primaryList]) {
    const n = normalizeNotification(raw);
    if (!n) continue;
    const prev = map.get(n.id);
    if (!prev) {
      map.set(n.id, n);
    } else {
      map.set(n.id, { ...prev, ...n, read: prev.read || n.read });
    }
  }
  return [...map.values()].sort((a, b) => String(b.created).localeCompare(String(a.created)));
}

function formatNotifTime(iso) {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso.slice(0, 10);
  const diffMin = Math.round((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffMin < 1440) return `${Math.round(diffMin / 60)}h ago`;
  return iso.slice(0, 10);
}

function updatePortalUnreadBadges(unreadCount) {
  const count = Math.max(0, Number(unreadCount || 0));
  const menuBadge = document.querySelector('#dash-notif-badge');
  const sidebarPill = document.querySelector('#sidebar-notif-pill');
  const label = count > 99 ? '99+' : String(count);

  if (menuBadge) {
    menuBadge.textContent = label;
    menuBadge.hidden = count === 0;
  }
  if (sidebarPill) {
    sidebarPill.textContent = count === 1 ? '1 new' : `${label} new`;
    sidebarPill.hidden = count === 0;
  }
  document.title = count > 0 ? `(${label}) ${BASE_PORTAL_TITLE}` : BASE_PORTAL_TITLE;
}

function renderSoundControls() {
  const muted = Boolean(window.dvdSound?.isMuted?.());
  const toggleBtn = document.querySelector('#dash-sound-toggle');
  const iconEl = document.querySelector('#dash-sound-icon');
  const labelEl = document.querySelector('#dash-sound-label');
  const bannerBtn = document.querySelector('#live-notif-sound-btn');

  if (toggleBtn) {
    toggleBtn.setAttribute('aria-pressed', String(!muted));
    toggleBtn.classList.toggle('is-muted', muted);
  }
  if (iconEl) iconEl.innerHTML = muted ? SOUND_ICONS.off : SOUND_ICONS.on;
  if (labelEl) labelEl.textContent = muted ? 'Muted' : 'Sound On';
  if (bannerBtn) {
    bannerBtn.setAttribute('aria-pressed', String(!muted));
    bannerBtn.textContent = muted ? 'Sound Muted' : 'Sound On';
  }
}

function handleIncomingNotifications(nextList, { isBaseline = false } = {}) {
  const normalized = nextList.map(n => locallyReadIds.has(n.id) ? { ...n, read: true } : n);
  const unread = normalized.filter(n => !n.read);

  if (isBaseline || !notifsBaselineReady) {
    knownUnreadIds = new Set(unread.map(n => n.id));
    notifsBaselineReady = true;
    return normalized;
  }

  const newlyArrived = unread.filter(n => !knownUnreadIds.has(n.id));
  for (const n of unread) knownUnreadIds.add(n.id);

  if (newlyArrived.length > 0) {
    window.dvdSound?.playChime?.(newlyArrived[0].kind);
  }
  return normalized;
}

function renderNotificationBanner() {
  const banner = document.querySelector('#live-notification-banner');
  const unread = liveNotifications.filter(n => !n.read);
  updatePortalUnreadBadges(unread.length);
  if (!banner) return;
  if (!unread.length) {
    banner.hidden = true;
    expandedNotifications = false;
    return;
  }

  const primary = unread[0];
  banner.hidden = false;
  banner.classList.toggle('is-reply', primary.kind === 'admin_reply');

  const kickerEl = document.querySelector('#live-notif-kicker');
  const countEl = document.querySelector('#live-notif-count');
  const titleEl = document.querySelector('#live-notif-title');
  const msgEl = document.querySelector('#live-notif-message');
  const metaEl = document.querySelector('#live-notif-meta');
  const expandBtn = document.querySelector('#live-notif-expand');
  const listEl = document.querySelector('#live-notif-list');
  const viewBtn = document.querySelector('#live-notif-view');
  const dismissBtn = document.querySelector('#live-notif-dismiss');

  if (kickerEl) kickerEl.textContent = primary.kind === 'admin_reply' ? 'Reply from DVD Workshop' : 'Live Order Update';
  if (countEl) countEl.textContent = `${unread.length} unread`;
  if (titleEl) titleEl.textContent = primary.title;
  if (msgEl) msgEl.textContent = primary.message;

  if (metaEl) {
    const pills = [];
    if (primary.orderId) pills.push(`<span class="live-notif-pill">#ORD-${esc(primary.orderId)}</span>`);
    if (primary.orderRef) pills.push(`<span class="live-notif-pill">${esc(primary.orderRef)}</span>`);
    if (primary.quoteRef) pills.push(`<span class="live-notif-pill">${esc(primary.quoteRef)}</span>`);
    const when = formatNotifTime(primary.created);
    if (when) pills.push(`<span class="live-notif-time">${esc(when)}</span>`);
    metaEl.innerHTML = pills.join('');
  }

  if (dismissBtn) dismissBtn.dataset.notifId = primary.id;
  if (viewBtn) viewBtn.dataset.orderRef = primary.orderRef || primary.quoteRef || '';

  const extras = unread.slice(1);
  if (expandBtn && listEl) {
    if (!extras.length) {
      expandBtn.hidden = true;
      listEl.hidden = true;
      listEl.replaceChildren();
    } else {
      expandBtn.hidden = false;
      expandBtn.textContent = expandedNotifications ? 'Hide extra' : `Show all (${unread.length})`;
      listEl.hidden = !expandedNotifications;
      listEl.replaceChildren();
      if (expandedNotifications) {
        for (const item of extras) {
          const li = document.createElement('li');
          li.className = 'live-notif-item';
          const refLabel = [item.orderId ? `#ORD-${item.orderId}` : '', item.orderRef, item.quoteRef].filter(Boolean).join(' · ');
          li.innerHTML = `
            <div class="live-notif-item-copy">
              <strong>${esc(item.title)}</strong>
              <span>${esc(item.message)}${refLabel ? ' · ' + esc(refLabel) : ''}</span>
            </div>
            <div class="live-notif-item-actions">
              <button type="button" class="button secondary-btn sm" data-notif-view="${esc(item.orderRef || item.quoteRef || '')}">View</button>
              <button type="button" class="dash-copy-btn" data-notif-dismiss="${esc(item.id)}">Dismiss</button>
            </div>
          `;
          listEl.append(li);
        }
      }
    }
  }
}

async function markNotificationsRead(id = null) {
  if (id) {
    locallyReadIds.add(id);
    knownUnreadIds.delete(id);
    liveNotifications = liveNotifications.map(n => n.id === id ? { ...n, read: true } : n);
  } else {
    for (const n of liveNotifications) {
      locallyReadIds.add(n.id);
      knownUnreadIds.delete(n.id);
    }
    liveNotifications = liveNotifications.map(n => ({ ...n, read: true }));
  }
  lastNotifSnapshotKey = '';
  renderNotificationBanner();

  const body = id ? { id } : { all: true };
  fetch('/api/customer/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body)
  }).catch(() => {});

  if (activeFbUid) {
    if (id) {
      markFirestoreNotificationRead(activeFbUid, id).catch(() => {});
    } else {
      for (const n of liveNotifications) {
        markFirestoreNotificationRead(activeFbUid, n.id).catch(() => {});
      }
    }
  }
}

function makeOrderSnapshotKey(entries) {
  return entries.map(e => `${e.orderRef}|${e.quoteRef}|${e.status}|${e.total}|${e.paid}|${e.adminReplyAt}|${e.adminReply}`).join(';;');
}

function makeNotifSnapshotKey(list) {
  return list.map(n => `${n.id}|${n.read ? 1 : 0}`).join(';;');
}

function cleanupRealtimeSync() {
  if (realtimeTimer) {
    clearInterval(realtimeTimer);
    realtimeTimer = null;
  }
  if (broadcastChan) {
    broadcastChan.close();
    broadcastChan = null;
  }
  if (typeof unsubNotifs === 'function') {
    unsubNotifs();
    unsubNotifs = null;
  }
  if (typeof unsubOrders === 'function') {
    unsubOrders();
    unsubOrders = null;
  }
  notifsBaselineReady = false;
  knownUnreadIds.clear();
  locallyReadIds.clear();
  updatePortalUnreadBadges(0);
  window.removeEventListener('focus', onWindowWake);
  document.removeEventListener('visibilitychange', onVisibilityWake);
}

function onWindowWake() {
  if (currentProfile) syncRealtimeUpdates(false);
}

function onVisibilityWake() {
  if (!document.hidden && currentProfile) syncRealtimeUpdates(false);
}

async function syncRealtimeUpdates(forceRender = false, fsOrdersOverride = null) {
  if (!currentProfile) return;
  try {
    const [notifRes, quotesRes, ordersRes] = await Promise.all([
      fetch('/api/customer/notifications', { credentials: 'include', cache: 'no-store' }),
      fetch('/api/customer/quotes', { credentials: 'include', cache: 'no-store' }),
      fetch('/api/customer/orders', { credentials: 'include', cache: 'no-store' })
    ]);
    if (notifRes.ok) {
      const notifJson = await notifRes.json();
      const mergedNotifs = handleIncomingNotifications(mergeNotifications(notifJson.notifications || [], []));
      const notifKey = makeNotifSnapshotKey(mergedNotifs);
      if (forceRender || notifKey !== lastNotifSnapshotKey) {
        liveNotifications = mergedNotifs;
        lastNotifSnapshotKey = notifKey;
        renderNotificationBanner();
      }
      if (activeFbUid) {
        for (const n of mergedNotifs.slice(0, 15)) {
          syncUserNotificationToFirestore(activeFbUid, n).catch(() => {});
        }
      }
    }
    if (quotesRes.ok && ordersRes.ok) {
      const quotesJson = await quotesRes.json();
      const ordersJson = await ordersRes.json();
      const nextEntries = buildUnifiedEntries(ordersJson.orders || [], quotesJson.quotes || [], fsOrdersOverride || []);
      const orderKey = makeOrderSnapshotKey(nextEntries);
      if (forceRender || orderKey !== lastOrderSnapshotKey) {
        allUnifiedEntries = nextEntries;
        lastOrderSnapshotKey = orderKey;
        renderOrdersAndOverview();
      }
      if (activeFbUid && nextEntries.length) {
        for (const e of nextEntries.slice(0, 15)) {
          if (e.orderRef) {
            syncUserOrderToFirestore(activeFbUid, {
              orderRef: e.orderRef,
              quoteRef: e.quoteRef,
              orderId: e.orderId,
              status: e.status,
              description: e.description,
              total: e.total,
              paid: e.paid,
              fulfilment: e.fulfilment,
              adminReply: e.adminReply,
              adminReplyAt: e.adminReplyAt,
              createdAt: e.created
            }).catch(() => {});
          }
        }
      }
    }
  } catch {}
}

function startRealtimeSync(fbUid) {
  cleanupRealtimeSync();
  activeFbUid = fbUid || '';
  notifsBaselineReady = true;

  if ('BroadcastChannel' in window) {
    broadcastChan = new BroadcastChannel('dvd-workshop-sync');
    broadcastChan.onmessage = evt => {
      if (evt?.data?.type === 'workshop_update' || evt?.data?.type === 'workshop-update') {
        syncRealtimeUpdates(true);
      }
    };
  }
  window.addEventListener('focus', onWindowWake);
  document.addEventListener('visibilitychange', onVisibilityWake);
  realtimeTimer = setInterval(() => {
    if (!document.hidden && currentProfile) syncRealtimeUpdates(false);
  }, 5000);

  if (fbUid) {
    unsubNotifs = subscribeUserNotifications(fbUid, fsNotifs => {
      const merged = handleIncomingNotifications(mergeNotifications(liveNotifications, fsNotifs));
      const notifKey = makeNotifSnapshotKey(merged);
      if (notifKey !== lastNotifSnapshotKey) {
        liveNotifications = merged;
        lastNotifSnapshotKey = notifKey;
        renderNotificationBanner();
      }
    });
    unsubOrders = subscribeUserOrders(fbUid, () => {
      syncRealtimeUpdates(false);
    });
  }
}

async function claimLocalRefs() {
  try {
    const raw = localStorage.getItem('dvd.myRefs');
    if (!raw) return;
    const refs = JSON.parse(raw);
    if (!refs || (!Array.isArray(refs.orders) && !Array.isArray(refs.quotes))) return;
    if (!(refs.orders?.length || refs.quotes?.length)) return;
    await fetch('/api/customer/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(refs)
    }).catch(() => {});
  } catch {}
}

async function loadDashboard(user) {
  currentProfile = user;
  const clientName = user.name || user.displayName || user.label?.split(' (')[0] || 'Workshop Client';
  const clientEmail = user.email || (user.label?.includes('(') ? user.label.match(/\(([^)]+)\)/)?.[1] : '');

  accountShell.classList.add('is-signed-in');
  accountHeading.textContent = clientName;
  accountSubtitle.textContent = clientEmail ? 'Signed in as ' + clientEmail : 'Workshop client account';
  showStatus('is-signed', 'check', 'Welcome back, ' + clientName);
  options.hidden = true;
  dashboardView.hidden = false;
  logout.hidden = false;

  const nameEl = document.querySelector('#dash-client-name');
  const emailEl = document.querySelector('#dash-client-email');
  if (nameEl) nameEl.textContent = clientName;
  if (emailEl) emailEl.textContent = clientEmail || 'Verified Workshop Client';

  const fb = await initFirebase();
  const fbUser = fb?.auth?.currentUser || null;
  let firestoreProfile = null;
  if (fbUser?.uid) {
    firestoreProfile = await getUserProfile(fbUser.uid).catch(() => null);
  }
  const avatarUrl = firestoreProfile?.avatarUrl || user.avatarUrl || localStorage.getItem('dvd.avatar') || '';
  updateAvatarUI(avatarUrl, clientName);

  const avatarHub = document.querySelector('#avatar-hub');
  const uploadTrigger = document.querySelector('#upload-avatar-trigger');
  const fileInput = document.querySelector('#avatar-file-input');
  const removeBtn = document.querySelector('#remove-avatar-btn');

  if (avatarHub && fileInput) {
    avatarHub.onclick = () => fileInput.click();
    avatarHub.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); };
  }
  if (uploadTrigger && fileInput) {
    uploadTrigger.onclick = () => fileInput.click();
  }
  if (fileInput) {
    fileInput.onchange = e => {
      const file = e.target.files?.[0];
      if (file) handleAvatarSelection(file);
      fileInput.value = '';
    };
  }
  if (removeBtn) {
    removeBtn.onclick = async () => {
      updateAvatarUI('', clientName);
      if (fbUser?.uid) {
        await saveUserProfile(fbUser.uid, { ...currentProfile, avatarUrl: '' }).catch(() => {});
      }
      showStatus('is-signed', 'check', 'Profile picture removed.');
    };
  }

  const profName = document.querySelector('#prof-name');
  const profLoc = document.querySelector('#prof-loc');
  const profWa = document.querySelector('#prof-wa');
  if (profName) profName.value = user.name || firestoreProfile?.displayName || '';
  if (profLoc) profLoc.value = user.location || firestoreProfile?.location || '';
  if (profWa) profWa.value = user.whatsapp || firestoreProfile?.phone || '';

  // Claim any pre-login browser orders/quotes
  await claimLocalRefs();

  // Load saved wishlist
  try {
    const wishlist = JSON.parse(localStorage.getItem('dvd.wishlist') || '[]');
    const wishListArr = Array.isArray(wishlist) ? wishlist : [];
    const shopRes = await fetch('/api/shop', { cache: 'no-store' });
    const shopJson = await shopRes.json();
    const products = shopJson.products || [];
    const savedProducts = products.filter(p => wishListArr.includes(p.id));
    document.querySelector('#dash-wishlist-count').textContent = String(savedProducts.length);
    const kpiSaved = document.querySelector('#kpi-saved');
    if (kpiSaved) kpiSaved.textContent = String(savedProducts.length);

    const grid = document.querySelector('#dash-wishlist-grid');
    grid.replaceChildren();
    if (!savedProducts.length) {
      grid.innerHTML = '<p class="dash-empty">No saved pieces in your shortlist yet. Tap the heart icon on any piece in the shop.</p>';
    } else {
      for (const p of savedProducts) {
        const card = document.createElement('div');
        card.className = 'dash-card';
        card.innerHTML = `
          <img src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy">
          <div class="dash-card-body">
            <small>${esc(p.category)}</small>
            <strong>${esc(p.name)}</strong>
            <span>${p.price != null ? money(p.price) : 'Custom quote'}</span>
            <div class="dash-card-actions-inline">
              <a href="/#collection" class="text-link">View in shop</a>
              <button type="button" class="dash-copy-btn" data-remove-wish="${esc(p.id)}">Remove</button>
            </div>
          </div>
        `;
        grid.append(card);
      }
    }
  } catch {}

  // Load quotes, orders, notifications & Firestore backup
  try {
    const [quotesRes, ordersRes, notifRes, fsOrders] = await Promise.all([
      fetch('/api/customer/quotes', { credentials: 'include', cache: 'no-store' }),
      fetch('/api/customer/orders', { credentials: 'include', cache: 'no-store' }),
      fetch('/api/customer/notifications', { credentials: 'include', cache: 'no-store' }),
      fbUser?.uid ? getUserOrdersFromFirestore(fbUser.uid).catch(() => []) : Promise.resolve([])
    ]);
    if (!quotesRes.ok || !ordersRes.ok) {
      throw new Error('Could not retrieve live workshop orders.');
    }
    const quotesJson = await quotesRes.json();
    const ordersJson = await ordersRes.json();
    const quotes = quotesJson.quotes || [];
    const orders = ordersJson.orders || [];

    allUnifiedEntries = buildUnifiedEntries(orders, quotes, fsOrders);
    lastOrderSnapshotKey = makeOrderSnapshotKey(allUnifiedEntries);
    renderOrdersAndOverview();

    if (notifRes.ok) {
      const notifJson = await notifRes.json();
      liveNotifications = handleIncomingNotifications(mergeNotifications(notifJson.notifications || []), { isBaseline: true });
      lastNotifSnapshotKey = makeNotifSnapshotKey(liveNotifications);
      renderNotificationBanner();
    }

    // Background sync server records & notifications to Firestore for cross-device availability
    if (fbUser?.uid) {
      for (const e of allUnifiedEntries.slice(0, 15)) {
        if (e.orderRef) {
          syncUserOrderToFirestore(fbUser.uid, {
            orderRef: e.orderRef,
            quoteRef: e.quoteRef,
            orderId: e.orderId,
            status: e.status,
            description: e.description,
            total: e.total,
            paid: e.paid,
            fulfilment: e.fulfilment,
            adminReply: e.adminReply,
            adminReplyAt: e.adminReplyAt,
            createdAt: e.created
          }).catch(() => {});
        }
      }
      for (const n of liveNotifications.slice(0, 15)) {
        syncUserNotificationToFirestore(fbUser.uid, n).catch(() => {});
      }
    }

    startRealtimeSync(fbUser?.uid || '');
  } catch (err) {
    showStatus('is-warn', 'warn', err instanceof Error ? err.message : 'Could not load your quotes and orders.');
    const listEl = document.querySelector('#dash-orders-list');
    if (listEl) listEl.innerHTML = '<p class="dash-empty">Could not load quotes and orders right now. Please refresh to try again.</p>';
  }
}

async function refresh() {
  let response = await fetch('/api/customer/session', { cache: 'no-store', credentials: 'include' });
  if (!response.ok) throw Error();
  let sessionData = await response.json();

  if (!sessionData.user) {
    // Attempt silent Firebase Auth restore if Google user is signed in client-side
    const fb = await initFirebase();
    if (fb) {
      const fbUser = await waitForAuthReady();
      if (fbUser) {
        try {
          const token = await fbUser.getIdToken();
          await establishServerSession(token);
          response = await fetch('/api/customer/session', { cache: 'no-store', credentials: 'include' });
          if (response.ok) sessionData = await response.json();
        } catch {}
      }
    }
  }

  const { user, enabled, invalidGoogleId } = sessionData;
  if (user) {
    await loadDashboard(user);
    const urlTab = new URLSearchParams(location.search).get('tab');
    if (urlTab) switchDashboardTab(urlTab);
    return;
  }

  accountShell.classList.remove('is-signed-in');
  options.hidden = false;
  dashboardView.hidden = true;
  logout.hidden = true;

  for (const link of options.querySelectorAll('[data-provider]')) {
    const id = link.dataset.provider;
    const meta = link.querySelector('[data-meta]');
    if (id === 'google') {
      link.href = '#google-signin';
      link.removeAttribute('aria-disabled');
      if (meta) meta.textContent = 'Ready';
      link.onclick = async event => {
        event.preventDefault();
        try {
          connecting = true;
          if (meta) meta.textContent = 'Connecting…';
          showStatus('', 'info', 'Opening Google sign-in…');
          const { user: fbUser } = await signInWithGoogle();
          if (fbUser) {
            window.location.href = '/?status=signed_in';
            return;
          }
        } catch {
          connecting = false;
          resetGoogleMeta();
          showStatus('is-warn', 'warn', 'Google sign-in was interrupted. Please try again.');
        }
      };
    } else if (enabled.includes(id)) {
      link.href = '/api/customer/start?provider=' + id;
      link.removeAttribute('aria-disabled');
      link.onclick = null;
      if (meta) meta.textContent = 'Ready';
    } else {
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
      link.onclick = null;
      if (meta) meta.textContent = id === 'google' && invalidGoogleId ? 'Needs Google ID' : 'Setup pending';
    }
  }

  const issue = new URLSearchParams(location.search).get('status');
  if (issue === 'retry') {
    showStatus('is-warn', 'warn', 'Sign-in was interrupted. Choose a method to try again.');
  } else if (issue === 'unavailable') {
    showStatus('is-warn', 'warn', 'That provider is awaiting setup.');
  } else {
    showStatus('', 'info', 'Choose how to sign in to the workshop.');
  }
}

logout.onclick = async () => {
  try {
    cleanupRealtimeSync();
    await signOutFirebase().catch(() => {});
    const r = await fetch('/api/customer/logout', { method: 'POST', credentials: 'include' });
    if (!r.ok) throw Error();
    localStorage.removeItem('dvd.avatar');
    location.replace('/account/');
  } catch {
    showStatus('is-warn', 'warn', 'Could not sign out. Please try again.');
  }
};

/* Local Auth Tabs & Form Handlers */
const tabs = options.querySelectorAll('.account-tab');
const signinForm = document.querySelector('#signin-form');
const signupForm = document.querySelector('#signup-form');

tabs.forEach(tab => {
  tab.onclick = () => {
    const target = tab.dataset.tab;
    tabs.forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    signinForm.hidden = target !== 'signin';
    signupForm.hidden = target !== 'signup';
  };
});

/* Portal Menu Navigation */
function switchDashboardTab(target) {
  const validTargets = ['overview', 'orders', 'wishlist', 'payment', 'profile'];
  const next = validTargets.includes(target) ? target : 'overview';
  document.querySelectorAll('.dash-tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.dashtab === next)));
  for (const key of validTargets) {
    const panel = document.querySelector('#dash-panel-' + key);
    if (panel) panel.hidden = key !== next;
  }
}

document.querySelectorAll('.dash-tab').forEach(tab => {
  tab.onclick = () => switchDashboardTab(tab.dataset.dashtab);
});

const viewAllOrdersBtn = document.querySelector('#view-all-orders-btn');
if (viewAllOrdersBtn) {
  viewAllOrdersBtn.onclick = () => switchDashboardTab('orders');
}

const payOrderSelect = document.querySelector('#pay-order-select');
if (payOrderSelect) {
  payOrderSelect.onchange = e => setActivePaymentReference(e.target.value);
}

const copyActiveRefBtn = document.querySelector('#copy-active-ref');
if (copyActiveRefBtn) {
  copyActiveRefBtn.onclick = () => {
    const refText = document.querySelector('#user-active-ref')?.textContent || '';
    if (!refText || refText === 'DVD-...') return;
    navigator.clipboard.writeText(refText).then(() => {
      copyActiveRefBtn.textContent = 'Copied!';
      setTimeout(() => { copyActiveRefBtn.textContent = 'Copy'; }, 1800);
    }).catch(() => {});
  };
}

const liveNotifExpandBtn = document.querySelector('#live-notif-expand');
if (liveNotifExpandBtn) {
  liveNotifExpandBtn.onclick = () => {
    expandedNotifications = !expandedNotifications;
    renderNotificationBanner();
  };
}

const liveNotifMarkAllBtn = document.querySelector('#live-notif-markall');
if (liveNotifMarkAllBtn) {
  liveNotifMarkAllBtn.onclick = () => markNotificationsRead(null);
}

const liveNotifDismissBtn = document.querySelector('#live-notif-dismiss');
if (liveNotifDismissBtn) {
  liveNotifDismissBtn.onclick = () => {
    const id = liveNotifDismissBtn.dataset.notifId;
    if (id) markNotificationsRead(id);
  };
}

const liveNotifViewBtn = document.querySelector('#live-notif-view');
if (liveNotifViewBtn) {
  liveNotifViewBtn.onclick = () => {
    const ref = liveNotifViewBtn.dataset.orderRef;
    if (ref) setActivePaymentReference(ref);
    switchDashboardTab('orders');
  };
}

function togglePortalSound() {
  if (!window.dvdSound) return;
  const nextMuted = !window.dvdSound.isMuted();
  window.dvdSound.setMuted(nextMuted);
  renderSoundControls();
  if (!nextMuted) {
    window.dvdSound.unlock().then(() => window.dvdSound.playChime('status_change', true));
  }
}

document.querySelector('#dash-sound-toggle')?.addEventListener('click', togglePortalSound);
document.querySelector('#live-notif-sound-btn')?.addEventListener('click', togglePortalSound);
document.querySelector('#dash-sound-test')?.addEventListener('click', () => {
  window.dvdSound?.unlock().then(() => window.dvdSound.playChime('admin_reply', true));
});
window.addEventListener('dvd:soundchange', renderSoundControls);
renderSoundControls();

/* Filter chips, copy buttons, notification list actions, wishlist remove & Pay Workshop buttons */
document.addEventListener('click', e => {
  const notifDismiss = e.target.closest('[data-notif-dismiss]');
  if (notifDismiss) {
    markNotificationsRead(notifDismiss.dataset.notifDismiss);
    return;
  }

  const notifView = e.target.closest('[data-notif-view]');
  if (notifView) {
    const ref = notifView.dataset.notifView;
    if (ref) setActivePaymentReference(ref);
    switchDashboardTab('orders');
    return;
  }

  const filterChip = e.target.closest('[data-order-filter]');
  if (filterChip) {
    activeOrderFilter = filterChip.dataset.orderFilter;
    document.querySelectorAll('[data-order-filter]').forEach(c => c.setAttribute('aria-pressed', String(c === filterChip)));
    renderOrdersAndOverview();
    return;
  }

  const removeWish = e.target.closest('[data-remove-wish]');
  if (removeWish) {
    const id = removeWish.dataset.removeWish;
    try {
      const list = JSON.parse(localStorage.getItem('dvd.wishlist') || '[]').filter(x => x !== id);
      localStorage.setItem('dvd.wishlist', JSON.stringify(list));
      if (currentProfile) loadDashboard(currentProfile);
    } catch {}
    return;
  }

  const copyBtn = e.target.closest('[data-copy-text], [data-copy]');
  if (copyBtn) {
    const textToCopy = copyBtn.dataset.copyText || copyBtn.dataset.copy;
    if (textToCopy) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        const span = copyBtn.querySelector('span');
        const origText = span ? span.textContent : copyBtn.textContent;
        if (span) span.textContent = 'Copied!';
        else copyBtn.textContent = 'Copied!';
        copyBtn.classList.add('is-copied');
        setTimeout(() => {
          if (span) span.textContent = origText;
          else copyBtn.textContent = origText;
          copyBtn.classList.remove('is-copied');
        }, 1800);
      }).catch(() => {});
    }
  }

  const payBtn = e.target.closest('.pay-order-btn');
  if (payBtn) {
    const ref = payBtn.dataset.orderRef;
    if (ref) setActivePaymentReference(ref);
    switchDashboardTab('payment');
  }
});

signinForm.onsubmit = async e => {
  e.preventDefault();
  const errBox = document.querySelector('#signin-error');
  errBox.textContent = '';
  const data = Object.fromEntries(new FormData(signinForm));
  try {
    const res = await fetch('/api/customer/signin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'include'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Sign in failed.');
    await claimLocalRefs();
    window.location.href = '/?status=signed_in';
  } catch (err) {
    errBox.textContent = err.message;
  }
};

signupForm.onsubmit = async e => {
  e.preventDefault();
  const errBox = document.querySelector('#signup-error');
  errBox.textContent = '';
  const data = Object.fromEntries(new FormData(signupForm));
  try {
    const res = await fetch('/api/customer/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      credentials: 'include'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Account creation failed.');
    await claimLocalRefs();
    window.location.href = '/?status=signed_in';
  } catch (err) {
    errBox.textContent = err.message;
  }
};

/* Profile Update Form */
const profileForm = document.querySelector('#profile-form');
if (profileForm) {
  profileForm.onsubmit = async e => {
    e.preventDefault();
    const errBox = document.querySelector('#profile-error');
    const succBox = document.querySelector('#profile-success');
    errBox.textContent = '';
    succBox.hidden = true;
    const data = Object.fromEntries(new FormData(profileForm));
    try {
      const res = await fetch('/api/customer/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        credentials: 'include'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Profile update failed.');

      const fb = await initFirebase();
      const fbUid = fb?.auth?.currentUser?.uid;
      if (fbUid) {
        await saveUserProfile(fbUid, {
          ...currentProfile,
          displayName: data.name,
          location: data.location,
          phone: data.whatsapp
        }).catch(() => {});
      }

      succBox.hidden = false;
      setTimeout(() => { succBox.hidden = true; }, 3000);
      await refresh();
    } catch (err) {
      errBox.textContent = err.message;
    }
  };
}

refresh().catch(() => {
  showStatus('is-warn', 'warn', 'Could not load sign-in options. Please refresh the page.');
});
