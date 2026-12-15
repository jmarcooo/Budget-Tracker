// ============================================================================
// Vault — Budget Tracker (Real-Time Firebase Firestore + Local User Profile)
// ============================================================================
// NOTE: All financial data (accounts, transactions, goals, bills, activities)
// is synced live from Cloud Firestore via real-time onSnapshot listeners —
// never stored or read from local storage. Only the selected user profile
// ('marco' | 'chai') is stored locally on the device.

const SELECTED_USER_STORAGE_KEY = 'vault_selected_user';

const MEMBER_PROFILES = {
  marco: {
    name: 'Marco',
    initial: 'M',
    bgClass: 'bg-gradient-to-br from-[#4a5a7b] to-[#294c6f] text-white',
  },
  chai: {
    name: 'Chai',
    initial: 'C',
    bgClass: 'bg-gradient-to-br from-[#00895c] to-[#006e49] text-white',
  },
};

function renderMemberAvatar(memberId, classes = 'w-8 h-8 rounded-full text-[13px]') {
  const profile = MEMBER_PROFILES[memberId];
  if (!profile) {
    return `<span class="${classes} bg-slate-200 text-slate-600 font-bold inline-flex items-center justify-center shrink-0 select-none">?</span>`;
  }
  return `<span aria-label="${profile.name}" class="${classes} ${profile.bgClass} font-bold inline-flex items-center justify-center shrink-0 select-none">${profile.initial}</span>`;
}

function loadSavedUser() {
  try {
    const saved = window.localStorage.getItem(SELECTED_USER_STORAGE_KEY);
    return saved === 'marco' || saved === 'chai' ? saved : null;
  } catch {
    return null;
  }
}

function saveSelectedUser(userId) {
  try {
    if (userId === 'marco' || userId === 'chai') {
      window.localStorage.setItem(SELECTED_USER_STORAGE_KEY, userId);
    }
  } catch {
    // Ignore storage failures (e.g., restricted private browsing)
  }
}

const CATEGORY_META = {
  // Income
  salary_primary: { label: 'Primary Salary', icon: 'briefcase', bg: '#e0faee', color: '#006e49' },
  salary_side: { label: 'Side-Project Revenue', icon: 'sparkles', bg: '#d1ddf8', color: '#294c6f' },
  other_income: { label: 'Other Income', icon: 'arrow-down-left', bg: '#e0faee', color: '#006e49' },
  // Expense
  food: { label: 'Food & Dining', icon: 'utensils', bg: '#e0faee', color: '#006e49', chartColor: '#006e49' },
  groceries: { label: 'Groceries', icon: 'shopping-cart', bg: '#dcfce7', color: '#15803d', chartColor: '#16a34a' },
  transport: { label: 'Transportation', icon: 'car', bg: '#fbdfb7', color: '#a86500', chartColor: '#a86500' },
  shopping: { label: 'Shopping', icon: 'shopping-bag', bg: '#fbe7e6', color: '#c93b32', chartColor: '#c93b32' },
  bills: { label: 'Bills & Utilities', icon: 'zap', bg: '#fff3cd', color: '#b97a00', chartColor: '#d97706' },
  entertainment: { label: 'Entertainment', icon: 'film', bg: '#ede9fe', color: '#6d28d9', chartColor: '#7c3aed' },
  rent: { label: 'Rent / Mortgage', icon: 'home', bg: '#fbe7e6', color: '#b91c1c', chartColor: '#b91c1c' },
  travel: { label: 'Travel', icon: 'plane', bg: '#e0f2fe', color: '#0369a1', chartColor: '#0284c7' },
  gifts: { label: 'Gifts', icon: 'gift', bg: '#fce7f3', color: '#be185d', chartColor: '#db2777' },
  hobbies: { label: 'Hobbies', icon: 'gamepad-2', bg: '#d1ddf8', color: '#4a5a7b', chartColor: '#4a5a7b' },
};

const ACCOUNT_TYPE_LABELS = {
  savings: 'Savings Account',
  wallet: 'E-Wallet',
  cash: 'Cash',
  credit: 'Credit Card',
};

const GOAL_ICON_THEMES = {
  shield: { bg: '#e0faee', color: '#006e49', bar: '#006e49' },
  plane: { bg: '#d1ddf8', color: '#4a5a7b', bar: '#4a5a7b' },
  car: { bg: '#fbdfb7', color: '#613601', bar: '#a86500' },
  laptop: { bg: '#d1ddf8', color: '#294c6f', bar: '#00895c' },
  home: { bg: '#fbe7e6', color: '#c93b32', bar: '#c93b32' },
  'piggy-bank': { bg: '#a3f3cc', color: '#006e49', bar: '#00895c' },
  gift: { bg: '#ede9fe', color: '#6d28d9', bar: '#7c3aed' },
};

const PRIORITY_LABELS = {
  high: { text: 'High Priority', bg: '#ebd1b3', color: '#784d12' },
  long: { text: 'Long Term', bg: '#d1ddf8', color: '#1c3f60' },
  short: { text: 'Short Term', bg: '#b7efd7', color: '#00472f' },
};

const BILL_FREQUENCY_META = {
  monthly: { label: 'Monthly', repeating: true, defaultCount: 12, unitSingular: 'month', unitPlural: 'months' },
  biweekly: { label: 'Bi-weekly', repeating: true, defaultCount: 12, unitSingular: 'payment', unitPlural: 'payments' },
  weekly: { label: 'Weekly', repeating: true, defaultCount: 12, unitSingular: 'week', unitPlural: 'weeks' },
  quarterly: { label: 'Quarterly', repeating: true, defaultCount: 4, unitSingular: 'quarter', unitPlural: 'quarters' },
  annual: { label: 'Annually', repeating: true, defaultCount: 3, unitSingular: 'year', unitPlural: 'years' },
  oneoff: { label: 'One-time', repeating: false, defaultCount: 1, unitSingular: 'bill', unitPlural: 'bills' },
};

const ACTIVITY_PAGE_SIZE = 10;

// View-state container hydrated strictly from real-time Firebase snapshots
// (only activeUser is persisted locally on the device).
function createInitialState() {
  return {
    activeUser: loadSavedUser(), // 'marco' | 'chai' | null
    accounts: [],
    selectedAccountId: 'all',
    accountFilter: 'all',
    activeEditAccountId: null,
    activeEditTxId: null,
    activeDeleteTxId: null,
    transactions: [],
    goals: [],
    goalContributionsCount: 0,
    goalFilter: 'all',
    activities: [],
    activityFilter: 'all',
    activityMonth: 'all', // 'all' or 'YYYY-MM'
    activitySearch: '',
    activityVisibleCount: ACTIVITY_PAGE_SIZE,
    dashboardTxSearch: '',
    bills: [],
    billFilter: 'all', // 'all' | 'unpaid' | 'overdue' | 'paid' | 'shared'
    billMonth: getMonthKey(new Date()), // 'YYYY-MM' (defaults to current month) or 'all'
    activePayBillId: null,
    activeDeleteBillId: null,
    activeEditBillId: null,
    pendingBillEdit: null,
    analyticsRange: 6,
    spendingScope: 'all', // 'all' | 'shared'
    calendarYear: new Date().getFullYear(),
    calendarMonth: new Date().getMonth(),
    calendarSelectedDate: getTodayDateInputValue(),
    notes: [],
    notesFilter: 'all', // 'all' | 'pinned' | 'note' | 'checklist'
    notesSearch: '',
    activeEditNoteId: null,
    activeDeleteNoteId: null,
    noteModalMode: 'note', // 'note' | 'checklist'
    noteModalColor: 'white',
    noteModalPinned: false,
    noteModalChecklist: [],
    currentPage: 'dashboard',
    trackType: 'expense',
    activeGoalDepositId: null,
    activeEditGoalId: null,
    activePayCreditCardId: null,
    returnToTrackAfterAddAccount: false,
  };
}

const APP_SHELL_CACHE_VERSION = 'vault-app-shell-v20';

let state = createInitialState();
let toastTimer = null;
let firebaseUnsubscribe = null;
let firebaseLoadedCollections = new Set();
let isInitialFirebaseSynced = false;
let isRefreshingView = false;
let isSkeletonShown = false;
const loadedPageHtml = {};

// ============================================================================
// Real-Time Firebase Sync Engine
// ============================================================================

function getFirebaseClient() {
  if (!window.VaultFirebase) {
    throw new Error('Firebase is still initializing. Please try again in a moment.');
  }
  return window.VaultFirebase;
}

function updateFirebaseStatusBanner(mode, message = '') {
  const banner = document.getElementById('firebase-status-banner');
  const icon = document.getElementById('firebase-status-icon');
  const text = document.getElementById('firebase-status-text');
  const retryBtn = document.getElementById('firebase-status-retry');
  if (!banner) return;

  if (mode === 'synced') {
    banner.classList.add('hidden');
    return;
  }

  banner.classList.remove('hidden');
  if (mode === 'error') {
    banner.className =
      'shrink-0 px-4 py-2 text-[11px] font-semibold flex items-center justify-between gap-2 bg-[#fbe7e6] text-[#c93b32] border-b border-[#f5c2bf]';
    if (icon) {
      icon.setAttribute('data-lucide', 'wifi-off');
      icon.className = 'w-3.5 h-3.5 shrink-0';
    }
    if (text) text.textContent = message || 'Unable to sync with Firebase.';
    retryBtn?.classList.remove('hidden');
  } else {
    banner.className =
      'shrink-0 px-4 py-2 text-[11px] font-semibold flex items-center justify-between gap-2 bg-[#eaf1fb] text-[#1c3f60] border-b border-[#d1ddf8]';
    if (icon) {
      icon.setAttribute('data-lucide', 'loader-2');
      icon.className = 'w-3.5 h-3.5 animate-spin shrink-0';
    }
    if (text) text.textContent = message || 'Syncing live data from Firebase...';
    retryBtn?.classList.add('hidden');
  }
  refreshIcons();
}

function formatFirebaseError(err) {
  const code = err?.code || '';
  if (code === 'permission-denied') {
    return 'Firestore permission denied — check Security Rules in Firebase Console.';
  }
  if (code === 'not-found' || code === 'failed-precondition') {
    return 'Cloud Firestore database not enabled yet in Firebase Console.';
  }
  if (code === 'unavailable') {
    return 'Offline — waiting for Firebase connection...';
  }
  return err?.message || 'Could not sync with Firebase.';
}

async function commitFirestoreOps(operations, errorElId = null) {
  try {
    const fb = getFirebaseClient();
    await fb.commitOperations(operations);
    return true;
  } catch (err) {
    console.error('Firebase write failed:', err);
    const msg = formatFirebaseError(err);
    if (errorElId) showFormError(errorElId, msg);
    showToast(msg);
    return false;
  }
}

const activeSubmitLocks = new Set();

/**
 * Guard an async form/action handler against rapid double-taps by locking
 * the action key and disabling the trigger button with a loading spinner
 * until the Firestore commit finishes.
 */
async function runWithSubmitLock(lockKey, buttonSelector, loadingLabel, fn) {
  if (activeSubmitLocks.has(lockKey)) return;
  activeSubmitLocks.add(lockKey);

  const btn =
    typeof buttonSelector === 'string'
      ? document.querySelector(buttonSelector)
      : buttonSelector;
  const origHtml = btn ? btn.innerHTML : null;
  const origDisabled = btn ? btn.disabled : false;

  if (btn) {
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.classList.add('opacity-60', 'cursor-not-allowed', 'pointer-events-none');
    btn.innerHTML = `<span class="inline-flex items-center justify-center gap-2"><span class="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"></span><span>${escapeHtml(loadingLabel)}</span></span>`;
  }

  try {
    return await fn();
  } finally {
    if (btn) {
      btn.disabled = origDisabled;
      btn.removeAttribute('aria-busy');
      btn.classList.remove('opacity-60', 'cursor-not-allowed', 'pointer-events-none');
      if (origHtml !== null) btn.innerHTML = origHtml;
    }
    activeSubmitLocks.delete(lockKey);
  }
}

