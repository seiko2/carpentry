import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
];

let authInstance = null;
let providerInstance = null;
let initPromise = null;
let isSigningIn = false;
let cachedAccessToken = null;
let currentUser = null;
let isCheckingAuth = true;
let needsAuth = true;

const listeners = new Set();

function notify() {
  const snapshot = getAuthSnapshot();
  for (const fn of listeners) fn(snapshot);
}

export function getAuthSnapshot() {
  return {
    isCheckingAuth,
    needsAuth,
    user: currentUser,
    hasToken: Boolean(cachedAccessToken),
  };
}

export function subscribeGmailAuth(fn) {
  listeners.add(fn);
  fn(getAuthSnapshot());
  return () => listeners.delete(fn);
}

export async function initGmailAuth() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not load Google Workspace configuration.');
    const firebaseConfig = await res.json();
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    authInstance = getAuth(app);

    providerInstance = new GoogleAuthProvider();
    for (const scope of SCOPES) providerInstance.addScope(scope);
    providerInstance.setCustomParameters({ prompt: 'select_account' });

    await new Promise((resolve) => {
      let settled = false;
      onAuthStateChanged(authInstance, (user) => {
        if (user) {
          if (cachedAccessToken) {
            currentUser = user;
            needsAuth = false;
          } else if (!isSigningIn) {
            cachedAccessToken = null;
            currentUser = null;
            needsAuth = true;
          }
        } else {
          cachedAccessToken = null;
          currentUser = null;
          needsAuth = true;
        }
        isCheckingAuth = false;
        notify();
        if (!settled) {
          settled = true;
          resolve();
        }
      });
    });
  })().catch((err) => {
    initPromise = null;
    isCheckingAuth = false;
    needsAuth = true;
    notify();
    throw err;
  });
  return initPromise;
}

export async function gmailSignIn() {
  await initGmailAuth();
  try {
    isSigningIn = true;
    const result = await signInWithPopup(authInstance, providerInstance);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Gmail permission token.');
    }
    cachedAccessToken = credential.accessToken;
    currentUser = result.user;
    needsAuth = false;
    isCheckingAuth = false;
    notify();
    return { user: currentUser, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function gmailSignOut() {
  cachedAccessToken = null;
  currentUser = null;
  needsAuth = true;
  if (authInstance) {
    try { await signOut(authInstance); } catch {}
  }
  notify();
}

function expireToken() {
  cachedAccessToken = null;
  needsAuth = true;
  notify();
}

async function gmailApi(path, init = {}) {
  if (!cachedAccessToken) {
    expireToken();
    const err = new Error('Sign in with Google to connect Gmail.');
    err.status = 401;
    throw err;
  }
  const res = await fetch('/api/gmail/' + path, {
    ...init,
    headers: {
      Authorization: 'Bearer ' + cachedAccessToken,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    expireToken();
    const err = new Error(data.error || 'Gmail session expired. Please sign in again.');
    err.status = 401;
    throw err;
  }
  if (!res.ok) {
    throw new Error(data.error || 'Gmail request failed.');
  }
  return data;
}

export function listGmailMessages(query = '', pageToken = '') {
  const params = new URLSearchParams({ maxResults: '15' });
  if (query.trim()) params.set('q', query.trim());
  if (pageToken) params.set('pageToken', pageToken);
  return gmailApi('messages?' + params);
}

export function readGmailMessage(id) {
  return gmailApi('message?id=' + encodeURIComponent(id));
}

export function sendGmailMessage({ to, subject, body, threadId = '', confirmed = false }) {
  return gmailApi('send', {
    method: 'POST',
    body: JSON.stringify({ to, subject, body, threadId, confirmed }),
  });
}
