// Modular Firebase Client & Profile Manager for DVD Furniture Workshop
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  collection,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  limit
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

let app = null;
let auth = null;
let db = null;
let googleProvider = null;
let initialized = false;

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
};

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firebase connection: Client is offline or database initializing.');
    }
  }
}

export async function initFirebase() {
  if (initialized) return { app, auth, db, googleProvider };
  try {
    const res = await fetch('/firebase-applet-config.json');
    if (!res.ok) throw new Error('Could not load firebase-applet-config.json');
    const config = await res.json();
    app = getApps().length ? getApp() : initializeApp(config);
    auth = getAuth(app);
    db = getFirestore(app, config.firestoreDatabaseId);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    initialized = true;
    testConnection();
    return { app, auth, db, googleProvider };
  } catch (err) {
    console.error('Firebase initialization failed:', err);
    return null;
  }
}

// Client-side image crop & compression to high-fidelity 256x256 WebP avatar
export async function resizeAndCompressAvatar(file, size = 256, quality = 0.85) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      return reject(new Error('Choose a valid JPG, PNG, or WebP photo.'));
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not parse image.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas context unavailable.'));

        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

        let dataUrl = canvas.toDataURL('image/webp', quality);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function waitForAuthReady() {
  return new Promise(resolve => {
    if (!auth) return resolve(null);
    if (auth.currentUser) return resolve(auth.currentUser);
    const unsubscribe = onAuthStateChanged(auth, user => {
      unsubscribe();
      resolve(user);
    });
    setTimeout(() => {
      unsubscribe();
      resolve(auth.currentUser);
    }, 900);
  });
}

export async function getCurrentIdToken() {
  await initFirebase();
  const user = await waitForAuthReady();
  if (!user) return null;
  return user.getIdToken();
}

export async function establishServerSession(idToken) {
  if (!idToken) return null;
  const res = await fetch('/api/customer/firebase-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ idToken })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Could not start workshop session.');
  }
  return res.json();
}

// Fetch user profile from Firestore users/{uid} with Auth Gate
export async function getUserProfile(uid) {
  if (!db || !uid) return null;
  await waitForAuthReady();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }
  const path = 'users/' + uid;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      return snap.data();
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

// Save or update user profile in Firestore users/{uid} with Auth Gate
export async function saveUserProfile(uid, profileData) {
  if (!db || !uid) return profileData;
  await waitForAuthReady();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    return profileData;
  }
  const path = 'users/' + uid;
  try {
    const userRef = doc(db, 'users', uid);
    const existing = await getDoc(userRef).catch(() => null);
    const payload = {
      uid,
      displayName: String(profileData.displayName || profileData.name || 'Workshop Client').slice(0, 120),
      email: String(profileData.email || auth.currentUser.email || '').slice(0, 160),
      phone: String(profileData.phone || profileData.whatsapp || '').slice(0, 40),
      location: String(profileData.location || '').slice(0, 160),
      avatarUrl: String(profileData.avatarUrl || '').slice(0, 150000),
      updatedAt: new Date().toISOString()
    };
    if (!existing || !existing.exists()) {
      payload.createdAt = new Date().toISOString();
      await setDoc(userRef, payload);
    } else {
      await updateDoc(userRef, payload);
    }
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return null;
  }
}

export async function syncUserOrderToFirestore(uid, orderData) {
  if (!db || !uid || !orderData?.orderRef) return null;
  await waitForAuthReady();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }
  const docId = String(orderData.orderRef).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!docId) return null;
  const path = `users/${uid}/orders/${docId}`;
  try {
    const ref = doc(db, 'users', uid, 'orders', docId);
    const payload = {
      orderRef: String(orderData.orderRef).slice(0, 64),
      quoteRef: String(orderData.quoteRef || '').slice(0, 64),
      orderId: Number.isSafeInteger(Number(orderData.orderId)) ? Number(orderData.orderId) : null,
      status: String(orderData.status || 'pending').slice(0, 32),
      description: String(orderData.description || '').slice(0, 1000),
      total: Number.isSafeInteger(Math.round(Number(orderData.total || 0))) ? Math.max(0, Math.round(Number(orderData.total || 0))) : 0,
      paid: Number.isSafeInteger(Math.round(Number(orderData.paid || 0))) ? Math.max(0, Math.round(Number(orderData.paid || 0))) : 0,
      fulfilment: String(orderData.fulfilment || 'custom').slice(0, 40),
      adminReply: String(orderData.adminReply || '').slice(0, 800),
      adminReplyAt: String(orderData.adminReplyAt || '').slice(0, 64),
      createdAt: String(orderData.createdAt || new Date().toISOString()).slice(0, 64),
      updatedAt: new Date().toISOString()
    };
    await setDoc(ref, payload, { merge: true });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return null;
  }
}