function toTimestampMs(value) {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function applyRealtimeCollection(name, items) {
  if (name === 'accounts') {
    state.accounts = [...items].sort((a, b) => toTimestampMs(a.createdAt) - toTimestampMs(b.createdAt));
    if (state.selectedAccountId !== 'all' && !getVisibleAccountById(state.selectedAccountId)) {
      state.selectedAccountId = 'all';
    }
    syncOwnerSelects();
    syncAccountSelects();
    renderSavingsDrawer();
  } else if (name === 'transactions') {
    state.transactions = [...items].sort((a, b) => toTimestampMs(b.date) - toTimestampMs(a.date));
  } else if (name === 'goals') {
    state.goals = [...items]
      .map((g) => ({
        ...g,
        contributions: g.contributions || { marco: 0, chai: 0 },
      }))
      .sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
    state.goalContributionsCount = state.goals.reduce((sum, g) => sum + (Number(g.depositCount) || 0), 0);
  } else if (name === 'bills') {
    state.bills = [...items].sort((a, b) => {
      const dueCmp = (a.dueDate || '').localeCompare(b.dueDate || '');
      if (dueCmp !== 0) return dueCmp;
      return (a.occurrenceIndex || 0) - (b.occurrenceIndex || 0);
    });
  } else if (name === 'activities') {
    state.activities = [...items].sort((a, b) => toTimestampMs(b.date) - toTimestampMs(a.date));
  } else if (name === 'notes') {
    state.notes = sortNotesList(items);
  }

  if (name !== 'notes') {
    firebaseLoadedCollections.add(name);
  }
  if (firebaseLoadedCollections.size >= 5) {
    isInitialFirebaseSynced = true;
    updateFirebaseStatusBanner('synced');
  }

  if (isInitialFirebaseSynced && !isRefreshingView) {
    mountActivePageHtmlIfNeeded();
    renderCurrentPage();
  }
}

function startFirebaseRealtimeSync() {
  if (!window.VaultFirebase) {
    updateFirebaseStatusBanner('connecting', 'Connecting to Firebase...');
    return;
  }

  if (firebaseUnsubscribe) {
    firebaseUnsubscribe();
    firebaseUnsubscribe = null;
  }

  firebaseLoadedCollections = new Set();
  if (!isInitialFirebaseSynced) {
    updateFirebaseStatusBanner('connecting', 'Syncing live data from Firebase...');
  }

  firebaseUnsubscribe = window.VaultFirebase.subscribeAll({
    onCollection: (name, items) => {
      applyRealtimeCollection(name, items);
    },
    onPinHash: (pinHash) => {
      activePinHash = pinHash || DEFAULT_APP_PIN_HASH;
    },
    onError: (name, error) => {
      console.error(`Firestore real-time error (${name}):`, error);
      isInitialFirebaseSynced = true;
      mountActivePageHtmlIfNeeded();
      renderCurrentPage();
      updateFirebaseStatusBanner('error', formatFirebaseError(error));
    },
  });
}

function retryFirebaseSync() {
  startFirebaseRealtimeSync();
}

// ============================================================================
// Active User Selection & Header Profile
// ============================================================================

function openUserPicker(allowClose = false) {
  const overlay = document.getElementById('user-picker-overlay');
  const closeBtn = document.getElementById('user-picker-close-btn');
  const heading = document.getElementById('user-picker-heading');
  const subtext = document.getElementById('user-picker-subtext');
  if (!overlay) return;

  const canClose = allowClose && Boolean(state.activeUser);
  closeBtn?.classList.toggle('hidden', !canClose);

  if (heading) heading.textContent = state.activeUser ? 'Switch Profile' : "Who's using Vault?";
  if (subtext) {
    subtext.textContent = state.activeUser
      ? 'Switch active user without losing your current session.'
      : 'Choose your profile to start tracking.';
  }

  ['marco', 'chai'].forEach((id) => {
    const card = document.getElementById(`user-card-${id}`);
    const badge = document.getElementById(`user-active-badge-${id}`);
    const isActive = state.activeUser === id;
    if (card) {
      card.classList.toggle('border-[#006e49]', isActive);
      card.classList.toggle('border-slate-100', !isActive);
    }
    badge?.classList.toggle('hidden', !isActive);
  });

  overlay.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
  refreshIcons();
}

function closeUserPicker() {
  if (!state.activeUser) return;
  const overlay = document.getElementById('user-picker-overlay');
  if (!overlay) return;
  overlay.classList.add('opacity-0', 'pointer-events-none');
  setTimeout(() => {
    if (state.activeUser) overlay.classList.add('hidden');
  }, 250);
}

function selectActiveUser(userId) {
  if (userId !== 'marco' && userId !== 'chai') return;
  const wasSelected = Boolean(state.activeUser);
  const changed = state.activeUser !== userId;
  state.activeUser = userId;
  saveSelectedUser(userId);
  if (state.selectedAccountId !== 'all' && !getVisibleAccountById(state.selectedAccountId)) {
    state.selectedAccountId = 'all';
  }
  renderHeaderUser();
  syncOwnerSelects();
  syncAccountSelects();
  renderSavingsDrawer();
  renderCurrentPage();
  closeUserPicker();
  if (changed) {
    const label = getMemberLabel(userId);
    showToast(wasSelected ? `Switched to ${label}` : `Welcome, ${label}!`);
  }
}

function renderHeaderUser() {
  const btn = document.getElementById('header-user-trigger');
  if (!btn) return;

  if (!state.activeUser) {
    btn.title = 'Select user';
    btn.innerHTML = `<i data-lucide="user" class="w-4 h-4 text-slate-500"></i>`;
  } else {
    const label = getMemberLabel(state.activeUser);
    btn.title = `Signed in as ${label} (click to switch)`;
    btn.innerHTML = renderMemberAvatar(
      state.activeUser,
      'w-8 h-8 rounded-full text-[13px] border-2 border-white shadow-sm ring-1 ring-[#006e49]/30'
    );
  }
  refreshIcons();
}

// ============================================================================
// Formatting & Utilities
// ============================================================================

function generateId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(amount, showDecimals = true) {
  const num = Number(amount) || 0;
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-PH', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return `${num < 0 ? '-' : ''}₱${formatted}`;
}

function formatCompactCurrency(amount) {
  const num = Number(amount) || 0;
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}₱${(abs / 1_000).toFixed(1)}k`;
  return `${sign}₱${abs.toLocaleString('en-PH', { maximumFractionDigits: 0 })}`;
}

function formatTimestamp(date) {
  const d = date instanceof Date ? date : new Date(date);
  const now = new Date();
  const diffSec = Math.floor((now - d) / 1000);
  if (diffSec < 60) return 'Just now';
  const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return `Today, ${timeStr}`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + `, ${timeStr}`;
}

function getCurrentMonthYearLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function getMemberLabel(member) {
  if (member === 'marco') return 'Marco';
  if (member === 'chai') return 'Chai';
  return 'Both';
}

function showToast(message) {
  const toast = document.getElementById('app-toast');
  const textEl = document.getElementById('app-toast-text');
  if (!toast || !textEl) return;
  textEl.textContent = message;
  toast.classList.remove('opacity-0', 'translate-y-2', 'pointer-events-none');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-2', 'pointer-events-none');
  }, 2400);
}

function showFormError(elId, msg) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function refreshIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// ============================================================================
// Modal & Drawer Helpers
// ============================================================================

function openSheet(modalId, backdropId) {
  const modal = document.getElementById(modalId);
  const backdrop = document.getElementById(backdropId);
  if (!modal || !backdrop) return;
  modal.classList.remove('invisible', 'pointer-events-none');
  modal.classList.remove('translate-y-full');
  backdrop.classList.remove('opacity-0', 'pointer-events-none');
}

function closeSheet(modalId, backdropId) {
  const modal = document.getElementById(modalId);
  const backdrop = document.getElementById(backdropId);
  if (!modal || !backdrop) return;
  modal.classList.add('translate-y-full', 'pointer-events-none');
  backdrop.classList.add('opacity-0', 'pointer-events-none');
  setTimeout(() => {
    if (modal.classList.contains('translate-y-full')) {
      modal.classList.add('invisible');
    }
  }, 300);
}

function isSheetOpen(modalId) {
  const modal = document.getElementById(modalId);
  return modal ? !modal.classList.contains('translate-y-full') : false;
}

function toggleSavingsDrawer() {
  if (isSheetOpen('savings-drawer')) {
    closeSheet('savings-drawer', 'savings-drawer-backdrop');
  } else {
    renderSavingsDrawer();
    openSheet('savings-drawer', 'savings-drawer-backdrop');
  }
}

function toggleAddAccountModal() {
  if (isSheetOpen('add-account-modal')) {
    closeSheet('add-account-modal', 'add-account-modal-backdrop');
    state.returnToTrackAfterAddAccount = false;
  } else {
    showFormError('add-account-error', '');
    syncOwnerSelects();
    syncAccountFormForType('add');
    openSheet('add-account-modal', 'add-account-modal-backdrop');
    setTimeout(() => document.getElementById('account-name-input')?.focus(), 180);
  }
}

function openAddAccountFromDrawer() {
  closeSheet('savings-drawer', 'savings-drawer-backdrop');
  toggleAddAccountModal();
}

function openAddAccountFromTrack() {
  state.returnToTrackAfterAddAccount = true;
  closeSheet('track-modal', 'track-modal-backdrop');
  toggleAddAccountModal();
}

function resetTrackDateToToday() {
  const dateInput = document.getElementById('track-date-input');
  if (dateInput) dateInput.value = getTodayDateInputValue();
}

function toggleTrackModal() {
  if (isSheetOpen('track-modal')) {
    closeSheet('track-modal', 'track-modal-backdrop');
  } else {
    showFormError('track-error', '');
    syncAccountSelects();
    resetTrackDateToToday();
    const memberSel = document.getElementById('track-member-select');
    if (memberSel && state.activeUser) memberSel.value = state.activeUser;
    openSheet('track-modal', 'track-modal-backdrop');
  }
}

function openTrackModalWithType(type) {
  setTrackType(type);
  showFormError('track-error', '');
  syncAccountSelects();
  resetTrackDateToToday();
  // Pre-select currently active account on dashboard if a specific visible one is selected
  const select = document.getElementById('track-account-select');
  if (select && state.selectedAccountId !== 'all' && getVisibleAccountById(state.selectedAccountId)) {
    select.value = state.selectedAccountId;
  }
  const memberSel = document.getElementById('track-member-select');
  if (memberSel && state.activeUser) memberSel.value = state.activeUser;
  openSheet('track-modal', 'track-modal-backdrop');
}

function toggleTransferModal() {
  if (isSheetOpen('transfer-modal')) {
    closeSheet('transfer-modal', 'transfer-modal-backdrop');
  } else {
    showFormError('transfer-error', '');
    syncAccountSelects();
    const visibleAccounts = getVisibleAccounts();
    const needsEl = document.getElementById('transfer-needs-accounts');
    const fieldsEl = document.getElementById('transfer-form-fields');
    if (visibleAccounts.length < 2) {
      needsEl?.classList.remove('hidden');
      fieldsEl?.classList.add('hidden');
    } else {
      needsEl?.classList.add('hidden');
      fieldsEl?.classList.remove('hidden');
      const fromSel = document.getElementById('transfer-from-select');
      const toSel = document.getElementById('transfer-to-select');
      if (fromSel && toSel && visibleAccounts.length >= 2) {
        fromSel.value = visibleAccounts[0].id;
        toSel.value = visibleAccounts[1].id;
      }
    }
    openSheet('transfer-modal', 'transfer-modal-backdrop');
  }
}

function toggleNewGoalModal() {
  if (isSheetOpen('new-goal-modal')) {
    closeSheet('new-goal-modal', 'new-goal-modal-backdrop');
  } else {
    showFormError('new-goal-error', '');
    openSheet('new-goal-modal', 'new-goal-modal-backdrop');
    setTimeout(() => document.getElementById('goal-name-input')?.focus(), 180);
  }
}

function openGoalDepositModal(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;
  state.activeGoalDepositId = goalId;
  showFormError('goal-deposit-error', '');
  syncAccountSelects();

  const titleEl = document.getElementById('goal-deposit-title');
  if (titleEl) titleEl.textContent = `Deposit to ${goal.name}`;

  const contributorSel = document.getElementById('goal-deposit-contributor-select');
  if (contributorSel) {
    contributorSel.value = goal.isJoint ? 'split' : (state.activeUser || 'marco');
  }
  const amountInput = document.getElementById('goal-deposit-amount-input');
  if (amountInput) amountInput.value = '';

  openSheet('goal-deposit-modal', 'goal-deposit-modal-backdrop');
  setTimeout(() => amountInput?.focus(), 180);
}

function closeGoalDepositModal() {
  state.activeGoalDepositId = null;
  closeSheet('goal-deposit-modal', 'goal-deposit-modal-backdrop');
}

function toggleMoreDrawer() {
  if (isSheetOpen('more-drawer')) {
    closeSheet('more-drawer', 'more-drawer-backdrop');
  } else {
    openSheet('more-drawer', 'more-drawer-backdrop');
  }
}

function formatDateInputValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayDateInputValue() {
  return formatDateInputValue(new Date());
}

function onBillFrequencyChange() {
  const freqSel = document.getElementById('bill-frequency-select');
  const countInput = document.getElementById('bill-repeat-count-input');
  if (freqSel && countInput) {
    const meta = BILL_FREQUENCY_META[freqSel.value] || BILL_FREQUENCY_META.oneoff;
    countInput.value = meta.defaultCount;
  }
  updateBillRepeatHint();
}

function updateBillRepeatHint() {
  const freqSel = document.getElementById('bill-frequency-select');
  const wrapper = document.getElementById('bill-repeat-wrapper');
  const countInput = document.getElementById('bill-repeat-count-input');
  const unitEl = document.getElementById('bill-repeat-unit');
  const hintText = document.getElementById('bill-repeat-hint-text');
  const dueInput = document.getElementById('bill-due-input');
  if (!freqSel || !wrapper || !hintText) return;

  const freq = freqSel.value;
  const meta = BILL_FREQUENCY_META[freq] || BILL_FREQUENCY_META.oneoff;
  if (!meta.repeating) {
    wrapper.classList.add('hidden');
    return;
  }

  wrapper.classList.remove('hidden');
  const rawCount = parseInt(countInput?.value || meta.defaultCount, 10);
  const count = Number.isNaN(rawCount) ? meta.defaultCount : Math.max(1, Math.min(60, rawCount));

  if (unitEl) {
    unitEl.textContent = count === 1 ? meta.unitSingular : meta.unitPlural;
  }

  const startStr = dueInput?.value || getTodayDateInputValue();
  const dates = generateBillDueDates(startStr, freq, count);
  if (dates.length === 1) {
    hintText.textContent = `Schedules 1 bill on ${formatShortDate(dates[0])}.`;
  } else {
    hintText.textContent = `Schedules ${dates.length} ${meta.label.toLowerCase()} bills (${formatShortDate(dates[0])} – ${formatShortDate(dates[dates.length - 1])}). Amounts can be edited per month anytime.`;
  }
}

function formatShortDate(dateStr) {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function toggleAddBillModal() {
  if (isSheetOpen('add-bill-modal')) {
    closeSheet('add-bill-modal', 'add-bill-modal-backdrop');
  } else {
    showFormError('add-bill-error', '');
    const dueInput = document.getElementById('bill-due-input');
    if (dueInput && !dueInput.value) dueInput.value = getTodayDateInputValue();
    const memberSel = document.getElementById('bill-member-select');
    if (memberSel && state.activeUser) memberSel.value = state.activeUser;
    updateBillRepeatHint();
    openSheet('add-bill-modal', 'add-bill-modal-backdrop');
    setTimeout(() => document.getElementById('bill-name-input')?.focus(), 180);
  }
}

function openPayBillModal(billId) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return;
  state.activePayBillId = billId;
  showFormError('pay-bill-error', '');
  syncAccountSelects();

  const titleEl = document.getElementById('pay-bill-title');
  if (titleEl) titleEl.textContent = `Pay ${bill.name}`;

  const amountInput = document.getElementById('pay-bill-amount-input');
  if (amountInput) amountInput.value = bill.amount.toFixed(2);

  const memberSel = document.getElementById('pay-bill-member-select');
  if (memberSel) {
    memberSel.value = state.activeUser || bill.member || 'both';
  }

  const acctSel = document.getElementById('pay-bill-account-select');
  if (acctSel && state.selectedAccountId !== 'all' && getVisibleAccountById(state.selectedAccountId)) {
    acctSel.value = state.selectedAccountId;
  }

  openSheet('pay-bill-modal', 'pay-bill-modal-backdrop');
  setTimeout(() => amountInput?.focus(), 180);
}

function closePayBillModal() {
  state.activePayBillId = null;
  closeSheet('pay-bill-modal', 'pay-bill-modal-backdrop');
}

function openDeleteBillModal(billId) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return;
  state.activeDeleteBillId = billId;

  const futureCount = state.bills.filter(
    (b) => b.seriesId && b.seriesId === bill.seriesId && (b.dueDate || '') >= (bill.dueDate || '')
  ).length;
  const descEl = document.getElementById('delete-bill-desc');
  if (descEl) {
    descEl.textContent = `"${bill.name}" is a repeating bill (${futureCount} occurrence${futureCount === 1 ? '' : 's'} from this date onward).`;
  }
  openSheet('delete-bill-modal', 'delete-bill-modal-backdrop');
}

function closeDeleteBillModal() {
  state.activeDeleteBillId = null;
  closeSheet('delete-bill-modal', 'delete-bill-modal-backdrop');
}

function openEditBillModal(billId) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return;
  state.activeEditBillId = billId;
  state.pendingBillEdit = null;
  showFormError('edit-bill-error', '');

  const nameInput = document.getElementById('edit-bill-name-input');
  const amountInput = document.getElementById('edit-bill-amount-input');
  const dueInput = document.getElementById('edit-bill-due-input');
  const catSelect = document.getElementById('edit-bill-category-select');
  const respSelect = document.getElementById('edit-bill-responsibility-select');
  const memberSelect = document.getElementById('edit-bill-member-select');
  const noteInput = document.getElementById('edit-bill-note-input');

  if (nameInput) nameInput.value = bill.name;
  if (amountInput) amountInput.value = (bill.paid ? (bill.paidAmount ?? bill.amount) : bill.amount).toFixed(2);
  if (dueInput) dueInput.value = bill.dueDate || getTodayDateInputValue();
  if (catSelect) catSelect.value = bill.category || 'bills';
  if (respSelect) respSelect.value = bill.responsibility || 'shared';
  if (memberSelect) memberSelect.value = bill.member || 'both';
  if (noteInput) noteInput.value = bill.note || '';

  openSheet('edit-bill-modal', 'edit-bill-modal-backdrop');
  refreshIcons();
  setTimeout(() => amountInput?.focus(), 180);
}

function closeEditBillModal() {
  state.activeEditBillId = null;
  state.pendingBillEdit = null;
  closeSheet('edit-bill-modal', 'edit-bill-modal-backdrop');
}

function openConfirmEditBillModal(billName, succeedingCount) {
  const descEl = document.getElementById('confirm-edit-bill-desc');
  const succBtn = document.getElementById('confirm-edit-succeeding-btn');
  if (descEl) {
    descEl.textContent = `"${billName}" is a recurring bill with ${succeedingCount} succeeding occurrence${succeedingCount === 1 ? '' : 's'}. Save changes only for the current bill or apply to succeeding bills as well?`;
  }
  if (succBtn) {
    succBtn.textContent = `Apply to Current & Succeeding (${succeedingCount + 1})`;
  }
  openSheet('confirm-edit-bill-modal', 'confirm-edit-bill-backdrop');
  refreshIcons();
}

function closeConfirmEditBillModal() {
  state.pendingBillEdit = null;
  closeSheet('confirm-edit-bill-modal', 'confirm-edit-bill-backdrop');
}

// ============================================================================
// Account Management (All Accounts Viewable by Both Users + Credit Cards)
// ============================================================================

function isAccountVisibleToActiveUser(acc) {
  return Boolean(acc);
}

function isCreditCardAccount(acc) {
  return Boolean(acc && String(acc.type || '').toLowerCase() === 'credit');
}

function getCreditCardLimit(acc) {
  if (!isCreditCardAccount(acc)) return 0;
  const limit = Number(acc.creditLimit);
  if (Number.isFinite(limit) && limit > 0) return limit;
  const initBal = Number(acc.initialBalance);
  return Number.isFinite(initBal) && initBal > 0 ? initBal : Math.max(0, Number(acc.balance) || 0);
}

function getCreditCardDue(acc) {
  if (!isCreditCardAccount(acc)) return 0;
  return Math.max(0, Math.round((getCreditCardLimit(acc) - (Number(acc.balance) || 0)) * 100) / 100);
}

function formatDueDayLabel(dueDay) {
  const day = Number(dueDay);
  if (!Number.isInteger(day) || day < 1 || day > 31) return 'Statement Balance';
  const mod100 = day % 100;
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? 'th'
      : day % 10 === 1
        ? 'st'
        : day % 10 === 2
          ? 'nd'
          : day % 10 === 3
            ? 'rd'
            : 'th';
  return `Due every ${day}${suffix}`;
}

function getVisibleAccounts() {
  return state.accounts.filter(isAccountVisibleToActiveUser);
}

function getCashAccounts() {
  return getVisibleAccounts().filter((acc) => !isCreditCardAccount(acc));
}

function getCreditCardAccounts() {
  return getVisibleAccounts().filter(isCreditCardAccount);
}

function getActiveUserCreditCards() {
  const cards = getCreditCardAccounts();
  if (!state.activeUser) return cards;
  return cards.filter((acc) => acc.owner === state.activeUser || acc.owner === 'joint');
}

function getAccountById(id) {
  return state.accounts.find((a) => a.id === id) || null;
}

function getVisibleAccountById(id) {
  return getVisibleAccounts().find((a) => a.id === id) || null;
}

function getTotalBalance() {
  // Strictly actual money balance (cash/savings/e-wallet); never adds credit card balance
  return getCashAccounts().reduce((sum, acc) => sum + (Number(acc.balance) || 0), 0);
}

function getTotalCreditCardDue() {
  return getCreditCardAccounts().reduce((sum, acc) => sum + getCreditCardDue(acc), 0);
}

function buildCreditCardSummaryHtml(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return '';

  const activeLabel = state.activeUser ? `${getMemberLabel(state.activeUser)}'s` : '';
  const totalRemaining = cards.reduce((sum, c) => sum + (Number(c.balance) || 0), 0);
  const totalLimit = cards.reduce((sum, c) => sum + getCreditCardLimit(c), 0);
  const totalDue = cards.reduce((sum, c) => sum + getCreditCardDue(c), 0);
  const usedPct = totalLimit > 0 ? Math.min(100, Math.round((totalDue / totalLimit) * 100)) : 0;

  const cardsRowsHtml = cards
    .map((c) => {
      const limit = getCreditCardLimit(c);
      const due = getCreditCardDue(c);
      const ownerTag = c.owner === 'joint' ? 'Joint' : c.owner === 'marco' ? 'Marco' : 'Chai';
      return `
        <div class="flex items-center justify-between gap-2 py-2 first:pt-1 last:pb-0">
          <button type="button" onclick="viewAccountOnDashboard('${escapeHtml(c.id)}')" class="text-left min-w-0 flex items-center gap-2 group">
            <span class="w-1.5 h-1.5 rounded-full ${due > 0 ? 'bg-amber-500' : 'bg-[#00895c]'} shrink-0"></span>
            <div class="min-w-0">
              <p class="text-[12px] font-bold text-slate-700 group-hover:text-[#1c3f60] truncate">${escapeHtml(c.name)}</p>
              <p class="text-[9.5px] font-semibold text-slate-400 leading-tight">${ownerTag} • ${formatCurrency(limit, false)} limit</p>
            </div>
          </button>
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <p class="text-[12px] font-bold ${c.balance < 0 ? 'text-[#c93b32]' : 'text-[#1c3f60]'} leading-tight">${formatCurrency(c.balance)}</p>
              <p class="text-[9.5px] font-semibold ${due > 0 ? 'text-[#c93b32]' : 'text-[#00895c]'} leading-tight">${due > 0 ? `${formatCurrency(due, false)} due` : 'Paid off'}</p>
            </div>
            ${
              due > 0
                ? `<button type="button" onclick="openPayCreditCardModal('${escapeHtml(c.id)}')" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[10px] font-bold px-2.5 py-1 rounded-lg transition-colors">Pay</button>`
                : ''
            }
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <div class="flex items-center justify-between gap-2 mb-2.5">
      <div class="flex items-center gap-2 min-w-0">
        <div class="w-8 h-8 rounded-xl bg-[#eef3fb] flex items-center justify-center shrink-0">
          <i data-lucide="credit-card" class="w-4 h-4 text-[#1c3f60]"></i>
        </div>
        <div class="min-w-0">
          <p class="text-[10px] font-bold uppercase tracking-wider text-[#294c6f] truncate">
            ${escapeHtml(activeLabel ? `${activeLabel} Credit Card Remaining` : 'Credit Card Remaining')}
          </p>
          <p class="text-[10px] text-slate-400 font-medium">${cards.length} card${cards.length === 1 ? '' : 's'} combined • Separate from actual money</p>
        </div>
      </div>
      <button type="button" onclick="navigateTo('bills')" class="bg-[#eef3fb] hover:bg-[#dfe8f7] text-[#1c3f60] text-[10.5px] font-bold px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1 transition-colors shrink-0">
        Bills <i data-lucide="arrow-right" class="w-3 h-3"></i>
      </button>
    </div>

    <div class="flex items-end justify-between gap-3">
      <div class="min-w-0">
        <p class="text-[22px] font-bold leading-tight ${totalRemaining < 0 ? 'text-[#c93b32]' : 'text-[#1c3f60]'} truncate">${formatCurrency(totalRemaining)}</p>
        <p class="text-[11px] text-slate-500 font-medium mt-0.5">of ${formatCurrency(totalLimit, false)} total limit</p>
      </div>
      <div class="text-right shrink-0">
        <p class="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">Bill to Pay</p>
        <p class="text-[14px] font-bold ${totalDue > 0 ? 'text-[#c93b32]' : 'text-[#00895c]'}">${totalDue > 0 ? formatCurrency(totalDue) : 'Paid off'}</p>
      </div>
    </div>

    <div class="w-full bg-slate-100 rounded-full h-1.5 mt-3 overflow-hidden">
      <div class="h-full rounded-full transition-all duration-300 ${usedPct >= 80 ? 'bg-[#c93b32]' : usedPct > 0 ? 'bg-amber-500' : 'bg-[#00895c]'}" style="width: ${usedPct}%"></div>
    </div>

    <div class="mt-3 pt-2.5 border-t border-slate-100">
      <div class="flex items-center justify-between text-[9.5px] font-bold uppercase tracking-wider text-slate-400 mb-1">
        <span>Card Breakdown</span>
        <span>Remaining</span>
      </div>
      <div class="divide-y divide-slate-100">
        ${cardsRowsHtml}
      </div>
    </div>
  `;
}

function formatAccountOptionLabel(acc) {
  if (isCreditCardAccount(acc)) {
    return `${acc.name} (${formatCurrency(acc.balance)} avail • CC)`;
  }
  return `${acc.name} (${formatCurrency(acc.balance)})`;
}

function syncOwnerSelects() {
  const optionsHtml =
    '<option value="joint">Joint</option><option value="marco">Marco</option><option value="chai">Chai</option>';

  ['account-owner-select', 'edit-account-owner-select'].forEach((id) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = optionsHtml;
    if (prev === 'joint' || prev === 'marco' || prev === 'chai') {
      sel.value = prev;
    } else {
      sel.value = 'joint';
    }
  });
}

function syncAccountFormForType(mode) {
  if (mode === 'add') {
    const type = document.getElementById('account-type-select')?.value || 'savings';
    const isCredit = type === 'credit';
    const balLabel = document.getElementById('account-balance-label');
    const balInput = document.getElementById('account-balance-input');
    const creditFields = document.getElementById('account-credit-fields');
    if (balLabel) balLabel.textContent = isCredit ? 'Credit Limit' : 'Initial Balance';
    if (balInput) balInput.placeholder = isCredit ? 'e.g. 50000.00' : '0.00';
    if (creditFields) creditFields.classList.toggle('hidden', !isCredit);
  } else if (mode === 'edit') {
    const type = document.getElementById('edit-account-type-select')?.value || 'savings';
    const isCredit = type === 'credit';
    const balLabel = document.getElementById('edit-account-balance-label');
    const creditFields = document.getElementById('edit-account-credit-fields');
    const limitInput = document.getElementById('edit-account-credit-limit-input');
    const balInput = document.getElementById('edit-account-balance-input');
    if (balLabel) balLabel.textContent = isCredit ? 'Remaining Credit' : 'Current Balance';
    if (creditFields) creditFields.classList.toggle('hidden', !isCredit);
    if (isCredit && limitInput && !limitInput.value && balInput?.value) {
      limitInput.value = balInput.value;
    }
  }
  refreshIcons();
}

function syncAccountSelects() {
  const visibleAccounts = getVisibleAccounts();
  const cashAccounts = getCashAccounts();
  const trackSel = document.getElementById('track-account-select');
  const noAcctBanner = document.getElementById('track-no-account-banner');
  const fromSel = document.getElementById('transfer-from-select');
  const toSel = document.getElementById('transfer-to-select');
  const goalAcctSel = document.getElementById('goal-deposit-account-select');
  const payBillAcctSel = document.getElementById('pay-bill-account-select');
  const payCcAcctSel = document.getElementById('pay-cc-account-select');

  if (visibleAccounts.length === 0) {
    if (trackSel) {
      trackSel.innerHTML = '<option value="">No accounts yet</option>';
      trackSel.disabled = true;
    }
    noAcctBanner?.classList.remove('hidden');
  } else {
    if (trackSel) {
      const prev = trackSel.value;
      trackSel.disabled = false;
      trackSel.innerHTML = visibleAccounts
        .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(formatAccountOptionLabel(a))}</option>`)
        .join('');
      if (visibleAccounts.some((a) => a.id === prev)) trackSel.value = prev;
    }
    noAcctBanner?.classList.add('hidden');
  }

  const allAccountOpts = visibleAccounts
    .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(formatAccountOptionLabel(a))}</option>`)
    .join('');

  if (fromSel) fromSel.innerHTML = allAccountOpts;
  if (toSel) toSel.innerHTML = allAccountOpts;

  const optionalAllOpts = '<option value="">External / Cash</option>' + allAccountOpts;
  const optionalCashOpts =
    '<option value="">External / Cash</option>' +
    cashAccounts
      .map((a) => `<option value="${escapeHtml(a.id)}">${escapeHtml(formatAccountOptionLabel(a))}</option>`)
      .join('');

  if (goalAcctSel) goalAcctSel.innerHTML = optionalCashOpts;
  if (payBillAcctSel) payBillAcctSel.innerHTML = optionalAllOpts;
  if (payCcAcctSel) payCcAcctSel.innerHTML = optionalCashOpts;
  syncHeaderAccountsShortcut();
}

function syncHeaderAccountsShortcut() {
  const btn = document.getElementById('header-accounts-btn');
  const badge = document.getElementById('header-accounts-count');
  if (btn) {
    const isAccounts = state.currentPage === 'accounts';
    btn.classList.toggle('bg-[#e0faee]', isAccounts);
    btn.classList.toggle('text-[#006e49]', isAccounts);
    btn.classList.toggle('ring-1', isAccounts);
    btn.classList.toggle('ring-[#b7efd7]', isAccounts);
    btn.classList.toggle('bg-slate-100', !isAccounts);
    btn.classList.toggle('text-slate-600', !isAccounts);
  }
  if (badge) {
    const count = getVisibleAccounts().length;
    badge.textContent = String(count);
    badge.classList.toggle('hidden', count === 0);
  }
}

async function handleCreateAccount() {
  if (activeSubmitLocks.has('create-account')) return;

  const nameInput = document.getElementById('account-name-input');
  const typeSelect = document.getElementById('account-type-select');
  const ownerSelect = document.getElementById('account-owner-select');
  const balanceInput = document.getElementById('account-balance-input');
  const usedInput = document.getElementById('account-credit-used-input');
  const dueDayInput = document.getElementById('account-due-day-input');

  const name = (nameInput?.value || '').trim();
  const type = typeSelect?.value || 'savings';
  const owner = ownerSelect?.value || 'joint';
  const rawBalance = balanceInput?.value === '' ? 0 : parseFloat(balanceInput?.value);
  const isCredit = type === 'credit';
  const currentUsed = isCredit ? (usedInput?.value === '' ? 0 : parseFloat(usedInput?.value)) : 0;
  const rawDueDay = isCredit && dueDayInput?.value !== '' ? parseInt(dueDayInput.value, 10) : null;

  if (!name) {
    showFormError('add-account-error', 'Please enter an account name.');
    return;
  }
  if (isCredit) {
    if (Number.isNaN(rawBalance) || rawBalance <= 0) {
      showFormError('add-account-error', 'Please enter a credit limit greater than 0.');
      return;
    }
    if (Number.isNaN(currentUsed) || currentUsed < 0) {
      showFormError('add-account-error', 'Current bill must be 0 or greater.');
      return;
    }
    if (rawDueDay !== null && (Number.isNaN(rawDueDay) || rawDueDay < 1 || rawDueDay > 31)) {
      showFormError('add-account-error', 'Due day must be between 1 and 31.');
      return;
    }
  } else if (Number.isNaN(rawBalance) || rawBalance < 0) {
    showFormError('add-account-error', 'Initial balance must be 0 or greater.');
    return;
  }

  showFormError('add-account-error', '');

  return runWithSubmitLock('create-account', '#add-account-modal button[type="submit"]', 'Saving account...', async () => {
    const remainingBalance = isCredit ? Math.round((rawBalance - currentUsed) * 100) / 100 : rawBalance;
    const account = {
      id: generateId('acct'),
      name,
      type,
      owner,
      balance: remainingBalance,
      initialBalance: rawBalance,
      ...(isCredit ? { creditLimit: rawBalance, dueDay: rawDueDay } : {}),
      createdAt: new Date(),
    };

    const actor = owner === 'marco' ? 'Marco' : owner === 'chai' ? 'Chai' : 'Both';
    const activityMessageHtml = isCredit
      ? `<span class="font-bold text-slate-800">${escapeHtml(actor === 'Both' ? 'Household' : actor)}</span> added credit card <span class="font-semibold">${escapeHtml(name)}</span> with <span class="font-bold text-[#1c3f60]">${formatCurrency(rawBalance)}</span> limit${currentUsed > 0 ? ` (<span class="font-bold text-[#c93b32]">${formatCurrency(currentUsed)}</span> current bill)` : ''}.`
      : `<span class="font-bold text-slate-800">${escapeHtml(actor === 'Both' ? 'Household' : actor)}</span> created account <span class="font-semibold">${escapeHtml(name)}</span> with <span class="font-bold text-[#00895c]">${formatCurrency(rawBalance)}</span>.`;

    const ops = [
      { type: 'set', collection: 'accounts', id: account.id, data: account },
      buildActivityOp({
        kind: 'account',
        actor,
        messageHtml: activityMessageHtml,
        meta: `${ACCOUNT_TYPE_LABELS[type] || type}`,
        icon: isCredit ? 'credit-card' : 'landmark',
        iconBg: isCredit ? '#eef3fb' : '#e0faee',
        iconColor: isCredit ? '#1c3f60' : '#006e49',
      }),
    ];

    const ok = await commitFirestoreOps(ops, 'add-account-error');
    if (!ok) return;

    // Reset form
    if (nameInput) nameInput.value = '';
    if (balanceInput) balanceInput.value = '';
    if (usedInput) usedInput.value = '';
    if (dueDayInput) dueDayInput.value = '';
    if (typeSelect) typeSelect.value = 'savings';
    if (ownerSelect) ownerSelect.value = 'joint';
    syncAccountFormForType('add');
    showFormError('add-account-error', '');

    const reopenTrack = state.returnToTrackAfterAddAccount;
    state.returnToTrackAfterAddAccount = false;
    closeSheet('add-account-modal', 'add-account-modal-backdrop');
    showToast(isCredit ? `Credit card "${name}" added` : `Account "${name}" added`);

    if (reopenTrack) {
      setTimeout(() => {
        syncAccountSelects();
        resetTrackDateToToday();
        const trackSel = document.getElementById('track-account-select');
        if (trackSel) trackSel.value = account.id;
        openSheet('track-modal', 'track-modal-backdrop');
      }, 200);
    }
  });
}

function selectAccount(accountId) {
  state.selectedAccountId = accountId;
  renderSavingsDrawer();
  renderCurrentPage();
  closeSheet('savings-drawer', 'savings-drawer-backdrop');
}

async function deleteAccount(accountId, evt) {
  if (evt) evt.stopPropagation();
  const acc = getAccountById(accountId);
  if (!acc) return;

  const ops = [
    { type: 'delete', collection: 'accounts', id: accountId },
    buildActivityOp({
      kind: 'account',
      actor: 'System',
      messageHtml: `Removed account <span class="font-semibold">${escapeHtml(acc.name)}</span>.`,
      meta: 'Account deleted',
      icon: 'trash-2',
      iconBg: '#fbe7e6',
      iconColor: '#c93b32',
    }),
  ];

  const ok = await commitFirestoreOps(ops);
  if (!ok) return;

  if (state.selectedAccountId === accountId) {
    state.selectedAccountId = 'all';
  }
  showToast(`Removed "${acc.name}"`);
}

function openEditAccountModal(accountId) {
  const acc = getVisibleAccountById(accountId);
  if (!acc) return;
  state.activeEditAccountId = accountId;
  showFormError('edit-account-error', '');
  syncOwnerSelects();

  const nameInput = document.getElementById('edit-account-name-input');
  const typeSel = document.getElementById('edit-account-type-select');
  const ownerSel = document.getElementById('edit-account-owner-select');
  const balInput = document.getElementById('edit-account-balance-input');
  const limitInput = document.getElementById('edit-account-credit-limit-input');
  const dueDayInput = document.getElementById('edit-account-due-day-input');

  if (nameInput) nameInput.value = acc.name;
  if (typeSel) typeSel.value = acc.type || 'savings';
  if (ownerSel) ownerSel.value = acc.owner || 'joint';
  if (balInput) balInput.value = Number(acc.balance || 0).toFixed(2);
  if (limitInput) {
    limitInput.value = isCreditCardAccount(acc) ? getCreditCardLimit(acc).toFixed(2) : '';
  }
  if (dueDayInput) {
    dueDayInput.value = acc.dueDay ? String(acc.dueDay) : '';
  }
  syncAccountFormForType('edit');

  openSheet('edit-account-modal', 'edit-account-modal-backdrop');
  setTimeout(() => nameInput?.focus(), 180);
}

function closeEditAccountModal() {
  state.activeEditAccountId = null;
  closeSheet('edit-account-modal', 'edit-account-modal-backdrop');
}

async function handleSaveAccountEdit() {
  if (activeSubmitLocks.has('edit-account')) return;

  const acc = getAccountById(state.activeEditAccountId);
  if (!acc) return;

  const nameInput = document.getElementById('edit-account-name-input');
  const typeSel = document.getElementById('edit-account-type-select');
  const ownerSel = document.getElementById('edit-account-owner-select');
  const balInput = document.getElementById('edit-account-balance-input');
  const limitInput = document.getElementById('edit-account-credit-limit-input');
  const dueDayInput = document.getElementById('edit-account-due-day-input');

  const name = (nameInput?.value || '').trim();
  const type = typeSel?.value || acc.type;
  const owner = ownerSel?.value || acc.owner;
  const balance = parseFloat(balInput?.value);
  const isCredit = type === 'credit';
  const creditLimit = isCredit ? parseFloat(limitInput?.value) : null;
  const rawDueDay = isCredit && dueDayInput?.value !== '' ? parseInt(dueDayInput.value, 10) : null;

  if (!name) {
    showFormError('edit-account-error', 'Please enter an account name.');
    return;
  }
  if (Number.isNaN(balance)) {
    showFormError('edit-account-error', isCredit ? 'Please enter a valid remaining credit.' : 'Please enter a valid balance.');
    return;
  }
  if (isCredit) {
    if (Number.isNaN(creditLimit) || creditLimit <= 0) {
      showFormError('edit-account-error', 'Please enter a credit limit greater than 0.');
      return;
    }
    if (rawDueDay !== null && (Number.isNaN(rawDueDay) || rawDueDay < 1 || rawDueDay > 31)) {
      showFormError('edit-account-error', 'Due day must be between 1 and 31.');
      return;
    }
  }

  showFormError('edit-account-error', '');

  return runWithSubmitLock('edit-account', '#edit-account-modal button[type="submit"]', 'Saving changes...', async () => {
    const oldBalance = acc.balance;
    const updatePayload = {
      name,
      type,
      owner,
      balance,
      creditLimit: isCredit ? creditLimit : null,
      dueDay: isCredit ? rawDueDay : null,
    };
    const ops = [
      {
        type: 'update',
        collection: 'accounts',
        id: acc.id,
        data: updatePayload,
      },
    ];

    // Keep existing transaction display names in sync in Firestore
    if (name !== acc.name) {
      state.transactions.forEach((tx) => {
        const txUpdate = {};
        if (tx.accountId === acc.id) txUpdate.accountName = name;
        if (tx.toAccountId === acc.id) txUpdate.toAccountName = name;
        if (Object.keys(txUpdate).length > 0) {
          ops.push({ type: 'update', collection: 'transactions', id: tx.id, data: txUpdate });
        }
      });
    }

    if (Math.abs(balance - oldBalance) > 0.001) {
      ops.push(
        buildActivityOp({
          kind: 'account',
          actor: getMemberLabel(state.activeUser || owner),
          messageHtml: isCredit
            ? `Adjusted <span class="font-semibold">${escapeHtml(name)}</span> remaining credit to <span class="font-bold text-[#1c3f60]">${formatCurrency(balance)}</span>.`
            : `Adjusted <span class="font-semibold">${escapeHtml(name)}</span> balance to <span class="font-bold text-[#00895c]">${formatCurrency(balance)}</span>.`,
          meta: ACCOUNT_TYPE_LABELS[type] || type,
          icon: isCredit ? 'credit-card' : 'landmark',
          iconBg: isCredit ? '#eef3fb' : '#e0faee',
          iconColor: isCredit ? '#1c3f60' : '#006e49',
        })
      );
    }

    const ok = await commitFirestoreOps(ops, 'edit-account-error');
    if (!ok) return;

    showFormError('edit-account-error', '');
    closeEditAccountModal();
    showToast(`Updated "${name}"`);
  });
}

function openPayCreditCardModal(accountId) {
  const card = getVisibleAccountById(accountId);
  if (!card || !isCreditCardAccount(card)) return;

  state.activePayCreditCardId = card.id;
  showFormError('pay-cc-error', '');
  syncAccountSelects();

  const limit = getCreditCardLimit(card);
  const due = getCreditCardDue(card);

  const titleEl = document.getElementById('pay-cc-title');
  if (titleEl) titleEl.textContent = `Pay ${card.name} Bill`;

  const summaryEl = document.getElementById('pay-cc-summary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="font-bold text-[13px] text-slate-800 truncate">${escapeHtml(card.name)}</p>
          <p class="text-[11px] text-slate-500 mt-0.5">Remaining: ${formatCurrency(card.balance)} of ${formatCurrency(limit)}</p>
        </div>
        <div class="text-right shrink-0">
          <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bill Due</p>
          <p class="font-bold text-[15px] ${due > 0 ? 'text-[#c93b32]' : 'text-[#00895c]'}">${formatCurrency(due)}</p>
        </div>
      </div>
    `;
  }

  const amtInput = document.getElementById('pay-cc-amount-input');
  if (amtInput) amtInput.value = due > 0 ? due.toFixed(2) : '';

  const acctSel = document.getElementById('pay-cc-account-select');
  const cashAccounts = getCashAccounts();
  if (acctSel) {
    if (state.selectedAccountId !== 'all' && cashAccounts.some((a) => a.id === state.selectedAccountId)) {
      acctSel.value = state.selectedAccountId;
    } else if (cashAccounts.length > 0) {
      acctSel.value = cashAccounts[0].id;
    } else {
      acctSel.value = '';
    }
  }

  const memberSel = document.getElementById('pay-cc-member-select');
  if (memberSel) memberSel.value = state.activeUser || 'both';

  openSheet('pay-credit-card-modal', 'pay-credit-card-backdrop');
  refreshIcons();
}

function closePayCreditCardModal() {
  state.activePayCreditCardId = null;
  closeSheet('pay-credit-card-modal', 'pay-credit-card-backdrop');
}

async function handlePayCreditCard() {
  if (activeSubmitLocks.has('pay-cc')) return;

  const card = getAccountById(state.activePayCreditCardId);
  if (!card || !isCreditCardAccount(card)) return;

  const amountInput = document.getElementById('pay-cc-amount-input');
  const acctSelect = document.getElementById('pay-cc-account-select');
  const memberSelect = document.getElementById('pay-cc-member-select');

  const amount = parseFloat(amountInput?.value);
  const fromAccountId = acctSelect?.value || '';
  const member = memberSelect?.value || state.activeUser || 'both';

  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('pay-cc-error', 'Please enter a valid payment amount greater than 0.');
    return;
  }

  showFormError('pay-cc-error', '');

  return runWithSubmitLock('pay-cc', '#pay-credit-card-modal button[type="submit"]', 'Recording payment...', async () => {
    const fb = getFirebaseClient();
    const ops = [];
    let fromAccountName = 'External / Cash';

    if (fromAccountId) {
      const fromAcc = getAccountById(fromAccountId);
      if (fromAcc) {
        ops.push({ type: 'update', collection: 'accounts', id: fromAcc.id, data: { balance: fb.increment(-amount) } });
        fromAccountName = fromAcc.name;
      }
    }

    // Restore credit card remaining credit (reduces Bill to Pay)
    ops.push({ type: 'update', collection: 'accounts', id: card.id, data: { balance: fb.increment(amount) } });

    const paidAt = new Date();
    // Log as a transfer so spending analytics do not double-count original card charges
    const tx = {
      id: generateId('tx'),
      type: 'transfer',
      isCreditCardPayment: true,
      amount,
      accountId: fromAccountId || null,
      accountName: fromAccountName,
      toAccountId: card.id,
      toAccountName: card.name,
      member,
      responsibility: 'transfer',
      category: 'transfer',
      categoryLabel: 'Card Payment',
      note: `Credit card payment: ${card.name}`,
      date: paidAt,
    };

    const actor = getMemberLabel(member);
    ops.push({ type: 'set', collection: 'transactions', id: tx.id, data: tx });
    ops.push(
      buildActivityOp({
        kind: 'account',
        txId: tx.id,
        actor,
        messageHtml: `<span class="font-bold text-slate-800">${escapeHtml(actor)}</span> paid <span class="font-bold text-[#00895c]">${formatCurrency(amount)}</span> toward <span class="font-semibold">${escapeHtml(card.name)}</span> bill.`,
        meta: fromAccountName,
        icon: 'credit-card',
        iconBg: '#e0faee',
        iconColor: '#006e49',
        date: paidAt,
      })
    );

    const ok = await commitFirestoreOps(ops, 'pay-cc-error');
    if (!ok) return;

    showFormError('pay-cc-error', '');
    closePayCreditCardModal();
    showToast(`Paid ${formatCurrency(amount)} to ${card.name}`);
  });
}

function setAccountFilter(filter) {
  state.accountFilter = filter;
  renderAccountsPage();
}

function viewAccountOnDashboard(accountId) {
  state.selectedAccountId = accountId;
  renderSavingsDrawer();
  navigateTo('dashboard');
}

function openTrackForAccount(accountId, type) {
  setTrackType(type);
  showFormError('track-error', '');
  syncAccountSelects();
  resetTrackDateToToday();
  const select = document.getElementById('track-account-select');
  if (select) select.value = accountId;
  const memberSel = document.getElementById('track-member-select');
  if (memberSel && state.activeUser) memberSel.value = state.activeUser;
  openSheet('track-modal', 'track-modal-backdrop');
}

