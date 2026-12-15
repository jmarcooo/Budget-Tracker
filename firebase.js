// ============================================================================
// Vault — Firebase Realtime Cloud Firestore Integration
// ============================================================================
// All financial data (accounts, transactions, goals, bills, activities) is
// synced in real time via Cloud Firestore with memory-only cache (no local
// IndexedDB persistence). Only the selected user profile lives in localStorage.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-analytics.js';
import {
  initializeFirestore,
  memoryLocalCache,
  collection,
  doc,
  onSnapshot,
  writeBatch,
  getDocs,
  getDocsFromServer,
  increment,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: 'AIzaSyBxM27LT-60orWqTspsFhOOtqCjBBBi4lw',
  authDomain: 'financial-app-19017.firebaseapp.com',
  projectId: 'financial-app-19017',
  storageBucket: 'financial-app-19017.firebasestorage.app',
  messagingSenderId: '819050790168',
  appId: '1:819050790168:web:87c50dec553a18eb5d726d',
  measurementId: 'G-L2ZHNKNNMY',
};

const COLLECTIONS = ['accounts', 'transactions', 'goals', 'bills', 'activities'];
const PIN_DOC_ID = '__vault_pin__';
const NOTE_DOC_PREFIX = '__vault_note__';
const BATCH_LIMIT = 450;

function isNoteDocItem(item) {
  return Boolean(item && (item.isNoteDoc === true || (typeof item.id === 'string' && item.id.startsWith(NOTE_DOC_PREFIX))));
}

const app = initializeApp(firebaseConfig);

// Initialize Analytics only when supported by the browser environment
let analytics = null;
isAnalyticsSupported()
  .then((supported) => {
    if (supported) {
      analytics = getAnalytics(app);
    }
  })
  .catch(() => {
    // Analytics unsupported or blocked; continue without error
  });

// Explicitly use memory-only cache so financial data never relies on local disk cache
const db = initializeFirestore(app, {
  localCache: memoryLocalCache(),
  experimentalAutoDetectLongPolling: true,
});

function sanitizePayload(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => sanitizePayload(item));
  if (typeof value === 'object') {
    // Preserve Firestore FieldValue sentinels (e.g. increment)
    if (value._methodName) return value;
    const cleaned = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = sanitizePayload(v);
      }
    }
    return cleaned;
  }
  return value;
}

function normalizeDocData(docSnap) {
  const raw = docSnap.data() || {};
  const normalized = { id: docSnap.id };
  for (const [key, val] of Object.entries(raw)) {
    if (val && typeof val.toDate === 'function') {
      normalized[key] = val.toDate();
    } else if (
      (key === 'date' || key === 'createdAt' || key === 'updatedAt' || key === 'paidAt') &&
      typeof val === 'string' &&
      val.length > 0
    ) {
      const parsed = new Date(val);
      normalized[key] = Number.isNaN(parsed.getTime()) ? val : parsed;
    } else {
      normalized[key] = val;
    }
  }
  return normalized;
}

/**
 * Subscribe to all Vault Firestore collections in real time.
 * @param {object} handlers
 * @param {(name: string, items: Array<object>) => void} handlers.onCollection
 * @param {(hash: string | null) => void} [handlers.onPinHash]
 * @param {(name: string, error: Error) => void} handlers.onError
 * @returns {() => void} unsubscribe function
 */
function subscribeAll({ onCollection, onPinHash, onError }) {
  const unsubscribers = COLLECTIONS.map((name) => {
    const colRef = collection(db, name);
    return onSnapshot(
      colRef,
      (snapshot) => {
        const items = snapshot.docs.map(normalizeDocData);
        if (name === 'activities') {
          const pinDoc = items.find((d) => d.id === PIN_DOC_ID);
          if (onPinHash) onPinHash(pinDoc?.pinHash || null);
          const noteItems = items.filter((d) => d.id !== PIN_DOC_ID && isNoteDocItem(d));
          const activityItems = items.filter((d) => d.id !== PIN_DOC_ID && !isNoteDocItem(d));
          onCollection('notes', noteItems);
          onCollection(name, activityItems);
        } else {
          onCollection(name, items);
        }
      },
      (error) => {
        if (onError) onError(name, error);
      }
    );
  });

  return () => {
    unsubscribers.forEach((unsub) => {
      try {
        unsub();
      } catch {
        // Ignore cleanup errors
      }
    });
  };
}

/**
 * Atomically commit one or more Firestore operations (set, update, delete).
 * Automatically chunks into batches of <= 450 operations when needed.
 * @param {Array<{ type: 'set'|'update'|'delete', collection: string, id: string, data?: object }>} operations
 */
async function commitOperations(operations) {
  if (!Array.isArray(operations) || operations.length === 0) return;

  for (let i = 0; i < operations.length; i += BATCH_LIMIT) {
    const chunk = operations.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(db);

    for (const op of chunk) {
      const ref = doc(db, op.collection, op.id);
      if (op.type === 'set') {
        batch.set(ref, sanitizePayload(op.data));
      } else if (op.type === 'update') {
        batch.update(ref, sanitizePayload(op.data));
      } else if (op.type === 'delete') {
        batch.delete(ref);
      }
    }

    await batch.commit();
  }
}

/**
 * Delete all financial documents across all Vault collections in Cloud Firestore
 * while preserving the shared app PIN document.
 */
async function clearAllCollections() {
  const deleteOps = [];
  for (const name of COLLECTIONS) {
    const snap = await getDocs(collection(db, name));
    snap.docs.forEach((d) => {
      if (name === 'activities' && d.id === PIN_DOC_ID) return;
      deleteOps.push({ type: 'delete', collection: name, id: d.id });
    });
  }
  await commitOperations(deleteOps);
}

/**
 * Fetch fresh snapshots directly from Firestore servers (bypassing cache)
 * for pull-to-refresh verification.
 */
async function refreshFromServer() {
  const results = {};
  let pinHash = null;

  await Promise.all(
    COLLECTIONS.map(async (name) => {
      const snap = await getDocsFromServer(collection(db, name));
      const items = snap.docs.map(normalizeDocData);
      if (name === 'activities') {
        const pinDoc = items.find((d) => d.id === PIN_DOC_ID);
        pinHash = pinDoc?.pinHash || null;
        results.notes = items.filter((d) => d.id !== PIN_DOC_ID && isNoteDocItem(d));
        results[name] = items.filter((d) => d.id !== PIN_DOC_ID && !isNoteDocItem(d));
      } else {
        results[name] = items;
      }
    })
  );

  return { collections: results, pinHash };
}

window.VaultFirebase = {
  app,
  db,
  get analytics() {
    return analytics;
  },
  collections: COLLECTIONS,
  PIN_DOC_ID,
  NOTE_DOC_PREFIX,
  increment,
  subscribeAll,
  refreshFromServer,
  commitOperations,
  clearAllCollections,
};

window.dispatchEvent(new CustomEvent('vault-firebase-ready'));