export async function getUserOrdersFromFirestore(uid) {
  if (!db || !uid) return [];
  await waitForAuthReady();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    return [];
  }
  const path = `users/${uid}/orders`;
  try {
    const q = query(collection(db, 'users', uid, 'orders'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function syncUserNotificationToFirestore(uid, notif) {
  if (!db || !uid || !notif?.id) return null;
  await waitForAuthReady();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    return null;
  }
  const docId = String(notif.id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!docId) return null;
  const path = `users/${uid}/notifications/${docId}`;
  try {
    const ref = doc(db, 'users', uid, 'notifications', docId);
    const rawOrderId = notif.orderId ?? notif.order_id;
    const payload = {
      id: docId,
      kind: String(notif.kind || 'status_change').slice(0, 32),
      title: String(notif.title || 'Workshop update').slice(0, 160),
      message: String(notif.message || 'Status updated').slice(0, 1000),
      orderRef: String(notif.orderRef ?? notif.order_ref ?? '').slice(0, 64),
      quoteRef: String(notif.quoteRef ?? notif.quote_ref ?? '').slice(0, 64),
      orderId: rawOrderId != null && Number.isSafeInteger(Number(rawOrderId)) ? Number(rawOrderId) : null,
      read: Boolean(notif.read),
      createdAt: String(notif.createdAt ?? notif.created ?? new Date().toISOString()).slice(0, 64)
    };
    await setDoc(ref, payload, { merge: true });
    return payload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return null;
  }
}

export async function markFirestoreNotificationRead(uid, notifId) {
  if (!db || !uid || !notifId) return;
  await waitForAuthReady();
  if (!auth?.currentUser || auth.currentUser.uid !== uid) return;
  const docId = String(notifId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (!docId) return;
  try {
    const ref = doc(db, 'users', uid, 'notifications', docId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { read: true });
    }
  } catch (err) {
    console.warn('Could not mark Firestore notification read:', err);
  }
}

export function subscribeUserNotifications(uid, onUpdate) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) {
    return () => {};
  }
  const path = `users/${uid}/notifications`;
  const q = query(collection(db, 'users', uid, 'notifications'), limit(40));
  return onSnapshot(
    q,
    snap => onUpdate(snap.docs.map(d => d.data())),
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {}
    }
  );
}

export function subscribeUserOrders(uid, onUpdate) {
  if (!db || !uid || !auth?.currentUser || auth.currentUser.uid !== uid) {
    return () => {};
  }
  const path = `users/${uid}/orders`;
  const q = query(collection(db, 'users', uid, 'orders'), limit(50));
  return onSnapshot(
    q,
    snap => onUpdate(snap.docs.map(d => d.data())),
    err => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {}
    }
  );
}

// Sign in with Google using Firebase Auth popup + establish server session cookie
export async function signInWithGoogle() {
  const fb = await initFirebase();
  if (!fb) throw new Error('Firebase is not initialized.');
  const result = await signInWithPopup(fb.auth, fb.googleProvider);
  const user = result.user;
  if (!user) throw new Error('Google sign-in was cancelled.');

  const idToken = await user.getIdToken();
  await establishServerSession(idToken);

  const profile = {
    uid: user.uid,
    displayName: user.displayName || 'Google Customer',
    email: user.email || '',
    avatarUrl: user.photoURL || '',
    phone: user.phoneNumber || '',
    location: ''
  };
  await saveUserProfile(user.uid, profile).catch(() => null);
  return { user, profile };
}

export async function signOutFirebase() {
  if (auth) {
    await signOut(auth).catch(() => {});
  }
}