function renderSavingsDrawer() {
  const container = document.getElementById('savings-accounts-list');
  if (!container) return;

  const visibleAccounts = getVisibleAccounts();
  if (visibleAccounts.length === 0) {
    container.innerHTML = `
      <div class="bg-slate-50 border border-dashed border-slate-200 rounded-2xl p-6 text-center">
        <div class="w-12 h-12 bg-[#e0faee] rounded-2xl flex items-center justify-center mx-auto mb-3">
          <i data-lucide="wallet" class="w-6 h-6 text-[#006e49]"></i>
        </div>
        <p class="text-[14px] font-bold text-slate-700">No accounts yet</p>
        <p class="text-[12px] text-slate-500 mt-1">Add a bank account, e-wallet, cash wallet, or credit card to start tracking.</p>
      </div>
    `;
    refreshIcons();
    return;
  }

  const cashCount = getCashAccounts().length;
  const ccCount = getCreditCardAccounts().length;
  const totalBal = getTotalBalance();
  const allActive = state.selectedAccountId === 'all';
  const summarySub =
    ccCount > 0
      ? `${cashCount} cash account${cashCount === 1 ? '' : 's'} • ${ccCount} card${ccCount === 1 ? '' : 's'} excluded`
      : `${cashCount} account${cashCount === 1 ? '' : 's'} combined`;

  let html = `
    <div onclick="selectAccount('all')" class="bg-white rounded-2xl p-4 shadow-sm border-2 ${allActive ? 'border-[#006e49] bg-slate-50/70' : 'border-slate-100 hover:border-slate-200'} cursor-pointer transition-colors">
      <div class="flex justify-between items-center gap-2">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-10 h-10 bg-[#1e2e38] rounded-[14px] flex items-center justify-center shrink-0">
            <i data-lucide="layers" class="w-5 h-5 text-[#3edfa4]"></i>
          </div>
          <div class="min-w-0">
            <h4 class="font-bold text-[14px] text-slate-800">Actual Money</h4>
            <p class="text-[11px] text-slate-500 truncate">${summarySub}</p>
          </div>
        </div>
        <p class="font-bold text-[15px] text-slate-800 shrink-0">${formatCurrency(totalBal)}</p>
      </div>
    </div>
  `;

  html += visibleAccounts
    .map((acc) => {
      const isSelected = state.selectedAccountId === acc.id;
      const isCredit = isCreditCardAccount(acc);
      const due = isCredit ? getCreditCardDue(acc) : 0;
      let iconHtml = `
        <div class="w-10 h-10 ${isCredit ? 'bg-[#eef3fb]' : 'bg-[#e0faee]'} rounded-[14px] flex items-center justify-center shrink-0">
          <i data-lucide="${isCredit ? 'credit-card' : 'landmark'}" class="w-5 h-5 ${isCredit ? 'text-[#1c3f60]' : 'text-[#006e49]'}"></i>
        </div>
      `;
      if (!isCredit && acc.owner === 'marco') {
        iconHtml = renderMemberAvatar('marco', 'w-10 h-10 rounded-[14px] text-[15px] shadow-sm');
      } else if (!isCredit && acc.owner === 'chai') {
        iconHtml = renderMemberAvatar('chai', 'w-10 h-10 rounded-[14px] text-[15px] shadow-sm');
      }
      const ownerLabel = acc.owner === 'joint' ? 'Joint' : acc.owner === 'marco' ? 'Marco' : 'Chai';
      return `
        <div onclick="selectAccount('${escapeHtml(acc.id)}')" class="bg-white rounded-2xl p-4 shadow-sm border-2 ${isSelected ? 'border-[#006e49] bg-slate-50/70' : 'border-slate-100 hover:border-slate-200'} cursor-pointer transition-colors">
          <div class="flex justify-between items-center gap-2">
            <div class="flex items-center gap-3 min-w-0">
              ${iconHtml}
              <div class="min-w-0">
                <h4 class="font-bold text-[14px] text-slate-800 truncate">${escapeHtml(acc.name)}</h4>
                <p class="text-[11px] text-slate-500 truncate">${escapeHtml(ACCOUNT_TYPE_LABELS[acc.type] || acc.type)} • ${ownerLabel}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <div class="text-right">
                <p class="font-bold text-[14px] ${acc.balance < 0 ? 'text-[#c93b32]' : isCredit ? 'text-[#1c3f60]' : 'text-slate-800'}">${formatCurrency(acc.balance)}</p>
                ${
                  isCredit
                    ? `<p class="text-[10px] font-bold ${due > 0 ? 'text-[#c93b32]' : 'text-[#00895c]'}">${due > 0 ? `Bill: ${formatCurrency(due)}` : 'No bill due'}</p>`
                    : ''
                }
              </div>
              <button type="button" title="Delete account" onclick="deleteAccount('${escapeHtml(acc.id)}', event)" class="w-7 h-7 rounded-full hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  container.innerHTML = html;
  refreshIcons();
}

// ============================================================================
// Transactions (Track Expense / Income & Transfers)
// ============================================================================

function setTrackType(type) {
  state.trackType = type;
  const indicator = document.getElementById('type-indicator');
  const btnExpense = document.getElementById('track-btn-expense');
  const btnIncome = document.getElementById('track-btn-income');
  const responsibilityWrapper = document.getElementById('responsibility-wrapper');
  const categorySelect = document.getElementById('category-select');

  if (type === 'expense') {
    if (indicator) indicator.style.transform = 'translateX(0)';
    btnExpense?.classList.replace('text-slate-500', 'text-slate-800');
    btnIncome?.classList.replace('text-slate-800', 'text-slate-500');
    responsibilityWrapper?.classList.remove('hidden');

    if (categorySelect) {
      Array.from(categorySelect.querySelectorAll('optgroup')).forEach((group) => {
        const isExpense = group.label === 'Expense';
        group.style.display = isExpense ? '' : 'none';
        group.disabled = !isExpense;
      });
      const firstExpense = categorySelect.querySelector('optgroup[label="Expense"] option');
      if (firstExpense) firstExpense.selected = true;
    }
  } else {
    if (indicator) indicator.style.transform = 'translateX(100%)';
    btnIncome?.classList.replace('text-slate-500', 'text-slate-800');
    btnExpense?.classList.replace('text-slate-800', 'text-slate-500');
    responsibilityWrapper?.classList.add('hidden');

    if (categorySelect) {
      Array.from(categorySelect.querySelectorAll('optgroup')).forEach((group) => {
        const isIncome = group.label === 'Income';
        group.style.display = isIncome ? '' : 'none';
        group.disabled = !isIncome;
      });
      const firstIncome = categorySelect.querySelector('optgroup[label="Income"] option');
      if (firstIncome) firstIncome.selected = true;
    }
  }
}

async function handleSaveTransaction() {
  if (activeSubmitLocks.has('save-tx')) return;

  const amountInput = document.getElementById('track-amount-input');
  const accountSelect = document.getElementById('track-account-select');
  const dateInput = document.getElementById('track-date-input');
  const memberSelect = document.getElementById('track-member-select');
  const responsibilitySelect = document.getElementById('track-responsibility-select');
  const frequencySelect = document.getElementById('track-frequency-select');
  const categorySelect = document.getElementById('category-select');
  const noteInput = document.getElementById('track-note-input');

  const amount = parseFloat(amountInput?.value);
  const accountId = accountSelect?.value || '';
  const dateStr = dateInput?.value || '';
  const member = memberSelect?.value || 'both';
  const responsibility = state.trackType === 'expense' ? (responsibilitySelect?.value || 'shared') : 'income';
  const frequency = frequencySelect?.value || 'oneoff';
  const category = categorySelect?.value || (state.trackType === 'expense' ? 'food' : 'salary_primary');
  const note = (noteInput?.value || '').trim();

  if (getVisibleAccounts().length === 0 || !accountId) {
    showFormError('track-error', 'Please add and select an account first.');
    return;
  }
  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('track-error', 'Please enter a valid amount greater than 0.');
    return;
  }

  const account = getVisibleAccountById(accountId);
  if (!account) {
    showFormError('track-error', 'Selected account not found.');
    return;
  }

  showFormError('track-error', '');

  return runWithSubmitLock('save-tx', '#track-modal button[type="submit"]', 'Saving transaction...', async () => {
    const fb = getFirebaseClient();
    const catMeta = CATEGORY_META[category] || {
      label: category,
      icon: state.trackType === 'expense' ? 'receipt' : 'arrow-down-left',
      bg: '#f0f4fb',
      color: '#294c6f',
    };

    const now = new Date();
    let txDate = now;
    if (dateStr && dateStr !== getTodayDateInputValue()) {
      const parsedDay = parseLocalDate(dateStr);
      if (parsedDay) {
        txDate = new Date(
          parsedDay.getFullYear(),
          parsedDay.getMonth(),
          parsedDay.getDate(),
          now.getHours(),
          now.getMinutes(),
          now.getSeconds()
        );
      }
    }

    const tx = {
      id: generateId('tx'),
      type: state.trackType,
      amount,
      accountId: account.id,
      accountName: account.name,
      member,
      responsibility,
      frequency,
      category,
      categoryLabel: catMeta.label,
      note,
      settled: false,
      date: txDate,
    };

    const actor = getMemberLabel(member);
    const displayTitle = note || catMeta.label;
    const activityOp =
      tx.type === 'expense'
        ? buildActivityOp({
            kind: 'expense',
            txId: tx.id,
            actor,
            messageHtml: `<span class="font-bold text-slate-800">${escapeHtml(actor)}</span> logged a <span class="font-bold text-[#c93b32]">${formatCurrency(amount)}</span> ${responsibility === 'shared' ? 'shared' : 'personal'} expense for <span class="font-semibold">${escapeHtml(displayTitle)}</span>.`,
            meta: account.name + (frequency !== 'oneoff' ? ` • ${frequency}` : ''),
            icon: catMeta.icon,
            iconBg: catMeta.bg,
            iconColor: catMeta.color,
            date: txDate,
          })
        : buildActivityOp({
            kind: 'income',
            txId: tx.id,
            actor,
            messageHtml: `<span class="font-bold text-slate-800">${escapeHtml(actor)}</span> recorded <span class="font-bold text-[#00895c]">${formatCurrency(amount)}</span> income from <span class="font-semibold">${escapeHtml(displayTitle)}</span>.`,
            meta: account.name + (frequency !== 'oneoff' ? ` • ${frequency}` : ''),
            icon: catMeta.icon,
            iconBg: catMeta.bg,
            iconColor: catMeta.color,
            date: txDate,
          });

    const delta = state.trackType === 'income' ? amount : -amount;
    const ops = [
      {
        type: 'update',
        collection: 'accounts',
        id: account.id,
        data: { balance: fb.increment(delta) },
      },
      { type: 'set', collection: 'transactions', id: tx.id, data: tx },
      activityOp,
    ];

    const ok = await commitFirestoreOps(ops, 'track-error');
    if (!ok) return;

    // Reset form
    if (amountInput) amountInput.value = '';
    if (noteInput) noteInput.value = '';
    resetTrackDateToToday();
    showFormError('track-error', '');
    closeSheet('track-modal', 'track-modal-backdrop');
    showToast(tx.type === 'income' ? `Income ${formatCurrency(amount)} added` : `Expense ${formatCurrency(amount)} logged`);
  });
}

function openEditTransactionModal(txId) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx || tx.type === 'transfer') return;

  state.activeEditTxId = tx.id;
  showFormError('edit-tx-error', '');

  const isExpense = tx.type === 'expense';
  const titleEl = document.getElementById('edit-tx-title');
  if (titleEl) titleEl.textContent = isExpense ? 'Edit Expense' : 'Edit Income';

  const amountInput = document.getElementById('edit-tx-amount-input');
  const acctSelect = document.getElementById('edit-tx-account-select');
  const dateInput = document.getElementById('edit-tx-date-input');
  const memberSelect = document.getElementById('edit-tx-member-select');
  const respWrapper = document.getElementById('edit-tx-responsibility-wrapper');
  const respSelect = document.getElementById('edit-tx-responsibility-select');
  const catSelect = document.getElementById('edit-tx-category-select');
  const noteInput = document.getElementById('edit-tx-note-input');

  if (amountInput) amountInput.value = Number(tx.amount).toFixed(2);

  if (acctSelect) {
    const visibleAccounts = getVisibleAccounts();
    const opts = [];
    if (!tx.accountId) {
      opts.push(`<option value="">External / Cash</option>`);
    }
    visibleAccounts.forEach((a) => {
      opts.push(`<option value="${escapeHtml(a.id)}">${escapeHtml(formatAccountOptionLabel(a))}</option>`);
    });
    if (tx.accountId && !visibleAccounts.some((a) => a.id === tx.accountId)) {
      opts.push(`<option value="${escapeHtml(tx.accountId)}">${escapeHtml(tx.accountName || 'Original Account')}</option>`);
    }
    acctSelect.innerHTML = opts.join('');
    acctSelect.value = tx.accountId || '';
  }

  if (dateInput) {
    const d = tx.date instanceof Date ? tx.date : new Date(tx.date);
    dateInput.value = Number.isNaN(d.getTime()) ? getTodayDateInputValue() : formatDateInputValue(d);
  }

  if (memberSelect) memberSelect.value = tx.member || 'both';
  if (respWrapper) respWrapper.classList.toggle('hidden', !isExpense);
  if (respSelect && isExpense) respSelect.value = tx.responsibility || 'shared';

  if (catSelect) {
    Array.from(catSelect.querySelectorAll('optgroup')).forEach((group) => {
      const show = isExpense ? group.label === 'Expense' : group.label === 'Income';
      group.style.display = show ? '' : 'none';
      group.disabled = !show;
    });
    catSelect.value = tx.category || (isExpense ? 'food' : 'salary_primary');
  }

  if (noteInput) noteInput.value = tx.note || '';

  openSheet('edit-tx-modal', 'edit-tx-backdrop');
  refreshIcons();
}

function closeEditTransactionModal() {
  state.activeEditTxId = null;
  closeSheet('edit-tx-modal', 'edit-tx-backdrop');
}

function triggerDeleteFromEditTxModal() {
  const txId = state.activeEditTxId;
  if (!txId) return;
  closeEditTransactionModal();
  setTimeout(() => openConfirmDeleteTxModal(txId), 150);
}

async function handleSaveTransactionEdit() {
  if (activeSubmitLocks.has('edit-tx')) return;

  const tx = state.transactions.find((t) => t.id === state.activeEditTxId);
  if (!tx) return;

  const amountInput = document.getElementById('edit-tx-amount-input');
  const acctSelect = document.getElementById('edit-tx-account-select');
  const dateInput = document.getElementById('edit-tx-date-input');
  const memberSelect = document.getElementById('edit-tx-member-select');
  const respSelect = document.getElementById('edit-tx-responsibility-select');
  const catSelect = document.getElementById('edit-tx-category-select');
  const noteInput = document.getElementById('edit-tx-note-input');

  const amount = parseFloat(amountInput?.value);
  const accountId = acctSelect?.value || null;
  const member = memberSelect?.value || tx.member || 'both';
  const responsibility = tx.type === 'expense' ? (respSelect?.value || 'shared') : 'income';
  const category = catSelect?.value || tx.category || (tx.type === 'expense' ? 'food' : 'salary_primary');
  const note = (noteInput?.value || '').trim();
  const dateStr = dateInput?.value || '';

  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('edit-tx-error', 'Please enter a valid amount greater than 0.');
    return;
  }

  return runWithSubmitLock('edit-tx', '#edit-tx-modal button[type="submit"]', 'Saving changes...', async () => {
    const fb = getFirebaseClient();
    const catMeta = CATEGORY_META[category] || {
      label: category,
      icon: tx.type === 'expense' ? 'receipt' : 'arrow-down-left',
      bg: '#f0f4fb',
      color: '#294c6f',
    };

    // Preserve original time-of-day if user kept the same calendar date
    const origDate = tx.date instanceof Date ? tx.date : new Date(tx.date);
    let updatedDate = origDate;
    if (dateStr) {
      const parsedDay = parseLocalDate(dateStr);
      if (parsedDay) {
        const origKey = Number.isNaN(origDate.getTime()) ? '' : formatDateInputValue(origDate);
        if (origKey !== dateStr) {
          updatedDate = new Date(
            parsedDay.getFullYear(),
            parsedDay.getMonth(),
            parsedDay.getDate(),
            Number.isNaN(origDate.getTime()) ? 12 : origDate.getHours(),
            Number.isNaN(origDate.getTime()) ? 0 : origDate.getMinutes(),
            0
          );
        }
      }
    }

    const newAcc = accountId ? getAccountById(accountId) : null;
    const accountName = newAcc ? newAcc.name : accountId ? tx.accountName : 'External / Cash';
    const ops = [];

    // Reconcile account balance(s) atomically
    const oldAccId = tx.accountId || null;
    const oldAcc = oldAccId ? getAccountById(oldAccId) : null;

    if (oldAccId === accountId) {
      if (newAcc) {
        const delta = tx.type === 'income' ? amount - tx.amount : tx.amount - amount;
        if (Math.abs(delta) > 0.0001) {
          ops.push({ type: 'update', collection: 'accounts', id: newAcc.id, data: { balance: fb.increment(delta) } });
        }
      }
    } else {
      if (oldAcc) {
        const reverseDelta = tx.type === 'income' ? -tx.amount : tx.amount;
        ops.push({ type: 'update', collection: 'accounts', id: oldAcc.id, data: { balance: fb.increment(reverseDelta) } });
      }
      if (newAcc) {
        const applyDelta = tx.type === 'income' ? amount : -amount;
        ops.push({ type: 'update', collection: 'accounts', id: newAcc.id, data: { balance: fb.increment(applyDelta) } });
      }
    }

    ops.push({
      type: 'update',
      collection: 'transactions',
      id: tx.id,
      data: {
        amount,
        accountId,
        accountName,
        member,
        responsibility,
        category,
        categoryLabel: catMeta.label,
        note,
        date: updatedDate,
      },
    });

    // Sync linked activity record(s)
    const actor = getMemberLabel(member);
    const displayTitle = note || catMeta.label;
    const updatedMessageHtml =
      tx.type === 'expense'
        ? `<span class="font-bold text-slate-800">${escapeHtml(actor)}</span> logged a <span class="font-bold text-[#c93b32]">${formatCurrency(amount)}</span> ${responsibility === 'shared' ? 'shared' : 'personal'} expense for <span class="font-semibold">${escapeHtml(displayTitle)}</span>.`
        : `<span class="font-bold text-slate-800">${escapeHtml(actor)}</span> recorded <span class="font-bold text-[#00895c]">${formatCurrency(amount)}</span> income from <span class="font-semibold">${escapeHtml(displayTitle)}</span>.`;

    state.activities
      .filter((a) => a.txId === tx.id)
      .forEach((a) => {
        ops.push({
          type: 'update',
          collection: 'activities',
          id: a.id,
          data: {
            actor,
            messageHtml: updatedMessageHtml,
            meta: accountName + (tx.frequency && tx.frequency !== 'oneoff' ? ` • ${tx.frequency}` : ''),
            icon: catMeta.icon,
            iconBg: catMeta.bg,
            iconColor: catMeta.color,
            date: updatedDate,
          },
        });
      });

    // Sync linked bill if this expense came from paying a bill
    if (tx.billId) {
      const linkedBill = state.bills.find((b) => b.id === tx.billId);
      if (linkedBill) {
        ops.push({
          type: 'update',
          collection: 'bills',
          id: linkedBill.id,
          data: {
            paidAmount: amount,
            paidBy: member,
            paidAccountName: accountName,
          },
        });
      }
    }

    const ok = await commitFirestoreOps(ops, 'edit-tx-error');
    if (!ok) return;

    showFormError('edit-tx-error', '');
    closeEditTransactionModal();
    showToast(`Saved changes to ${tx.type === 'expense' ? 'expense' : 'income'}`);
  });
}

function openConfirmDeleteTxModal(txId) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return;
  state.activeDeleteTxId = txId;

  const summaryEl = document.getElementById('confirm-delete-tx-summary');
  if (summaryEl) {
    const meta =
      tx.type === 'transfer'
        ? { label: 'Transfer', color: '#294c6f' }
        : CATEGORY_META[tx.category] || { label: tx.categoryLabel || 'Transaction', color: '#294c6f' };
    const title = tx.note || meta.label;
    const sub =
      tx.type === 'transfer'
        ? `${tx.accountName} → ${tx.toAccountName}`
        : `${meta.label} • ${tx.accountName || 'External / Cash'}`;
    const amtColor =
      tx.type === 'income' ? 'text-[#00895c]' : tx.type === 'transfer' ? 'text-[#294c6f]' : 'text-[#c93b32]';
    const sign = tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-';

    summaryEl.innerHTML = `
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <p class="font-bold text-[13px] text-slate-800 truncate">${escapeHtml(title)}</p>
          <p class="text-[11px] text-slate-500 mt-0.5 truncate">${escapeHtml(sub)} • ${formatTimestamp(tx.date)}</p>
        </div>
        <p class="font-bold text-[14px] ${amtColor} shrink-0">${sign}${formatCurrency(tx.amount)}</p>
      </div>
    `;
  }

  openSheet('confirm-delete-tx-modal', 'confirm-delete-tx-backdrop');
  refreshIcons();
}

function closeConfirmDeleteTxModal() {
  state.activeDeleteTxId = null;
  closeSheet('confirm-delete-tx-modal', 'confirm-delete-tx-backdrop');
}

function deleteTransaction(txId) {
  openConfirmDeleteTxModal(txId);
}

async function confirmDeleteTransaction() {
  if (activeSubmitLocks.has('delete-tx')) return;

  const txId = state.activeDeleteTxId;
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) {
    closeConfirmDeleteTxModal();
    return;
  }

  return runWithSubmitLock('delete-tx', '#confirm-delete-tx-btn', 'Removing...', async () => {
    const fb = getFirebaseClient();
    const ops = [];

    // Reverse account balance impact if account still exists
    const acc = tx.accountId ? getAccountById(tx.accountId) : null;
    if (acc) {
      if (tx.type === 'income') {
        ops.push({ type: 'update', collection: 'accounts', id: acc.id, data: { balance: fb.increment(-tx.amount) } });
      } else if (tx.type === 'expense' || tx.type === 'transfer') {
        ops.push({ type: 'update', collection: 'accounts', id: acc.id, data: { balance: fb.increment(tx.amount) } });
      }
    }
    if (tx.type === 'transfer' && tx.toAccountId) {
      const toAcc = getAccountById(tx.toAccountId);
      if (toAcc) {
        ops.push({ type: 'update', collection: 'accounts', id: toAcc.id, data: { balance: fb.increment(-tx.amount) } });
      }
    }

    // If this expense paid a bill, mark that bill unpaid again
    if (tx.billId) {
      const linkedBill = state.bills.find((b) => b.id === tx.billId && b.paidTxId === tx.id);
      if (linkedBill) {
        ops.push({
          type: 'update',
          collection: 'bills',
          id: linkedBill.id,
          data: {
            paid: false,
            paidAt: null,
            paidAmount: null,
            paidBy: null,
            paidAccountName: null,
            paidTxId: null,
          },
        });
      }
    }

    ops.push({ type: 'delete', collection: 'transactions', id: txId });
    state.activities
      .filter((a) => a.txId === txId)
      .forEach((a) => ops.push({ type: 'delete', collection: 'activities', id: a.id }));

    const ok = await commitFirestoreOps(ops);
    if (!ok) return;

    closeConfirmDeleteTxModal();
    showToast('Transaction removed');
  });
}

async function handleTransfer() {
  if (activeSubmitLocks.has('transfer')) return;

  const fromId = document.getElementById('transfer-from-select')?.value;
  const toId = document.getElementById('transfer-to-select')?.value;
  const amountInput = document.getElementById('transfer-amount-input');
  const noteInput = document.getElementById('transfer-note-input');

  const amount = parseFloat(amountInput?.value);
  const note = (noteInput?.value || '').trim();

  if (!fromId || !toId) {
    showFormError('transfer-error', 'Please select both source and destination accounts.');
    return;
  }
  if (fromId === toId) {
    showFormError('transfer-error', 'Source and destination accounts must be different.');
    return;
  }
  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('transfer-error', 'Please enter a valid transfer amount.');
    return;
  }

  const fromAcc = getAccountById(fromId);
  const toAcc = getAccountById(toId);
  if (!fromAcc || !toAcc) return;

  return runWithSubmitLock('transfer', '#transfer-modal button[type="submit"]', 'Transferring...', async () => {
    const fb = getFirebaseClient();
    const tx = {
      id: generateId('tx'),
      type: 'transfer',
      amount,
      accountId: fromAcc.id,
      accountName: fromAcc.name,
      toAccountId: toAcc.id,
      toAccountName: toAcc.name,
      member: 'both',
      responsibility: 'transfer',
      category: 'transfer',
      categoryLabel: 'Transfer',
      note: note || `${fromAcc.name} → ${toAcc.name}`,
      date: new Date(),
    };

    const ops = [
      { type: 'update', collection: 'accounts', id: fromAcc.id, data: { balance: fb.increment(-amount) } },
      { type: 'update', collection: 'accounts', id: toAcc.id, data: { balance: fb.increment(amount) } },
      { type: 'set', collection: 'transactions', id: tx.id, data: tx },
      buildActivityOp({
        kind: 'account',
        txId: tx.id,
        actor: 'Both',
        messageHtml: `Transferred <span class="font-bold text-[#1c3f60]">${formatCurrency(amount)}</span> from <span class="font-semibold">${escapeHtml(fromAcc.name)}</span> to <span class="font-semibold">${escapeHtml(toAcc.name)}</span>.`,
        meta: note || 'Account Transfer',
        icon: 'repeat',
        iconBg: '#d1ddf8',
        iconColor: '#294c6f',
      }),
    ];

    const ok = await commitFirestoreOps(ops, 'transfer-error');
    if (!ok) return;

    if (amountInput) amountInput.value = '';
    if (noteInput) noteInput.value = '';
    showFormError('transfer-error', '');
    closeSheet('transfer-modal', 'transfer-modal-backdrop');
    showToast(`Transferred ${formatCurrency(amount)}`);
  });
}

// ============================================================================
// Goals Management
// ============================================================================

async function handleCreateGoal() {
  if (activeSubmitLocks.has('create-goal')) return;

  const nameInput = document.getElementById('goal-name-input');
  const descInput = document.getElementById('goal-desc-input');
  const targetInput = document.getElementById('goal-target-input');
  const paceInput = document.getElementById('goal-pace-input');
  const prioritySelect = document.getElementById('goal-priority-select');
  const jointSelect = document.getElementById('goal-joint-select');
  const iconSelect = document.getElementById('goal-icon-select');

  const name = (nameInput?.value || '').trim();
  const description = (descInput?.value || '').trim();
  const targetAmount = parseFloat(targetInput?.value);
  const monthlyPace = paceInput?.value === '' ? 0 : parseFloat(paceInput?.value);
  const priority = prioritySelect?.value || 'high';
  const isJoint = (jointSelect?.value || 'joint') === 'joint';
  const icon = iconSelect?.value || 'shield';

  if (!name) {
    showFormError('new-goal-error', 'Please enter a goal name.');
    return;
  }
  if (Number.isNaN(targetAmount) || targetAmount <= 0) {
    showFormError('new-goal-error', 'Please enter a target amount greater than 0.');
    return;
  }
  if (Number.isNaN(monthlyPace) || monthlyPace < 0) {
    showFormError('new-goal-error', 'Monthly pace cannot be negative.');
    return;
  }

  return runWithSubmitLock('create-goal', '#new-goal-modal button[type="submit"]', 'Creating goal...', async () => {
    const goal = {
      id: generateId('goal'),
      name,
      description: description || (isJoint ? 'Shared savings milestone' : 'Personal savings target'),
      targetAmount,
      savedAmount: 0,
      depositCount: 0,
      monthlyPace,
      priority,
      isJoint,
      icon,
      contributions: { marco: 0, chai: 0 },
      createdAt: new Date(),
    };

    const ops = [
      { type: 'set', collection: 'goals', id: goal.id, data: goal },
      buildActivityOp({
        kind: 'goal',
        actor: isJoint ? 'Both' : getMemberLabel(state.activeUser || 'marco'),
        messageHtml: `Created ${isJoint ? 'joint' : 'personal'} goal <span class="font-bold text-[#1c3f60]">${escapeHtml(name)}</span> with a target of <span class="font-bold text-[#00895c]">${formatCurrency(targetAmount, false)}</span>.`,
        meta: PRIORITY_LABELS[priority]?.text || priority,
        icon,
        iconBg: GOAL_ICON_THEMES[icon]?.bg || '#e0faee',
        iconColor: GOAL_ICON_THEMES[icon]?.color || '#006e49',
      }),
    ];

    const ok = await commitFirestoreOps(ops, 'new-goal-error');
    if (!ok) return;

    // Reset form
    if (nameInput) nameInput.value = '';
    if (descInput) descInput.value = '';
    if (targetInput) targetInput.value = '';
    if (paceInput) paceInput.value = '';
    showFormError('new-goal-error', '');

    closeSheet('new-goal-modal', 'new-goal-modal-backdrop');
    showToast(`Goal "${name}" created`);
  });
}

function openEditGoalModal(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;

  state.activeEditGoalId = goal.id;
  showFormError('edit-goal-error', '');

  const nameInput = document.getElementById('edit-goal-name-input');
  const descInput = document.getElementById('edit-goal-desc-input');
  const targetInput = document.getElementById('edit-goal-target-input');
  const savedInput = document.getElementById('edit-goal-saved-input');
  const paceInput = document.getElementById('edit-goal-pace-input');
  const prioritySelect = document.getElementById('edit-goal-priority-select');
  const jointSelect = document.getElementById('edit-goal-joint-select');
  const iconSelect = document.getElementById('edit-goal-icon-select');

  if (nameInput) nameInput.value = goal.name || '';
  if (descInput) descInput.value = goal.description || '';
  if (targetInput) targetInput.value = Number(goal.targetAmount || 0);
  if (savedInput) savedInput.value = Number(goal.savedAmount || 0);
  if (paceInput) paceInput.value = Number(goal.monthlyPace || 0) || '';
  if (prioritySelect) prioritySelect.value = goal.priority || 'high';
  if (jointSelect) jointSelect.value = goal.isJoint ? 'joint' : 'personal';
  if (iconSelect) iconSelect.value = goal.icon || 'shield';

  openSheet('edit-goal-modal', 'edit-goal-modal-backdrop');
  refreshIcons();
}

function closeEditGoalModal() {
  state.activeEditGoalId = null;
  closeSheet('edit-goal-modal', 'edit-goal-modal-backdrop');
}

async function handleSaveGoalEdit() {
  if (activeSubmitLocks.has('edit-goal')) return;

  const goal = state.goals.find((g) => g.id === state.activeEditGoalId);
  if (!goal) return;

  const nameInput = document.getElementById('edit-goal-name-input');
  const descInput = document.getElementById('edit-goal-desc-input');
  const targetInput = document.getElementById('edit-goal-target-input');
  const savedInput = document.getElementById('edit-goal-saved-input');
  const paceInput = document.getElementById('edit-goal-pace-input');
  const prioritySelect = document.getElementById('edit-goal-priority-select');
  const jointSelect = document.getElementById('edit-goal-joint-select');
  const iconSelect = document.getElementById('edit-goal-icon-select');

  const name = (nameInput?.value || '').trim();
  const description = (descInput?.value || '').trim();
  const targetAmount = parseFloat(targetInput?.value);
  const savedAmount = savedInput?.value === '' ? 0 : parseFloat(savedInput?.value);
  const monthlyPace = paceInput?.value === '' ? 0 : parseFloat(paceInput?.value);
  const priority = prioritySelect?.value || goal.priority || 'high';
  const isJoint = (jointSelect?.value || (goal.isJoint ? 'joint' : 'personal')) === 'joint';
  const icon = iconSelect?.value || goal.icon || 'shield';

  if (!name) {
    showFormError('edit-goal-error', 'Please enter a goal name.');
    return;
  }
  if (Number.isNaN(targetAmount) || targetAmount <= 0) {
    showFormError('edit-goal-error', 'Please enter a target amount greater than 0.');
    return;
  }
  if (Number.isNaN(savedAmount) || savedAmount < 0) {
    showFormError('edit-goal-error', 'Saved amount cannot be negative.');
    return;
  }
  if (Number.isNaN(monthlyPace) || monthlyPace < 0) {
    showFormError('edit-goal-error', 'Monthly pace cannot be negative.');
    return;
  }

  return runWithSubmitLock('edit-goal', '#edit-goal-modal button[type="submit"]', 'Saving changes...', async () => {
    const updateData = {
      name,
      description: description || (isJoint ? 'Shared savings milestone' : 'Personal savings target'),
      targetAmount,
      savedAmount,
      monthlyPace,
      priority,
      isJoint,
      icon,
    };

    // Reconcile member contribution breakdown if savedAmount changed
    const prevSaved = Number(goal.savedAmount || 0);
    if (Math.abs(savedAmount - prevSaved) > 0.0001) {
      const prevMarco = Number(goal.contributions?.marco || 0);
      const prevChai = Number(goal.contributions?.chai || 0);
      const prevSum = prevMarco + prevChai;

      if (savedAmount === 0) {
        updateData.contributions = { marco: 0, chai: 0 };
      } else if (savedAmount > prevSaved) {
        const delta = savedAmount - prevSaved;
        if (isJoint) {
          const half = Math.round((delta / 2) * 100) / 100;
          const otherHalf = Math.round((delta - half) * 100) / 100;
          updateData.contributions = {
            marco: Math.round((prevMarco + half) * 100) / 100,
            chai: Math.round((prevChai + otherHalf) * 100) / 100,
          };
        } else if (state.activeUser === 'chai') {
          updateData.contributions = {
            marco: prevMarco,
            chai: Math.round((prevChai + delta) * 100) / 100,
          };
        } else {
          updateData.contributions = {
            marco: Math.round((prevMarco + delta) * 100) / 100,
            chai: prevChai,
          };
        }
      } else if (prevSum > 0) {
        const ratio = savedAmount / prevSum;
        const newMarco = Math.round(prevMarco * ratio * 100) / 100;
        const newChai = Math.max(0, Math.round((savedAmount - newMarco) * 100) / 100);
        updateData.contributions = { marco: newMarco, chai: newChai };
      } else {
        const half = Math.round((savedAmount / 2) * 100) / 100;
        updateData.contributions = isJoint
          ? { marco: half, chai: Math.round((savedAmount - half) * 100) / 100 }
          : state.activeUser === 'chai'
            ? { marco: 0, chai: savedAmount }
            : { marco: savedAmount, chai: 0 };
      }
    }

    const ok = await commitFirestoreOps(
      [{ type: 'update', collection: 'goals', id: goal.id, data: updateData }],
      'edit-goal-error'
    );
    if (!ok) return;

    showFormError('edit-goal-error', '');
    closeEditGoalModal();
    showToast(`Saved changes to "${name}"`);
  });
}

async function deleteGoalFromEditModal() {
  const goalId = state.activeEditGoalId;
  if (!goalId) return;
  closeEditGoalModal();
  await deleteGoal(goalId);
}

async function handleGoalDeposit() {
  if (activeSubmitLocks.has('goal-deposit')) return;

  const goal = state.goals.find((g) => g.id === state.activeGoalDepositId);
  if (!goal) return;

  const amountInput = document.getElementById('goal-deposit-amount-input');
  const accountSelect = document.getElementById('goal-deposit-account-select');
  const contributorSelect = document.getElementById('goal-deposit-contributor-select');

  const amount = parseFloat(amountInput?.value);
  const accountId = accountSelect?.value || '';
  const contributor = contributorSelect?.value || 'split';

  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('goal-deposit-error', 'Please enter a valid deposit amount.');
    return;
  }

  return runWithSubmitLock('goal-deposit', '#goal-deposit-modal button[type="submit"]', 'Depositing...', async () => {
    const fb = getFirebaseClient();
    const ops = [];
    let sourceLabel = 'External Cash';

    if (accountId) {
      const acc = getAccountById(accountId);
      if (acc) {
        ops.push({ type: 'update', collection: 'accounts', id: acc.id, data: { balance: fb.increment(-amount) } });
        sourceLabel = acc.name;
      }
    }

    const goalUpdate = {
      savedAmount: fb.increment(amount),
      depositCount: fb.increment(1),
    };
    if (contributor === 'marco') {
      goalUpdate['contributions.marco'] = fb.increment(amount);
    } else if (contributor === 'chai') {
      goalUpdate['contributions.chai'] = fb.increment(amount);
    } else {
      goalUpdate['contributions.marco'] = fb.increment(amount / 2);
      goalUpdate['contributions.chai'] = fb.increment(amount / 2);
    }
    ops.push({ type: 'update', collection: 'goals', id: goal.id, data: goalUpdate });

    const actor = contributor === 'marco' ? 'Marco' : contributor === 'chai' ? 'Chai' : 'Both';
    ops.push(
      buildActivityOp({
        kind: 'goal',
        actor,
        messageHtml: `<span class="font-bold text-slate-800">${actor === 'Both' ? 'Marco & Chai' : actor}</span> deposited <span class="font-bold text-[#00895c]">${formatCurrency(amount)}</span> to <span class="font-bold text-[#1c3f60]">${escapeHtml(goal.name)}</span>.`,
        meta: sourceLabel,
        icon: goal.icon,
        iconBg: GOAL_ICON_THEMES[goal.icon]?.bg || '#d1ddf8',
        iconColor: GOAL_ICON_THEMES[goal.icon]?.color || '#4a5a7b',
      })
    );

    const ok = await commitFirestoreOps(ops, 'goal-deposit-error');
    if (!ok) return;

    showFormError('goal-deposit-error', '');
    closeGoalDepositModal();

    if (goal.savedAmount + amount >= goal.targetAmount) {
      showToast(`Goal "${goal.name}" reached 100%!`);
    } else {
      showToast(`Deposited ${formatCurrency(amount)} to ${goal.name}`);
    }
  });
}

async function deleteGoal(goalId) {
  const goal = state.goals.find((g) => g.id === goalId);
  if (!goal) return;
  const ok = await commitFirestoreOps([{ type: 'delete', collection: 'goals', id: goalId }]);
  if (!ok) return;
  showToast(`Deleted goal "${goal.name}"`);
}

function setGoalFilter(filter) {
  state.goalFilter = filter;
  renderGoalsPage();
}

// ============================================================================
// Activity Trail Helper
// ============================================================================

function buildActivityOp({ kind, txId = null, actor, messageHtml, meta, icon, iconBg, iconColor, date = new Date() }) {
  const doc = {
    id: generateId('act'),
    kind,
    txId,
    actor,
    messageHtml,
    meta,
    icon,
    iconBg,
    iconColor,
    date,
  };
  return { type: 'set', collection: 'activities', id: doc.id, data: doc };
}

function setActivityFilter(filter) {
  state.activityFilter = filter;
  state.activityVisibleCount = ACTIVITY_PAGE_SIZE;
  renderActivityPage();
}

function setActivityMonth(monthKey) {
  state.activityMonth = monthKey || 'all';
  state.activityVisibleCount = ACTIVITY_PAGE_SIZE;
  renderActivityPage();
}

function loadMoreActivity() {
  state.activityVisibleCount += ACTIVITY_PAGE_SIZE;
  renderActivityPage();
}

function stripHtmlTags(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSearchTokens(query) {
  return String(query || '')
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function formatSearchDateText(dateVal) {
  if (!dateVal) return '';
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const longStr = d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const shortStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${y}-${m}-${day} ${longStr} ${shortStr}`;
}

function buildTransactionSearchText(tx) {
  if (!tx) return '';
  const catMeta = CATEGORY_META[tx.category];
  const amountNum = Number(tx.amount) || 0;
  const amountPlain = amountNum.toFixed(2);
  const amountInt = String(Math.round(amountNum));
  const amountFmt = formatCurrency(amountNum);
  const memberLabel = tx.member ? getMemberLabel(tx.member) : '';
  return [
    tx.note,
    tx.category,
    tx.categoryLabel,
    catMeta?.label,
    tx.accountName,
    tx.toAccountName,
    tx.member,
    memberLabel,
    tx.responsibility,
    tx.type,
    tx.frequency,
    amountPlain,
    amountInt,
    `₱${amountPlain}`,
    `₱${amountInt}`,
    amountFmt,
    formatSearchDateText(tx.date),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function matchesTransactionSearch(tx, query) {
  const tokens = getSearchTokens(query);
  if (tokens.length === 0) return true;
  const haystack = buildTransactionSearchText(tx);
  return tokens.every((tok) => haystack.includes(tok));
}

function matchesActivitySearch(item, query) {
  const tokens = getSearchTokens(query);
  if (tokens.length === 0) return true;
  const linkedTx = item.txId ? state.transactions.find((t) => t.id === item.txId) : null;
  const haystack = [
    stripHtmlTags(item.messageHtml),
    item.actor,
    item.meta,
    item.kind,
    formatSearchDateText(item.date),
    linkedTx ? buildTransactionSearchText(linkedTx) : '',
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return tokens.every((tok) => haystack.includes(tok));
}

function setActivitySearch(query) {
  state.activitySearch = String(query || '');
  state.activityVisibleCount = ACTIVITY_PAGE_SIZE;
  renderActivityPage();
}

function clearActivitySearch() {
  state.activitySearch = '';
  state.activityVisibleCount = ACTIVITY_PAGE_SIZE;
  const input = document.getElementById('activity-search-input');
  if (input) {
    input.value = '';
    input.focus();
  }
  renderActivityPage();
}

function setDashboardTxSearch(query) {
  state.dashboardTxSearch = String(query || '');
  renderDashboardRecentTransactions();
}

function clearDashboardTxSearch() {
  state.dashboardTxSearch = '';
  const input = document.getElementById('dashboard-tx-search-input');
  if (input) {
    input.value = '';
    input.focus();
  }
  renderDashboardRecentTransactions();
}

function openActivityWithCurrentSearch() {
  const q = String(state.dashboardTxSearch || '').trim();
  if (q) {
    state.activitySearch = q;
    state.activityVisibleCount = ACTIVITY_PAGE_SIZE;
  }
  navigateTo('activity');
}

// ============================================================================
// Bills & Expenses Payment Tracker
// ============================================================================

function parseLocalDate(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function getStartOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function isBillOverdue(bill) {
  if (bill.paid) return false;
  const due = parseLocalDate(bill.dueDate);
  if (!due) return false;
  return due < getStartOfToday();
}

function isBillDueSoon(bill) {
  if (bill.paid || isBillOverdue(bill)) return false;
  const due = parseLocalDate(bill.dueDate);
  if (!due) return false;
  const diffDays = Math.round((due - getStartOfToday()) / (1000 * 60 * 60 * 24));
  return diffDays >= 0 && diffDays <= 3;
}

function formatDueDateLabel(dateStr) {
  const due = parseLocalDate(dateStr);
  if (!due) return 'No due date';
  const today = getStartOfToday();
  const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24));
  const formatted = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  if (diffDays === 0) return `Due Today (${formatted})`;
  if (diffDays === 1) return `Due Tomorrow (${formatted})`;
  if (diffDays < 0) return `Overdue ${Math.abs(diffDays)}d • ${formatted}`;
  return `Due ${formatted}`;
}

function addMonthsClamped(baseDate, monthsToAdd) {
  const targetYear = baseDate.getFullYear();
  const targetMonth = baseDate.getMonth() + monthsToAdd;
  const anchorDay = baseDate.getDate();
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(anchorDay, maxDay));
}

function addDaysLocal(baseDate, daysToAdd) {
  return new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysToAdd);
}

function generateBillDueDates(startDateStr, frequency, customCount = null) {
  const base = parseLocalDate(startDateStr) || getStartOfToday();
  const meta = BILL_FREQUENCY_META[frequency] || BILL_FREQUENCY_META.oneoff;
  if (!meta.repeating) return [formatDateInputValue(base)];

  const raw = customCount !== null ? parseInt(customCount, 10) : meta.defaultCount;
  const count = Number.isNaN(raw) ? meta.defaultCount : Math.max(1, Math.min(60, raw));

  const dates = [];
  for (let i = 0; i < count; i++) {
    let nextDate = base;
    if (frequency === 'monthly') nextDate = addMonthsClamped(base, i);
    else if (frequency === 'quarterly') nextDate = addMonthsClamped(base, i * 3);
    else if (frequency === 'annual') nextDate = addMonthsClamped(base, i * 12);
    else if (frequency === 'biweekly') nextDate = addDaysLocal(base, i * 14);
    else if (frequency === 'weekly') nextDate = addDaysLocal(base, i * 7);
    dates.push(formatDateInputValue(nextDate));
  }
  return dates;
}

async function handleCreateBill() {
  if (activeSubmitLocks.has('create-bill')) return;

  const nameInput = document.getElementById('bill-name-input');
  const amountInput = document.getElementById('bill-amount-input');
  const dueInput = document.getElementById('bill-due-input');
  const catSelect = document.getElementById('bill-category-select');
  const freqSelect = document.getElementById('bill-frequency-select');
  const repeatCountInput = document.getElementById('bill-repeat-count-input');
  const respSelect = document.getElementById('bill-responsibility-select');
  const memberSelect = document.getElementById('bill-member-select');
  const noteInput = document.getElementById('bill-note-input');

  const name = (nameInput?.value || '').trim();
  const amount = parseFloat(amountInput?.value);
  const dueDate = dueInput?.value || getTodayDateInputValue();
  const category = catSelect?.value || 'bills';
  const frequency = freqSelect?.value || 'monthly';
  const responsibility = respSelect?.value || 'shared';
  const member = memberSelect?.value || 'both';
  const note = (noteInput?.value || '').trim();

  if (!name) {
    showFormError('add-bill-error', 'Please enter a bill name.');
    return;
  }
  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('add-bill-error', 'Please enter a valid amount greater than 0.');
    return;
  }

  const catMeta = CATEGORY_META[category] || CATEGORY_META.bills;
  const freqMeta = BILL_FREQUENCY_META[frequency] || BILL_FREQUENCY_META.oneoff;

  let repeatCount = 1;
  if (freqMeta.repeating) {
    const parsedCount = parseInt(repeatCountInput?.value || freqMeta.defaultCount, 10);
    if (Number.isNaN(parsedCount) || parsedCount < 1 || parsedCount > 60) {
      showFormError('add-bill-error', 'Repeat count must be between 1 and 60.');
      return;
    }
    repeatCount = parsedCount;
  }

  return runWithSubmitLock('create-bill', '#add-bill-modal button[type="submit"]', 'Saving bill...', async () => {
    const dueDates = generateBillDueDates(dueDate, frequency, repeatCount);
    const seriesId = freqMeta.repeating && dueDates.length > 1 ? generateId('series') : null;
    const createdAt = new Date();

    const ops = dueDates.map((occurrenceDate, idx) => {
      const billDoc = {
        id: generateId('bill'),
        seriesId,
        occurrenceIndex: idx + 1,
        totalOccurrences: dueDates.length,
        name,
        amount,
        dueDate: occurrenceDate,
        category,
        frequency,
        responsibility,
        member,
        note,
        paid: false,
        paidAt: null,
        paidAmount: null,
        paidBy: null,
        paidAccountName: null,
        paidTxId: null,
        createdAt,
      };
      return { type: 'set', collection: 'bills', id: billDoc.id, data: billDoc };
    });

    const scheduleSummary =
      freqMeta.repeating && dueDates.length > 1
        ? `${freqMeta.label} • ${dueDates.length} occurrences (${formatShortDate(dueDates[0])} – ${formatShortDate(dueDates[dueDates.length - 1])})`
        : formatDueDateLabel(dueDate);

    ops.push(
      buildActivityOp({
        kind: 'expense',
        actor: getMemberLabel(state.activeUser || member),
        messageHtml: `Scheduled ${freqMeta.repeating ? `${freqMeta.label.toLowerCase()} ` : ''}${responsibility} bill <span class="font-semibold">${escapeHtml(name)}</span> for <span class="font-bold text-slate-800">${formatCurrency(amount)}</span>.`,
        meta: scheduleSummary,
        icon: catMeta.icon,
        iconBg: catMeta.bg,
        iconColor: catMeta.color,
      })
    );

    const ok = await commitFirestoreOps(ops, 'add-bill-error');
    if (!ok) return;

    if (nameInput) nameInput.value = '';
    if (amountInput) amountInput.value = '';
    if (dueInput) dueInput.value = getTodayDateInputValue();
    if (noteInput) noteInput.value = '';
    showFormError('add-bill-error', '');

    closeSheet('add-bill-modal', 'add-bill-modal-backdrop');
    showToast(
      freqMeta.repeating && dueDates.length > 1
        ? `Added "${name}" (${dueDates.length} ${freqMeta.label.toLowerCase()} bills)`
        : `Bill "${name}" added`
    );
  });
}

function collectEditedBillOps(targetBill, editData, updateDueDate, ops, accountDeltas) {
  const catMeta = CATEGORY_META[editData.category] || CATEGORY_META.bills;
  const billUpdate = {
    name: editData.name,
    amount: editData.amount,
    category: editData.category,
    responsibility: editData.responsibility,
    member: editData.member,
    note: editData.note,
  };
  if (updateDueDate) billUpdate.dueDate = editData.dueDate;

  if (targetBill.paid && targetBill.paidTxId) {
    const oldPaid = targetBill.paidAmount ?? targetBill.amount;
    const diff = editData.amount - oldPaid;
    billUpdate.paidAmount = editData.amount;

    const tx = state.transactions.find((t) => t.id === targetBill.paidTxId);
    if (tx) {
      if (tx.accountId && Math.abs(diff) > 0.0001 && getAccountById(tx.accountId)) {
        accountDeltas[tx.accountId] = (accountDeltas[tx.accountId] || 0) - diff;
      }
      ops.push({
        type: 'update',
        collection: 'transactions',
        id: tx.id,
        data: {
          amount: editData.amount,
          note: editData.name,
          category: editData.category,
          categoryLabel: catMeta.label,
          responsibility: editData.responsibility,
        },
      });
    }
  }

  ops.push({
    type: 'update',
    collection: 'bills',
    id: targetBill.id,
    data: billUpdate,
  });
}

function handleSaveBillEdit() {
  const bill = state.bills.find((b) => b.id === state.activeEditBillId);
  if (!bill) return;

  const nameInput = document.getElementById('edit-bill-name-input');
  const amountInput = document.getElementById('edit-bill-amount-input');
  const dueInput = document.getElementById('edit-bill-due-input');
  const catSelect = document.getElementById('edit-bill-category-select');
  const respSelect = document.getElementById('edit-bill-responsibility-select');
  const memberSelect = document.getElementById('edit-bill-member-select');
  const noteInput = document.getElementById('edit-bill-note-input');

  const name = (nameInput?.value || '').trim();
  const amount = parseFloat(amountInput?.value);
  const dueDate = dueInput?.value || bill.dueDate;
  const category = catSelect?.value || bill.category || 'bills';
  const responsibility = respSelect?.value || bill.responsibility || 'shared';
  const member = memberSelect?.value || bill.member || 'both';
  const note = (noteInput?.value || '').trim();

  if (!name) {
    showFormError('edit-bill-error', 'Please enter a bill name.');
    return;
  }
  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('edit-bill-error', 'Please enter a valid amount greater than 0.');
    return;
  }

  showFormError('edit-bill-error', '');

  state.pendingBillEdit = {
    billId: bill.id,
    originalDueDate: bill.dueDate || '',
    name,
    amount,
    dueDate,
    category,
    responsibility,
    member,
    note,
  };

  if (bill.seriesId) {
    const succeedingCount = state.bills.filter(
      (b) => b.id !== bill.id && b.seriesId === bill.seriesId && (b.dueDate || '') > (bill.dueDate || '')
    ).length;

    if (succeedingCount > 0) {
      openConfirmEditBillModal(name, succeedingCount);
      return;
    }
  }

  applyBillEdit('single');
}

async function applyBillEdit(scope) {
  const editData = state.pendingBillEdit;
  if (!editData) {
    closeConfirmEditBillModal();
    return;
  }

  const bill = state.bills.find((b) => b.id === editData.billId);
  if (!bill) {
    closeConfirmEditBillModal();
    closeEditBillModal();
    return;
  }

  const fb = getFirebaseClient();
  const ops = [];
  const accountDeltas = {};

  collectEditedBillOps(bill, editData, true, ops, accountDeltas);

  let updatedCount = 1;
  if (scope === 'succeeding' && bill.seriesId) {
    state.bills.forEach((b) => {
      if (b.id !== bill.id && b.seriesId === bill.seriesId && (b.dueDate || '') > editData.originalDueDate) {
        collectEditedBillOps(b, editData, false, ops, accountDeltas);
        updatedCount += 1;
      }
    });
  }

  Object.entries(accountDeltas).forEach(([accId, delta]) => {
    if (Math.abs(delta) > 0.0001) {
      ops.push({ type: 'update', collection: 'accounts', id: accId, data: { balance: fb.increment(delta) } });
    }
  });

  const ok = await commitFirestoreOps(ops, 'edit-bill-error');
  if (!ok) return;

  closeConfirmEditBillModal();
  closeEditBillModal();
  showToast(
    updatedCount > 1
      ? `Applied changes to ${updatedCount} bills`
      : `Saved changes to "${editData.name}"`
  );
}

async function handlePayBill() {
  if (activeSubmitLocks.has('pay-bill')) return;

  const bill = state.bills.find((b) => b.id === state.activePayBillId);
  if (!bill) return;

  const amountInput = document.getElementById('pay-bill-amount-input');
  const acctSelect = document.getElementById('pay-bill-account-select');
  const memberSelect = document.getElementById('pay-bill-member-select');

  const amount = parseFloat(amountInput?.value);
  const accountId = acctSelect?.value || '';
  const member = memberSelect?.value || 'both';

  if (Number.isNaN(amount) || amount <= 0) {
    showFormError('pay-bill-error', 'Please enter a valid payment amount.');
    return;
  }

  return runWithSubmitLock('pay-bill', '#pay-bill-modal button[type="submit"]', 'Recording payment...', async () => {
    const fb = getFirebaseClient();
    const catMeta = CATEGORY_META[bill.category] || CATEGORY_META.bills;
    const ops = [];
    let accountName = 'External / Cash';

    if (accountId) {
      const acc = getAccountById(accountId);
      if (acc) {
        ops.push({ type: 'update', collection: 'accounts', id: acc.id, data: { balance: fb.increment(-amount) } });
        accountName = acc.name;
      }
    }

    const paidAt = new Date();
    // Record as an expense transaction so Dashboard & Analytics stay in sync
    const tx = {
      id: generateId('tx'),
      type: 'expense',
      amount,
      accountId: accountId || null,
      accountName,
      member,
      responsibility: bill.responsibility,
      frequency: bill.frequency,
      category: bill.category,
      categoryLabel: catMeta.label,
      note: bill.name,
      billId: bill.id,
      settled: false,
      date: paidAt,
    };

    ops.push({ type: 'set', collection: 'transactions', id: tx.id, data: tx });
    ops.push({
      type: 'update',
      collection: 'bills',
      id: bill.id,
      data: {
        paid: true,
        paidAt,
        paidAmount: amount,
        paidBy: member,
        paidAccountName: accountName,
        paidTxId: tx.id,
      },
    });

    const actor = getMemberLabel(member);
    ops.push(
      buildActivityOp({
        kind: 'expense',
        txId: tx.id,
        actor,
        messageHtml: `<span class="font-bold text-slate-800">${escapeHtml(actor)}</span> paid bill <span class="font-semibold">${escapeHtml(bill.name)}</span> (<span class="font-bold text-[#c93b32]">${formatCurrency(amount)}</span>).`,
        meta: accountName,
        icon: 'check-circle-2',
        iconBg: '#e0faee',
        iconColor: '#006e49',
      })
    );

    const ok = await commitFirestoreOps(ops, 'pay-bill-error');
    if (!ok) return;

    showFormError('pay-bill-error', '');
    closePayBillModal();
    showToast(`Paid ${bill.name} (${formatCurrency(amount)})`);
  });
}

async function undoBillPayment(billId) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill || !bill.paid) return;

  const fb = getFirebaseClient();
  const ops = [];

  if (bill.paidTxId) {
    const tx = state.transactions.find((t) => t.id === bill.paidTxId);
    if (tx) {
      if (tx.accountId && getAccountById(tx.accountId)) {
        ops.push({ type: 'update', collection: 'accounts', id: tx.accountId, data: { balance: fb.increment(tx.amount) } });
      }
      ops.push({ type: 'delete', collection: 'transactions', id: tx.id });
    }
    state.activities
      .filter((a) => a.txId === bill.paidTxId)
      .forEach((a) => ops.push({ type: 'delete', collection: 'activities', id: a.id }));
  }

  ops.push({
    type: 'update',
    collection: 'bills',
    id: bill.id,
    data: {
      paid: false,
      paidAt: null,
      paidAmount: null,
      paidBy: null,
      paidAccountName: null,
      paidTxId: null,
    },
  });

  const ok = await commitFirestoreOps(ops);
  if (!ok) return;
  showToast(`Marked "${bill.name}" as unpaid`);
}

async function deleteBill(billId) {
  const bill = state.bills.find((b) => b.id === billId);
  if (!bill) return;

  if (bill.seriesId) {
    const futureMatches = state.bills.filter(
      (b) => b.seriesId === bill.seriesId && (b.dueDate || '') >= (bill.dueDate || '')
    );
    if (futureMatches.length > 1) {
      openDeleteBillModal(billId);
      return;
    }
  }

  const ok = await commitFirestoreOps([{ type: 'delete', collection: 'bills', id: billId }]);
  if (!ok) return;
  showToast(`Deleted "${bill.name}"`);
}

async function confirmDeleteBill(mode) {
  const bill = state.bills.find((b) => b.id === state.activeDeleteBillId);
  if (!bill) {
    closeDeleteBillModal();
    return;
  }

  let targets = [bill];
  if (mode === 'future' && bill.seriesId) {
    targets = state.bills.filter(
      (b) => b.seriesId === bill.seriesId && (b.dueDate || '') >= (bill.dueDate || '')
    );
  }

  const ops = targets.map((b) => ({ type: 'delete', collection: 'bills', id: b.id }));
  const ok = await commitFirestoreOps(ops);
  if (!ok) return;

  closeDeleteBillModal();
  showToast(
    targets.length > 1
      ? `Deleted ${targets.length} occurrences of "${bill.name}"`
      : `Deleted "${bill.name}"`
  );
}

function setBillFilter(filter) {
  state.billFilter = filter;
  renderBillsPage();
}

function getBillMonthKey(bill) {
  const due = parseLocalDate(bill.dueDate);
  if (due) return getMonthKey(due);
  return getMonthKey(bill.createdAt || new Date());
}

function setBillMonth(monthKey) {
  state.billMonth = monthKey || 'all';
  renderBillsPage();
}

// ============================================================================
// Analytics Controls
// ============================================================================

function toggleAnalyticsRange() {
  state.analyticsRange = state.analyticsRange === 6 ? 3 : 6;
  renderAnalyticsWidgets();
}

function setSpendingScope(scope) {
  state.spendingScope = scope;
  renderAnalyticsWidgets();
}

// ============================================================================
// Clear All Cloud Data (Preserves Local User Selection)
// ============================================================================

async function resetSessionData() {
  const confirmed = window.confirm(
    'Clear all accounts, transactions, goals, bills, and activity from Firebase? This will update all synced devices.'
  );
  if (!confirmed) return;

  try {
    const fb = getFirebaseClient();
    await fb.clearAllCollections();
    state.selectedAccountId = 'all';
    setTrackType('expense');
    closeSheet('more-drawer', 'more-drawer-backdrop');
    showToast('All cloud data cleared');
  } catch (err) {
    console.error('Failed to clear Firebase data:', err);
    showToast(formatFirebaseError(err));
  }
}

// ============================================================================
// Page Rendering Functions
// ============================================================================

function renderCurrentPage() {
  if (state.currentPage === 'dashboard') renderDashboardPage();
  else if (state.currentPage === 'goals') renderGoalsPage();
  else if (state.currentPage === 'activity') renderActivityPage();
  else if (state.currentPage === 'bills') renderBillsPage();
  else if (state.currentPage === 'accounts') renderAccountsPage();
  else if (state.currentPage === 'calendar') renderCalendarPage();
  else if (state.currentPage === 'notes') renderNotesPage();
}

function renderDashboardPage() {
  const titleEl = document.getElementById('dashboard-account-title');
  const balanceEl = document.getElementById('dashboard-account-balance');
  const badgeEl = document.getElementById('dashboard-account-badge');
  const deltaEl = document.getElementById('dashboard-monthly-delta');
  const ccSummaryEl = document.getElementById('dashboard-credit-card-summary');
  const recentEl = document.getElementById('dashboard-recent-transactions');

  if (!titleEl || !balanceEl) return;

  const visibleAccounts = getVisibleAccounts();
  const cashAccounts = getCashAccounts();
  const activeUserCards = getActiveUserCreditCards();
  const cashAccountIds = new Set(cashAccounts.map((a) => a.id));
  const selectedAcc = state.selectedAccountId === 'all' ? null : getVisibleAccountById(state.selectedAccountId);
  const selectedIsCredit = isCreditCardAccount(selectedAcc);
  const now = new Date();

  const relevantTxs = state.transactions.filter((tx) => {
    const d = new Date(tx.date);
    const sameMonth = d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    if (!sameMonth) return false;
    if (selectedAcc) {
      return tx.accountId === selectedAcc.id || tx.toAccountId === selectedAcc.id;
    }
    if (!tx.accountId && !tx.toAccountId) return true;
    const fromCash = tx.accountId ? cashAccountIds.has(tx.accountId) || !getAccountById(tx.accountId) : false;
    const toCash = tx.toAccountId ? cashAccountIds.has(tx.toAccountId) || !getAccountById(tx.toAccountId) : false;
    return fromCash || toCash;
  });

  let monthlyNet = 0;
  for (const tx of relevantTxs) {
    if (tx.type === 'income') {
      if (selectedAcc || !isCreditCardAccount(getAccountById(tx.accountId))) {
        monthlyNet += tx.amount;
      }
    } else if (tx.type === 'expense') {
      if (selectedAcc || !isCreditCardAccount(getAccountById(tx.accountId))) {
        monthlyNet -= tx.amount;
      }
    } else if (tx.type === 'transfer') {
      if (selectedAcc) {
        if (tx.accountId === selectedAcc.id) monthlyNet -= tx.amount;
        if (tx.toAccountId === selectedAcc.id) monthlyNet += tx.amount;
      } else {
        // Paying a credit card from a cash account reduces actual money balance
        const fromIsCash = tx.accountId && cashAccountIds.has(tx.accountId);
        const toIsCredit = tx.toAccountId && isCreditCardAccount(getAccountById(tx.toAccountId));
        if (fromIsCash && toIsCredit) monthlyNet -= tx.amount;
      }
    }
  }

  if (selectedAcc) {
    titleEl.textContent = selectedIsCredit ? `${selectedAcc.name} • Remaining` : selectedAcc.name;
    balanceEl.textContent = formatCurrency(selectedAcc.balance);
    if (badgeEl) badgeEl.textContent = ACCOUNT_TYPE_LABELS[selectedAcc.type] || selectedAcc.type;
  } else {
    titleEl.textContent = 'Actual Money Balance';
    balanceEl.textContent = formatCurrency(getTotalBalance());
    if (badgeEl) {
      badgeEl.textContent = `${cashAccounts.length} cash`;
    }
  }

  if (deltaEl) {
    if (selectedIsCredit) {
      const limit = getCreditCardLimit(selectedAcc);
      const due = getCreditCardDue(selectedAcc);
      if (due > 0) {
        deltaEl.className = 'text-amber-300 text-[12px] font-bold flex items-center gap-1.5 mt-2';
        deltaEl.innerHTML = `<i data-lucide="receipt" class="w-4 h-4"></i> Bill to Pay: ${formatCurrency(due)} of ${formatCurrency(limit, false)} limit`;
      } else {
        deltaEl.className = 'text-[#3edfa4] text-[12px] font-bold flex items-center gap-1.5 mt-2';
        deltaEl.innerHTML = `<i data-lucide="check-circle-2" class="w-4 h-4"></i> Paid off • ${formatCurrency(limit, false)} limit`;
      }
    } else if (monthlyNet > 0) {
      deltaEl.className = 'text-[#3edfa4] text-[12px] font-bold flex items-center gap-1.5 mt-2';
      deltaEl.innerHTML = `<i data-lucide="trending-up" class="w-4 h-4"></i> +${formatCurrency(monthlyNet)} this month`;
    } else if (monthlyNet < 0) {
      deltaEl.className = 'text-[#ff8a80] text-[12px] font-bold flex items-center gap-1.5 mt-2';
      deltaEl.innerHTML = `<i data-lucide="trending-down" class="w-4 h-4"></i> ${formatCurrency(monthlyNet)} this month`;
    } else {
      deltaEl.className = 'text-slate-400 text-[12px] font-semibold flex items-center gap-1.5 mt-2';
      deltaEl.innerHTML = `<i data-lucide="minus" class="w-3.5 h-3.5"></i> ₱0.00 this month`;
    }
  }

  if (ccSummaryEl) {
    const showCcSummary = !selectedIsCredit && activeUserCards.length > 0;
    ccSummaryEl.classList.toggle('hidden', !showCcSummary);
    ccSummaryEl.innerHTML = showCcSummary ? buildCreditCardSummaryHtml(activeUserCards) : '';
  }

  // Recent Transactions (supports live search)
  renderDashboardRecentTransactions(false);

  renderAnalyticsWidgets();
  refreshIcons();
}

function renderDashboardRecentTransactions(shouldRefreshIcons = true) {
  const recentEl = document.getElementById('dashboard-recent-transactions');
  if (!recentEl) return;

  const visibleAccounts = getVisibleAccounts();
  const selectedAcc = state.selectedAccountId === 'all' ? null : getVisibleAccountById(state.selectedAccountId);
  const searchInput = document.getElementById('dashboard-tx-search-input');
  const clearBtn = document.getElementById('dashboard-tx-search-clear');
  const searchMetaEl = document.getElementById('dashboard-tx-search-meta');
  const searchCountEl = document.getElementById('dashboard-tx-search-count');

  const rawQuery = String(state.dashboardTxSearch || '');
  const trimmedQuery = rawQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  if (searchInput && searchInput.value !== rawQuery) {
    searchInput.value = rawQuery;
  }
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !isSearching);
  }

  const baseFiltered = selectedAcc
    ? state.transactions.filter((t) => t.accountId === selectedAcc.id || t.toAccountId === selectedAcc.id)
    : state.transactions.filter(isTransactionVisibleToActiveUser);

  const matched = isSearching ? baseFiltered.filter((tx) => matchesTransactionSearch(tx, trimmedQuery)) : baseFiltered;

  if (searchMetaEl) {
    searchMetaEl.classList.toggle('hidden', !isSearching);
  }
  if (searchCountEl && isSearching) {
    searchCountEl.textContent = `${matched.length} match${matched.length === 1 ? '' : 'es'} for "${trimmedQuery}"`;
  }

  if (matched.length === 0) {
    if (isSearching && baseFiltered.length > 0) {
      recentEl.innerHTML = `
        <div class="py-6 text-center">
          <div class="w-11 h-11 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-2.5">
            <i data-lucide="search-x" class="w-5 h-5 text-slate-400"></i>
          </div>
          <p class="text-[13px] font-bold text-slate-700">No matching transactions</p>
          <p class="text-[11px] text-slate-400 mt-1 mb-3">No results found for "${escapeHtml(trimmedQuery)}".</p>
          <button type="button" onclick="clearDashboardTxSearch()" class="bg-[#eef3fb] hover:bg-[#dfe8f7] text-[#1c3f60] text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition-colors">
            Clear Search
          </button>
        </div>
      `;
    } else {
      recentEl.innerHTML = `
        <div class="py-6 text-center">
          <div class="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <i data-lucide="receipt" class="w-6 h-6 text-slate-400"></i>
          </div>
          <p class="text-[14px] font-bold text-slate-700">No transactions yet</p>
          <p class="text-[12px] text-slate-400 mt-1 mb-4">Add an account and track your first income or expense.</p>
          <div class="flex justify-center gap-2">
            ${
              visibleAccounts.length === 0
                ? `<button type="button" onclick="toggleAddAccountModal()" class="bg-[#006e49] text-white text-[12px] font-bold px-4 py-2 rounded-xl inline-flex items-center gap-1.5"><i data-lucide="plus" class="w-4 h-4"></i> Add Account</button>`
                : `<button type="button" onclick="toggleTrackModal()" class="bg-[#006e49] text-white text-[12px] font-bold px-4 py-2 rounded-xl inline-flex items-center gap-1.5"><i data-lucide="plus" class="w-4 h-4"></i> Track Transaction</button>`
            }
          </div>
        </div>
      `;
    }
    if (shouldRefreshIcons) refreshIcons();
    return;
  }

  const limit = isSearching ? 20 : 5;
  const displayItems = matched.slice(0, limit);
  const moreMatchesHtml =
    isSearching && matched.length > limit
      ? `
        <div class="pt-3 text-center">
          <button type="button" onclick="openActivityWithCurrentSearch()" class="text-[11px] font-bold text-[#006e49] hover:text-[#005a3b] inline-flex items-center gap-1">
            View all ${matched.length} matches in Activity <i data-lucide="arrow-right" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      `
      : '';

  recentEl.innerHTML =
    displayItems
      .map((tx, i) => {
        const meta =
          tx.type === 'transfer'
            ? { icon: 'repeat', bg: '#d1ddf8', color: '#294c6f', label: 'Transfer' }
            : CATEGORY_META[tx.category] || { icon: 'receipt', bg: '#f0f4fb', color: '#294c6f', label: tx.categoryLabel };
        const title = tx.note || meta.label;
        const isIncome = tx.type === 'income';
        const isTransfer = tx.type === 'transfer';
        const amountClass = isIncome ? 'text-[#00895c]' : isTransfer ? 'text-[#294c6f]' : 'text-slate-800';
        const sign = isIncome ? '+' : isTransfer ? '' : '-';
        const divider = i < displayItems.length - 1 ? '<div class="ml-[56px] h-[1px] w-[calc(100%-56px)] bg-slate-100 my-3"></div>' : '';
        const editBtn = !isTransfer
          ? `<button type="button" title="Edit transaction" onclick="openEditTransactionModal('${escapeHtml(tx.id)}')" class="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors shrink-0"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>`
          : '';

        return `
          <div class="flex justify-between items-center gap-2">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-11 h-11 rounded-[16px] flex items-center justify-center shrink-0" style="background:${meta.bg}">
                <i data-lucide="${meta.icon}" class="w-5 h-5" style="color:${meta.color}"></i>
              </div>
              <div class="min-w-0">
                <h4 class="font-bold text-[14px] text-slate-800 truncate">${escapeHtml(title)}</h4>
                <p class="text-slate-500 text-[11px] mt-0.5 truncate">${formatTimestamp(tx.date)} • ${escapeHtml(tx.accountName)}</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="font-bold text-[14px] ${amountClass}">${sign}${formatCurrency(tx.amount)}</span>
              ${editBtn}
            </div>
          </div>
          ${divider}
        `;
      })
      .join('') + moreMatchesHtml;

  if (shouldRefreshIcons) refreshIcons();
}

function renderGoalsPage() {
  const streakEl = document.getElementById('goals-streak-text');
  const statusEl = document.getElementById('goals-status-text');
  const listEl = document.getElementById('goals-list');
  const bannerEl = document.getElementById('goals-milestone-banner');

  if (!listEl) return;

  if (streakEl) {
    streakEl.textContent =
      state.goalContributionsCount > 0
        ? `${state.goalContributionsCount} deposit${state.goalContributionsCount === 1 ? '' : 's'} logged!`
        : 'Start saving today';
  }
  if (statusEl) {
    statusEl.textContent = `${state.goals.length} active goal${state.goals.length === 1 ? '' : 's'}`;
  }

  // Update filter pills
  document.querySelectorAll('.goal-filter-btn').forEach((btn) => {
    const f = btn.dataset.filter;
    if (f === 'all') btn.textContent = `All Goals (${state.goals.length})`;
    const isActive = f === state.goalFilter;
    btn.className = isActive
      ? 'goal-filter-btn whitespace-nowrap bg-[#006e49] text-white px-4 py-2 rounded-full text-[11px] font-bold shadow-sm'
      : 'goal-filter-btn whitespace-nowrap bg-[#eff2f9] text-slate-600 px-4 py-2 rounded-full text-[11px] font-semibold';
  });

  const filtered =
    state.goalFilter === 'all' ? state.goals : state.goals.filter((g) => g.priority === state.goalFilter);

  if (filtered.length === 0) {
    const isFilteredEmpty = state.goals.length > 0;
    listEl.innerHTML = `
      <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
        <div class="w-12 h-12 bg-[#e0faee] rounded-2xl flex items-center justify-center mx-auto mb-3">
          <i data-lucide="target" class="w-6 h-6 text-[#006e49]"></i>
        </div>
        <h3 class="font-bold text-[15px] text-slate-800">${isFilteredEmpty ? 'No goals in this category' : 'No savings goals yet'}</h3>
        <p class="text-[12px] text-slate-500 mt-1 mb-4">${
          isFilteredEmpty
            ? 'Try switching filters or create a new goal in this category.'
            : 'Create a personal or joint goal to start tracking your savings milestones.'
        }</p>
        <button type="button" onclick="toggleNewGoalModal()" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
          <i data-lucide="plus" class="w-4 h-4"></i> ${isFilteredEmpty ? 'New Goal' : 'Create First Goal'}
        </button>
      </div>
    `;
  } else {
    listEl.innerHTML = filtered
      .map((g) => {
        const theme = GOAL_ICON_THEMES[g.icon] || GOAL_ICON_THEMES.shield;
        const pBadge = PRIORITY_LABELS[g.priority] || PRIORITY_LABELS.high;
        const gPct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
        const gRem = Math.max(0, g.targetAmount - g.savedAmount);
        const completed = g.savedAmount >= g.targetAmount;

        if (g.isJoint) {
          const marcoPct = g.targetAmount > 0 ? Math.min(100, Math.round((g.contributions.marco / g.targetAmount) * 100)) : 0;
          const chaiPct = g.targetAmount > 0 ? Math.min(100 - marcoPct, Math.round((g.contributions.chai / g.targetAmount) * 100)) : 0;
          return `
            <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 relative overflow-hidden">
              <div class="absolute top-0 right-0 bg-[#d1ddf8] text-[#1c3f60] text-[10px] font-bold px-3 py-1 rounded-bl-xl z-10 flex items-center gap-1">
                <i data-lucide="users" class="w-3 h-3"></i> Joint Goal
              </div>
              <div class="flex justify-between items-start mb-3 mt-2 pr-2">
                <div class="flex gap-3 min-w-0">
                  <div class="w-12 h-12 rounded-[18px] flex items-center justify-center shrink-0 mt-0.5" style="background:${theme.bg}">
                    <i data-lucide="${g.icon}" class="w-6 h-6" style="color:${theme.color}"></i>
                  </div>
                  <div class="min-w-0">
                    <h3 class="font-bold text-[16px] text-slate-800 truncate">${escapeHtml(g.name)}</h3>
                    <p class="text-slate-500 text-[12px] leading-snug mt-0.5">${escapeHtml(g.description)}</p>
                  </div>
                </div>
                <div class="mt-4 flex items-center gap-1 shrink-0">
                  <button type="button" title="Edit goal" onclick="openEditGoalModal('${escapeHtml(g.id)}')" class="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors">
                    <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                  </button>
                  <button type="button" title="Delete goal" onclick="deleteGoal('${escapeHtml(g.id)}')" class="w-7 h-7 rounded-full hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                    <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                  </button>
                </div>
              </div>

              <div class="flex items-baseline gap-1.5 mb-2">
                <span class="text-[15px] font-bold text-slate-800">${formatCurrency(g.savedAmount, false)}</span>
                <span class="text-slate-400 text-[13px]">/ ${formatCurrency(g.targetAmount, false)}</span>
                <span class="ml-auto font-bold text-[11px]" style="color:${completed ? '#00895c' : '#4a5a7b'}">${completed ? 'Completed!' : gPct + '%'}</span>
              </div>

              <div class="w-full bg-[#eaf1fb] rounded-full h-3 mb-2 flex overflow-hidden shadow-inner">
                <div class="bg-[#4a5a7b] h-full transition-all duration-300" style="width: ${marcoPct}%"></div>
                <div class="bg-[#7c8eb5] h-full border-l border-white/30 transition-all duration-300" style="width: ${chaiPct}%"></div>
              </div>

              <div class="flex justify-between items-center mb-4 px-1">
                <div class="flex items-center gap-1.5">
                  <div class="w-2.5 h-2.5 rounded-full bg-[#4a5a7b]"></div>
                  <span class="text-[11px] font-semibold text-slate-500">Marco (${formatCurrency(g.contributions.marco, false)})</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <div class="w-2.5 h-2.5 rounded-full bg-[#7c8eb5]"></div>
                  <span class="text-[11px] font-semibold text-slate-500">Chai (${formatCurrency(g.contributions.chai, false)})</span>
                </div>
              </div>

              <div class="flex justify-between items-center pt-2 border-t border-slate-100">
                <div class="flex -space-x-2">
                  ${renderMemberAvatar('marco', 'w-7 h-7 rounded-full text-[11px] border-2 border-white shadow-sm relative z-10')}
                  ${renderMemberAvatar('chai', 'w-7 h-7 rounded-full text-[11px] border-2 border-white shadow-sm relative z-0')}
                </div>
                <button type="button" onclick="openGoalDepositModal('${escapeHtml(g.id)}')" class="bg-[#f0f4fb] hover:bg-[#dfe8f7] text-[#4a5a7b] font-bold text-[12px] px-3.5 py-1.5 rounded-lg flex items-center gap-1 shadow-sm transition-colors">
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i> Split Deposit
                </button>
              </div>
            </div>
          `;
        }

        return `
          <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100">
            <div class="flex justify-between items-start gap-2 mb-3">
              <div class="flex gap-3 min-w-0">
                <div class="w-12 h-12 rounded-[18px] flex items-center justify-center shrink-0 mt-0.5" style="background:${theme.bg}">
                  <i data-lucide="${g.icon}" class="w-6 h-6" style="color:${theme.color}"></i>
                </div>
                <div class="min-w-0">
                  <h3 class="font-bold text-[16px] text-slate-800 truncate">${escapeHtml(g.name)}</h3>
                  <p class="text-slate-500 text-[12px] leading-snug mt-0.5">${escapeHtml(g.description)}</p>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <span class="text-[10px] font-bold px-2.5 py-1 rounded-full" style="background:${completed ? '#b7efd7' : pBadge.bg}; color:${completed ? '#00472f' : pBadge.color}">
                  ${completed ? 'Completed' : pBadge.text}
                </span>
                <button type="button" title="Edit goal" onclick="openEditGoalModal('${escapeHtml(g.id)}')" class="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors">
                  <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                </button>
                <button type="button" title="Delete goal" onclick="deleteGoal('${escapeHtml(g.id)}')" class="w-7 h-7 rounded-full hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>

            <div class="flex items-baseline gap-1.5 mb-2 mt-2">
              <span class="text-[15px] font-bold text-slate-800">${formatCurrency(g.savedAmount, false)}</span>
              <span class="text-slate-400 text-[13px]">/ ${formatCurrency(g.targetAmount, false)}</span>
              <span class="ml-auto font-bold text-[11px]" style="color:${theme.bar}">${gPct}%</span>
            </div>
            <div class="w-full bg-[#f0f2f5] rounded-full h-2 mb-4">
              <div class="h-2 rounded-full transition-all duration-300" style="width: ${gPct}%; background:${theme.bar}"></div>
            </div>

            <div class="flex justify-between items-center gap-2">
              <div class="bg-[#eef3fb] text-[#4a5a7b] text-[11px] font-bold px-3 py-1.5 rounded-[10px] flex items-center gap-1.5 truncate">
                <i data-lucide="${g.monthlyPace > 0 ? 'refresh-cw' : 'flag'}" class="w-3.5 h-3.5 shrink-0"></i>
                <span class="truncate">${g.monthlyPace > 0 ? `Pace: +${formatCurrency(g.monthlyPace, false)}/mo` : completed ? 'Target reached!' : `${formatCurrency(gRem, false)} left`}</span>
              </div>
              <button type="button" onclick="openGoalDepositModal('${escapeHtml(g.id)}')" class="text-[#006e49] hover:text-[#005a3b] font-bold text-[13px] flex items-center shrink-0">
                Deposit <i data-lucide="chevron-right" class="w-4 h-4"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Milestone banner for closest incomplete goal
  if (bannerEl) {
    const incomplete = state.goals
      .filter((g) => g.savedAmount < g.targetAmount)
      .sort((a, b) => a.targetAmount - a.savedAmount - (b.targetAmount - b.savedAmount));
    if (incomplete.length > 0) {
      const next = incomplete[0];
      const rem = next.targetAmount - next.savedAmount;
      bannerEl.classList.remove('hidden');
      bannerEl.innerHTML = `
        <div class="w-11 h-11 bg-[#b7efd7] rounded-full flex items-center justify-center shrink-0">
          <i data-lucide="award" class="w-5 h-5 text-[#006e49]"></i>
        </div>
        <div class="min-w-0">
          <h4 class="font-bold text-slate-800 text-[13px] truncate">${formatCurrency(rem, false)} away from ${escapeHtml(next.name)}</h4>
          <p class="text-slate-500 text-[12px] mt-0.5 truncate">${Math.round((next.savedAmount / next.targetAmount) * 100)}% funded — tap Deposit to boost it.</p>
        </div>
      `;
    } else {
      bannerEl.classList.add('hidden');
    }
  }

  refreshIcons();
}

function getMonthKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthKeyLabel(key) {
  const [yearStr, monthStr] = key.split('-');
  const d = new Date(Number(yearStr), Number(monthStr) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function renderActivityPage() {
  const monthSelect = document.getElementById('activity-month-select');
  const searchInput = document.getElementById('activity-search-input');
  const searchClearBtn = document.getElementById('activity-search-clear');
  const searchMetaEl = document.getElementById('activity-search-meta');
  const searchCountEl = document.getElementById('activity-search-count');
  const timelineEl = document.getElementById('activity-timeline');
  if (!timelineEl) return;

  const rawQuery = String(state.activitySearch || '');
  const trimmedQuery = rawQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  if (searchInput && searchInput.value !== rawQuery) {
    searchInput.value = rawQuery;
  }
  if (searchClearBtn) {
    searchClearBtn.classList.toggle('hidden', !isSearching);
  }

  if (monthSelect) {
    const nowYear = new Date().getFullYear();
    const monthKeys = new Set();
    for (let m = 1; m <= 12; m++) {
      monthKeys.add(`${nowYear}-${String(m).padStart(2, '0')}`);
    }
    state.activities.forEach((a) => monthKeys.add(getMonthKey(a.date)));

    const sortedKeys = Array.from(monthKeys).sort();
    monthSelect.innerHTML =
      '<option value="all">All Months</option>' +
      sortedKeys
        .map((key) => `<option value="${key}">${escapeHtml(formatMonthKeyLabel(key))}</option>`)
        .join('');
    monthSelect.value = state.activityMonth;
  }

  document.querySelectorAll('.activity-filter-btn').forEach((btn) => {
    const isActive = btn.dataset.filter === state.activityFilter;
    btn.className = isActive
      ? 'activity-filter-btn whitespace-nowrap bg-[#006e49] text-white px-4 py-1.5 rounded-full text-[11px] font-bold shadow-sm'
      : 'activity-filter-btn whitespace-nowrap bg-[#eff2f9] text-slate-600 px-4 py-1.5 rounded-full text-[11px] font-semibold';
  });

  const filtered = state.activities.filter((a) => {
    const matchesKind = state.activityFilter === 'all' || a.kind === state.activityFilter;
    const matchesMonth = state.activityMonth === 'all' || getMonthKey(a.date) === state.activityMonth;
    const matchesQuery = !isSearching || matchesActivitySearch(a, trimmedQuery);
    return matchesKind && matchesMonth && matchesQuery;
  });

  if (searchMetaEl) {
    searchMetaEl.classList.toggle('hidden', !isSearching);
  }
  if (searchCountEl && isSearching) {
    searchCountEl.textContent = `${filtered.length} match${filtered.length === 1 ? '' : 'es'} for "${trimmedQuery}"`;
  }

  if (filtered.length === 0) {
    const hasFilter = state.activityFilter !== 'all' || state.activityMonth !== 'all' || isSearching;
    const emptyTitle = isSearching
      ? 'No matching transactions'
      : state.activities.length > 0 || hasFilter
      ? 'No matching activity'
      : 'No activity yet';
    const emptySubtitle = isSearching
      ? `No results found for "${escapeHtml(trimmedQuery)}". Try a different keyword or clear filters.`
      : hasFilter && state.activities.length > 0
      ? 'Try selecting All Months or switching the activity filter.'
      : 'Your transactions, transfers, account updates, and goal deposits will show up here.';
    const emptyActionHtml = isSearching
      ? `<button type="button" onclick="clearActivitySearch()" class="bg-[#eef3fb] hover:bg-[#dfe8f7] text-[#1c3f60] text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
          <i data-lucide="x" class="w-4 h-4"></i> Clear Search
        </button>`
      : `<button type="button" onclick="toggleTrackModal()" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
          <i data-lucide="plus" class="w-4 h-4"></i> Track Transaction
        </button>`;

    timelineEl.innerHTML = `
      <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
        <div class="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
          <i data-lucide="${isSearching ? 'search-x' : 'history'}" class="w-6 h-6 text-slate-400"></i>
        </div>
        <h3 class="font-bold text-[15px] text-slate-800">${emptyTitle}</h3>
        <p class="text-[12px] text-slate-500 mt-1 mb-4">${emptySubtitle}</p>
        ${emptyActionHtml}
      </div>
    `;
    refreshIcons();
    return;
  }

  const visibleItems = filtered.slice(0, state.activityVisibleCount);
  const remainingCount = filtered.length - visibleItems.length;

  const viewMoreHtml =
    remainingCount > 0
      ? `
        <div class="pt-4 text-center space-y-2">
          <p class="text-[11px] font-semibold text-slate-400">Showing ${visibleItems.length} of ${filtered.length}</p>
          <button type="button" id="activity-view-more-btn" onclick="loadMoreActivity()" class="w-full bg-white hover:bg-slate-50 text-[#006e49] border border-slate-200 font-bold text-[12px] py-2.5 rounded-xl shadow-sm flex items-center justify-center gap-1.5 transition-colors">
            <i data-lucide="chevron-down" class="w-4 h-4"></i> View More (${remainingCount} more)
          </button>
        </div>
      `
      : filtered.length > ACTIVITY_PAGE_SIZE
      ? `<p class="text-center text-[11px] font-semibold text-slate-400 pt-4">Showing all ${filtered.length} activities</p>`
      : '';

  timelineEl.innerHTML = `
    <div class="relative space-y-4">
      ${visibleItems
        .map((item, idx) => {
          const line =
            idx < visibleItems.length - 1
              ? '<div class="absolute left-6 top-12 bottom-[-16px] w-0.5 bg-slate-200 z-0"></div>'
              : '';

          let avatarHtml = `
            <div class="w-9 h-9 bg-[#eaf1fb] rounded-full flex items-center justify-center shadow-sm">
              <i data-lucide="users" class="w-4 h-4 text-[#1c3f60]"></i>
            </div>
          `;
          if (item.actor === 'Marco') {
            avatarHtml = renderMemberAvatar('marco', 'w-9 h-9 rounded-full text-[13px] shadow-sm');
          } else if (item.actor === 'Chai') {
            avatarHtml = renderMemberAvatar('chai', 'w-9 h-9 rounded-full text-[13px] shadow-sm');
          } else if (item.actor === 'System') {
            avatarHtml = `
              <div class="w-9 h-9 bg-slate-100 rounded-full flex items-center justify-center shadow-sm">
                <i data-lucide="refresh-cw" class="w-4 h-4 text-slate-600"></i>
              </div>
            `;
          }

          const linkedTx = item.txId ? state.transactions.find((t) => t.id === item.txId) : null;
          const canEditTx = Boolean(linkedTx && linkedTx.type !== 'transfer');
          const actionBtns = item.txId
            ? `<div class="mt-2 flex items-center gap-3">
                 ${
                   canEditTx
                     ? `<button type="button" title="Edit transaction" onclick="openEditTransactionModal('${escapeHtml(item.txId)}')" class="text-[10px] font-bold text-[#006e49] hover:text-[#005a3b] inline-flex items-center gap-1 transition-colors"><i data-lucide="pencil" class="w-3 h-3"></i> Edit</button>`
                     : ''
                 }
                 <button type="button" title="Remove transaction" onclick="deleteTransaction('${escapeHtml(item.txId)}')" class="text-[10px] font-bold text-slate-400 hover:text-[#c93b32] inline-flex items-center gap-1 transition-colors"><i data-lucide="trash-2" class="w-3 h-3"></i> Remove</button>
               </div>`
            : '';

          return `
            <div class="activity-timeline-item relative flex items-start gap-3">
              ${line}
              <div class="relative z-10 w-12 h-12 shrink-0 bg-white border-4 border-[#fafafc] rounded-full flex items-center justify-center">
                ${avatarHtml}
              </div>
              <div class="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-100 flex-1 relative z-10 min-w-0">
                <div class="flex justify-between items-start gap-3">
                  <div class="min-w-0">
                    <p class="text-[13px] text-slate-700 leading-snug">${item.messageHtml}</p>
                    <p class="text-[10px] text-slate-500 mt-1.5 font-semibold uppercase tracking-wider">${formatTimestamp(item.date)} • ${escapeHtml(item.meta)}</p>
                    ${actionBtns}
                  </div>
                  <div class="p-2 rounded-xl shrink-0" style="background:${item.iconBg || '#f0f4fb'}">
                    <i data-lucide="${item.icon || 'receipt'}" class="w-4 h-4" style="color:${item.iconColor || '#294c6f'}"></i>
                  </div>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
    ${viewMoreHtml}
  `;

  refreshIcons();
}

function renderAnalyticsWidgets() {
  const burnEl = document.getElementById('analytics-burn-rate');
  const burnBadge = document.getElementById('analytics-burn-badge');
  const inflowEl = document.getElementById('analytics-total-inflow');
  const rangeSubtitle = document.getElementById('analytics-range-subtitle');
  const rangeLabel = document.getElementById('analytics-range-label');
  const barsContainer = document.getElementById('analytics-bars-container');
  const barsEmptyNote = document.getElementById('analytics-bars-empty-note');
  const donutRing = document.getElementById('analytics-donut-ring');
  const donutTotal = document.getElementById('analytics-donut-total');
  const spendingList = document.getElementById('analytics-spending-list');
  const incomeList = document.getElementById('analytics-income-list');
  const incomeMonth = document.getElementById('analytics-income-month');
  const tabAll = document.getElementById('spending-tab-all');
  const tabShared = document.getElementById('spending-tab-shared');

  if (!burnEl || !barsContainer) return;

  const now = new Date();
  if (incomeMonth) incomeMonth.textContent = getCurrentMonthYearLabel();

  const expenses = state.transactions.filter((t) => t.type === 'expense');
  const incomes = state.transactions.filter((t) => t.type === 'income');

  const monthlyBurn = expenses
    .filter((t) => {
      const d = new Date(t.date);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    })
    .reduce((s, t) => s + t.amount, 0);

  const totalInflow = incomes.reduce((s, t) => s + t.amount, 0);

  burnEl.textContent = formatCurrency(monthlyBurn);
  inflowEl.textContent = formatCurrency(totalInflow);

  if (burnBadge) {
    if (monthlyBurn > 0 && totalInflow > 0) {
      const ratio = Math.round((monthlyBurn / totalInflow) * 100);
      burnBadge.textContent = `${ratio}% of inflow`;
      burnBadge.classList.remove('hidden');
    } else {
      burnBadge.classList.add('hidden');
    }
  }

  // Savings Growth Bar Chart (last N months)
  const nMonths = state.analyticsRange;
  if (rangeSubtitle) rangeSubtitle.textContent = `Last ${nMonths} Months`;
  if (rangeLabel) rangeLabel.textContent = `${nMonths} Months`;

  const buckets = [];
  for (let i = nMonths - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({
      year: d.getFullYear(),
      month: d.getMonth(),
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      net: 0,
      isCurrent: i === 0,
    });
  }

  for (const tx of state.transactions) {
    if (tx.type !== 'income' && tx.type !== 'expense') continue;
    const d = new Date(tx.date);
    const bucket = buckets.find((b) => b.year === d.getFullYear() && b.month === d.getMonth());
    if (bucket) {
      bucket.net += tx.type === 'income' ? tx.amount : -tx.amount;
    }
  }

  const maxAbs = Math.max(...buckets.map((b) => Math.abs(b.net)), 0);
  const hasAnyBarData = maxAbs > 0;

  if (barsEmptyNote) {
    barsEmptyNote.classList.toggle('hidden', hasAnyBarData);
  }

  barsContainer.innerHTML = `
    <div class="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
      <div class="w-full h-[1px] bg-slate-700/30"></div>
      <div class="w-full h-[1px] bg-slate-700/30"></div>
      <div class="w-full h-[1px] bg-slate-700/30"></div>
      <div class="w-full h-[1px] bg-slate-700/30"></div>
    </div>
    ${buckets
      .map((b) => {
        const pctHeight = hasAnyBarData && b.net !== 0 ? Math.max(12, Math.round((Math.abs(b.net) / maxAbs) * 92)) : 4;
        const isNeg = b.net < 0;
        const barColor =
          b.net === 0
            ? 'bg-slate-700/40'
            : isNeg
            ? 'bg-[#ff8a80]'
            : b.isCurrent
            ? 'bg-[#3edfa4]'
            : 'bg-[#3edfa4]/50 hover:bg-[#3edfa4]';

        return `
          <div class="w-full h-full flex flex-col items-center justify-end gap-2 relative z-10">
            <div class="w-full flex-1 flex items-end">
              <div class="w-full ${barColor} rounded-t-[6px] transition-all duration-300 cursor-pointer group relative" style="height: ${pctHeight}%">
                <div class="absolute -top-7 left-1/2 -translate-x-1/2 bg-white text-slate-800 text-[10px] font-bold px-2 py-0.5 rounded-[6px] opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow">
                  ${formatCompactCurrency(b.net)}
                </div>
              </div>
            </div>
            <span class="text-[10px] ${b.isCurrent ? 'font-bold text-white' : 'font-semibold text-slate-400'}">${b.label}</span>
          </div>
        `;
      })
      .join('')}
  `;

  // Spending Breakdown (All vs Shared toggle)
  if (tabAll && tabShared) {
    if (state.spendingScope === 'all') {
      tabAll.className = 'px-2.5 py-1 rounded-full bg-white text-slate-800 shadow-sm';
      tabShared.className = 'px-2.5 py-1 rounded-full text-slate-500';
    } else {
      tabShared.className = 'px-2.5 py-1 rounded-full bg-white text-slate-800 shadow-sm';
      tabAll.className = 'px-2.5 py-1 rounded-full text-slate-500';
    }
  }

  const scopedExpenses =
    state.spendingScope === 'shared'
      ? expenses.filter((t) => t.responsibility === 'shared')
      : expenses;

  const totalSpent = scopedExpenses.reduce((s, t) => s + t.amount, 0);
  if (donutTotal) donutTotal.textContent = formatCompactCurrency(totalSpent);

  if (totalSpent <= 0) {
    if (donutRing) donutRing.style.background = 'conic-gradient(#e2e8f0 0% 100%)';
    if (spendingList) {
      spendingList.innerHTML = `<p class="text-center text-[12px] text-slate-400 py-2">No ${state.spendingScope === 'shared' ? 'shared ' : ''}expenses logged yet.</p>`;
    }
  } else {
    const byCat = {};
    for (const tx of scopedExpenses) {
      byCat[tx.category] = (byCat[tx.category] || 0) + tx.amount;
    }
    const entries = Object.entries(byCat)
      .map(([cat, amount]) => {
        const meta = CATEGORY_META[cat] || { label: cat, chartColor: '#4a5a7b' };
        return {
          cat,
          label: meta.label,
          color: meta.chartColor || meta.color || '#4a5a7b',
          amount,
          pct: (amount / totalSpent) * 100,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    // Build real conic-gradient
    let cursor = 0;
    const stops = entries.map((e) => {
      const start = cursor;
      cursor += e.pct;
      return `${e.color} ${start.toFixed(1)}% ${cursor.toFixed(1)}%`;
    });
    if (donutRing) donutRing.style.background = `conic-gradient(${stops.join(', ')})`;

    if (spendingList) {
      spendingList.innerHTML = entries
        .map((e) => {
          const roundedPct = Math.round(e.pct);
          return `
            <div class="flex items-center gap-3">
              <div class="w-3 h-3 rounded-full shrink-0" style="background:${e.color}"></div>
              <div class="flex-1 min-w-0">
                <div class="flex justify-between items-center mb-1.5 gap-2">
                  <span class="text-[13px] font-bold text-slate-800 truncate">${escapeHtml(e.label)}</span>
                  <span class="text-[12px] font-bold shrink-0" style="color:${e.color}">${formatCurrency(e.amount, false)} (${roundedPct}%)</span>
                </div>
                <div class="w-full bg-[#f0f2f5] rounded-full h-1.5">
                  <div class="h-1.5 rounded-full transition-all duration-300" style="width: ${Math.max(2, roundedPct)}%; background:${e.color}"></div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  // Household Income Breakdown
  if (incomeList) {
    const members = {
      marco: { id: 'marco', name: 'Marco', salary_primary: 0, salary_side: 0, other_income: 0, primaryColor: '#4a5a7b', sideColor: '#7c8eb5', otherColor: '#a6bff3' },
      chai: { id: 'chai', name: 'Chai', salary_primary: 0, salary_side: 0, other_income: 0, primaryColor: '#00895c', sideColor: '#3edfa4', otherColor: '#9beed0' },
    };

    for (const tx of incomes) {
      const key = ['salary_primary', 'salary_side', 'other_income'].includes(tx.category)
        ? tx.category
        : 'other_income';
      if (tx.member === 'marco') {
        members.marco[key] += tx.amount;
      } else if (tx.member === 'chai') {
        members.chai[key] += tx.amount;
      } else {
        members.marco[key] += tx.amount / 2;
        members.chai[key] += tx.amount / 2;
      }
    }

    incomeList.innerHTML = Object.values(members)
      .map((m) => {
        const total = m.salary_primary + m.salary_side + m.other_income;
        const p1 = total > 0 ? (m.salary_primary / total) * 100 : 0;
        const p2 = total > 0 ? (m.salary_side / total) * 100 : 0;
        const p3 = total > 0 ? (m.other_income / total) * 100 : 0;

        return `
          <div class="flex items-center gap-3">
            ${renderMemberAvatar(m.id, 'w-8 h-8 rounded-full text-[12px] border-2 border-slate-100 shadow-sm')}
            <div class="flex-1 min-w-0">
              <div class="flex justify-between items-center mb-1.5">
                <span class="text-[13px] font-bold text-slate-800">${m.name}</span>
                <span class="text-[13px] font-bold ${total > 0 ? 'text-slate-800' : 'text-slate-400'}">${formatCurrency(total, false)}</span>
              </div>
              <div class="w-full bg-[#f0f2f5] rounded-full h-2 flex overflow-hidden">
                ${
                  total > 0
                    ? `
                      <div class="h-full" style="width:${p1}%; background:${m.primaryColor}" title="Primary Salary"></div>
                      <div class="h-full" style="width:${p2}%; background:${m.sideColor}" title="Side Project"></div>
                      <div class="h-full" style="width:${p3}%; background:${m.otherColor}" title="Other Income"></div>
                    `
                    : ''
                }
              </div>
              <div class="flex flex-wrap gap-3 mt-1">
                ${
                  total === 0
                    ? '<span class="text-[10px] text-slate-400 font-medium">No income logged yet</span>'
                    : `
                      ${m.salary_primary > 0 ? `<span class="text-[10px] text-slate-500 font-semibold"><span class="inline-block w-1.5 h-1.5 rounded-full mr-1" style="background:${m.primaryColor}"></span>Salary</span>` : ''}
                      ${m.salary_side > 0 ? `<span class="text-[10px] text-slate-500 font-semibold"><span class="inline-block w-1.5 h-1.5 rounded-full mr-1" style="background:${m.sideColor}"></span>Side Project</span>` : ''}
                      ${m.other_income > 0 ? `<span class="text-[10px] text-slate-500 font-semibold"><span class="inline-block w-1.5 h-1.5 rounded-full mr-1" style="background:${m.otherColor}"></span>Other</span>` : ''}
                    `
                }
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  refreshIcons();
}

function renderBillsPage() {
  const monthSelect = document.getElementById('bills-month-select');
  const unpaidTotalEl = document.getElementById('bills-unpaid-total');
  const unpaidCountEl = document.getElementById('bills-unpaid-count');
  const paidTotalEl = document.getElementById('bills-paid-total');
  const paidCountEl = document.getElementById('bills-paid-count');
  const progressSummaryEl = document.getElementById('bills-progress-summary');
  const progressPctEl = document.getElementById('bills-progress-pct');
  const progressBarEl = document.getElementById('bills-progress-bar');
  const ccSectionEl = document.getElementById('bills-credit-cards-section');
  const ccListEl = document.getElementById('bills-credit-cards-list');
  const listEl = document.getElementById('bills-list');

  if (!listEl) return;

  if (monthSelect) {
    const nowYear = new Date().getFullYear();
    const monthKeys = new Set();
    for (let m = 1; m <= 12; m++) {
      monthKeys.add(`${nowYear}-${String(m).padStart(2, '0')}`);
    }
    state.bills.forEach((b) => monthKeys.add(getBillMonthKey(b)));
    if (state.billMonth !== 'all') monthKeys.add(state.billMonth);

    const sortedKeys = Array.from(monthKeys).sort();
    monthSelect.innerHTML =
      '<option value="all">All Months</option>' +
      sortedKeys
        .map((key) => `<option value="${key}">${escapeHtml(formatMonthKeyLabel(key))}</option>`)
        .join('');
    monthSelect.value = state.billMonth;
  }

  const monthBills =
    state.billMonth === 'all'
      ? state.bills
      : state.bills.filter((b) => getBillMonthKey(b) === state.billMonth);

  const creditCards = getCreditCardAccounts();
  const unpaidCards = creditCards.filter((c) => getCreditCardDue(c) > 0);
  const paidOffCards = creditCards.filter((c) => getCreditCardDue(c) <= 0);
  const creditCardsDueTotal = unpaidCards.reduce((sum, c) => sum + getCreditCardDue(c), 0);

  const unpaidBills = monthBills.filter((b) => !b.paid);
  const paidBills = monthBills.filter((b) => b.paid);
  const overdueBills = monthBills.filter((b) => isBillOverdue(b));

  const unpaidTotal = unpaidBills.reduce((sum, b) => sum + b.amount, 0) + creditCardsDueTotal;
  const paidTotal = paidBills.reduce((sum, b) => sum + (b.paidAmount ?? b.amount), 0);
  const totalUnpaidCount = unpaidBills.length + unpaidCards.length;
  const totalCount = monthBills.length + creditCards.length;
  const totalPaidCount = paidBills.length + paidOffCards.length;
  const pct = totalCount > 0 ? Math.round((totalPaidCount / totalCount) * 100) : 0;

  if (unpaidTotalEl) unpaidTotalEl.textContent = formatCurrency(unpaidTotal);
  if (unpaidCountEl) {
    unpaidCountEl.textContent =
      overdueBills.length > 0
        ? `${overdueBills.length} overdue`
        : `${totalUnpaidCount} due`;
  }
  if (paidTotalEl) paidTotalEl.textContent = formatCurrency(paidTotal);
  if (paidCountEl) paidCountEl.textContent = `${paidBills.length} paid`;
  if (progressSummaryEl) {
    progressSummaryEl.textContent = `${totalPaidCount} of ${totalCount} bill${totalCount === 1 ? '' : 's'} settled`;
  }
  if (progressPctEl) progressPctEl.textContent = `${pct}%`;
  if (progressBarEl) progressBarEl.style.width = `${pct}%`;

  // Render Credit Card Bills section respecting active filter
  const filteredCards = creditCards.filter((c) => {
    const due = getCreditCardDue(c);
    if (state.billFilter === 'unpaid') return due > 0;
    if (state.billFilter === 'overdue') return false;
    if (state.billFilter === 'paid') return due <= 0;
    if (state.billFilter === 'shared') return c.owner === 'joint';
    return true;
  });

  if (ccSectionEl && ccListEl) {
    if (filteredCards.length === 0) {
      ccSectionEl.classList.add('hidden');
      ccListEl.innerHTML = '';
    } else {
      ccSectionEl.classList.remove('hidden');
      ccListEl.innerHTML = filteredCards
        .map((card) => {
          const limit = getCreditCardLimit(card);
          const due = getCreditCardDue(card);
          const usedPct = limit > 0 ? Math.min(100, Math.round((due / limit) * 100)) : 0;
          const ownerLabel = card.owner === 'joint' ? 'Joint' : card.owner === 'marco' ? 'Marco' : 'Chai';
          const dueLabel = formatDueDayLabel(card.dueDay);
          const isDue = due > 0;
          const badgeHtml = isDue
            ? '<span class="bg-[#fbe7e6] text-[#c93b32] text-[10px] font-bold px-2.5 py-0.5 rounded-full">Bill Due</span>'
            : '<span class="bg-[#e0faee] text-[#006e49] text-[10px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"><i data-lucide="check" class="w-3 h-3"></i> Paid Off</span>';

          return `
            <div class="credit-card-bill-item bg-white rounded-2xl p-4 shadow-sm border ${isDue ? 'border-amber-200' : 'border-[#d3f2e3] bg-[#fafdfb]'}">
              <div class="flex justify-between items-start gap-2">
                <div class="flex items-start gap-3 min-w-0">
                  <div class="w-11 h-11 rounded-[16px] bg-[#eef3fb] flex items-center justify-center shrink-0 mt-0.5">
                    <i data-lucide="credit-card" class="w-5 h-5 text-[#1c3f60]"></i>
                  </div>
                  <div class="min-w-0">
                    <h4 class="font-bold text-[15px] text-slate-800 truncate">${escapeHtml(card.name)}</h4>
                    <p class="text-[11px] text-slate-500 font-medium mt-0.5 truncate">${escapeHtml(dueLabel)} • ${ownerLabel}</p>
                    <p class="text-[11px] text-[#294c6f] font-semibold mt-0.5">Remaining Credit: ${formatCurrency(card.balance)} / ${formatCurrency(limit, false)}</p>
                  </div>
                </div>
                <div class="text-right shrink-0 flex flex-col items-end gap-1">
                  <p class="font-bold text-[15px] ${isDue ? 'text-[#c93b32]' : 'text-[#00895c]'}">${formatCurrency(due)}</p>
                  ${badgeHtml}
                </div>
              </div>

              <div class="w-full bg-slate-100 rounded-full h-1.5 mt-3 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300 ${usedPct >= 80 ? 'bg-[#c93b32]' : usedPct > 0 ? 'bg-amber-500' : 'bg-[#00895c]'}" style="width: ${usedPct}%"></div>
              </div>

              <div class="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100">
                <span class="text-[10px] font-semibold text-slate-500">${usedPct}% of credit limit used</span>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" onclick="openTrackForAccount('${escapeHtml(card.id)}', 'expense')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold px-2.5 py-1.5 rounded-xl transition-colors">
                    + Charge
                  </button>
                  ${
                    isDue
                      ? `<button type="button" onclick="openPayCreditCardModal('${escapeHtml(card.id)}')" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl inline-flex items-center gap-1 shadow-sm transition-colors">
                           <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> Pay Card
                         </button>`
                      : ''
                  }
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }

  // Update filter pills
  document.querySelectorAll('.bill-filter-btn').forEach((btn) => {
    const f = btn.dataset.filter;
    if (f === 'all') btn.textContent = `All (${totalCount})`;
    if (f === 'overdue') {
      btn.textContent = overdueBills.length > 0 ? `Overdue (${overdueBills.length})` : 'Overdue';
    }
    const isActive = f === state.billFilter;
    btn.className = isActive
      ? 'bill-filter-btn whitespace-nowrap bg-[#006e49] text-white px-4 py-1.5 rounded-full text-[11px] font-bold shadow-sm'
      : 'bill-filter-btn whitespace-nowrap bg-[#eff2f9] text-slate-600 px-4 py-1.5 rounded-full text-[11px] font-semibold';
  });

  let filtered = monthBills.filter((b) => {
    if (state.billFilter === 'unpaid') return !b.paid;
    if (state.billFilter === 'overdue') return isBillOverdue(b);
    if (state.billFilter === 'paid') return b.paid;
    if (state.billFilter === 'shared') return b.responsibility === 'shared';
    return true;
  });

  // Sort: unpaid first by earliest due date, then paid by most recently paid
  filtered = [...filtered].sort((a, b) => {
    if (a.paid !== b.paid) return a.paid ? 1 : -1;
    if (!a.paid) return (a.dueDate || '').localeCompare(b.dueDate || '');
    return new Date(b.paidAt || 0) - new Date(a.paidAt || 0);
  });

  if (filtered.length === 0) {
    const isFilteredEmpty = state.bills.length > 0;
    const monthNote =
      state.billMonth !== 'all'
        ? `No bills for ${formatMonthKeyLabel(state.billMonth)}`
        : 'No bills match this filter';
    listEl.innerHTML = `
      <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
        <div class="w-12 h-12 bg-[#fbe7e6] rounded-2xl flex items-center justify-center mx-auto mb-3">
          <i data-lucide="receipt" class="w-6 h-6 text-[#c93b32]"></i>
        </div>
        <h3 class="font-bold text-[15px] text-slate-800">${isFilteredEmpty ? monthNote : 'No bills yet'}</h3>
        <p class="text-[12px] text-slate-500 mt-1 mb-4">${
          isFilteredEmpty
            ? 'Switch months, change filters, or add a new bill.'
            : 'Add rent, utilities, or subscriptions to track due dates and mark them paid.'
        }</p>
        <button type="button" onclick="toggleAddBillModal()" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
          <i data-lucide="plus" class="w-4 h-4"></i> ${isFilteredEmpty ? 'Add Bill' : 'Add First Bill'}
        </button>
      </div>
    `;
    refreshIcons();
    return;
  }

  listEl.innerHTML = filtered
    .map((bill) => {
      const catMeta = CATEGORY_META[bill.category] || CATEGORY_META.bills;
      const overdue = isBillOverdue(bill);
      const dueSoon = isBillDueSoon(bill);
      const freqMeta = BILL_FREQUENCY_META[bill.frequency] || BILL_FREQUENCY_META.oneoff;
      const freqLabel =
        freqMeta.repeating && bill.totalOccurrences > 1
          ? `${freqMeta.label} • ${bill.occurrenceIndex}/${bill.totalOccurrences}`
          : freqMeta.label;
      const scopeLabel = bill.responsibility === 'shared' ? 'Shared' : 'Personal';

      let statusBadge = `<span class="bg-[#eaf1fb] text-[#1c3f60] text-[10px] font-bold px-2.5 py-0.5 rounded-full">Upcoming</span>`;
      if (bill.paid) {
        statusBadge = `<span class="bg-[#e0faee] text-[#006e49] text-[10px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1"><i data-lucide="check" class="w-3 h-3"></i> Paid</span>`;
      } else if (overdue) {
        statusBadge = `<span class="bg-[#fbe7e6] text-[#c93b32] text-[10px] font-bold px-2.5 py-0.5 rounded-full">Overdue</span>`;
      } else if (dueSoon) {
        statusBadge = `<span class="bg-[#fff3cd] text-[#b97a00] text-[10px] font-bold px-2.5 py-0.5 rounded-full">Due Soon</span>`;
      }

      const cardBorder = overdue ? 'border-[#f5c2bf]' : bill.paid ? 'border-[#d3f2e3] bg-[#fafdfb]' : 'border-slate-100';

      const subline = bill.paid
        ? `Paid by ${escapeHtml(getMemberLabel(bill.paidBy))} • ${escapeHtml(bill.paidAccountName || 'External')}`
        : `${formatDueDateLabel(bill.dueDate)}`;

      const editBtn = `<button type="button" title="Edit bill" onclick="openEditBillModal('${escapeHtml(bill.id)}')" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors">
             <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
           </button>`;

      const actionBtn = bill.paid
        ? `<button type="button" onclick="undoBillPayment('${escapeHtml(bill.id)}')" class="bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 transition-colors">
             <i data-lucide="rotate-ccw" class="w-3.5 h-3.5"></i> Undo Paid
           </button>`
        : `<button type="button" onclick="openPayBillModal('${escapeHtml(bill.id)}')" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl flex items-center gap-1 shadow-sm transition-colors">
             <i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> Mark as Paid
           </button>`;

      return `
        <div class="bill-card bg-white rounded-2xl p-4 shadow-sm border ${cardBorder}">
          <div class="flex justify-between items-start gap-2">
            <div class="flex items-start gap-3 min-w-0">
              <div class="w-11 h-11 rounded-[16px] flex items-center justify-center shrink-0 mt-0.5" style="background:${catMeta.bg}">
                <i data-lucide="${catMeta.icon}" class="w-5 h-5" style="color:${catMeta.color}"></i>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h4 class="font-bold text-[15px] ${bill.paid ? 'text-slate-500 line-through' : 'text-slate-800'} truncate">${escapeHtml(bill.name)}</h4>
                </div>
                <p class="text-[11px] ${overdue ? 'text-[#c93b32] font-bold' : 'text-slate-500 font-medium'} mt-0.5">${escapeHtml(subline)}</p>
                ${bill.note ? `<p class="text-[11px] text-slate-400 mt-0.5 truncate">${escapeHtml(bill.note)}</p>` : ''}
              </div>
            </div>
            <div class="text-right shrink-0 flex flex-col items-end gap-1">
              <p class="font-bold text-[15px] ${bill.paid ? 'text-[#00895c]' : 'text-slate-800'}">${formatCurrency(bill.paid ? (bill.paidAmount ?? bill.amount) : bill.amount)}</p>
              ${statusBadge}
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-slate-100">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="bg-slate-100 text-slate-600 text-[10px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                ${freqMeta.repeating ? '<i data-lucide="repeat" class="w-2.5 h-2.5 text-[#006e49]"></i>' : ''}${freqLabel}
              </span>
              <span class="bg-[#eef3fb] text-[#294c6f] text-[10px] font-semibold px-2 py-0.5 rounded-md">${scopeLabel}</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              ${editBtn}
              <button type="button" title="Delete bill" onclick="deleteBill('${escapeHtml(bill.id)}')" class="w-8 h-8 rounded-xl hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
              ${actionBtn}
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  refreshIcons();
}

function renderAccountsPage() {
  const totalBalEl = document.getElementById('accounts-total-balance');
  const totalCountEl = document.getElementById('accounts-total-count');
  const jointTotalEl = document.getElementById('accounts-joint-total');
  const marcoTotalEl = document.getElementById('accounts-marco-total');
  const chaiTotalEl = document.getElementById('accounts-chai-total');
  const ccSummaryEl = document.getElementById('accounts-credit-card-summary');
  const listEl = document.getElementById('accounts-page-list');

  if (!listEl) return;

  const visibleAccounts = getVisibleAccounts();
  const cashAccounts = getCashAccounts();
  const activeUserCards = getActiveUserCreditCards();

  const totalBalance = getTotalBalance();
  const jointTotal = cashAccounts.filter((a) => a.owner === 'joint').reduce((s, a) => s + a.balance, 0);
  const marcoTotal = cashAccounts.filter((a) => a.owner === 'marco').reduce((s, a) => s + a.balance, 0);
  const chaiTotal = cashAccounts.filter((a) => a.owner === 'chai').reduce((s, a) => s + a.balance, 0);

  if (totalBalEl) totalBalEl.textContent = formatCurrency(totalBalance);
  if (totalCountEl) {
    totalCountEl.textContent = `${cashAccounts.length} cash account${cashAccounts.length === 1 ? '' : 's'} • Credit cards excluded`;
  }
  if (jointTotalEl) jointTotalEl.textContent = formatCompactCurrency(jointTotal);
  if (marcoTotalEl) marcoTotalEl.textContent = formatCompactCurrency(marcoTotal);
  if (chaiTotalEl) chaiTotalEl.textContent = formatCompactCurrency(chaiTotal);

  if (ccSummaryEl) {
    const showCcSummary = activeUserCards.length > 0;
    ccSummaryEl.classList.toggle('hidden', !showCcSummary);
    ccSummaryEl.innerHTML = showCcSummary ? buildCreditCardSummaryHtml(activeUserCards) : '';
  }

  if (state.accountFilter === 'personal') {
    state.accountFilter = 'all';
  }

  // Update filter pills
  document.querySelectorAll('.account-filter-btn').forEach((btn) => {
    const f = btn.dataset.filter;
    if (f === 'all') btn.textContent = `All (${visibleAccounts.length})`;
    const isActive = f === state.accountFilter;
    btn.className = isActive
      ? 'account-filter-btn whitespace-nowrap bg-[#006e49] text-white px-4 py-1.5 rounded-full text-[11px] font-bold shadow-sm'
      : 'account-filter-btn whitespace-nowrap bg-[#eff2f9] text-slate-600 px-4 py-1.5 rounded-full text-[11px] font-semibold';
  });

  const filtered = visibleAccounts.filter((acc) => {
    if (state.accountFilter === 'all') return true;
    if (state.accountFilter === 'joint' || state.accountFilter === 'marco' || state.accountFilter === 'chai') {
      return acc.owner === state.accountFilter;
    }
    return acc.type === state.accountFilter;
  });

  if (filtered.length === 0) {
    const isFilteredEmpty = visibleAccounts.length > 0;
    listEl.innerHTML = `
      <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
        <div class="w-12 h-12 bg-[#e0faee] rounded-2xl flex items-center justify-center mx-auto mb-3">
          <i data-lucide="wallet" class="w-6 h-6 text-[#006e49]"></i>
        </div>
        <h3 class="font-bold text-[15px] text-slate-800">${isFilteredEmpty ? 'No accounts match this filter' : 'No accounts yet'}</h3>
        <p class="text-[12px] text-slate-500 mt-1 mb-4">${
          isFilteredEmpty
            ? 'Switch filter tabs or add a new account.'
            : 'Add your bank accounts, e-wallets, cash, or credit cards to manage all balances in one place.'
        }</p>
        <button type="button" onclick="toggleAddAccountModal()" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
          <i data-lucide="plus" class="w-4 h-4"></i> ${isFilteredEmpty ? 'Add Account' : 'Add First Account'}
        </button>
      </div>
    `;
    refreshIcons();
    return;
  }

  listEl.innerHTML = filtered
    .map((acc) => {
      const isSelected = state.selectedAccountId === acc.id;
      const isCredit = isCreditCardAccount(acc);
      const ownerLabel = acc.owner === 'joint' ? 'Joint' : acc.owner === 'marco' ? 'Marco' : 'Chai';
      const typeLabel = ACCOUNT_TYPE_LABELS[acc.type] || acc.type;
      const txCount = state.transactions.filter((t) => t.accountId === acc.id || t.toAccountId === acc.id).length;

      if (isCredit) {
        const limit = getCreditCardLimit(acc);
        const due = getCreditCardDue(acc);
        const usedPct = limit > 0 ? Math.min(100, Math.round((due / limit) * 100)) : 0;
        const dueDayLabel = formatDueDayLabel(acc.dueDay);

        return `
          <div class="account-page-card bg-white rounded-2xl p-4 shadow-sm border ${isSelected ? 'border-[#1c3f60] ring-1 ring-[#d1ddf8]' : 'border-slate-100'}">
            <div class="flex justify-between items-start gap-2">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-11 h-11 bg-[#eef3fb] rounded-[16px] flex items-center justify-center shrink-0">
                  <i data-lucide="credit-card" class="w-5 h-5 text-[#1c3f60]"></i>
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <h4 class="font-bold text-[15px] text-slate-800 truncate">${escapeHtml(acc.name)}</h4>
                    <span class="bg-[#eef3fb] text-[#1c3f60] text-[9px] font-bold px-2 py-0.5 rounded-full">Credit Card</span>
                    ${isSelected ? '<span class="bg-[#e0faee] text-[#006e49] text-[9px] font-bold px-2 py-0.5 rounded-full">Active</span>' : ''}
                  </div>
                  <p class="text-[11px] text-slate-500 font-medium mt-0.5 truncate">${ownerLabel} • ${escapeHtml(dueDayLabel)} • Not in balance</p>
                </div>
              </div>
              <div class="text-right shrink-0">
                <p class="text-[9.5px] font-bold uppercase tracking-wider text-slate-400">Remaining</p>
                <p class="font-bold text-[16px] ${acc.balance < 0 ? 'text-[#c93b32]' : 'text-[#1c3f60]'}">${formatCurrency(acc.balance)}</p>
              </div>
            </div>

            <div class="mt-3 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
              <div class="flex items-center justify-between text-[11px] mb-1.5">
                <span class="font-semibold text-slate-500">Limit: ${formatCurrency(limit, false)}</span>
                <span class="font-bold ${due > 0 ? 'text-[#c93b32]' : 'text-[#00895c]'}">
                  ${due > 0 ? `Bill to Pay: ${formatCurrency(due)}` : 'Paid off (₱0.00 due)'}
                </span>
              </div>
              <div class="w-full bg-slate-200/80 rounded-full h-1.5 overflow-hidden">
                <div class="h-full rounded-full transition-all duration-300 ${usedPct >= 80 ? 'bg-[#c93b32]' : usedPct > 0 ? 'bg-amber-500' : 'bg-[#00895c]'}" style="width: ${usedPct}%"></div>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-slate-100">
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="openTrackForAccount('${escapeHtml(acc.id)}', 'expense')" class="bg-[#fbe7e6] hover:bg-[#f6d3d1] text-[#c93b32] text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg transition-colors">
                  - Charge
                </button>
                ${
                  due > 0
                    ? `<button type="button" onclick="openPayCreditCardModal('${escapeHtml(acc.id)}')" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg transition-colors">
                         Pay Bill
                       </button>`
                    : ''
                }
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" title="View on Dashboard" onclick="viewAccountOnDashboard('${escapeHtml(acc.id)}')" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-[#1c3f60] flex items-center justify-center transition-colors">
                  <i data-lucide="layout-dashboard" class="w-3.5 h-3.5"></i>
                </button>
                <button type="button" title="Edit account" onclick="openEditAccountModal('${escapeHtml(acc.id)}')" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors">
                  <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                </button>
                <button type="button" title="Delete account" onclick="deleteAccount('${escapeHtml(acc.id)}', event)" class="w-8 h-8 rounded-xl hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          </div>
        `;
      }

      let avatarHtml = `
        <div class="w-11 h-11 bg-[#e0faee] rounded-[16px] flex items-center justify-center shrink-0">
          <i data-lucide="landmark" class="w-5 h-5 text-[#006e49]"></i>
        </div>
      `;
      if (acc.owner === 'marco') {
        avatarHtml = renderMemberAvatar('marco', 'w-11 h-11 rounded-[16px] text-[16px] shadow-sm');
      } else if (acc.owner === 'chai') {
        avatarHtml = renderMemberAvatar('chai', 'w-11 h-11 rounded-[16px] text-[16px] shadow-sm');
      }

      return `
        <div class="account-page-card bg-white rounded-2xl p-4 shadow-sm border ${isSelected ? 'border-[#006e49] ring-1 ring-[#b7efd7]' : 'border-slate-100'}">
          <div class="flex justify-between items-start gap-2">
            <div class="flex items-center gap-3 min-w-0">
              ${avatarHtml}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h4 class="font-bold text-[15px] text-slate-800 truncate">${escapeHtml(acc.name)}</h4>
                  ${isSelected ? '<span class="bg-[#e0faee] text-[#006e49] text-[9px] font-bold px-2 py-0.5 rounded-full">Active</span>' : ''}
                </div>
                <p class="text-[11px] text-slate-500 font-medium mt-0.5 truncate">${escapeHtml(typeLabel)} • ${ownerLabel} • ${txCount} tx</p>
              </div>
            </div>
            <div class="text-right shrink-0">
              <p class="font-bold text-[16px] ${acc.balance < 0 ? 'text-[#c93b32]' : 'text-slate-800'}">${formatCurrency(acc.balance)}</p>
            </div>
          </div>

          <div class="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-slate-100">
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="openTrackForAccount('${escapeHtml(acc.id)}', 'income')" class="bg-[#e0faee] hover:bg-[#c9f5df] text-[#006e49] text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg transition-colors">
                + Income
              </button>
              <button type="button" onclick="openTrackForAccount('${escapeHtml(acc.id)}', 'expense')" class="bg-[#fbe7e6] hover:bg-[#f6d3d1] text-[#c93b32] text-[10.5px] font-bold px-2.5 py-1.5 rounded-lg transition-colors">
                - Expense
              </button>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" title="View on Dashboard" onclick="viewAccountOnDashboard('${escapeHtml(acc.id)}')" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-[#1c3f60] flex items-center justify-center transition-colors">
                <i data-lucide="layout-dashboard" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" title="Edit account" onclick="openEditAccountModal('${escapeHtml(acc.id)}')" class="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button type="button" title="Delete account" onclick="deleteAccount('${escapeHtml(acc.id)}', event)" class="w-8 h-8 rounded-xl hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  refreshIcons();
}

// ============================================================================
// Calendar Page (Monthly Bills & Transactions Schedule)
// ============================================================================

function isTransactionVisibleToActiveUser(tx) {
  if (!tx) return false;
  if (!tx.accountId && !tx.toAccountId) return true;
  const visibleIds = new Set(getVisibleAccounts().map((a) => a.id));
  const fromVisible = tx.accountId ? visibleIds.has(tx.accountId) || !getAccountById(tx.accountId) : false;
  const toVisible = tx.toAccountId ? visibleIds.has(tx.toAccountId) || !getAccountById(tx.toAccountId) : false;
  return fromVisible || toVisible;
}

function getCalendarDateKey(dateValue) {
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '';
  return formatDateInputValue(d);
}

function changeCalendarMonth(delta) {
  const d = new Date(state.calendarYear, state.calendarMonth + delta, 1);
  state.calendarYear = d.getFullYear();
  state.calendarMonth = d.getMonth();

  const today = new Date();
  if (today.getFullYear() === state.calendarYear && today.getMonth() === state.calendarMonth) {
    state.calendarSelectedDate = formatDateInputValue(today);
  } else {
    state.calendarSelectedDate = formatDateInputValue(d);
  }
  renderCalendarPage();
}

function goToCalendarToday() {
  const today = new Date();
  state.calendarYear = today.getFullYear();
  state.calendarMonth = today.getMonth();
  state.calendarSelectedDate = formatDateInputValue(today);
  renderCalendarPage();
}

function selectCalendarDate(dateStr) {
  if (!dateStr) return;
  state.calendarSelectedDate = dateStr;
  const parsed = parseLocalDate(dateStr);
  if (parsed) {
    state.calendarYear = parsed.getFullYear();
    state.calendarMonth = parsed.getMonth();
  }
  renderCalendarPage();
}

function openAddBillForCalendarDay() {
  toggleAddBillModal();
  const dueInput = document.getElementById('bill-due-input');
  if (dueInput && state.calendarSelectedDate) {
    dueInput.value = state.calendarSelectedDate;
    updateBillRepeatHint();
  }
}

function renderCalendarPage() {
  const gridEl = document.getElementById('calendar-days-grid');
  if (!gridEl) return;

  const monthLabelEl = document.getElementById('calendar-month-label');
  const monthSubEl = document.getElementById('calendar-month-sub');
  const monthIncomeEl = document.getElementById('calendar-month-income');
  const monthSpentEl = document.getElementById('calendar-month-spent');
  const monthBillsEl = document.getElementById('calendar-month-bills');
  const selectedTitleEl = document.getElementById('calendar-selected-date-title');
  const selectedMetaEl = document.getElementById('calendar-selected-date-meta');
  const eventsEl = document.getElementById('calendar-day-events');

  const year = state.calendarYear;
  const month = state.calendarMonth;
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const todayStr = getTodayDateInputValue();

  if (!state.calendarSelectedDate || !state.calendarSelectedDate.startsWith(monthPrefix)) {
    state.calendarSelectedDate = todayStr.startsWith(monthPrefix)
      ? todayStr
      : `${monthPrefix}-01`;
  }

  const monthDate = new Date(year, month, 1);
  if (monthLabelEl) {
    monthLabelEl.textContent = monthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  // Group visible transactions & bills by YYYY-MM-DD for this month
  const dayMap = {};
  const ensureDay = (key) => {
    if (!dayMap[key]) dayMap[key] = { bills: [], txs: [], hasIncome: false, hasExpense: false, hasTransfer: false, hasUnpaidBill: false, hasPaidBill: false, hasOverdueBill: false };
    return dayMap[key];
  };

  let monthIncome = 0;
  let monthSpent = 0;
  let monthTxCount = 0;
  let monthBillsDueTotal = 0;
  let monthBillCount = 0;

  state.transactions.forEach((tx) => {
    if (!isTransactionVisibleToActiveUser(tx)) return;
    const key = getCalendarDateKey(tx.date);
    if (!key || !key.startsWith(monthPrefix)) return;
    const bucket = ensureDay(key);
    bucket.txs.push(tx);
    monthTxCount += 1;
    if (tx.type === 'income') {
      bucket.hasIncome = true;
      monthIncome += tx.amount;
    } else if (tx.type === 'expense') {
      bucket.hasExpense = true;
      monthSpent += tx.amount;
    } else if (tx.type === 'transfer') {
      bucket.hasTransfer = true;
    }
  });

  state.bills.forEach((bill) => {
    const key = bill.dueDate || getCalendarDateKey(bill.createdAt || new Date());
    if (!key || !key.startsWith(monthPrefix)) return;
    const bucket = ensureDay(key);
    bucket.bills.push(bill);
    monthBillCount += 1;
    if (bill.paid) {
      bucket.hasPaidBill = true;
    } else {
      bucket.hasUnpaidBill = true;
      monthBillsDueTotal += bill.amount;
      if (isBillOverdue(bill)) bucket.hasOverdueBill = true;
    }
  });

  if (monthSubEl) {
    monthSubEl.textContent = `${monthBillCount} bill${monthBillCount === 1 ? '' : 's'} • ${monthTxCount} transaction${monthTxCount === 1 ? '' : 's'}`;
  }
  if (monthIncomeEl) monthIncomeEl.textContent = formatCompactCurrency(monthIncome);
  if (monthSpentEl) monthSpentEl.textContent = formatCompactCurrency(monthSpent);
  if (monthBillsEl) monthBillsEl.textContent = formatCompactCurrency(monthBillsDueTotal);

  // Build calendar cells
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  let cellsHtml = '';
  for (let i = 0; i < firstDayOfWeek; i++) {
    cellsHtml += `<div class="h-11"></div>`;
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const key = `${monthPrefix}-${String(day).padStart(2, '0')}`;
    const isToday = key === todayStr;
    const isSelected = key === state.calendarSelectedDate;
    const bucket = dayMap[key];

    const dots = [];
    if (bucket?.hasIncome) dots.push(`<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-[#3edfa4]' : 'bg-[#00895c]'}"></span>`);
    if (bucket?.hasExpense) dots.push(`<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-[#ff8a80]' : 'bg-[#c93b32]'}"></span>`);
    if (bucket?.hasUnpaidBill) dots.push(`<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-amber-300' : bucket.hasOverdueBill ? 'bg-[#c93b32]' : 'bg-[#d97706]'}"></span>`);
    else if (bucket?.hasPaidBill) dots.push(`<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-emerald-200' : 'bg-[#3edfa4]'}"></span>`);
    if (bucket?.hasTransfer) dots.push(`<span class="w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-sky-200' : 'bg-[#294c6f]'}"></span>`);

    const btnClasses = isSelected
      ? 'bg-[#006e49] text-white shadow-sm font-bold'
      : isToday
      ? 'bg-[#e0faee] text-[#006e49] ring-1 ring-[#006e49]/40 font-bold hover:bg-[#ccf5e2]'
      : 'bg-transparent text-slate-700 hover:bg-slate-100 font-semibold';

    cellsHtml += `
      <button type="button" data-date="${key}" onclick="selectCalendarDate('${key}')" class="calendar-day-btn h-11 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${btnClasses}">
        <span class="text-[12px] leading-none">${day}</span>
        <span class="flex items-center justify-center gap-0.5 h-2">${dots.slice(0, 3).join('')}</span>
      </button>
    `;
  }

  gridEl.innerHTML = cellsHtml;

  // Render selected day agenda
  const selectedParsed = parseLocalDate(state.calendarSelectedDate) || new Date();
  const selectedBucket = dayMap[state.calendarSelectedDate] || { bills: [], txs: [] };
  const totalDayItems = selectedBucket.bills.length + selectedBucket.txs.length;

  if (selectedTitleEl) {
    const label = selectedParsed.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    selectedTitleEl.textContent = state.calendarSelectedDate === todayStr ? `Today • ${label}` : label;
  }
  if (selectedMetaEl) {
    selectedMetaEl.textContent =
      totalDayItems === 0
        ? 'No bills or transactions on this day'
        : `${selectedBucket.bills.length} bill${selectedBucket.bills.length === 1 ? '' : 's'} • ${selectedBucket.txs.length} transaction${selectedBucket.txs.length === 1 ? '' : 's'}`;
  }

  if (eventsEl) {
    if (totalDayItems === 0) {
      eventsEl.innerHTML = `
        <div class="bg-white rounded-2xl p-5 shadow-sm border border-slate-100 text-center">
          <div class="w-11 h-11 bg-[#e0f2fe] rounded-2xl flex items-center justify-center mx-auto mb-2.5">
            <i data-lucide="calendar-check-2" class="w-5 h-5 text-[#0369a1]"></i>
          </div>
          <p class="text-[13px] font-bold text-slate-700">Nothing scheduled</p>
          <p class="text-[11px] text-slate-400 mt-1 mb-3.5">Add a bill due on this date or track an expense.</p>
          <button type="button" onclick="openAddBillForCalendarDay()" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[11px] font-bold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 transition-colors">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Add Bill for This Day
          </button>
        </div>
      `;
    } else {
      const billsHtml = selectedBucket.bills
        .map((bill) => {
          const catMeta = CATEGORY_META[bill.category] || CATEGORY_META.bills;
          const overdue = isBillOverdue(bill);
          const badge = bill.paid
            ? `<span class="bg-[#e0faee] text-[#006e49] text-[10px] font-bold px-2 py-0.5 rounded-full">Paid</span>`
            : overdue
            ? `<span class="bg-[#fbe7e6] text-[#c93b32] text-[10px] font-bold px-2 py-0.5 rounded-full">Overdue</span>`
            : `<span class="bg-[#fff3cd] text-[#b97a00] text-[10px] font-bold px-2 py-0.5 rounded-full">Bill Due</span>`;

          const actionBtn = bill.paid
            ? `<button type="button" onclick="undoBillPayment('${escapeHtml(bill.id)}')" class="text-[11px] font-bold text-slate-500 hover:text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg transition-colors">Undo</button>`
            : `<button type="button" onclick="openPayBillModal('${escapeHtml(bill.id)}')" class="text-[11px] font-bold text-white bg-[#006e49] hover:bg-[#005a3b] px-2.5 py-1 rounded-lg transition-colors">Mark Paid</button>`;

          return `
            <div class="bg-white rounded-2xl p-3.5 shadow-sm border ${overdue ? 'border-[#f5c2bf]' : 'border-slate-100'} flex items-center justify-between gap-2.5">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0" style="background:${catMeta.bg}">
                  <i data-lucide="${catMeta.icon}" class="w-4 h-4" style="color:${catMeta.color}"></i>
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <p class="font-bold text-[13px] ${bill.paid ? 'text-slate-400 line-through' : 'text-slate-800'} truncate">${escapeHtml(bill.name)}</p>
                    ${badge}
                  </div>
                  <p class="text-[11px] text-slate-500 mt-0.5 truncate">${bill.responsibility === 'shared' ? 'Shared' : 'Personal'} • ${formatCurrency(bill.paid ? (bill.paidAmount ?? bill.amount) : bill.amount)}</p>
                </div>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" title="Edit bill" onclick="openEditBillModal('${escapeHtml(bill.id)}')" class="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors">
                  <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                </button>
                ${actionBtn}
              </div>
            </div>
          `;
        })
        .join('');

      const txsHtml = selectedBucket.txs
        .map((tx) => {
          const meta =
            tx.type === 'transfer'
              ? { icon: 'repeat', bg: '#d1ddf8', color: '#294c6f', label: 'Transfer' }
              : CATEGORY_META[tx.category] || { icon: 'receipt', bg: '#f0f4fb', color: '#294c6f', label: tx.categoryLabel };
          const title = tx.note || meta.label;
          const amountClass =
            tx.type === 'income' ? 'text-[#00895c]' : tx.type === 'transfer' ? 'text-[#294c6f]' : 'text-[#c93b32]';
          const prefix = tx.type === 'income' ? '+' : tx.type === 'transfer' ? '' : '-';
          const sub =
            tx.type === 'transfer'
              ? `${tx.accountName} → ${tx.toAccountName}`
              : `${meta.label} • ${tx.accountName || 'External'}`;

          const editBtn =
            tx.type !== 'transfer'
              ? `<button type="button" title="Edit transaction" onclick="openEditTransactionModal('${escapeHtml(tx.id)}')" class="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-[#006e49] flex items-center justify-center transition-colors"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>`
              : '';

          return `
            <div class="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-100 flex items-center justify-between gap-2.5">
              <div class="flex items-center gap-3 min-w-0">
                <div class="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0" style="background:${meta.bg}">
                  <i data-lucide="${meta.icon}" class="w-4 h-4" style="color:${meta.color}"></i>
                </div>
                <div class="min-w-0">
                  <p class="font-bold text-[13px] text-slate-800 truncate">${escapeHtml(title)}</p>
                  <p class="text-[11px] text-slate-500 mt-0.5 truncate">${escapeHtml(sub)}</p>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <p class="font-bold text-[13px] ${amountClass} mr-1">${prefix}${formatCurrency(tx.amount)}</p>
                ${editBtn}
                <button type="button" title="Remove transaction" onclick="deleteTransaction('${escapeHtml(tx.id)}')" class="w-7 h-7 rounded-lg hover:bg-[#fbe7e6] text-slate-400 hover:text-[#c93b32] flex items-center justify-center transition-colors">
                  <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      eventsEl.innerHTML = billsHtml + txsHtml;
    }
  }

  refreshIcons();
}

// ============================================================================
// Skeletal Loading Templates (Matched Per Page)
// ============================================================================

function getPageSkeletonHtml(pageName) {
  if (pageName === 'dashboard') {
    return `
      <div class="vault-skeleton px-4 py-4 space-y-4 mx-auto w-full pb-24" aria-busy="true" aria-label="Loading Dashboard">
        <div class="bg-[#1e2e38] rounded-2xl p-5 shadow-md space-y-4">
          <div class="flex items-center justify-between">
            <div class="h-3.5 w-32 rounded-full skeleton-shimmer-dark"></div>
            <div class="h-5 w-12 rounded-full skeleton-shimmer-dark"></div>
          </div>
          <div class="h-9 w-44 rounded-xl skeleton-shimmer-dark"></div>
          <div class="h-3.5 w-28 rounded-full skeleton-shimmer-dark"></div>
          <div class="flex gap-3 pt-2">
            <div class="flex-1 h-10 rounded-xl skeleton-shimmer-dark"></div>
            <div class="flex-1 h-10 rounded-xl skeleton-shimmer-dark"></div>
          </div>
        </div>
        <div class="grid grid-cols-6 gap-1 pt-2 pb-1">
          ${Array(6)
            .fill(0)
            .map(
              () => `
            <div class="flex flex-col items-center gap-1.5">
              <div class="w-10 h-10 rounded-[14px] skeleton-shimmer"></div>
              <div class="h-2.5 w-9 rounded-full skeleton-shimmer"></div>
            </div>`
            )
            .join('')}
        </div>
        <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-3.5">
          <div class="flex items-center justify-between">
            <div class="h-4 w-36 rounded-full skeleton-shimmer"></div>
            <div class="h-3 w-12 rounded-full skeleton-shimmer"></div>
          </div>
          ${Array(3)
            .fill(0)
            .map(
              () => `
            <div class="flex items-center justify-between py-1">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-[14px] skeleton-shimmer shrink-0"></div>
                <div class="space-y-2">
                  <div class="h-3.5 w-32 rounded-full skeleton-shimmer"></div>
                  <div class="h-2.5 w-24 rounded-full skeleton-shimmer"></div>
                </div>
              </div>
              <div class="h-3.5 w-16 rounded-full skeleton-shimmer"></div>
            </div>`
            )
            .join('')}
        </div>
      </div>
    `;
  }

  if (pageName === 'calendar') {
    return `
      <div class="vault-skeleton px-4 py-4 space-y-4 mx-auto w-full pb-24" aria-busy="true" aria-label="Loading Calendar">
        <div class="flex items-center justify-between pb-2 border-b border-slate-200">
          <div class="h-4 w-24 rounded-full skeleton-shimmer"></div>
          <div class="flex gap-2">
            <div class="h-7 w-14 rounded-xl skeleton-shimmer"></div>
            <div class="h-7 w-20 rounded-xl skeleton-shimmer"></div>
          </div>
        </div>
        <div class="bg-[#1e2e38] rounded-2xl p-4 space-y-3">
          <div class="flex items-center justify-between">
            <div class="w-8 h-8 rounded-xl skeleton-shimmer-dark"></div>
            <div class="h-4 w-32 rounded-full skeleton-shimmer-dark"></div>
            <div class="w-8 h-8 rounded-xl skeleton-shimmer-dark"></div>
          </div>
          <div class="grid grid-cols-3 gap-2 pt-2">
            <div class="h-14 rounded-xl skeleton-shimmer-dark"></div>
            <div class="h-14 rounded-xl skeleton-shimmer-dark"></div>
            <div class="h-14 rounded-xl skeleton-shimmer-dark"></div>
          </div>
        </div>
        <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-3">
          <div class="grid grid-cols-7 gap-1.5">
            ${Array(35)
              .fill(0)
              .map(() => `<div class="h-10 rounded-xl skeleton-shimmer"></div>`)
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  if (pageName === 'bills') {
    return `
      <div class="vault-skeleton px-4 py-4 space-y-4 mx-auto w-full pb-24" aria-busy="true" aria-label="Loading Bills">
        <div class="flex items-center justify-between">
          <div class="h-5 w-16 rounded-full skeleton-shimmer"></div>
          <div class="h-9 w-36 rounded-xl skeleton-shimmer"></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="bg-white rounded-2xl p-4 border border-slate-100 space-y-2.5">
            <div class="h-3 w-20 rounded-full skeleton-shimmer"></div>
            <div class="h-6 w-24 rounded-lg skeleton-shimmer"></div>
          </div>
          <div class="bg-white rounded-2xl p-4 border border-slate-100 space-y-2.5">
            <div class="h-3 w-20 rounded-full skeleton-shimmer"></div>
            <div class="h-6 w-24 rounded-lg skeleton-shimmer"></div>
          </div>
        </div>
        <div class="bg-[#1e2e38] rounded-2xl p-4 space-y-3">
          <div class="h-3.5 w-32 rounded-full skeleton-shimmer-dark"></div>
          <div class="h-2.5 w-full rounded-full skeleton-shimmer-dark"></div>
        </div>
        ${Array(3)
          .fill(0)
          .map(
            () => `
          <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-3">
                <div class="w-11 h-11 rounded-[16px] skeleton-shimmer"></div>
                <div class="space-y-2">
                  <div class="h-3.5 w-32 rounded-full skeleton-shimmer"></div>
                  <div class="h-2.5 w-24 rounded-full skeleton-shimmer"></div>
                </div>
              </div>
              <div class="h-4 w-16 rounded-full skeleton-shimmer"></div>
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  // Accounts, Goals, Activity generic polished card skeleton
  return `
    <div class="vault-skeleton px-4 py-4 space-y-4 mx-auto w-full pb-24" aria-busy="true" aria-label="Loading">
      <div class="flex items-center justify-between">
        <div class="h-5 w-28 rounded-full skeleton-shimmer"></div>
        <div class="h-8 w-24 rounded-xl skeleton-shimmer"></div>
      </div>
      <div class="flex gap-2">
        <div class="h-7 w-16 rounded-full skeleton-shimmer"></div>
        <div class="h-7 w-16 rounded-full skeleton-shimmer"></div>
        <div class="h-7 w-20 rounded-full skeleton-shimmer"></div>
      </div>
      ${Array(4)
        .fill(0)
        .map(
          () => `
        <div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 flex-1">
            <div class="w-11 h-11 rounded-[16px] skeleton-shimmer shrink-0"></div>
            <div class="space-y-2 flex-1">
              <div class="h-3.5 w-36 rounded-full skeleton-shimmer"></div>
              <div class="h-2.5 w-28 rounded-full skeleton-shimmer"></div>
            </div>
          </div>
          <div class="h-4 w-16 rounded-full skeleton-shimmer shrink-0"></div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function showPageSkeleton(pageName) {
  const mainEl = document.getElementById('app-content');
  if (!mainEl) return;
  isSkeletonShown = true;
  mainEl.innerHTML = getPageSkeletonHtml(pageName);
}

function mountActivePageHtmlIfNeeded() {
  if (!isSkeletonShown) return;
  const html = loadedPageHtml[state.currentPage];
  const mainEl = document.getElementById('app-content');
  if (mainEl && html) {
    mainEl.innerHTML = html;
    isSkeletonShown = false;
  }
}

// ============================================================================
// Page Navigation & Loading
// ============================================================================

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  goals: 'Goals',
  activity: 'Activity',
  bills: 'Bills',
  accounts: 'Accounts',
  calendar: 'Calendar',
  notes: 'Notepad',
};

function navigateTo(pageName) {
  const navEl = document.querySelector(`.nav-item[data-page="${pageName}"]`);
  loadPage(pageName, PAGE_TITLES[pageName] || 'Dashboard', navEl);
}

function updateActiveNavStyles(element) {
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.classList.remove('text-[#006e49]', 'active-nav');
    item.classList.add('text-slate-400', 'hover:text-slate-600');

    const indicator = item.querySelector('.nav-indicator');
    if (indicator) {
      indicator.classList.remove('opacity-100', 'scale-x-100');
      indicator.classList.add('opacity-0', 'scale-x-0');
    }

    const pill = item.querySelector('.nav-pill');
    if (pill) {
      pill.classList.remove('bg-[#e0faee]', 'ring-1', 'ring-[#b7efd7]');
      pill.classList.add('bg-transparent', 'group-hover:bg-slate-100');
    }

    const icon = item.querySelector('.nav-icon');
    if (icon) {
      icon.classList.remove('stroke-[2.25]');
      icon.classList.add('stroke-[1.85]');
    }

    const label = item.querySelector('.nav-label');
    if (label) {
      label.classList.remove('font-bold');
      label.classList.add('font-semibold');
    }
  });

  if (element) {
    element.classList.remove('text-slate-400', 'hover:text-slate-600');
    element.classList.add('text-[#006e49]', 'active-nav');

    const indicator = element.querySelector('.nav-indicator');
    if (indicator) {
      indicator.classList.remove('opacity-0', 'scale-x-0');
      indicator.classList.add('opacity-100', 'scale-x-100');
    }

    const pill = element.querySelector('.nav-pill');
    if (pill) {
      pill.classList.remove('bg-transparent', 'group-hover:bg-slate-100');
      pill.classList.add('bg-[#e0faee]', 'ring-1', 'ring-[#b7efd7]');
    }

    const icon = element.querySelector('.nav-icon');
    if (icon) {
      icon.classList.remove('stroke-[1.85]');
      icon.classList.add('stroke-[2.25]');
    }

    const label = element.querySelector('.nav-label');
    if (label) {
      label.classList.remove('font-semibold');
      label.classList.add('font-bold');
    }
  }
}

async function loadPage(pageName, title, element, options = {}) {
  const { forceFresh = false } = options;
  state.currentPage = pageName;
  document.getElementById('header-title').textContent = title;
  updateActiveNavStyles(element);
  syncHeaderAccountsShortcut();

  const shouldShowSkeleton = !isInitialFirebaseSynced || isRefreshingView || !loadedPageHtml[pageName] || forceFresh;
  if (shouldShowSkeleton) {
    showPageSkeleton(pageName);
  }

  try {
    const fetchOpts = forceFresh ? { cache: 'no-cache' } : {};
    const response = await fetch(`./${pageName}.html`, fetchOpts);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    const html = await response.text();
    loadedPageHtml[pageName] = html;

    // Guard against stale navigation finishing out of order
    if (state.currentPage !== pageName) return;

    if (isInitialFirebaseSynced && !isRefreshingView) {
      document.getElementById('app-content').innerHTML = html;
      isSkeletonShown = false;
      renderCurrentPage();
    }
  } catch (error) {
    console.error('Error loading page:', error);
    isSkeletonShown = false;
    document.getElementById('app-content').innerHTML = `
      <div class="flex flex-col items-center justify-center h-full p-6 text-center text-slate-500">
        <p class="font-bold text-slate-700 mb-1">Could not load ${escapeHtml(title)}</p>
        <p class="text-[12px]">Serve this folder over a local HTTP server (e.g. Live Server or <code>python3 -m http.server</code>).</p>
      </div>
    `;
  }
}

// ============================================================================
// Pull-to-Refresh & Automatic Web / PWA Update Detection
// ============================================================================

const PTR_THRESHOLD_PX = 56;
const PTR_MAX_PX = 88;
let ptrPullDistance = 0;
let ptrStartX = 0;
let ptrStartY = 0;
let ptrDragging = false;
let ptrIsRefreshing = false;

function hasAnyOpenOverlay() {
  const pinOverlay = document.getElementById('pin-lock-overlay');
  if (pinOverlay && !pinOverlay.classList.contains('hidden')) return true;
  const userOverlay = document.getElementById('user-picker-overlay');
  if (userOverlay && !userOverlay.classList.contains('hidden')) return true;
  return Array.from(document.querySelectorAll('[id$="-modal"], [id$="-drawer"]')).some(
    (el) => !el.classList.contains('translate-y-full') && !el.classList.contains('hidden')
  );
}

function setPtrVisual(heightPx, stateMode, text) {
  const indicator = document.getElementById('ptr-indicator');
  const pill = document.getElementById('ptr-pill');
  const iconWrap = document.getElementById('ptr-icon-wrap');
  const icon = document.getElementById('ptr-icon');
  const label = document.getElementById('ptr-text');
  if (!indicator) return;

  indicator.style.height = `${Math.max(0, Math.round(heightPx))}px`;
  if (label && text !== undefined) label.textContent = text;

  if (stateMode === 'refreshing') {
    if (pill) pill.className = 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#e0faee] border border-[#b7efd7] shadow-sm text-[11px] font-bold text-[#006e49] transition-colors';
    if (iconWrap) iconWrap.style.transform = 'rotate(0deg)';
    if (icon) {
      icon.setAttribute('data-lucide', 'loader-2');
      icon.className = 'w-3.5 h-3.5 text-[#006e49] animate-spin';
      refreshIcons();
    }
  } else if (stateMode === 'ready') {
    if (pill) pill.className = 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#006e49] border border-[#006e49] shadow-sm text-[11px] font-bold text-white transition-colors';
    if (iconWrap) iconWrap.style.transform = 'rotate(180deg)';
    if (icon) {
      icon.setAttribute('data-lucide', 'arrow-down');
      icon.className = 'w-3.5 h-3.5 text-white';
      refreshIcons();
    }
  } else {
    if (pill) pill.className = 'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/80 shadow-sm text-[11px] font-bold text-slate-600 transition-colors';
    const progress = Math.min(1, heightPx / PTR_THRESHOLD_PX);
    if (iconWrap) iconWrap.style.transform = `rotate(${Math.round(progress * 180)}deg)`;
    if (icon && icon.getAttribute('data-lucide') !== 'arrow-down') {
      icon.setAttribute('data-lucide', 'arrow-down');
      icon.className = 'w-3.5 h-3.5 text-[#006e49]';
      refreshIcons();
    }
  }
}

async function checkForPwaUpdate() {
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting || reg.installing) {
          return true;
        }
      }
    }
  } catch {
    // Ignore SW update check errors
  }

  try {
    const res = await fetch(`./sw.js?_check=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const text = await res.text();
      const match = text.match(/CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
      if (match && match[1] && match[1] !== APP_SHELL_CACHE_VERSION) {
        return true;
      }
    }
  } catch {
    // Offline or unreachable; skip version reload
  }
  return false;
}

async function performAppRefresh() {
  if (ptrIsRefreshing) return;
  ptrIsRefreshing = true;
  isRefreshingView = true;

  const indicator = document.getElementById('ptr-indicator');
  if (indicator) indicator.style.transition = 'height 0.2s ease-out';
  setPtrVisual(52, 'refreshing', 'Checking for updates...');
  showPageSkeleton(state.currentPage);

  try {
    // 1. Check whether a newer web / PWA release has been deployed
    const hasNewVersion = await checkForPwaUpdate();
    if (hasNewVersion) {
      setPtrVisual(52, 'refreshing', 'New update found! Reloading...');
      await forceRefreshApp();
      return;
    }

    // 2. Refresh live Firestore data directly from server + reload current page template
    const tasks = [];
    if (window.VaultFirebase && typeof window.VaultFirebase.refreshFromServer === 'function') {
      tasks.push(
        window.VaultFirebase.refreshFromServer().then(({ collections, pinHash }) => {
          if (pinHash !== undefined) activePinHash = pinHash || DEFAULT_APP_PIN_HASH;
          Object.entries(collections).forEach(([name, items]) => {
            applyRealtimeCollection(name, items);
          });
        })
      );
    }

    const pageName = state.currentPage;
    tasks.push(
      fetch(`./${pageName}.html`, { cache: 'no-cache' })
        .then((res) => (res.ok ? res.text() : null))
        .then((html) => {
          if (html) loadedPageHtml[pageName] = html;
        })
        .catch(() => {})
    );

    // Ensure skeleton shimmer is visible briefly so refresh feels responsive, not janky
    const minDelay = new Promise((resolve) => setTimeout(resolve, 350));
    await Promise.all([...tasks, minDelay]);

    isInitialFirebaseSynced = true;
    isRefreshingView = false;
    mountActivePageHtmlIfNeeded();
    renderCurrentPage();
    updateFirebaseStatusBanner('synced');
    showToast('Synced & up to date');
  } catch (err) {
    console.error('Pull-to-refresh error:', err);
    isRefreshingView = false;
    mountActivePageHtmlIfNeeded();
    renderCurrentPage();
    showToast(formatFirebaseError(err));
  } finally {
    ptrIsRefreshing = false;
    ptrPullDistance = 0;
    setPtrVisual(0, 'idle', 'Pull down to refresh');
  }
}

function initPullToRefresh() {
  const mainEl = document.getElementById('app-content');
  const indicator = document.getElementById('ptr-indicator');
  if (!mainEl || !indicator) return;

  mainEl.addEventListener(
    'touchstart',
    (e) => {
      if (ptrIsRefreshing || hasAnyOpenOverlay()) return;
      if (mainEl.scrollTop > 0) return;
      if (!e.touches || e.touches.length !== 1) return;
      ptrStartX = e.touches[0].clientX;
      ptrStartY = e.touches[0].clientY;
      ptrPullDistance = 0;
      ptrDragging = true;
      indicator.style.transition = 'none';
    },
    { passive: true }
  );

  mainEl.addEventListener(
    'touchmove',
    (e) => {
      if (!ptrDragging || ptrIsRefreshing || !e.touches || e.touches.length !== 1) return;
      if (mainEl.scrollTop > 0) {
        ptrDragging = false;
        setPtrVisual(0, 'idle', 'Pull down to refresh');
        return;
      }

      const dx = e.touches[0].clientX - ptrStartX;
      const dy = e.touches[0].clientY - ptrStartY;

      // Ignore horizontal swipes (e.g. scrolling filter pills) or upward scrolls
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
        if (ptrPullDistance > 0) {
          ptrPullDistance = 0;
          setPtrVisual(0, 'idle', 'Pull down to refresh');
        }
        return;
      }

      if (e.cancelable) e.preventDefault();
      ptrPullDistance = Math.min(PTR_MAX_PX, dy * 0.48);
      if (ptrPullDistance >= PTR_THRESHOLD_PX) {
        setPtrVisual(ptrPullDistance, 'ready', 'Release to check updates');
      } else {
        setPtrVisual(ptrPullDistance, 'idle', 'Pull down to refresh');
      }
    },
    { passive: false }
  );

  const finishPull = () => {
    if (!ptrDragging) return;
    ptrDragging = false;
    indicator.style.transition = 'height 0.2s ease-out';

    if (ptrPullDistance >= PTR_THRESHOLD_PX) {
      performAppRefresh();
    } else {
      ptrPullDistance = 0;
      setPtrVisual(0, 'idle', 'Pull down to refresh');
    }
  };

  mainEl.addEventListener('touchend', finishPull, { passive: true });
  mainEl.addEventListener('touchcancel', finishPull, { passive: true });
}

// ============================================================================
// PWA Installation & Service Worker
// ============================================================================

let deferredInstallPrompt = null;

function isRunningStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function syncInstallAppUi() {
  const titleEl = document.getElementById('install-app-title');
  const subtitleEl = document.getElementById('install-app-subtitle');
  if (!titleEl || !subtitleEl) return;

  if (isRunningStandalone()) {
    titleEl.textContent = 'Vault App Installed';
    subtitleEl.textContent = 'Running in standalone app mode';
  } else if (deferredInstallPrompt) {
    titleEl.textContent = 'Install Vault App';
    subtitleEl.textContent = 'Tap to download & install on your device';
  } else {
    titleEl.textContent = 'Install Vault App';
    subtitleEl.textContent = 'Add to your home screen for quick app access';
  }
}

async function triggerInstallApp() {
  closeSheet('more-drawer', 'more-drawer-backdrop');

  if (isRunningStandalone()) {
    showToast('Vault is already installed!');
    return;
  }

  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    syncInstallAppUi();
    if (choice && choice.outcome === 'accepted') {
      showToast('Installing Vault...');
    }
    return;
  }

  openSheet('install-help-modal', 'install-help-backdrop');
  refreshIcons();
}

function closeInstallHelpModal() {
  closeSheet('install-help-modal', 'install-help-backdrop');
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  syncInstallAppUi();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  syncInstallAppUi();
  showToast('Vault app installed!');
});

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch((err) => {
      console.warn('Service worker registration skipped:', err);
    });
  }
}

// ============================================================================
// Hidden 3-Tap Force Refresh (PWA Cache & Service Worker Reset)
// ============================================================================

let vaultBrandTapCount = 0;
let vaultBrandTapTimer = null;

function handleVaultBrandTap() {
  vaultBrandTapCount += 1;
  clearTimeout(vaultBrandTapTimer);

  if (vaultBrandTapCount >= 3) {
    vaultBrandTapCount = 0;
    openForceRefreshModal();
    return;
  }

  if (vaultBrandTapCount === 1 && state.currentPage !== 'dashboard') {
    navigateTo('dashboard');
  }

  vaultBrandTapTimer = setTimeout(() => {
    vaultBrandTapCount = 0;
  }, 750);
}

function openForceRefreshModal() {
  const btn = document.getElementById('force-refresh-action-btn');
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = `<i data-lucide="refresh-cw" class="w-4 h-4"></i><span>Force Refresh App</span>`;
  }
  openSheet('force-refresh-modal', 'force-refresh-backdrop');
  refreshIcons();
}

function closeForceRefreshModal() {
  closeSheet('force-refresh-modal', 'force-refresh-backdrop');
}

async function forceRefreshApp() {
  const btn = document.getElementById('force-refresh-action-btn');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Updating &amp; Refreshing...</span>`;
    refreshIcons();
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }
  } catch (err) {
    console.warn('Force refresh cache cleanup warning:', err);
  }

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_refresh', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

// ============================================================================
// Shared 6-Digit App PIN Lock & Change PIN (Synced via Firebase)
// ============================================================================

const PIN_LENGTH = 6;
const PIN_HASH_SALT = 'vault-pin-v1:';
// Initial shared PIN: 091817 (stored strictly as SHA-256 hash)
const DEFAULT_APP_PIN_HASH = '0afac9ddbc0a3a11829a5e5e82fc5262b1bea51bd1763db12c6bc2459d2dba1f';

let activePinHash = DEFAULT_APP_PIN_HASH;
let isPinUnlocked = false;
let pinEntry = '';
let pinChecking = false;
let pinFailedAttempts = 0;
let pinLockoutUntil = 0;
let pinCooldownTimer = null;

function sha256FallbackHex(ascii) {
  const rightRotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  const maxWord = Math.pow(2, 32);
  let result = '';
  const words = [];
  const asciiBitLength = ascii.length * 8;
  const hash = [];
  const k = [];
  let primeCounter = 0;
  const isComposite = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash.unshift((temp1 + temp2) | 0);
      hash[4] = (hash[4] + temp1) | 0;
      hash.pop();
    }
    for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function hashPin(pin) {
  const input = `${PIN_HASH_SALT}${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const bytes = new TextEncoder().encode(input);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall back to pure-JS SHA-256 below
    }
  }
  return sha256FallbackHex(input);
}

function setPinLockError(msg) {
  const errEl = document.getElementById('pin-lock-error');
  if (errEl) errEl.textContent = msg || '';
}

function renderPinDots(status = 'normal') {
  const dots = document.querySelectorAll('#pin-dots .pin-dot');
  dots.forEach((dot, idx) => {
    const filled = idx < pinEntry.length;
    if (status === 'error') {
      dot.className = 'pin-dot w-3.5 h-3.5 rounded-full border-2 border-[#c93b32] bg-[#c93b32] transition-all duration-150';
    } else if (status === 'success') {
      dot.className = 'pin-dot w-3.5 h-3.5 rounded-full border-2 border-[#00895c] bg-[#00895c] scale-110 transition-all duration-150';
    } else if (filled) {
      dot.className = 'pin-dot w-3.5 h-3.5 rounded-full border-2 border-[#006e49] bg-[#006e49] scale-110 transition-all duration-150';
    } else {
      dot.className = 'pin-dot w-3.5 h-3.5 rounded-full border-2 border-slate-300 bg-transparent transition-all duration-150';
    }
  });
}

function updatePinCooldownMessage() {
  const remainingSec = Math.ceil((pinLockoutUntil - Date.now()) / 1000);
  if (remainingSec > 0) {
    setPinLockError(`Too many attempts. Try again in ${remainingSec}s.`);
  } else {
    clearInterval(pinCooldownTimer);
    pinCooldownTimer = null;
    pinLockoutUntil = 0;
    pinFailedAttempts = 0;
    setPinLockError('');
  }
}

function appendPinDigit(digit) {
  if (isPinUnlocked || pinChecking) return;
  if (pinLockoutUntil > Date.now()) {
    updatePinCooldownMessage();
    return;
  }
  if (!/^\d$/.test(String(digit))) return;
  if (pinEntry.length >= PIN_LENGTH) return;

  pinEntry += String(digit);
  setPinLockError('');
  renderPinDots('normal');

  if (pinEntry.length === PIN_LENGTH) {
    pinChecking = true;
    setTimeout(() => {
      verifyPinEntry();
    }, 110);
  }
}

function deletePinDigit() {
  if (isPinUnlocked || pinChecking) return;
  if (pinEntry.length === 0) return;
  pinEntry = pinEntry.slice(0, -1);
  setPinLockError('');
  renderPinDots('normal');
}

function clearPinEntry() {
  if (isPinUnlocked || pinChecking) return;
  pinEntry = '';
  setPinLockError('');
  renderPinDots('normal');
}

async function verifyPinEntry() {
  const attempt = pinEntry;
  const enteredHash = await hashPin(attempt);

  if (enteredHash === activePinHash) {
    pinFailedAttempts = 0;
    pinLockoutUntil = 0;
    renderPinDots('success');
    const badge = document.getElementById('pin-lock-badge');
    if (badge) {
      badge.innerHTML = `<i data-lucide="unlock" class="w-5 h-5"></i>`;
      refreshIcons();
    }
    setTimeout(() => {
      unlockApp();
    }, 160);
  } else {
    pinFailedAttempts += 1;
    renderPinDots('error');
    const dotsWrap = document.getElementById('pin-dots');
    if (dotsWrap) {
      dotsWrap.classList.remove('pin-shake');
      void dotsWrap.offsetWidth;
      dotsWrap.classList.add('pin-shake');
    }

    if (pinFailedAttempts >= 5) {
      pinLockoutUntil = Date.now() + 15000;
      updatePinCooldownMessage();
      clearInterval(pinCooldownTimer);
      pinCooldownTimer = setInterval(updatePinCooldownMessage, 500);
    } else {
      setPinLockError('Incorrect PIN. Please try again.');
    }

    setTimeout(() => {
      pinEntry = '';
      pinChecking = false;
      renderPinDots('normal');
    }, 420);
  }
}

function unlockApp() {
  isPinUnlocked = true;
  pinEntry = '';
  pinChecking = false;
  const overlay = document.getElementById('pin-lock-overlay');
  if (!overlay) return;
  overlay.classList.add('opacity-0', 'pointer-events-none');
  setTimeout(() => {
    if (isPinUnlocked) overlay.classList.add('hidden');
  }, 260);
}

function lockApp() {
  isPinUnlocked = false;
  pinEntry = '';
  pinChecking = false;
  setPinLockError('');
  const badge = document.getElementById('pin-lock-badge');
  if (badge) {
    badge.innerHTML = `<i data-lucide="lock" class="w-5 h-5"></i>`;
  }
  renderPinDots('normal');
  const overlay = document.getElementById('pin-lock-overlay');
  if (overlay) {
    overlay.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
  }
  refreshIcons();
}

function openChangePinModal() {
  showFormError('change-pin-error', '');
  ['current-pin-input', 'new-pin-input', 'confirm-pin-input'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  openSheet('change-pin-modal', 'change-pin-backdrop');
  setTimeout(() => document.getElementById('current-pin-input')?.focus(), 180);
}

function closeChangePinModal() {
  closeSheet('change-pin-modal', 'change-pin-backdrop');
}

async function handleChangePin() {
  const currentPin = (document.getElementById('current-pin-input')?.value || '').trim();
  const newPin = (document.getElementById('new-pin-input')?.value || '').trim();
  const confirmPin = (document.getElementById('confirm-pin-input')?.value || '').trim();

  if (!/^\d{6}$/.test(currentPin)) {
    showFormError('change-pin-error', 'Enter your current 6-digit PIN.');
    return;
  }
  const currentHash = await hashPin(currentPin);
  if (currentHash !== activePinHash) {
    showFormError('change-pin-error', 'Current PIN is incorrect.');
    return;
  }
  if (!/^\d{6}$/.test(newPin)) {
    showFormError('change-pin-error', 'New PIN must be exactly 6 digits (0–9).');
    return;
  }
  if (newPin !== confirmPin) {
    showFormError('change-pin-error', 'New PIN and confirmation do not match.');
    return;
  }

  const newHash = await hashPin(newPin);
  const fb = getFirebaseClient();
  const pinDocId = fb.PIN_DOC_ID || '__vault_pin__';
  const ok = await commitFirestoreOps(
    [
      {
        type: 'set',
        collection: 'activities',
        id: pinDocId,
        data: {
          pinHash: newHash,
          updatedAt: new Date(),
          updatedBy: state.activeUser || 'household',
        },
      },
    ],
    'change-pin-error'
  );
  if (!ok) return;

  activePinHash = newHash;
  showFormError('change-pin-error', '');
  closeChangePinModal();
  showToast('Shared 6-digit PIN updated');
}

// Desktop keyboard support while PIN lock screen is active
window.addEventListener('keydown', (e) => {
  if (isPinUnlocked) return;
  const overlay = document.getElementById('pin-lock-overlay');
  if (!overlay || overlay.classList.contains('hidden')) return;

  if (e.key >= '0' && e.key <= '9') {
    e.preventDefault();
    appendPinDigit(e.key);
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    deletePinDigit();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    clearPinEntry();
  }
});

// ============================================================================
// In-App Calculator Modal (Safe Evaluator + Copy Result + Apply to Amount)
// ============================================================================

const calcState = {
  expression: '',
  lastEvaluatedExpr: '',
  justEvaluated: false,
  targetInputId: null,
  copyResetTimer: null,
};

const CALC_OPS = new Set(['+', '-', '*', '/']);

function formatCalcDisplayExpr(expr) {
  if (!expr) return '';
  return expr
    .replace(/\*/g, ' × ')
    .replace(/\//g, ' ÷ ')
    .replace(/\+/g, ' + ')
    .replace(/(?<=[\d%])-/g, ' − ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCalcValue(num) {
  if (!Number.isFinite(num)) return null;
  const cleaned = Math.round(num * 1e8) / 1e8;
  const fixed = Object.is(cleaned, -0) ? 0 : cleaned;
  return String(fixed);
}

function formatCalcCurrencyValue(num) {
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num * 100) / 100;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(2).replace(/0$/, '');
}

function evaluateCalcExpression(rawExpr) {
  let expr = String(rawExpr || '').replace(/\s+/g, '');
  // Strip trailing operators for live preview
  while (expr.length > 0 && CALC_OPS.has(expr[expr.length - 1])) {
    expr = expr.slice(0, -1);
  }
  if (!expr) return { value: 0, error: null };

  // Tokenize into numbers (with optional trailing %) and operators
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    const expectNumber = tokens.length === 0 || tokens[tokens.length - 1].type === 'op';

    if (expectNumber && (ch === '-' || ch === '+' || ch === '.' || (ch >= '0' && ch <= '9'))) {
      let numStr = '';
      if (ch === '-' || ch === '+') {
        numStr += ch;
        i += 1;
      }
      let dotCount = 0;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        if (expr[i] === '.') dotCount += 1;
        if (dotCount > 1) return { value: null, error: 'Invalid number' };
        numStr += expr[i];
        i += 1;
      }
      if (numStr === '' || numStr === '-' || numStr === '+' || numStr === '.' || numStr === '-.') {
        return { value: null, error: 'Invalid expression' };
      }
      let isPercent = false;
      if (i < expr.length && expr[i] === '%') {
        isPercent = true;
        i += 1;
      }
      const val = parseFloat(numStr);
      if (Number.isNaN(val)) return { value: null, error: 'Invalid number' };
      tokens.push({ type: 'num', value: val, isPercent });
    } else if (!expectNumber && CALC_OPS.has(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
    } else {
      return { value: null, error: 'Invalid expression' };
    }
  }

  if (tokens.length === 0 || tokens[tokens.length - 1].type === 'op') {
    return { value: null, error: 'Invalid expression' };
  }

  // First pass: resolve standalone/multiplicative percentages and * / precedence
  const addSubTokens = [];
  let acc = tokens[0].isPercent ? tokens[0].value / 100 : tokens[0].value;

  for (let idx = 1; idx < tokens.length; idx += 2) {
    const op = tokens[idx].value;
    const rhsTok = tokens[idx + 1];
    if (op === '*' || op === '/') {
      const rhsVal = rhsTok.isPercent ? rhsTok.value / 100 : rhsTok.value;
      if (op === '*') {
        acc = acc * rhsVal;
      } else {
        if (Math.abs(rhsVal) < 1e-12) return { value: null, error: 'Cannot divide by 0' };
        acc = acc / rhsVal;
      }
    } else {
      addSubTokens.push({ type: 'num', value: acc });
      addSubTokens.push({ type: 'op', value: op });
      if (rhsTok.isPercent) {
        // Defer percentage relative to running total in pass 2 (e.g. 500 + 12% = 560)
        acc = { percentOfBase: rhsTok.value };
      } else {
        acc = rhsTok.value;
      }
    }
  }
  addSubTokens.push({ type: 'num', value: acc });

  // Second pass: left-to-right + and -
  let result = typeof addSubTokens[0].value === 'object' ? addSubTokens[0].value.percentOfBase / 100 : addSubTokens[0].value;
  for (let idx = 1; idx < addSubTokens.length; idx += 2) {
    const op = addSubTokens[idx].value;
    const rawRhs = addSubTokens[idx + 1].value;
    const rhs =
      typeof rawRhs === 'object' && rawRhs !== null && 'percentOfBase' in rawRhs
        ? result * (rawRhs.percentOfBase / 100)
        : rawRhs;
    result = op === '+' ? result + rhs : result - rhs;
  }

  if (!Number.isFinite(result)) return { value: null, error: 'Math error' };
  const cleaned = Math.round(result * 1e8) / 1e8;
  return { value: Object.is(cleaned, -0) ? 0 : cleaned, error: null };
}

function renderCalculatorDisplay() {
  const exprEl = document.getElementById('calc-expression-display');
  const resEl = document.getElementById('calc-result-display');
  if (!exprEl || !resEl) return;

  if (!calcState.expression) {
    exprEl.textContent = calcState.lastEvaluatedExpr || '\u00a0';
    resEl.textContent = '0';
    resEl.classList.remove('text-[#ff8a80]');
    resEl.classList.add('text-white');
    return;
  }

  const evalRes = evaluateCalcExpression(calcState.expression);
  const hasOperator = /[+\-*/%]/.test(calcState.expression.slice(1));

  if (calcState.justEvaluated && calcState.lastEvaluatedExpr) {
    exprEl.textContent = `${calcState.lastEvaluatedExpr} =`;
  } else {
    exprEl.textContent = formatCalcDisplayExpr(calcState.expression) || '\u00a0';
  }

  if (evalRes.error) {
    resEl.textContent = evalRes.error;
    resEl.classList.remove('text-white');
    resEl.classList.add('text-[#ff8a80]');
  } else {
    resEl.classList.remove('text-[#ff8a80]');
    resEl.classList.add('text-white');
    if (hasOperator || calcState.justEvaluated) {
      resEl.textContent = formatCalcValue(evalRes.value) ?? '0';
    } else {
      resEl.textContent = calcState.expression;
    }
  }
}

function openCalculatorModal(targetInputId = null) {
  calcState.targetInputId = targetInputId;
  calcState.lastEvaluatedExpr = '';
  calcState.justEvaluated = false;

  const targetEl = targetInputId ? document.getElementById(targetInputId) : null;
  const existingVal = targetEl ? parseFloat(targetEl.value) : NaN;
  if (!Number.isNaN(existingVal) && existingVal > 0) {
    calcState.expression = formatCalcValue(existingVal) || '';
  } else {
    calcState.expression = '';
  }

  const applyBtn = document.getElementById('calc-apply-btn');
  if (applyBtn) {
    applyBtn.classList.toggle('hidden', !targetInputId);
  }
  const copyLabel = document.getElementById('calc-copy-btn-label');
  if (copyLabel) copyLabel.textContent = 'Copy Result';

  renderCalculatorDisplay();
  openSheet('calculator-modal', 'calculator-backdrop');
  refreshIcons();
}

function closeCalculatorModal() {
  closeSheet('calculator-modal', 'calculator-backdrop');
}

function calcClear() {
  calcState.expression = '';
  calcState.lastEvaluatedExpr = '';
  calcState.justEvaluated = false;
  renderCalculatorDisplay();
}

function calcBackspace() {
  if (calcState.justEvaluated) {
    calcState.justEvaluated = false;
    calcState.lastEvaluatedExpr = '';
  }
  calcState.expression = calcState.expression.slice(0, -1);
  renderCalculatorDisplay();
}

function calcPress(token) {
  const isOp = CALC_OPS.has(token);
  const expr = calcState.expression;

  if (calcState.justEvaluated) {
    if (isOp || token === '%') {
      // Continue chaining from evaluated result
      calcState.justEvaluated = false;
      calcState.lastEvaluatedExpr = '';
    } else {
      // Start fresh number entry
      calcState.expression = '';
      calcState.justEvaluated = false;
      calcState.lastEvaluatedExpr = '';
    }
  }

  const current = calcState.expression;
  const lastChar = current.slice(-1);

  if (isOp) {
    if (!current) {
      if (token === '-') {
        calcState.expression = '-';
      }
    } else if (CALC_OPS.has(lastChar)) {
      if (current.length > 1 || token === '-') {
        calcState.expression = current.slice(0, -1) + token;
      }
    } else if (lastChar !== '.') {
      calcState.expression += token;
    }
  } else if (token === '%') {
    if (current && /\d$/.test(current)) {
      calcState.expression += '%';
    }
  } else if (token === '.') {
    // Prevent multiple decimals in the same number segment
    const segment = current.split(/[+\-*/]/).pop() || '';
    if (segment.includes('.') || lastChar === '%') return;
    calcState.expression += segment === '' ? '0.' : '.';
  } else if (token === '00') {
    if (!current || CALC_OPS.has(lastChar)) {
      calcState.expression += '0';
    } else if (lastChar !== '%') {
      const segment = current.split(/[+\-*/]/).pop() || '';
      if (segment !== '0') calcState.expression += '00';
    }
  } else {
    // Digit 0-9
    if (lastChar === '%') {
      calcState.expression += `*${token}`;
    } else {
      const segment = current.split(/[+\-*/]/).pop() || '';
      if (segment === '0') {
        calcState.expression = current.slice(0, -1) + token;
      } else {
        calcState.expression += token;
      }
    }
  }

  renderCalculatorDisplay();
}

function calcEvaluate() {
  if (!calcState.expression) return;
  const evalRes = evaluateCalcExpression(calcState.expression);
  if (evalRes.error) {
    renderCalculatorDisplay();
    return;
  }
  const formatted = formatCalcValue(evalRes.value);
  if (formatted === null) return;
  calcState.lastEvaluatedExpr = formatCalcDisplayExpr(calcState.expression);
  calcState.expression = formatted;
  calcState.justEvaluated = true;
  renderCalculatorDisplay();
}

function getCalculatorNumericResult() {
  if (!calcState.expression) return { value: 0, text: '0', error: null };
  const evalRes = evaluateCalcExpression(calcState.expression);
  if (evalRes.error) return { value: null, text: null, error: evalRes.error };
  const rounded = Math.round(evalRes.value * 100) / 100;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return { value: safe, text: formatCalcCurrencyValue(safe) || '0', error: null };
}

async function copyCalculatorResult() {
  const { text, error } = getCalculatorNumericResult();
  if (error) {
    showToast(error);
    return;
  }

  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      copied = false;
    }
  }

  const labelEl = document.getElementById('calc-copy-btn-label');
  if (labelEl) {
    labelEl.textContent = copied ? 'Copied!' : 'Result Ready';
    if (calcState.copyResetTimer) clearTimeout(calcState.copyResetTimer);
    calcState.copyResetTimer = setTimeout(() => {
      labelEl.textContent = 'Copy Result';
    }, 1600);
  }
  showToast(copied ? `Copied ${text} to clipboard` : `Result: ${text}`);
}

function applyCalculatorResult() {
  const { value, text, error } = getCalculatorNumericResult();
  if (error) {
    showToast(error);
    return;
  }
  if (value <= 0) {
    showToast('Calculate an amount greater than 0');
    return;
  }

  const targetEl = calcState.targetInputId ? document.getElementById(calcState.targetInputId) : null;
  if (targetEl) {
    targetEl.value = value.toFixed(2);
    targetEl.dispatchEvent(new Event('input', { bubbles: true }));
  }
  closeCalculatorModal();
  showToast(`Applied ₱${text} to amount`);
}

document.addEventListener('keydown', (e) => {
  if (!isSheetOpen('calculator-modal')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    closeCalculatorModal();
  } else if (e.key === 'Enter' || e.key === '=') {
    e.preventDefault();
    calcEvaluate();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    calcBackspace();
  } else if (e.key === 'c' || e.key === 'C') {
    e.preventDefault();
    calcClear();
  } else if (/^[0-9.%+\-*/]$/.test(e.key)) {
    e.preventDefault();
    calcPress(e.key);
  }
});

// ============================================================================
// Shared Notepad & Interactive Checklists (Real-Time Firebase Sync)
// ============================================================================

const NOTE_COLOR_STYLES = {
  white: {
    card: 'bg-white border-slate-200/80',
    swatchRing: 'border-[#006e49] ring-2 ring-[#006e49]/25',
    swatchIdle: 'border-slate-300',
  },
  emerald: {
    card: 'bg-[#f2fdf7] border-[#b7efd7]',
    swatchRing: 'border-[#006e49] ring-2 ring-[#006e49]/25',
    swatchIdle: 'border-emerald-200',
  },
  amber: {
    card: 'bg-[#fffbeb] border-[#fde68a]',
    swatchRing: 'border-[#b45309] ring-2 ring-amber-400/35',
    swatchIdle: 'border-amber-200',
  },
  sky: {
    card: 'bg-[#f0f9ff] border-[#bae6fd]',
    swatchRing: 'border-[#0369a1] ring-2 ring-sky-400/35',
    swatchIdle: 'border-sky-200',
  },
  violet: {
    card: 'bg-[#f5f3ff] border-[#ddd6fe]',
    swatchRing: 'border-[#6d28d9] ring-2 ring-violet-400/35',
    swatchIdle: 'border-violet-200',
  },
  rose: {
    card: 'bg-[#fff1f2] border-[#fecdd3]',
    swatchRing: 'border-[#be123c] ring-2 ring-rose-400/35',
    swatchIdle: 'border-rose-200',
  },
};

function normalizeNoteItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map((item) => {
      if (typeof item === 'string') {
        const text = item.trim();
        return text ? { text, done: false } : null;
      }
      if (item && typeof item === 'object') {
        const text = String(item.text || '').trim();
        return text ? { text, done: Boolean(item.done) } : null;
      }
      return null;
    })
    .filter(Boolean);
}

function sortNotesList(items) {
  return [...items]
    .map((n) => ({
      ...n,
      type: n.type === 'checklist' ? 'checklist' : 'note',
      color: NOTE_COLOR_STYLES[n.color] ? n.color : 'white',
      pinned: Boolean(n.pinned),
      title: String(n.title || ''),
      content: String(n.content || ''),
      items: normalizeNoteItems(n.items),
    }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return toTimestampMs(b.updatedAt || b.createdAt) - toTimestampMs(a.updatedAt || a.createdAt);
    });
}

function getNoteById(id) {
  return state.notes.find((n) => n.id === id) || null;
}

function matchesNotesSearch(note, query) {
  const tokens = getSearchTokens(query);
  if (tokens.length === 0) return true;
  const authorLabel = note.updatedBy ? getMemberLabel(note.updatedBy) : note.author ? getMemberLabel(note.author) : '';
  const itemsText = Array.isArray(note.items) ? note.items.map((it) => it.text).join(' ') : '';
  const haystack = [
    note.title,
    note.content,
    itemsText,
    note.type,
    note.pinned ? 'pinned' : '',
    authorLabel,
    note.author,
    note.updatedBy,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return tokens.every((tok) => haystack.includes(tok));
}

function setNotesFilter(filter) {
  state.notesFilter = filter || 'all';
  renderNotesPage();
}

function setNotesSearch(query) {
  state.notesSearch = String(query || '');
  renderNotesPage();
}

function clearNotesSearch() {
  state.notesSearch = '';
  const input = document.getElementById('notes-search-input');
  if (input) {
    input.value = '';
    input.focus();
  }
  renderNotesPage();
}

function renderNotesPage() {
  const listEl = document.getElementById('notes-list');
  if (!listEl) return;

  const summaryTitleEl = document.getElementById('notes-summary-title');
  const summarySubEl = document.getElementById('notes-summary-sub');
  const tasksProgressEl = document.getElementById('notes-tasks-progress');
  const searchInput = document.getElementById('notes-search-input');
  const searchClearBtn = document.getElementById('notes-search-clear');
  const searchMetaEl = document.getElementById('notes-search-meta');
  const searchCountEl = document.getElementById('notes-search-count');

  const allNotes = state.notes;
  const pinnedCount = allNotes.filter((n) => n.pinned).length;
  const checklistCount = allNotes.filter((n) => n.type === 'checklist').length;
  let totalTasks = 0;
  let doneTasks = 0;
  allNotes.forEach((n) => {
    if (n.type === 'checklist' && Array.isArray(n.items)) {
      totalTasks += n.items.length;
      doneTasks += n.items.filter((i) => i.done).length;
    }
  });

  if (summaryTitleEl) {
    summaryTitleEl.textContent = `${allNotes.length} Note${allNotes.length === 1 ? '' : 's'}`;
  }
  if (summarySubEl) {
    summarySubEl.textContent =
      allNotes.length > 0
        ? `${pinnedCount} pinned • ${checklistCount} checklist${checklistCount === 1 ? '' : 's'} • Synced live`
        : 'Synced live between Marco & Chai';
  }
  if (tasksProgressEl) {
    tasksProgressEl.textContent = `${doneTasks}/${totalTasks}`;
  }

  const rawQuery = String(state.notesSearch || '');
  const trimmedQuery = rawQuery.trim();
  const isSearching = trimmedQuery.length > 0;

  if (searchInput && searchInput.value !== rawQuery) {
    searchInput.value = rawQuery;
  }
  if (searchClearBtn) {
    searchClearBtn.classList.toggle('hidden', !isSearching);
  }

  document.querySelectorAll('.notes-filter-btn').forEach((btn) => {
    const f = btn.dataset.filter;
    if (f === 'all') btn.textContent = `All (${allNotes.length})`;
    const isActive = f === state.notesFilter;
    btn.className = isActive
      ? 'notes-filter-btn whitespace-nowrap bg-[#006e49] text-white px-4 py-1.5 rounded-full text-[11px] font-bold shadow-sm'
      : 'notes-filter-btn whitespace-nowrap bg-[#eff2f9] text-slate-600 px-4 py-1.5 rounded-full text-[11px] font-semibold';
  });

  const filtered = allNotes.filter((n) => {
    const matchesTab =
      state.notesFilter === 'all'
        ? true
        : state.notesFilter === 'pinned'
        ? n.pinned
        : n.type === state.notesFilter;
    const matchesQuery = !isSearching || matchesNotesSearch(n, trimmedQuery);
    return matchesTab && matchesQuery;
  });

  if (searchMetaEl) {
    searchMetaEl.classList.toggle('hidden', !isSearching);
  }
  if (searchCountEl && isSearching) {
    searchCountEl.textContent = `${filtered.length} match${filtered.length === 1 ? '' : 'es'} for "${trimmedQuery}"`;
  }

  if (filtered.length === 0) {
    if (isSearching || state.notesFilter !== 'all') {
      listEl.innerHTML = `
        <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
          <div class="w-12 h-12 bg-slate-100 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <i data-lucide="search-x" class="w-6 h-6 text-slate-400"></i>
          </div>
          <h3 class="font-bold text-[15px] text-slate-800">No matching notes</h3>
          <p class="text-[12px] text-slate-500 mt-1 mb-4">${
            isSearching
              ? `No notes matched "${escapeHtml(trimmedQuery)}".`
              : 'No notes in this filter yet.'
          }</p>
          <button type="button" onclick="${isSearching ? 'clearNotesSearch()' : "setNotesFilter('all')"}" class="bg-[#eef3fb] hover:bg-[#dfe8f7] text-[#1c3f60] text-[12px] font-bold px-4 py-2 rounded-xl transition-colors">
            ${isSearching ? 'Clear Search' : 'Show All Notes'}
          </button>
        </div>
      `;
    } else {
      listEl.innerHTML = `
        <div class="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 text-center">
          <div class="w-12 h-12 bg-[#fef3c7] rounded-2xl flex items-center justify-center mx-auto mb-3">
            <i data-lucide="notebook-pen" class="w-6 h-6 text-[#b45309]"></i>
          </div>
          <h3 class="font-bold text-[15px] text-slate-800">Your shared notepad is empty</h3>
          <p class="text-[12px] text-slate-500 mt-1 mb-4">Jot down grocery lists, travel packing, or household reminders — synced live for Marco &amp; Chai.</p>
          <div class="flex items-center justify-center gap-2">
            <button type="button" onclick="openNoteModal(null, 'note')" class="bg-[#006e49] hover:bg-[#005a3b] text-white text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
              <i data-lucide="plus" class="w-4 h-4"></i> New Note
            </button>
            <button type="button" onclick="openNoteModal(null, 'checklist')" class="bg-[#e0faee] hover:bg-[#ccf5e2] text-[#006e49] text-[12px] font-bold px-4 py-2.5 rounded-xl inline-flex items-center gap-1.5 transition-colors">
              <i data-lucide="list-checks" class="w-4 h-4"></i> New Checklist
            </button>
          </div>
        </div>
      `;
    }
    refreshIcons();
    return;
  }

  listEl.innerHTML = filtered
    .map((note) => {
      const style = NOTE_COLOR_STYLES[note.color] || NOTE_COLOR_STYLES.white;
      const isChecklist = note.type === 'checklist';
      const items = Array.isArray(note.items) ? note.items : [];
      const doneCount = items.filter((it) => it.done).length;
      const authorKey = note.updatedBy || note.author || 'marco';
      const authorLabel = getMemberLabel(authorKey);
      const updatedTime = formatTimestamp(note.updatedAt || note.createdAt || new Date());
      const displayTitle = note.title || (isChecklist ? 'Untitled Checklist' : 'Untitled Note');

      let bodyHtml = '';
      if (isChecklist) {
        if (items.length === 0) {
          bodyHtml = `<p class="text-[12px] text-slate-400 italic">No checklist items yet.</p>`;
        } else {
          bodyHtml = `
            <div class="space-y-1.5">
              ${items
                .map(
                  (it, idx) => `
                  <button
                    type="button"
                    onclick="toggleNoteChecklistItem('${escapeHtml(note.id)}', ${idx})"
                    class="w-full flex items-start gap-2.5 text-left py-1 px-1.5 -mx-1.5 rounded-lg hover:bg-black/[0.03] active:bg-black/[0.05] transition-colors"
                  >
                    <span class="mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      it.done
                        ? 'bg-[#00895c] border-[#00895c] text-white'
                        : 'bg-white border-slate-300 text-transparent'
                    }">
                      <i data-lucide="check" class="w-3 h-3 stroke-[3]"></i>
                    </span>
                    <span class="text-[12.5px] leading-snug break-words flex-1 ${
                      it.done ? 'line-through text-slate-400 font-medium' : 'text-slate-700 font-medium'
                    }">${escapeHtml(it.text)}</span>
                  </button>
                `
                )
                .join('')}
            </div>
          `;
        }
      } else {
        bodyHtml = note.content
          ? `<p class="text-[12.5px] text-slate-700 leading-relaxed whitespace-pre-line break-words">${escapeHtml(note.content)}</p>`
          : `<p class="text-[12px] text-slate-400 italic">Empty note</p>`;
      }

      const badgeHtml = isChecklist
        ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
            items.length > 0 && doneCount === items.length
              ? 'bg-[#e0faee] text-[#006e49]'
              : 'bg-slate-900/5 text-slate-600'
          }"><i data-lucide="list-checks" class="w-3 h-3"></i> ${doneCount}/${items.length}</span>`
        : '';

      const pinBadgeHtml = note.pinned
        ? `<span class="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-100/90 text-[#b45309] text-[10px] font-bold"><i data-lucide="pin" class="w-2.5 h-2.5"></i> Pinned</span>`
        : '';

      return `
        <div class="${style.card} rounded-2xl p-4 shadow-sm border transition-all" data-note-id="${escapeHtml(note.id)}">
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5 mb-0.5">
                ${pinBadgeHtml}
                ${badgeHtml}
              </div>
              <h3 class="text-[14.5px] font-bold text-slate-800 leading-snug break-words">${escapeHtml(displayTitle)}</h3>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onclick="toggleNotePin('${escapeHtml(note.id)}')"
                title="${note.pinned ? 'Unpin note' : 'Pin note'}"
                aria-label="${note.pinned ? 'Unpin note' : 'Pin note'}"
                class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                  note.pinned
                    ? 'bg-amber-100 text-[#b45309]'
                    : 'text-slate-400 hover:bg-black/5 hover:text-slate-700'
                }"
              >
                <i data-lucide="pin" class="w-3.5 h-3.5"></i>
              </button>
              <button
                type="button"
                onclick="openNoteModal('${escapeHtml(note.id)}')"
                title="Edit note"
                aria-label="Edit note"
                class="w-7 h-7 rounded-lg text-slate-400 hover:bg-black/5 hover:text-[#006e49] flex items-center justify-center transition-colors"
              >
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button
                type="button"
                onclick="openDeleteNoteConfirmModal('${escapeHtml(note.id)}')"
                title="Delete note"
                aria-label="Delete note"
                class="w-7 h-7 rounded-lg text-slate-400 hover:bg-[#fbe7e6] hover:text-[#c93b32] flex items-center justify-center transition-colors"
              >
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>

          <div class="mt-2">
            ${bodyHtml}
          </div>

          <div class="mt-3 pt-2.5 border-t border-black/[0.06] flex items-center justify-between gap-2 text-[10.5px] text-slate-500 font-semibold">
            <span class="inline-flex items-center gap-1.5 truncate">
              ${renderMemberAvatar(authorKey === 'chai' ? 'chai' : 'marco', 'w-4 h-4 rounded-full text-[8.5px]')}
              <span>${escapeHtml(authorLabel)}</span>
            </span>
            <span class="shrink-0">${escapeHtml(updatedTime)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  refreshIcons();
}

function openNoteModal(noteId = null, defaultMode = 'note') {
  const existing = noteId ? getNoteById(noteId) : null;
  state.activeEditNoteId = existing ? existing.id : null;
  state.noteModalMode = existing ? existing.type : defaultMode === 'checklist' ? 'checklist' : 'note';
  state.noteModalColor = existing ? existing.color : 'white';
  state.noteModalPinned = existing ? Boolean(existing.pinned) : false;
  state.noteModalChecklist = existing
    ? normalizeNoteItems(existing.items).map((it) => ({ ...it }))
    : [];

  const titleHeading = document.getElementById('note-modal-title');
  const titleInput = document.getElementById('note-title-input');
  const bodyInput = document.getElementById('note-body-input');
  const newItemInput = document.getElementById('note-checklist-new-input');
  const submitBtn = document.getElementById('note-submit-btn');

  if (titleHeading) {
    titleHeading.textContent = existing
      ? 'Edit Note'
      : state.noteModalMode === 'checklist'
      ? 'New Checklist'
      : 'New Note';
  }
  if (titleInput) titleInput.value = existing ? existing.title : '';
  if (bodyInput) bodyInput.value = existing ? existing.content : '';
  if (newItemInput) newItemInput.value = '';
  if (submitBtn) submitBtn.textContent = existing ? 'Save Changes' : 'Save Note';

  showFormError('note-form-error', '');
  syncNoteModalUi();
  openSheet('note-modal', 'note-modal-backdrop');
  refreshIcons();

  setTimeout(() => {
    if (titleInput && !existing) titleInput.focus();
  }, 150);
}

function closeNoteModal() {
  state.activeEditNoteId = null;
  closeSheet('note-modal', 'note-modal-backdrop');
}

function setNoteModalMode(mode) {
  const nextMode = mode === 'checklist' ? 'checklist' : 'note';
  if (state.noteModalMode === nextMode) return;

  const bodyInput = document.getElementById('note-body-input');
  if (nextMode === 'checklist' && state.noteModalChecklist.length === 0 && bodyInput && bodyInput.value.trim()) {
    // Convert non-empty lines into checklist items for convenience
    state.noteModalChecklist = bodyInput.value
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\[\]\sxX]+/, '').trim())
      .filter(Boolean)
      .map((text) => ({ text, done: false }));
  } else if (nextMode === 'note' && bodyInput && !bodyInput.value.trim() && state.noteModalChecklist.length > 0) {
    // Convert checklist items into plain lines
    bodyInput.value = state.noteModalChecklist.map((it) => it.text).join('\n');
  }

  state.noteModalMode = nextMode;
  const titleHeading = document.getElementById('note-modal-title');
  if (titleHeading && !state.activeEditNoteId) {
    titleHeading.textContent = nextMode === 'checklist' ? 'New Checklist' : 'New Note';
  }
  syncNoteModalUi();
}

function setNoteModalColor(color) {
  state.noteModalColor = NOTE_COLOR_STYLES[color] ? color : 'white';
  syncNoteModalUi();
}

function toggleNoteModalPin() {
  state.noteModalPinned = !state.noteModalPinned;
  syncNoteModalUi();
}

function syncNoteModalUi() {
  const modeNoteBtn = document.getElementById('note-mode-note');
  const modeChecklistBtn = document.getElementById('note-mode-checklist');
  const bodyWrap = document.getElementById('note-body-wrap');
  const checklistWrap = document.getElementById('note-checklist-wrap');
  const pinToggle = document.getElementById('note-pin-toggle');
  const pinLabel = document.getElementById('note-pin-label');

  const isChecklist = state.noteModalMode === 'checklist';

  if (modeNoteBtn && modeChecklistBtn) {
    modeNoteBtn.className = !isChecklist
      ? 'flex-1 py-2 text-[11.5px] font-bold rounded-lg bg-white text-[#006e49] shadow-sm inline-flex items-center justify-center gap-1.5 transition-all'
      : 'flex-1 py-2 text-[11.5px] font-semibold rounded-lg text-slate-500 inline-flex items-center justify-center gap-1.5 transition-all';
    modeChecklistBtn.className = isChecklist
      ? 'flex-1 py-2 text-[11.5px] font-bold rounded-lg bg-white text-[#006e49] shadow-sm inline-flex items-center justify-center gap-1.5 transition-all'
      : 'flex-1 py-2 text-[11.5px] font-semibold rounded-lg text-slate-500 inline-flex items-center justify-center gap-1.5 transition-all';
  }

  if (bodyWrap) bodyWrap.classList.toggle('hidden', isChecklist);
  if (checklistWrap) checklistWrap.classList.toggle('hidden', !isChecklist);

  if (pinToggle) {
    pinToggle.className = state.noteModalPinned
      ? 'h-7 px-2.5 rounded-full bg-amber-100 text-[#b45309] text-[11px] font-bold inline-flex items-center gap-1 transition-colors'
      : 'h-7 px-2.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-bold inline-flex items-center gap-1 transition-colors';
  }
  if (pinLabel) {
    pinLabel.textContent = state.noteModalPinned ? 'Pinned' : 'Pin';
  }

  document.querySelectorAll('#note-color-picker .note-color-swatch').forEach((btn) => {
    const c = btn.dataset.noteColor;
    const style = NOTE_COLOR_STYLES[c] || NOTE_COLOR_STYLES.white;
    const bgMap = {
      white: 'bg-white',
      emerald: 'bg-[#e0faee]',
      amber: 'bg-[#fef3c7]',
      sky: 'bg-[#e0f2fe]',
      violet: 'bg-[#ede9fe]',
      rose: 'bg-[#ffe4e6]',
    };
    const isSelected = c === state.noteModalColor;
    btn.className = `note-color-swatch w-7 h-7 rounded-full ${bgMap[c] || 'bg-white'} border-2 ${
      isSelected ? style.swatchRing : style.swatchIdle
    } transition-all`;
  });

  if (isChecklist) {
    renderNoteModalChecklist();
  }
}

function renderNoteModalChecklist() {
  const listEl = document.getElementById('note-checklist-items');
  const countEl = document.getElementById('note-checklist-count');
  if (!listEl) return;

  const items = state.noteModalChecklist;
  if (countEl) {
    const done = items.filter((i) => i.done).length;
    countEl.textContent = items.length > 0 ? `${done}/${items.length} done` : '0 items';
  }

  if (items.length === 0) {
    listEl.innerHTML = `<p class="text-[11.5px] text-slate-400 text-center py-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">Add your first item below.</p>`;
    return;
  }

  listEl.innerHTML = items
    .map(
      (it, idx) => `
      <div class="flex items-center gap-2 bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-1.5">
        <button
          type="button"
          onclick="toggleNoteModalChecklistItem(${idx})"
          aria-label="Toggle item"
          class="w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
            it.done ? 'bg-[#00895c] border-[#00895c] text-white' : 'bg-white border-slate-300 text-transparent'
          }"
        >
          <i data-lucide="check" class="w-3 h-3 stroke-[3]"></i>
        </button>
        <input
          type="text"
          value="${escapeHtml(it.text)}"
          oninput="updateNoteModalChecklistItemText(${idx}, this.value)"
          class="flex-1 bg-transparent text-[12px] font-medium outline-none ${
            it.done ? 'line-through text-slate-400' : 'text-slate-700'
          }"
        />
        <button
          type="button"
          onclick="removeNoteModalChecklistItem(${idx})"
          aria-label="Remove item"
          class="w-6 h-6 rounded-lg text-slate-400 hover:text-[#c93b32] hover:bg-[#fbe7e6] flex items-center justify-center shrink-0 transition-colors"
        >
          <i data-lucide="x" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    `
    )
    .join('');

  refreshIcons();
}

function addNoteChecklistItem() {
  const input = document.getElementById('note-checklist-new-input');
  if (!input) return;
  const text = input.value.trim();
  if (!text) return;

  state.noteModalChecklist.push({ text, done: false });
  input.value = '';
  renderNoteModalChecklist();
  input.focus();
}

function toggleNoteModalChecklistItem(idx) {
  if (!state.noteModalChecklist[idx]) return;
  state.noteModalChecklist[idx].done = !state.noteModalChecklist[idx].done;
  renderNoteModalChecklist();
}

function updateNoteModalChecklistItemText(idx, value) {
  if (!state.noteModalChecklist[idx]) return;
  state.noteModalChecklist[idx].text = String(value || '');
}

function removeNoteModalChecklistItem(idx) {
  state.noteModalChecklist.splice(idx, 1);
  renderNoteModalChecklist();
}

async function handleSaveNote() {
  if (activeSubmitLocks.has('save-note')) return;

  const titleInput = document.getElementById('note-title-input');
  const bodyInput = document.getElementById('note-body-input');
  const pendingItemInput = document.getElementById('note-checklist-new-input');

  const title = (titleInput?.value || '').trim();
  const isChecklist = state.noteModalMode === 'checklist';
  const content = isChecklist ? '' : (bodyInput?.value || '').trim();

  let checklistItems = [];
  if (isChecklist) {
    const pendingText = (pendingItemInput?.value || '').trim();
    const combined = [...state.noteModalChecklist];
    if (pendingText) {
      combined.push({ text: pendingText, done: false });
    }
    checklistItems = normalizeNoteItems(combined);
  }

  if (!title && !content && checklistItems.length === 0) {
    showFormError('note-form-error', isChecklist ? 'Add a title or at least one checklist item.' : 'Please add a title or note content.');
    return;
  }

  showFormError('note-form-error', '');

  return runWithSubmitLock('save-note', '#note-submit-btn', 'Saving note...', async () => {
    const fb = window.VaultFirebase;
    const prefix = fb?.NOTE_DOC_PREFIX || '__vault_note__';
    const existing = state.activeEditNoteId ? getNoteById(state.activeEditNoteId) : null;
    const noteId = existing ? existing.id : `${prefix}${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const now = new Date();
    const currentUser = state.activeUser || 'marco';

    const noteDoc = {
      id: noteId,
      isNoteDoc: true,
      type: isChecklist ? 'checklist' : 'note',
      title: title || (isChecklist ? 'Untitled Checklist' : 'Untitled Note'),
      content,
      items: checklistItems,
      color: state.noteModalColor || 'white',
      pinned: Boolean(state.noteModalPinned),
      author: existing?.author || currentUser,
      updatedBy: currentUser,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    const ok = await commitFirestoreOps(
      [{ type: 'set', collection: 'activities', id: noteId, data: noteDoc }],
      'note-form-error'
    );
    if (!ok) return;

    closeNoteModal();
    showToast(existing ? 'Note updated' : isChecklist ? 'Checklist saved' : 'Note saved');
  });
}

async function toggleNotePin(noteId) {
  const note = getNoteById(noteId);
  if (!note) return;

  const nextPinned = !note.pinned;
  const ok = await commitFirestoreOps([
    {
      type: 'update',
      collection: 'activities',
      id: note.id,
      data: {
        pinned: nextPinned,
        updatedBy: state.activeUser || 'marco',
        updatedAt: new Date(),
      },
    },
  ]);
  if (ok) {
    showToast(nextPinned ? 'Note pinned to top' : 'Note unpinned');
  }
}

async function toggleNoteChecklistItem(noteId, itemIndex) {
  const note = getNoteById(noteId);
  if (!note || note.type !== 'checklist' || !Array.isArray(note.items) || !note.items[itemIndex]) return;

  const updatedItems = note.items.map((it, idx) =>
    idx === itemIndex ? { text: it.text, done: !it.done } : { text: it.text, done: Boolean(it.done) }
  );

  await commitFirestoreOps([
    {
      type: 'update',
      collection: 'activities',
      id: note.id,
      data: {
        items: updatedItems,
        updatedBy: state.activeUser || 'marco',
        updatedAt: new Date(),
      },
    },
  ]);
}

function openDeleteNoteConfirmModal(noteId) {
  const note = getNoteById(noteId);
  if (!note) return;
  state.activeDeleteNoteId = note.id;
  const titleEl = document.getElementById('confirm-delete-note-title');
  if (titleEl) {
    titleEl.textContent = note.title || (note.type === 'checklist' ? 'Untitled Checklist' : 'Untitled Note');
  }
  openSheet('confirm-delete-note-modal', 'confirm-delete-note-backdrop');
  refreshIcons();
}

function closeDeleteNoteConfirmModal() {
  state.activeDeleteNoteId = null;
  closeSheet('confirm-delete-note-modal', 'confirm-delete-note-backdrop');
}

async function confirmDeleteNote() {
  const noteId = state.activeDeleteNoteId;
  if (!noteId) return;

  return runWithSubmitLock('delete-note', '#confirm-delete-note-btn', 'Deleting...', async () => {
    const ok = await commitFirestoreOps([{ type: 'delete', collection: 'activities', id: noteId }]);
    if (!ok) return;
    closeDeleteNoteConfirmModal();
    showToast('Note deleted');
  });
}

// ============================================================================
// Boot
// ============================================================================

window.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.translate-y-full').forEach((el) => {
    el.classList.add('invisible', 'pointer-events-none');
  });

  let wasForceRefreshed = false;
  try {
    const currentUrl = new URL(window.location.href);
    if (currentUrl.searchParams.has('_refresh')) {
      wasForceRefreshed = true;
      currentUrl.searchParams.delete('_refresh');
      window.history.replaceState({}, '', currentUrl.toString());
    }
  } catch {
    // Ignore URL rewrite errors
  }

  refreshIcons();
  renderPinDots('normal');
  renderHeaderUser();
  setTrackType('expense');
  resetTrackDateToToday();
  syncOwnerSelects();
  syncAccountSelects();
  renderSavingsDrawer();
  syncInstallAppUi();
  registerServiceWorker();
  initPullToRefresh();
  if (!state.activeUser) {
    openUserPicker(false);
  }

  const hashPage = (window.location.hash || '').replace('#', '').toLowerCase();
  if (hashPage && PAGE_TITLES[hashPage]) {
    navigateTo(hashPage);
  } else {
    const defaultNav = document.querySelector('.active-nav');
    loadPage('dashboard', 'Dashboard', defaultNav);
  }

  startFirebaseRealtimeSync();

  // Safety fallback so slow/offline networks never leave the user stuck on a skeleton
  setTimeout(() => {
    if (!isInitialFirebaseSynced) {
      isInitialFirebaseSynced = true;
      mountActivePageHtmlIfNeeded();
      renderCurrentPage();
    }
  }, 6000);

  if (wasForceRefreshed) {
    showToast('Vault refreshed to latest version');
  }
});

window.addEventListener('vault-firebase-ready', () => {
  if (!firebaseUnsubscribe) {
    startFirebaseRealtimeSync();
  }
});

window.addEventListener('hashchange', () => {
  const hashPage = (window.location.hash || '').replace('#', '').toLowerCase();
  if (hashPage && PAGE_TITLES[hashPage] && state.currentPage !== hashPage) {
    navigateTo(hashPage);
  }
});
