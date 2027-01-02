// ════════════════════════════════════════════════════════════════════
// Oddza Tips — app.js
// Sections (search for the title to jump):
//   1. FIREBASE, SERVICE WORKER & SMALL HELPERS
//   2. TRANSLATIONS (i18n)
//   3. UI HELPERS — skeletons, copy protection, splash screen
//   4. GLOBAL STATE & SERVER CLOCK
//   5. AUTH LISTENER & SESSION CLAIM
//   6. AUTH MODAL — login, sign-up, Google, password reset
//   7. ACCOUNT PANEL, VISITOR TRACKING & BACKGROUND WATCHERS
//   8. NOTIFICATIONS & PUSH
//   9. POPUPS, VIP-LOSS MESSAGE & ADMIN PRESENCE
//   10. NAVIGATION — home, categories, sections
//   11. VIP — ELITE TIER (plans, expiry, countdown, codes)
//   12. VIP — EXTRA TIERS (Single, Over-Under, Full Package)
//   13. CHAT WITH ADMIN
//   14. MATCH EVALUATION — tip wording & win/lost logic
//   15. MATCH RENDERING & LIVE LISTENERS
//   16. HISTORY — loaded on demand
//   17. APP BOOTSTRAP
//   18. LAYOUT, HOME SWIPE & CONSENT
// ════════════════════════════════════════════════════════════════════

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";
import { getDocFromServer,
  initializeFirestore, collection, query, where,
  onSnapshot, doc, getDoc, getDocs, setDoc, updateDoc,
  serverTimestamp, increment, runTransaction, arrayUnion
} from "https://www.gstatic.com/firebasejs/12.12.1/firebase-firestore.js";
import {
  getAuth, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, updateProfile, sendPasswordResetEmail,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  getRedirectResult, signInWithCredential,
  signInAnonymously, linkWithCredential, linkWithPopup, EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";

// ════════════════════════════════════════════════════════════════════
// FIREBASE, SERVICE WORKER & SMALL HELPERS
// ════════════════════════════════════════════════════════════════════

// Sections now scroll inside their own fixed area (app-shell layout), not the
// window — so "scroll to top" must reset those containers.
function scrollMainTop(opts) {
  const behavior = (opts && opts.behavior) || "auto";
  ["homeSection", "freeSection", "vipSection", "historySection"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.scrollTo({ top: 0, behavior });
  });
}

const firebaseConfig = {
  apiKey:            "AIzaSyDyL6CgZVuIprC7izQ4arOAcVL9m97GUrA",
  authDomain:        "oddzatips.com",
  projectId:         "bm-surescore",
  storageBucket:     "bm-surescore.firebasestorage.app",
  messagingSenderId: "642404428353",
  appId:             "1:642404428353:web:3b054b81c862ba2fd4b4c0",
  measurementId:     "G-1M0H58GZ95"
};
const app     = initializeApp(firebaseConfig);
// Auto-detect long-polling so live updates are not delayed on mobile networks / WebView
const db      = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
const auth    = getAuth(app);
const googleProvider = new GoogleAuthProvider();

if ("serviceWorker" in navigator) {
  // New version took over: reload at once, but only if the user has not touched the screen yet.
  const hadSW = !!navigator.serviceWorker.controller;
  let touched = false, reloading = false;
  ["pointerdown", "keydown"].forEach(e =>
    window.addEventListener(e, () => touched = true, { once: true, capture: true }));
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadSW || touched || reloading) return;
    reloading = true;
    location.reload();
  });
  // Registered a moment AFTER the app has opened, so the service worker's downloads
  // never compete with the first screen (keeps start-up smooth).
  const registerSW = () => navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
    // Look for a new version whenever the app comes back to the foreground.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") reg.update().catch(() => {});
    });
  }).catch(() => {});
  const later = () => setTimeout(registerSW, 2500);
  if (document.readyState === "complete") later(); else window.addEventListener("load", later, { once: true });
}

// ════════════════════════════════════════════════════════════════════
// TRANSLATIONS (i18n)
// ════════════════════════════════════════════════════════════════════

const LANG_STRINGS = {
  en: {
    nav_vip: "VIP", 
    vp_count_one: "{n} premium tip today",
    vp_count_many: "{n} premium tips today",
    vp_count_sub: "Ready and locked. Choose a plan below to unlock today's tips.",
    tab_today: "Today", tab_history: "Weekly Results",
    push_banner_title: "Never miss a tip",
    push_banner_sub: "Turn on notifications for new tips instantly",
    push_banner_cta: "Enable",
    apk_banner_title: "Get the Oddza Tips Android app",
    apk_banner_sub: "Official app. Download and install in one tap.",
    apk_banner_cta: "Download",
    apk_menu_item: "Install app",
    update_banner_title: "Update available",
    update_banner_sub: "A new version is ready, with the latest improvements.",
    update_banner_cta: "Update",
    push_ios_banner_title: "Enable notifications on iPhone",
    push_ios_banner_sub: "Tap the Share button, then choose \"Add to Home Screen\"",
    push_ios_banner_cta: "Got it",
    push_status_on: "Push notifications: On",
    push_status_off: "Push notifications: Off",
    push_status_blocked: "Push notifications: Blocked by browser",
    push_status_blocked_hint: "Open this site's browser settings and allow notifications",
    push_status_ios_hint: "Add to Home Screen first to get notifications",
    push_status_enable_btn: "Enable",
    push_status_disable_btn: "Disable",
    home_card_free_title: "Free Tips",
    empty_free_title: "Tips coming soon",
    empty_free_sub: "Today’s free tips are on the way. Check back shortly.",
    empty_vip_title: "VIP tips coming soon",
    empty_vip_sub: "Today’s premium tips are on the way. Check back shortly.",
    empty_hist_title: "No weekly results yet",
    empty_hist_sub: "Results from the last 7 days will appear here",
    account_title: "My Account",
    account_guest_msg: "You're not logged in yet.",
    btn_login_signup: "Sign Up / Log In",
    notif_title: "Notifications",
    notif_clear: "Clear all",
    notif_empty: "No notifications yet",
    auth_consent: 'I have read and agree to the <a href="terms.html">Terms</a> and <a href="privacy.html">Privacy Policy</a>, and I confirm I am 18 years or older.',
    auth_consent_err: "Please accept the Terms and Privacy Policy to continue.",
    legal_terms: "Terms", legal_privacy: "Privacy", legal_delete: "Request account deletion",
    auth_sub_login: "Sign in to your account",
    auth_sub_signup: "Fill in your details to get started",
    label_name: "Your Name", label_email: "Email", label_password: "Password",
    placeholder_name: "Enter your name",
    placeholder_email: "Enter your email",
    placeholder_password: "Enter your password",
    btn_login: "Sign in", btn_signup: "Create account",
    auth_title_login: "Welcome back", auth_title_signup: "Create your account", legal_privacy_full: "Privacy Policy",
    btn_logging_in: "Signing in…", btn_signing_up: "Creating account…",
    forgot_password: "Forgot password?",
    auth_prompt_has_account: "Already have an account?",
    auth_prompt_no_account: "Don't have an account?",
    auth_link_login_instead: "Sign in",
    auth_link_signup_instead: "Create account",
    aria_show_password: "Show password",
    aria_hide_password: "Hide password",
    google_signin: "Continue with Google",
    auth_or: "or",
    google_signing_in: "Connecting…",
    blocked_title: "Access Blocked",
    blocked_msg: "Your account has been blocked from accessing ODDZA.",
    pk_active: "ACTIVE",
    pk_until: "Active until",
    pk_to: "Until",
    
    vp_chip: "Today's VIP tips are locked",
    perk_daily: "Fresh tips every day",
    perk_activate: "Activates automatically after payment",
    perk_methods: "Pay with mobile money or card",
    plans_title: "Choose a plan",
    plan_popular: "Most popular",
    pay_mobile_money: "Mobile money",
    pay_cards_wallets: "Cards & wallets",
    pay_note: "Secure checkout. Your VIP activates automatically once the payment is confirmed.",
    plan_1day_name: "1 Day", plan_1day_dur: "1 day",
    plan_1week_name: "1 Week", plan_1week_dur: "7 days",
    plan_2weeks_name: "2 Weeks", plan_2weeks_dur: "14 days",
    plan_1month_name: "1 Month", plan_1month_dur: "30 days",
    plan_3months_name: "3 Months", plan_3months_dur: "90 days",
    tier_single_desc: "One carefully chosen single-match pick every day.",
    tier_elite_desc: "Our strongest daily picks, reviewed before kick-off.",
    tier_overunder_desc: "A daily slip with combined odds above 10.",
    tier_full_desc: "Unlocks Elite VIP, Single VIP and Daily 10+ Odds together.",
    vip_tips_title: "VIP tips", vip_tips_sub: "Choose a package to unlock premium picks.",
    pay_mm_title: "Mobile money or card", pay_mm_sub: "Tap a plan, then pay with mobile money (Tanzania, Uganda) or Visa and Mastercard.", btn_continue: "Continue",
    acct_title: "Account", acct_access: "Your access", acct_none: "No active VIP package", acct_until: "until {d}", acct_support: "Contact support", acct_terms: "Terms and Conditions", acct_privacy: "Privacy Policy", acct_signout: "Sign out", acct_notifs: "Notifications",
    tier_single_name: "Single VIP",
    tier_elite_name: "Elite VIP",
    tier_overunder_name: "Daily 10+ Odds",
    tier_full_name: "Full Package",
    empty_single_title: "Top Picks coming soon",
    empty_single_sub: "Today’s Top Picks are on the way. Check back shortly.",
    empty_overunder_title: "Daily 10+ Odds coming soon",
    empty_overunder_sub: "Today’s 10+ odds tips are on the way. Check back shortly.",
    btn_unlock_vip: "Unlock VIP",
    btn_checking: "CHECKING…",
    hist_chip_free: "Free", hist_chip_elite: "Elite", hist_chip_single: "Single", hist_chip_overunder: "Daily 10+",
    hist_last30: "Last 7 days", hist_won: "won", hist_lost: "lost", hist_tips: "tips",
    other_matches: "OTHER MATCHES",
    tip_premium: "Premium Tip",
    lock_reveal: "UNLOCK TO REVEAL",
    postponed_flag: "Postponed",
    vip_match_label: "VIP MATCH",
    cd_days: "Days", cd_hrs: "Hrs", cd_min: "Min", cd_sec: "Sec", cd_expired: "Expired",
    
    
    
    err_name_first: "Please enter your name first",
    err_email_required: "Please enter your email",
    err_email_invalid: "That email doesn't look right, please check again",
    err_password_short: "Password must be at least 6 characters",
    welcome_new_account: "Welcome {name}! Your account has been created.",
    login_success: "Logged in successfully. Welcome back!",
    logout_success: "You've been logged out",
    forgot_email_required: "Enter a valid email first so we can send you a reset link",
    reset_email_sent: "We've sent a password reset email. Check your inbox. Your new password needs 10+ characters with uppercase, lowercase, a number and a symbol.",
    code_invalid: "Invalid code",
    code_disabled: "This code has been disabled",
    code_expired: "This code has expired",
    code_in_use: "This code is already in use on another account",
    code_accepted: "Code accepted. Unlocking…",
    code_denied: "Could not verify this code. Sign in again and retry.",
    code_network: "Connection problem. Check your internet and try again.",
    code_error: "Error: {msg}",
    code_disabled_popup: "This VIP code has been disabled",
    code_expired_popup: "This VIP code has expired",
    vip_renewal_days: "Expires in {days} day(s)",
    vip_renewal_today: "Expires today",
    btn_renew_now: "Renew Now",
    
    vip_expired_popup: "Your VIP code has expired. Please request a new code.",
    vip_expired_notif: "Your VIP code has expired.",
    vip_unlocked_toast: "VIP tips unlocked!",
    vip_unlocked_notif: "VIP access activated! Enjoy premium predictions.",
    starting_soon_popup: "Starting soon:\n{match}",
    starting_soon_notif: "{match} starts in ~10 minutes",
    win_notif: "WIN {match}",
    lost_notif: "LOST {match}",
    postponed_notif: "POSTPONED {match}",
    clipboard_error: "Couldn't read clipboard — long-press the field and choose Paste instead",
    code_copied: "Code copied",
    session_taken_confirm: "This account is already signed in on another device. If you continue, that other device will be logged out automatically. Do you want to continue?",
    session_kicked_popup: "You've been signed out because this account was logged in on another device.",
    confirm_cancel_btn: "Cancel",
    confirm_delete_btn: "Delete",
    confirm_continue_btn: "Continue",
    vlm_title: "Message to VIP Members",
    vlm_close: "Got it",
    install_prompt_title: "Install Oddza Tips",
    install_prompt_desc: "Add to your home screen for the full app experience",
    install_prompt_desc_ios: "Tap the Share button below, then choose \"Add to Home Screen\" to install",
    install_btn: "Install",
    install_btn_ios: "Show me",
    not_now_btn: "Not Now",
  }
};
function t(key, vars) {
  const dict = LANG_STRINGS.en;
  let str = dict[key] !== undefined ? dict[key] : key;
  if (vars) {
    Object.keys(vars).forEach(k => { str = str.replace(`{${k}}`, vars[k]); });
  }
  return str;
}

function applyStaticTranslations() {
  document.querySelectorAll("[data-i18n]").forEach(el => {
    el.innerHTML = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
  });
  document.querySelectorAll("[data-i18n-title]").forEach(el => {
    el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
  });
  document.querySelectorAll("[data-i18n-aria-label]").forEach(el => {
    el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria-label")));
  });
  document.documentElement.setAttribute("lang", "en");
}

try { localStorage.removeItem("appLang"); } catch {}

try { localStorage.removeItem("appTheme"); } catch {}

// ════════════════════════════════════════════════════════════════════
// UI HELPERS — skeletons, copy protection, splash screen
// ════════════════════════════════════════════════════════════════════

function skeletonHtml() {
  const card = '<div class="skel-card"><i class="skel-line w40"></i><i class="skel-line w80"></i><i class="skel-line w60"></i></div>';
  return '<div class="skel-list" role="status" aria-live="polite" aria-label="Loading matches">' + card + card + card + '</div>';
}

function flashSectionLoading(type) {
  const dataEl    = document.getElementById(type === "free" ? "freeData" : "vipData");
  const emptyEl   = document.getElementById(type === "free" ? "emptyFree" : "emptyVip");
  const skelEl    = document.getElementById(type === "free" ? "freeSkeletonRows" : "vipSkeletonRows");

  const alreadyHasContent = dataEl.style.display !== "none" && dataEl.innerHTML.trim() !== "";
  if (alreadyHasContent) {
    processTodayMatches();
    return;
  }

  dataEl.style.display = "none";
  emptyEl.classList.add("hidden");

  skelEl.style.opacity = "1";
  skelEl.style.display = "block";
  skelEl.innerHTML = skeletonHtml();

  processTodayMatches();
}

const TEXT_INPUT_IDS = [
  "authName", "authEmail", "authPassword"
];
document.addEventListener("contextmenu", e => {
  if (TEXT_INPUT_IDS.includes(e.target.id)) return;
  e.preventDefault();
});
document.addEventListener("copy", e => e.preventDefault());
document.addEventListener("cut", e => e.preventDefault());
document.addEventListener("selectstart", e => {
  if (!TEXT_INPUT_IDS.includes(e.target.id)) e.preventDefault();
});
document.addEventListener("dragstart", e => e.preventDefault());


let splashHidden = false;
const splashMinTimePromise = Promise.resolve();

function hideSplash() {
  const el = document.getElementById("splashScreen");
  if (!el) return;
  // CSS bado inapakuliwa: subiri, app isionekane bila muonekano
  if (document.querySelector("link[data-late]")) { setTimeout(hideSplash, 150); return; }
  // No internet: keep the spinner turning until data is back.
  if (!navigator.onLine) { window.addEventListener("online", hideSplash, { once: true }); return; }
  el.classList.add("hide");
  setTimeout(() => el.remove(), 250);
}

function trySplashHide() {
  if (splashHidden) return;
  splashHidden = true;
  splashMinTimePromise.then(hideSplash);
}

// Splash inabaki hadi data ifike kutoka kwenye server. Haina kitufe: inasubiri internet.
let freeFromServer = false;
window.__appBooted = true;
// Akaunti iliyofungiwa haipakii mechi: isibaki kwenye splash.
const blockedCheck = setInterval(() => {
  const x = document.getElementById("blockedScreen");
  if (x && x.style.display && x.style.display !== "none") { clearInterval(blockedCheck); trySplashHide(); }
  else if (splashHidden) clearInterval(blockedCheck);
}, 1000);

// The spinner disappears and the finished list appears in the same frame:
// no fade, no delay, so the page never shows half-loaded content.
function swapSkeletonForContent(skeletonEl) {
  if (!skeletonEl) return;
  skeletonEl.style.display = "none";
}

function renderWithFade(el, html) {
  if (!el) return;
  el.innerHTML = html;
  el.style.opacity = "1";
}

// ════════════════════════════════════════════════════════════════════
// GLOBAL STATE & SERVER CLOCK
// ════════════════════════════════════════════════════════════════════

let vipUnlocked     = false;
let vipExpiryDate   = null;
let vipRedeemedAt   = null; // ISO string — when THIS user's current VIP code was claimed
let autoLogoutTimer = null;
let codeUnsub       = null;
let currentVipCode  = localStorage.getItem("vipCode") || null;

let vipLossMsgData     = null;
let vipLossMsgShownFor = null; // updatedAt value of the last message we displayed
let notifiedMatches = JSON.parse(localStorage.getItem("notifiedMatches") || "{}");
let notifications   = JSON.parse(localStorage.getItem("vipNotifications") || "[]");
let currentVipTier  = "elite";

let serverOffsetMs = 0;

async function syncServerTime() {
  await Promise.race([_syncServerTime(), new Promise(res => setTimeout(res, 2000))]);
}
async function _syncServerTime() {
  try {
    const ref = doc(db, "_meta", "serverTime");
    const t0  = Date.now();
    await setDoc(ref, { ts: serverTimestamp() }, { merge: true });
    const snap = await getDoc(ref);
    const t1   = Date.now();
    const serverMillis = snap.data()?.ts?.toMillis?.();
    if (serverMillis) {
      const localMidpoint = (t0 + t1) / 2;
      serverOffsetMs = serverMillis - localMidpoint;
    }
  } catch (e) {
    console.warn("Could not sync server time, falling back to device clock:", e.message);
  }
}
function now() {
  return new Date(Date.now() + serverOffsetMs);
}

// ── EAT (East Africa Time, UTC+3, no daylight saving) is the ONE reference clock ──────────────
// The admin publishes every date / kick-off time in Dar es Salaam time, so "today", "yesterday" and
// every kick-off are computed in EAT for everybody. Only the displayed kick-off is converted to the
// viewer's own clock. All maths uses UTC getters, so the phone's timezone setting can never change it.
const EAT_OFFSET_MS = 3 * 3600 * 1000;
function eatDateString(offsetDays) {
  try {
    const base = new Date(now().getTime() + EAT_OFFSET_MS);
    if (isNaN(base)) throw new Error("bad clock");
    const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + (offsetDays || 0)));
    return [
      String(d.getUTCDate()).padStart(2, "0"),
      String(d.getUTCMonth() + 1).padStart(2, "0"),
      d.getUTCFullYear()
    ].join(".");
  } catch (e) {
    // last resort: the old device-clock behaviour
    const d = new Date(Date.now() + (offsetDays || 0) * 86400000);
    return [String(d.getDate()).padStart(2, "0"), String(d.getMonth() + 1).padStart(2, "0"), d.getFullYear()].join(".");
  }
}
function dmyToNumber(dStr) {            // "DD.MM.YYYY" -> YYYYMMDD (NaN when invalid)
  const p = String(dStr || "").split(".").map(Number);
  if (p.length !== 3 || p.some(isNaN)) return NaN;
  return p[2] * 10000 + p[1] * 100 + p[0];
}

let today = null;
let date  = null;

function computeDateFromNow() {
  today = now();
  date  = eatDateString(0);   // EAT calendar day, the same day the admin publishes for

  if (localStorage.getItem("lastDate") !== date) {
    localStorage.removeItem("notifiedMatches");
    notifiedMatches = {};
    localStorage.setItem("lastDate", date);
  }

  updateDateHeading();
}

function updateDateHeading() {
  if (!today) return;
  document.querySelectorAll(".sec-date").forEach(el => { el.innerText = date; });
}

// ════════════════════════════════════════════════════════════════════
// AUTH LISTENER & SESSION CLAIM
// ════════════════════════════════════════════════════════════════════

let currentUid     = null;
let currentUser    = null;
let isGuestAccount = true;   // true whenever there is no signed-in user
let appInitialized = false;

let mySessionId       = null;
let sessionWatchUnsub = null;

function generateSessionId() {
  return (window.crypto?.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2)));
}

// One login per account: the newest sign-in wins and older ones are signed out silently.
// auth_time (when the user typed the password / chose Google) also lets Firestore rules block older logins.
async function claimOrVerifySession(uid) {
  const storageKey = "deviceSessionId_" + uid;
  const stored = localStorage.getItem(storageKey);
  const ref = doc(db, "device_sessions", uid);
  try {
    const authTime = Number((await auth.currentUser.getIdTokenResult()).claims.auth_time);
    const snap = await getDoc(ref);
    const data = snap.exists() ? snap.data() : {};
    const existing = data.activeSessionId || null;
    const latest = data.activeAuthTime || 0;
    const claimedAt = data.activeSessionAt?.toMillis?.() || 0;

    const replaced = authTime < latest ||
      (!latest && stored && existing && stored !== existing && authTime * 1000 < claimedAt);
    if (replaced) {
      localStorage.removeItem(storageKey);
      mySessionId = null;
      await signOut(auth).catch(() => {});
      return false;
    }

    if (stored && stored === existing && latest === authTime) {
      mySessionId = stored;
      return true;
    }

    const newId = (stored && latest === authTime) ? stored : generateSessionId();
    await setDoc(ref, { activeSessionId: newId, activeSessionAt: serverTimestamp(), activeAuthTime: authTime }, { merge: true });
    mySessionId = newId;
    localStorage.setItem(storageKey, newId);
    return true;
  } catch (e) {
    console.warn("Session claim failed:", e.code || e.message);
    mySessionId = stored;
    return true;
  }
}

// Another device signed in: sign out here and reload, so no VIP content stays on screen.
async function kickOldSession(uid) {
  stopSessionWatcher();
  localStorage.removeItem("deviceSessionId_" + uid);
  ["vipCode", "vipCode_single", "vipCode_overunder", "vipCode_full"].forEach(k => localStorage.removeItem(k));
  mySessionId = null;
  await signOut(auth).catch(() => {});
  setTimeout(() => location.reload(), 350);
}

function checkSessionData(uid, data) {
  if (!mySessionId) return; // still claiming: nothing to compare yet
  if (data && data.activeSessionId && data.activeSessionId !== mySessionId) kickOldSession(uid);
}

function startSessionWatcher(uid) {
  if (sessionWatchUnsub) sessionWatchUnsub();
  sessionWatchUnsub = onSnapshot(doc(db, "device_sessions", uid),
    snap => checkSessionData(uid, snap.exists() ? snap.data() : null),
    () => { /* ignore transient read errors */ });
}

// Coming back to the app (or back online): ask the server at once instead of waiting for the listener.
async function checkSessionNow() {
  if (document.visibilityState !== "visible" || !currentUid || isGuestAccount) return;
  const uid = currentUid;
  if (!mySessionId) {                       // the first claim failed (weak network): try again
    if (await claimOrVerifySession(uid) && currentUid === uid) startSessionWatcher(uid);
    return;
  }
  try {
    const snap = await getDocFromServer(doc(db, "device_sessions", uid));
    if (currentUid === uid) checkSessionData(uid, snap.exists() ? snap.data() : null);
  } catch { /* offline: the next check will catch it */ }
}
document.addEventListener("visibilitychange", checkSessionNow);
window.addEventListener("online", checkSessionNow);
setInterval(checkSessionNow, 30000);        // safety net if the live listener stalls

function stopSessionWatcher() {
  if (sessionWatchUnsub) { sessionWatchUnsub(); sessionWatchUnsub = null; }
}

async function releaseSessionClaim(uid) {
  if (!uid) return;
  localStorage.removeItem("deviceSessionId_" + uid);
  try { await updateDoc(doc(db, "device_sessions", uid), { activeSessionId: null }); }
  catch { /* doc may not exist yet, or a transient error — non-critical */ }
}

function initAuthListener() {
  onAuthStateChanged(auth, async (user) => {
    // ── GUEST (Firebase anonymous sign-in): sees free tips + history, no login needed ──
    if (user && user.isAnonymous) {
      const isNewSession = currentUid !== user.uid;
      stopSessionWatcher();
      currentUid     = user.uid;
      currentUser    = user;
      isGuestAccount = true;
      window.pushLink && window.pushLink(null);       // guests have no chat: make sure no previous account stays linked
      document.body.classList.remove("locked");
      window.hideAuthModal();
      document.body.style.overflow = "";
      document.getElementById("blockedScreen").style.display = "none";
      updateAccountUI();
      if (!appInitialized) await startAppForUser();
      else if (isNewSession) await onUserChanged();
      return;
    }

    if (user) {
      const isNewSession = currentUid !== user.uid;
      currentUid     = user.uid;
      currentUser    = user;
      isGuestAccount = false;

      const sessionOk = await claimOrVerifySession(user.uid);
      if (!sessionOk) {
        return;
      }
      startSessionWatcher(user.uid);
      window.pushLink && window.pushLink(user.uid);   // OneSignal: link this device to the account (push reaches only this user)
      document.body.classList.remove("locked");

      window.hideAuthModal();
      document.body.style.overflow = "";
      scrollMainTop({ top: 0, behavior: "instant" }); // sign-in screen must not leave Home scrolled
      updateAccountUI();
      // Splash stays until Free+VIP data has loaded (processTodayMatches
      // calls trySplashHide). The 6s safety timeout still applies.

      if (!appInitialized) {
        await startAppForUser();
      } else if (isNewSession) {
        await onUserChanged();
      }
    } else {
      stopSessionWatcher();
      window.pushLink && window.pushLink(null);       // signed out: unlink this device
      currentUid     = null;
      currentUser    = null;
      isGuestAccount = true;

      if (codeUnsub) { codeUnsub(); codeUnsub = null; }
      if (blockedUnsub) { blockedUnsub(); blockedUnsub = null; }
      if (deviceResetUnsub) { deviceResetUnsub(); deviceResetUnsub = null; }
      if (autoLogoutTimer)   clearTimeout(autoLogoutTimer);
      if (countdownInterval) clearInterval(countdownInterval);
      stopAllCountdowns();

      updateAccountUI();
      document.getElementById("blockedScreen").style.display = "none";
      // No account yet: give this visitor a guest identity so they can browse straight away.
      // If guest sign-in is unavailable (offline / not enabled in Firebase), fall back to the old login screen.
      try {
        await signInAnonymously(auth);
      } catch (e) {
        console.warn("Guest sign-in failed:", e.code || e.message);
        document.body.classList.add("locked");
        window.openAuthModal();
        trySplashHide();
      }
    }
  });
}

// A guest just created / linked a real account: same uid, so their visit history stays with them.
async function finishGuestUpgrade(user, displayName) {
  try { if (displayName) await updateProfile(user, { displayName }); } catch {}
  try { await user.getIdToken(true); } catch {}            // refresh the token: Firestore rules now see a real account
  currentUser    = user;
  isGuestAccount = false;
  const ok = await claimOrVerifySession(user.uid);
  if (!ok) return;
  startSessionWatcher(user.uid);
  window.pushLink && window.pushLink(user.uid);
  window.hideAuthModal();
  document.body.style.overflow = "";
  updateAccountUI();
  window.dispatchEvent(new Event("oddza:account-ready"));   // chat.js starts for the new account (no sign-in event on link)
  await onUserChanged();
}

function getVisitorId() {
  return currentUid;
}

async function onUserChanged() {
  document.getElementById("vipRequestCard")?.remove();
  vipUnlocked   = false;
  vipExpiryDate = null;
  if (autoLogoutTimer)   clearTimeout(autoLogoutTimer);
  if (countdownInterval) clearInterval(countdownInterval);
  stopAllCountdowns();

  startBlockedWatcher();
  if (!isGuestAccount) startDeviceResetWatcher();
  await trackVisit();

  initVipCode();
  if (!isGuestAccount) { ["single", "overunder", "full"].forEach(initExtraTier); }
  vipRestoreDoneFor = null;
  restoreVipFromServer();
}

async function trackVisit() {
  try {
    const visitorId = getVisitorId();
    if (!visitorId) return;
    const guest = !!isGuestAccount;          // true = has not logged in yet (shown under "Guests" in the admin panel)
    const ref  = doc(db, "analytics_visitors", visitorId);
    const snap = await getDoc(ref).catch(() => null);
    const nowISO = now().toISOString();
    const name  = (!guest && currentUser) ? (currentUser.displayName || null) : null;
    const email = (!guest && currentUser) ? (currentUser.email || null) : null;

    if (snap && snap.exists()) {
      const data = snap.data();
      const isNewDay = data.lastDate !== date;
      await setDoc(ref, {
        lastSeen:   nowISO,
        lastDate:   date,
        isGuest:    guest,
        visits:     increment(1),
        daysActive: isNewDay ? increment(1) : increment(0),
        ...(!data.firstSeen ? { firstSeen: data.lastSeen || nowISO } : {}),
        ...((name || email) ? { name, email } : {})
      }, { merge: true });
    } else {
      await setDoc(ref, {
        firstSeen:  nowISO,
        lastSeen:   nowISO,
        lastDate:   date,
        isGuest:    guest,
        visits:     1,
        daysActive: 1,
        name,
        email
      }, { merge: true });
    }
  } catch (e) {
    console.warn("Visitor tracking failed:", e.message);
  }
}

// ════════════════════════════════════════════════════════════════════
// AUTH MODAL — login, sign-up, Google, password reset
// ════════════════════════════════════════════════════════════════════

let authMode = "login"; // "login" | "signup"

// Lazima zilingane na Firebase Console → Authentication → Settings → Password policy
const PW_RULES = [
  { id: "len",   text: "at least 10 characters",  ok: p => p.length >= 10 && p.length <= 4096 },
  { id: "upper", text: "an uppercase letter (A-Z)", ok: p => /[A-Z]/.test(p) },
  { id: "lower", text: "a lowercase letter (a-z)",  ok: p => /[a-z]/.test(p) },
  { id: "num",   text: "a number (0-9)",            ok: p => /[0-9]/.test(p) },
  { id: "sym",   text: "a symbol such as ! @ # $ %", ok: p => /[\^$*.\[\]{}()?"!@#%&\/\\,><':;|_~`]/.test(p) }
];
const missingPwRules = p => PW_RULES.filter(r => !r.ok(p)).map(r => r.text);
function renderPwRules() {
  const list = document.getElementById("authPwRules");
  if (!list) return;
  const p = document.getElementById("authPassword").value;
  list.classList.toggle("hidden", authMode !== "signup");
  PW_RULES.forEach(r => list.querySelector(`[data-rule="${r.id}"]`)?.classList.toggle("is-ok", r.ok(p)));
}

function translateAuthError(code) {
  const map = {
    en: {
      "auth/credential-already-in-use": "This email already has another account. Try logging in instead.",
      "auth/email-already-in-use": "This email already has an account. Try logging in instead.",
      "auth/invalid-email":        "That email address isn't valid.",
      "auth/weak-password":        "Password is too weak — follow all the password rules.",
      "auth/missing-password":     "Please enter a password.",
      "auth/password-does-not-meet-requirements": "Password needs 10+ characters with an uppercase letter, a lowercase letter, a number and a symbol.",
      "auth/user-not-found":       "No account found with this email.",
      "auth/wrong-password":       "Incorrect password, please try again.",
      "auth/invalid-credential":   "Incorrect email or password.",
      "auth/too-many-requests":    "Too many attempts in a short time. Please wait a moment and try again.",
      "auth/network-request-failed": "Network problem. Check your connection and try again.",
      "auth/popup-blocked":        "Your browser blocked the sign-in popup. Allow popups and try again.",
      "auth/cancelled-popup-request": "The previous Google sign-in request wasn't finished. Please try again.",
      "auth/account-exists-with-different-credential": "This email already has an account created a different way (e.g. password). Try logging in that way instead."
    }
  };
  const dict = map.en;
  return dict[code] || "An error occurred, please try again.";
}

window.togglePasswordVisibility = function(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const showing = input.type === "password";
  input.type = showing ? "text" : "password";
  btn.classList.toggle("showing", showing);
  btn.setAttribute("aria-label", t(showing ? 'aria_hide_password' : 'aria_show_password'));
  input.focus();
};

const AUTH_FIELDS = { Name: "authName", Email: "authEmail", Password: "authPassword", Consent: null };
function setFieldError(field, msg) {
  const err = document.getElementById("auth" + field + "Err");
  if (err) err.textContent = msg || "";
  const id = AUTH_FIELDS[field];
  if (id) document.getElementById(id)?.classList.toggle("is-invalid", !!msg);
  if (id && msg) document.getElementById(id)?.focus();
}
function clearAuthErrors() {
  Object.keys(AUTH_FIELDS).forEach(f => setFieldError(f, ""));
  const m = document.getElementById("authMsg");
  if (m) m.innerText = "";
}
function setAuthBusy(busy, label) {
  const btn = document.getElementById("authSubmitBtn");
  btn.disabled = busy;
  btn.classList.toggle("is-loading", busy);
  document.getElementById("authSubmitLabel").innerText = label;
}
["authName", "authEmail", "authPassword"].forEach(id => {
  document.getElementById(id)?.addEventListener("input", () => {
    setFieldError(id.replace("auth", ""), "");
    const m = document.getElementById("authMsg"); if (m) m.innerText = "";
    if (id === "authPassword") renderPwRules();
  });
});

window.setAuthMode = function(mode) {
  authMode = mode;
  const signup = mode === "signup";
  const $ = id => document.getElementById(id);
  $("authNameField").classList.toggle("hidden", !signup);
  $("authTitleText").innerText = t(signup ? 'auth_title_signup' : 'auth_title_login');
  $("authModalSub").innerText = t(signup ? 'auth_sub_signup' : 'auth_sub_login');
  $("authSubmitLabel").innerText = t(signup ? 'btn_signup' : 'btn_login');
  $("authConsent").classList.toggle("hidden", !signup); // Terms checkbox: sign-up only
  $("authForgotLink").classList.toggle("hidden", signup);
  $("authSwitchPrompt").innerText = t(signup ? 'auth_prompt_has_account' : 'auth_prompt_no_account');
  $("authSwitchLink").innerText = t(signup ? 'auth_link_login_instead' : 'auth_link_signup_instead');
  $("authPassword").setAttribute("autocomplete", signup ? "new-password" : "current-password");
  clearAuthErrors();
  renderPwRules();
};
window.switchAuthModeManually = function() { window.setAuthMode(authMode === "signup" ? "login" : "signup"); };
window.resetAuthModalToEmailStep = function() { window.setAuthMode("login"); };

// The sign-in page owns ONE history entry while it is open, so the phone Back button closes it
// (and returns to the app/website) instead of leaving the app.
let authHist = false;
window.hideAuthModal = function() {
  const m = document.getElementById("authModal");
  if (m) m.style.display = "none";
  if (authHist === true) { authHist = "silent"; try { history.back(); } catch { authHist = false; } }
};
window.closeAuthModal = function() {
  window.hideAuthModal();
  document.body.style.overflow = "";
};
window.addEventListener("popstate", e => {
  if (!authHist) return;
  e.stopImmediatePropagation();
  const silent = authHist === "silent";
  authHist = false;
  if (silent) return;
  const m = document.getElementById("authModal");
  if (m) m.style.display = "none";
  document.body.style.overflow = "";
}, true);

window.openAuthModal = function() {
  window.resetAuthModalToEmailStep();
  document.body.style.overflow = "hidden";
  scrollMainTop({ top: 0, behavior: "instant" });
  const modal = document.getElementById("authModal");
  modal.style.display = "flex";
  // The sign-in page owns one history entry. If the payment sheet is still removing its own entries
  // (history.go is asynchronous), wait until that has finished: pushing now would be undone by it
  // and the form would vanish right after opening.
  const pushAuthEntry = tries => {
    if (authHist || modal.style.display !== "flex") return;
    if (history.state && history.state.v === "ck" && tries < 40) { setTimeout(() => pushAuthEntry(tries + 1), 50); return; }
    try { history.pushState({ v: "auth" }, ""); authHist = true; } catch { /* ignore */ }
  };
  pushAuthEntry(0);
};

window.submitAuth = async function() {
  const nameEl = document.getElementById("authName");
  const passEl = document.getElementById("authPassword");
  const msgEl  = document.getElementById("authMsg");
  const signup = authMode === "signup";

  const name     = nameEl.value.trim();
  const email    = document.getElementById("authEmail").value.trim();
  const password = passEl.value;

  clearAuthErrors();
  msgEl.style.color = "var(--coral)";

  if (signup && !name) return setFieldError("Name", t('err_name_first'));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setFieldError("Email", t(email ? 'err_email_invalid' : 'err_email_required'));
  // Kujisajili: masharti yote mapya. Kulogin: akaunti za zamani bado zinakubaliwa.
  if (signup && missingPwRules(password).length) return setFieldError("Password", "Password still needs: " + missingPwRules(password).join(", ") + ".");
  if (!password || password.length < 6) return setFieldError("Password", t('err_password_short'));
  if (signup && !document.getElementById("authConsentChk")?.checked) return setFieldError("Consent", t('auth_consent_err'));

  setAuthBusy(true, t(signup ? 'btn_signing_up' : 'btn_logging_in'));

  try {
    if (signup) {
      const guestUser = auth.currentUser && auth.currentUser.isAnonymous ? auth.currentUser : null;
      if (guestUser) {
        // keep the same uid: the visit history of this guest becomes the new account's history
        const cred = await linkWithCredential(guestUser, EmailAuthProvider.credential(email, password));
        await finishGuestUpgrade(cred.user, name);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name) await updateProfile(cred.user, { displayName: name });
      }
      window.hideAuthModal();
      addNotification(t('welcome_new_account', { name }));
    } else {
      await signInWithEmailAndPassword(auth, email, password);
      window.hideAuthModal();
      addNotification(t('login_success'));
    }
  } catch (e) {
    console.error("Auth failed:", e.code, e.message);
    const text = translateAuthError(e.code);
    if (signup && e.code === "auth/email-already-in-use") {
      window.setAuthMode("login");
      passEl.value = "";
      setFieldError("Email", text);
    } else if (["auth/invalid-email", "auth/user-not-found"].includes(e.code)) {
      setFieldError("Email", text);
    } else if (["auth/invalid-credential", "auth/wrong-password", "auth/weak-password", "auth/missing-password", "auth/password-does-not-meet-requirements"].includes(e.code)) {
      setFieldError("Password", text);
    } else {
      msgEl.innerText = text;
    }
  }

  setAuthBusy(false, t(authMode === "signup" ? 'btn_signup' : 'btn_login'));
};

window.signInWithGoogle = async function() {
  if (window.__IS_WEBVIEW) return; // Google blocks sign-in inside WebView
  if (authMode === "signup" && !document.getElementById("authConsentChk")?.checked) {
    return setFieldError("Consent", t('auth_consent_err'));
  }
  clearAuthErrors();
  // Android app: use native Google sign-in, then log in to Firebase with the token.
  if (window.AndroidBridge && window.AndroidBridge.googleSignIn) {
    window.AndroidBridge.googleSignIn();
    return;
  }
  const msgEl = document.getElementById("authMsg");
  const btn   = document.getElementById("googleSignInBtn");

  btn.disabled = true;
  btn.classList.add("is-loading");
  const labelEl = btn.querySelector(".google-signin-btn-main");
  const originalLabel = labelEl.innerText;
  labelEl.innerText = t('google_signing_in');

  try {
    const guestUser = auth.currentUser && auth.currentUser.isAnonymous ? auth.currentUser : null;
    if (guestUser) {
      try {
        const r = await linkWithPopup(guestUser, googleProvider);
        await finishGuestUpgrade(r.user);
      } catch (le) {
        // this Google account already exists: just log in to it
        const cred = GoogleAuthProvider.credentialFromError(le);
        if (cred && (le.code === "auth/credential-already-in-use" || le.code === "auth/email-already-in-use")) await signInWithCredential(auth, cred);
        else throw le;
      }
    } else {
      await signInWithPopup(auth, googleProvider);
    }
    window.hideAuthModal();
    addNotification(t('login_success'));
  } catch (e) {
    console.error("Google sign-in failed:", e.code, e.message);
    if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
      msgEl.style.color = "var(--coral)";
      msgEl.innerText = translateAuthError(e.code);
    }
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
      try {
        await signInWithRedirect(auth, googleProvider);
      } catch (redirectErr) {
        console.error("Google redirect sign-in failed:", redirectErr.code, redirectErr.message);
      }
    }
  }

  btn.disabled = false;
  btn.classList.remove("is-loading");
  labelEl.innerText = originalLabel;
};

window.onNativeGoogleToken = async function(idToken) {
  const msgEl = document.getElementById("authMsg");
  try {
    const gcred = GoogleAuthProvider.credential(idToken);
    const guestUser = auth.currentUser && auth.currentUser.isAnonymous ? auth.currentUser : null;
    if (guestUser) {
      try {
        const r = await linkWithCredential(guestUser, gcred);
        await finishGuestUpgrade(r.user);
      } catch (le) {
        if (le.code === "auth/credential-already-in-use" || le.code === "auth/email-already-in-use") await signInWithCredential(auth, gcred);
        else throw le;
      }
    } else {
      await signInWithCredential(auth, gcred);
    }
    window.hideAuthModal();
    addNotification(t('login_success'));
  } catch (e) {
    console.error("Native Google sign-in failed:", e.code, e.message);
    if (msgEl) { msgEl.style.color = "var(--coral)"; msgEl.innerText = translateAuthError(e.code); }
  }
};
window.onNativeGoogleError = function(code) {
  if (/CANCEL/i.test(String(code))) return; // user closed the account picker
  const msgEl = document.getElementById("authMsg");
  if (msgEl) { msgEl.style.color = "var(--coral)"; msgEl.innerText = "Google sign-in failed. Try again."; }
};

async function checkGoogleRedirectResult() {
  try {
    const result = await getRedirectResult(auth);
    if (result && result.user) {
      window.hideAuthModal();
      addNotification(t('login_success'));
    }
  } catch (e) {
    console.warn("Google redirect result check failed:", e.code, e.message);
  }
}

window.handleForgotPassword = async function() {
  const msgEl = document.getElementById("authMsg");
  const email = (document.getElementById("authEmail")?.value || "").trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return setFieldError("Email", t('forgot_email_required'));
  }

  try {
    await sendPasswordResetEmail(auth, email);
    msgEl.style.color = "var(--pitch)";
    msgEl.innerText = t('reset_email_sent');
  } catch (e) {
    msgEl.style.color = "var(--coral)";
    msgEl.innerText = translateAuthError(e.code);
  }
};

window.logoutAccount = async function() {
  try {
    await releaseSessionClaim(currentUid);
    stopSessionWatcher();
    await signOut(auth);
    ["vipCode", "vipCode_single", "vipCode_overunder", "vipCode_full"].forEach(k => localStorage.removeItem(k));
    closeAccountPanel();
    showToast(t('logout_success'));
    setTimeout(() => location.reload(), 350);               // clean start as a guest: no VIP state left on screen
  } catch (e) {
    console.warn("Logout failed:", e.message);
  }
};

// ════════════════════════════════════════════════════════════════════
// ACCOUNT PANEL, VISITOR TRACKING & BACKGROUND WATCHERS
// ════════════════════════════════════════════════════════════════════



const AC_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>';
function accessRows() {
  const rows = [], p2 = n => String(n).padStart(2, "0");
  const iso = d => (d instanceof Date && !isNaN(d)) ? d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) : "";
  if (fullPackageActive && fullPackageExpiry && now() <= fullPackageExpiry) rows.push({ tier: "full", until: iso(fullPackageExpiry) });
  else {
    if (vipUnlocked && vipExpiryDate) rows.push({ tier: "elite", until: iso(vipExpiryDate) });
    ["single", "overunder"].forEach(tr => { const st = extraTierState[tr]; if (st && st.unlocked && st.expiryDate) rows.push({ tier: tr, until: iso(st.expiryDate) }); });
  }
  return rows;
}
function acBar() {
  return `<div class="ac-bar"><button type="button" class="ac-back" onclick="closeAccountPanel()" aria-label="Back">${AC_BACK}</button><span class="ac-title">${t('acct_title')}</span></div>`;
}
function acInstall() {
  if (!window.__canInstall) return "";
  const b = (kind, label) => `<button type="button" class="ac-btn" onclick="window.openInstallPage('${kind}')">${label}</button>`;
  return `<div class="ac-sec">${t('apk_menu_item')}</div>${window.__canApk ? b("apk", "Install Oddza Tips Android app") : ""}${b("pwa", "Install Web App (PWA)")}`;
}
function acLegal() {
  return `<button type="button" class="ac-btn" onclick="closeAccountPanel(()=>openLegal('terms.html'))">${t('acct_terms')}</button>
    <button type="button" class="ac-btn" onclick="closeAccountPanel(()=>openLegal('privacy.html'))">${t('acct_privacy')}</button>`;
}
function updateAccountUI() {
  const btn   = document.getElementById("accountBtn");
  const panel = document.getElementById("accountPanel");
  if (!btn || !panel) return;

  if (!isGuestAccount && currentUser) {
    btn.classList.add("account-active");
    const rows = accessRows();
    const nc = document.getElementById("notifCount");
    const nn = nc && !nc.classList.contains("hidden") ? (nc.textContent || "").trim() : "";
    const mail = "mailto:info@oddzatips.com?subject=" + encodeURIComponent("Account deletion request") +
      "&body=" + encodeURIComponent("Please delete my Oddza Tips account.\nRegistered email: " + (currentUser.email || ""));
    panel.innerHTML = `${acBar()}
      <div class="ac-body">
        <div class="ac-card"><div class="ac-name">${escapeHtml(currentUser.displayName || "User")}</div><div class="ac-mail">${escapeHtml(currentUser.email || "")}</div></div>
        <div class="ac-sec">${t('acct_access')}</div>
        ${rows.length ? rows.map(r => `<div class="ac-row"><span>${escapeHtml(tierDisplayName(r.tier))}</span><b>${t('acct_until', { d: r.until })}</b></div>`).join("") : `<div class="ac-row ac-row-none"><span>${t('acct_none')}</span></div>`}
        <button type="button" class="ac-btn ac-first" onclick="closeAccountPanel(()=>window.openChat&&window.openChat())">${t('acct_support')}</button>
        <button type="button" class="ac-btn" onclick="closeAccountPanel(()=>toggleNotifPanel())">${t('acct_notifs')}${nn ? `<i class="ac-badge">${escapeHtml(nn)}</i>` : ""}</button>
        ${acLegal()}
        <button type="button" class="ac-btn ac-out" onclick="closeAccountPanel(()=>logoutAccount())">${t('acct_signout')}</button>
        <a class="ac-del" href="${mail}">${t('legal_delete')}</a>
        ${acInstall()}
      </div>`;
  } else {
    btn.classList.remove("account-active");
    panel.innerHTML = `${acBar()}
      <div class="ac-body">
        <div class="ac-card"><div class="ac-mail">${t('account_guest_msg')}</div></div>
        <button type="button" class="ac-btn ac-cta" onclick="closeAccountPanel(()=>window.openAuthModal())">${t('btn_login_signup')}</button>
        <button type="button" class="ac-btn" onclick="closeAccountPanel(()=>toggleNotifPanel())">${t('acct_notifs')}</button>
        ${acLegal()}
        ${acInstall()}
      </div>`;
  }
}

// The account page is a full screen that owns ONE history entry, so the phone Back button closes it.
let acctHist = false, acctCb = null;
window.toggleAccountPanel = function() {
  const panel = document.getElementById("accountPanel");
  if (panel.classList.contains("open")) { window.closeAccountPanel(); return; }
  updateAccountUI();
  panel.classList.add("open");
  panel.scrollTop = 0;
  document.documentElement.style.overflow = "hidden";
  if (!acctHist) { try { history.pushState({ v: "acct" }, ""); acctHist = true; } catch { /* ignore */ } }
};
// closeAccountPanel(fn): closes the page, then runs fn once the history entry is gone (so fn may push its own).
window.closeAccountPanel = function(cb) {
  const panel = document.getElementById("accountPanel");
  const run = typeof cb === "function" ? cb : null;
  if (!panel || !panel.classList.contains("open")) { if (run) run(); return; }
  if (acctHist) {
    acctCb = run;
    // With a follow-up action (login, chat, ...) keep the page on screen until Back has finished,
    // so the home screen never flashes in between; the popstate handler below closes it and runs the action.
    if (!run) { panel.classList.remove("open"); document.documentElement.style.overflow = ""; }
    history.back();
  } else {
    panel.classList.remove("open");
    document.documentElement.style.overflow = "";
    if (run) run();
  }
};
window.addEventListener("popstate", e => {
  if (!acctHist) return;
  e.stopImmediatePropagation();
  acctHist = false;
  const panel = document.getElementById("accountPanel");
  if (panel && panel.classList.contains("open")) { panel.classList.remove("open"); document.documentElement.style.overflow = ""; }
  const cb = acctCb; acctCb = null;
  if (cb) cb();
}, true);

function startVisitorHeartbeat() {
  setInterval(async () => {
    try {
      if (document.hidden) return;
      const visitorId = getVisitorId();
      if (!visitorId) return;
      const ref = doc(db, "analytics_visitors", visitorId);
      await setDoc(ref, { lastSeen: now().toISOString() }, { merge: true });
    } catch { /* ignore transient failures */ }
  }, 120000);
}

async function markVisitorVipUnlocked() {
  try {
    if (isGuestAccount) return;
    const ref = doc(db, "analytics_visitors", getVisitorId());
    await setDoc(ref, { vipUnlockedEver: true }, { merge: true });
  } catch { /* non-critical */ }
}

let blockedUnsub = null;
let myVipHistory = [];
function startBlockedWatcher() {
  const myId = getVisitorId();
  if (!myId) return;
  if (blockedUnsub) blockedUnsub();
  blockedUnsub = onSnapshot(doc(db, "analytics_visitors", myId), snap => {
    const data = snap.exists() ? snap.data() : null;
    const isBlocked = !!(data && data.blocked);
    document.getElementById("blockedScreen").style.display = isBlocked ? "flex" : "none";

    myVipHistory = (data && Array.isArray(data.vipHistory)) ? data.vipHistory : [];
    if (document.getElementById("accountPanel")?.classList.contains("open")) updateAccountUI();

    applyDirectGrants(data && data.directGrants);
  }, () => { /* ignore transient read errors */ });
}

let deviceResetUnsub = null;
function startDeviceResetWatcher() {
  const myId = getVisitorId();
  if (!myId) return;
  if (deviceResetUnsub) deviceResetUnsub();

  deviceResetUnsub = onSnapshot(doc(db, "device_resets", myId), async snap => {
    if (!snap.exists()) return;
    const data = snap.data();
    if (data.resetRequested !== true) return;

    try {
      await updateDoc(doc(db, "device_resets", myId), { resetRequested: false });

      await releaseSessionClaim(myId).catch(() => {});
      stopSessionWatcher();

      await signOut(auth).catch(() => {});
      localStorage.clear();
      sessionStorage.clear();

      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }

      window.location.href = window.location.href.split("#")[0];
    } catch (e) {
      console.warn("Device reset failed:", e.message);
    }
  }, () => { /* ignore transient read errors */ });
}

let listenersDate = null;   // the date the Firestore listeners were started with
let dayChangedPending = false;

function startDateRolloverWatcher() {
  // Never reload while the user is looking at the page. If the day changed
  // (midnight, or the server clock disagrees with the phone clock), wait
  // until the app goes to the background, then reload invisibly.
  listenersDate = date;

  const currentDateString = () => eatDateString(0);

  const check = () => {
    if (currentDateString() === listenersDate) return;
    dayChangedPending = true;
    if (document.visibilityState === "hidden") window.location.reload();
  };

  setInterval(check, 60000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (dayChangedPending) window.location.reload();
    } else {
      check();
    }
  });
}


// ════════════════════════════════════════════════════════════════════
// NOTIFICATIONS & PUSH
// ════════════════════════════════════════════════════════════════════

function renderNotifications() {
  const list    = document.getElementById("notifList");
  const countEl = document.getElementById("notifCount");
  if (notifications.length === 0) {
    list.innerHTML = `<div class="notif-empty">${t('notif_empty')}</div>`;
    countEl.classList.add("hidden");
    return;
  }
  list.innerHTML = notifications.slice(0, 8).map(n =>
    `<div class="notif-item">${escapeHtml(n.msg)}<br>
     <span style="font-size:9px;opacity:.4;font-family:'JetBrains Mono',monospace;">${escapeHtml(n.time)}</span></div>`
  ).join("");
  countEl.innerText = Math.min(notifications.length, 9);
  countEl.classList.remove("hidden");
}
function addNotification(msg) {
  const time = now().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  notifications.unshift({ msg, time });
  if (notifications.length > 20) notifications.pop();
  localStorage.setItem("vipNotifications", JSON.stringify(notifications));
  renderNotifications();
}
window.toggleNotifPanel = function() {
  document.getElementById("notifPanel").classList.toggle("open");
  renderPushStatus();
};
window.clearNotifications = function() {
  notifications = [];
  localStorage.setItem("vipNotifications", JSON.stringify(notifications));
  renderNotifications();
};
document.addEventListener("click", e => {
  if (!e.target.closest(".notif-panel") && !e.target.closest("#notifBell")) {
    document.getElementById("notifPanel").classList.remove("open");
  }
});
renderNotifications();

async function renderPushStatus() {
  const row = document.getElementById("pushStatusRow");
  if (!row || !window.PushCenter) return;

  const status = await window.PushCenter.getStatus();
  if (!status.supported) { row.innerHTML = ""; return; }

  let dotClass = "push-status-dot--off";
  let label = t("push_status_off");
  let hint = "";
  let btnHtml = `<button type="button" class="push-status-btn" onclick="togglePushSubscription()">${escapeHtml(t("push_status_enable_btn"))}</button>`;

  if (status.needsIOSInstall) {
    dotClass = "push-status-dot--off";
    label = t("push_status_off");
    hint = t("push_status_ios_hint");
    btnHtml = "";
  } else if (status.permission === "denied") {
    dotClass = "push-status-dot--blocked";
    label = t("push_status_blocked");
    hint = t("push_status_blocked_hint");
    btnHtml = "";
  } else if (status.permission === "granted" && status.optedIn) {
    dotClass = "push-status-dot--on";
    label = t("push_status_on");
    btnHtml = `<button type="button" class="push-status-btn push-status-btn--off" onclick="togglePushSubscription()">${escapeHtml(t("push_status_disable_btn"))}</button>`;
  }

  row.innerHTML = `
    <span class="push-status-dot ${dotClass}"></span>
    <span class="push-status-text">${escapeHtml(label)}${hint ? `<br><span class="push-status-hint">${escapeHtml(hint)}</span>` : ""}</span>
    ${btnHtml}
  `;
}

window.togglePushSubscription = async function() {
  const status = await window.PushCenter.getStatus();
  if (status.permission === "granted" && status.optedIn) {
    await window.PushCenter.unsubscribe();
  } else {
    await window.PushCenter.subscribe();
  }
  renderPushStatus();
};

window.addEventListener("push-status-changed", renderPushStatus);
renderPushStatus();

// ════════════════════════════════════════════════════════════════════
// POPUPS, VIP-LOSS MESSAGE & ADMIN PRESENCE
// ════════════════════════════════════════════════════════════════════

function showToast(message) {
  document.getElementById("toast")?.remove();
  const toast = Object.assign(document.createElement("div"), { id:"toast", innerText: message });
  document.body.appendChild(toast);
  setTimeout(() => {
    if (!toast.isConnected) return;
    toast.classList.add("toast-leaving");
    toast.addEventListener("animationend", () => toast.remove(), { once: true });
  }, 4700);
}
// Shared with chat.js (it is a separate module and cannot see these functions otherwise).
window.showToast = showToast;
window.addNotification = addNotification;

// Confirm dialog (#confirmModal in index.html). Resolves true/false.
let confirmModalResolve = null;
window.showConfirmModal = function(message, opts) {
  return new Promise(resolve => {
    const m = document.getElementById("confirmModal");
    if (!m) return resolve(true);
    confirmModalResolve = resolve;
    document.getElementById("confirmModalMsg").innerText = message;
    const ok = m.querySelector(".confirm-btn-danger");
    if (ok) ok.textContent = (opts && opts.confirmLabel) || t('confirm_delete_btn');
    m.style.display = "flex";
  });
};
window.resolveConfirmModal = function(result) {
  const m = document.getElementById("confirmModal");
  if (m) m.style.display = "none";
  if (confirmModalResolve) { confirmModalResolve(result); confirmModalResolve = null; }
};
window.closePopup = () => { document.getElementById("popup").style.display = "none"; };
window.showPopup  = function(msg) {
  document.getElementById("popupMsg").innerText = msg;
  document.getElementById("popup").style.display = "flex";
  navigator.vibrate?.([200, 100, 200]);
  if (window.Notification && Notification.permission === "granted" && "serviceWorker" in navigator) {
    navigator.serviceWorker.ready.then(reg =>
      reg.showNotification("ODDZA", {
        body: msg,
        icon: new URL("icon-192.png", location.href).href,
        badge: new URL("badge-96.png", location.href).href,
        tag: "oddza-popup",
        renotify: true,
        vibrate: [200, 100, 200]
      })
    );
  }
};

function showVipLossMessage(message, stamp) {
  document.getElementById("vlmOverlay")?.remove();
  const overlay = document.createElement("div");
  overlay.id = "vlmOverlay";
  overlay.className = "vlm-overlay";
  overlay.innerHTML = `
    <div class="vlm-card">
      <div class="vlm-title">${escapeHtml(t('vlm_title'))}</div>
      <div class="vlm-body">${escapeHtml(message)}</div>
      <button class="vlm-close-btn" id="vlmCloseBtn">${escapeHtml(t('vlm_close'))}</button>
    </div>`;
  document.body.appendChild(overlay);
  const dismiss = () => {
    localStorage.setItem("vipLossMsgSeen", stamp);
    overlay.remove();
  };
  document.getElementById("vlmCloseBtn").onclick = dismiss;
  overlay.addEventListener("click", e => { if (e.target === overlay) dismiss(); });
}

function isUnlockedForLossMsgTier(tier) {
  if (tier === "vip") return isEliteUnlocked();
  return isExtraTierUnlocked(tier);
}

function checkVipLossMessage() {
  if (!vipLossMsgData || !vipLossMsgData.active || !vipLossMsgData.message) return;
  const targetTiers = Array.isArray(vipLossMsgData.tiers) && vipLossMsgData.tiers.length
    ? vipLossMsgData.tiers : ["vip"];
  if (!targetTiers.some(isUnlockedForLossMsgTier)) return;
  const stamp = vipLossMsgData.updatedAt || "1";

  if (vipRedeemedAt && stamp !== "1" && new Date(vipRedeemedAt).getTime() > new Date(stamp).getTime()) return;

  if (vipLossMsgShownFor === stamp) return;       // already shown this exact message this pageload
  if (localStorage.getItem("vipLossMsgSeen") === stamp) return; // already dismissed on this device
  vipLossMsgShownFor = stamp;
  showVipLossMessage(vipLossMsgData.message, stamp);
}

function startVipLossMessageListener() {
  onSnapshot(doc(db, "_meta", "vipLossMessage"), snap => {
    vipLossMsgData = snap.exists() ? snap.data() : null;
    checkVipLossMessage();
  }, err => { console.warn("vipLossMessage listener error:", err.code || err.message); });
}

// ════════════════════════════════════════════════════════════════════
// NAVIGATION — home, categories, sections
// ════════════════════════════════════════════════════════════════════

// Slides the Free ⇄ VIP pager; replaced by initHomeSwipe() once the DOM is ready.
let syncHomePager = () => {};

window.setHomeMode = function(mode) {
  const isVip = mode === "vip";
  document.getElementById("hmToggle")?.setAttribute("data-mode", mode);
  document.getElementById("hmBtnFree")?.classList.toggle("is-on", !isVip);
  document.getElementById("hmBtnVip")?.classList.toggle("is-on", isVip);
  document.getElementById("hmGridFree")?.classList.toggle("hidden", isVip);
  document.getElementById("hmGridVip")?.classList.toggle("hidden", !isVip);
  syncHomePager(true);
};

let currentCat = "free"; // free | single | elite | overunder | full

window.toggleCatMenu = function(e) { e?.stopPropagation(); document.getElementById("catMenu").classList.toggle("open"); };
window.closeCatMenu = function() { document.getElementById("catMenu")?.classList.remove("open"); };
document.addEventListener("click", () => window.closeCatMenu());
window.catBack = function() {
  if (history.state && history.state.v === "cat") { history.back(); return; }
  window.setHomeMode(currentCat === "free" ? "free" : "vip");
  window.showSection("home");
};

let navFromPop = false;
function syncNavState(view) {
  if (navFromPop) return;
  const st = { v: view === "home" ? "home" : "cat", cat: currentCat, view };
  const cur = history.state;
  if (view === "home" || (cur && cur.v === "cat")) history.replaceState(st, "");
  else history.pushState(st, "");
}
window.addEventListener("popstate", e => {
  const st = e.state;
  navFromPop = true;
  try {
    if (st && st.v === "cat") {
      currentCat = st.cat;
      if (st.view === "history") window.showCatHistory(); else window.showCatToday();
    } else {
      window.setHomeMode(currentCat === "free" ? "free" : "vip");
      window.showSection("home");
    }
  } finally { navFromPop = false; }
});

function updateCatTabs(view) {
  document.body.dataset.cat = currentCat;
  document.body.dataset.view = view;
  const titleEl = document.getElementById("catTitle");
  if (titleEl) titleEl.textContent = currentCat === "free" ? t("home_card_free_title") : tierDisplayName(currentCat);
  document.body.classList.toggle("in-cat", view !== "home");
  syncNavState(view);
  document.getElementById("catTabToday")?.classList.toggle("is-on", view === "today" || view === "home");
  document.getElementById("catTabHist")?.classList.toggle("is-on", view === "history");
}

window.showCatToday = function() {
  const v = document.body.dataset.view;
  if (v === "home") return;
  if (v === "history") { window.setHomeMode(currentCat === "free" ? "free" : "vip"); window.showSection("home"); return; }
  if (currentCat === "free") window.showSection("free");
  else window.showSection("vip", currentCat);
};

window.showCatHistory = function() {
  if (document.body.dataset.view === "home") {
    const vipMode = document.getElementById("hmToggle")?.getAttribute("data-mode") === "vip";
    if (!vipMode) currentCat = "free"; else if (!["elite","single","overunder"].includes(currentCat)) currentCat = "elite";
  }
  if (currentCat === "full") currentCat = "elite";
  ["homeSection","freeSection","vipSection"].forEach(id => document.getElementById(id).classList.add("hidden"));
  document.getElementById("historySection").classList.remove("hidden");
  document.body.classList.remove("home-active");
  window.ensureHistoryLoaded();
  const isFree = currentCat === "free";
  document.getElementById("historyFreeWrap").classList.toggle("hidden", !isFree);
  document.getElementById("historyVipWrap").classList.toggle("hidden", isFree);
  if (isFree) renderHistoryPage("free");
  else window.showHistVipTier(currentCat);
  updateCatTabs("history");
  scrollMainTop({ top: 0 });
};

window.showSection = function(type, tier) {
  if (type === "home") document.querySelectorAll(".renew-open").forEach(el => el.classList.remove("renew-open"));
  if (type === "history") { window.showCatHistory(); return; }
  ["homeSection","freeSection","vipSection","historySection"].forEach(id =>
    document.getElementById(id).classList.add("hidden")
  );
  document.body.classList.toggle("home-active", type === "home");

  if (type === "home") {
    document.getElementById("homeSection").classList.remove("hidden");
    scrollMainTop({ top: 0 });
    updateCatTabs("home");
  } else if (type === "free") {
    currentCat = "free"; updateCatTabs("today");
    document.getElementById("freeSection").classList.remove("hidden");
    flashSectionLoading("free");
    scrollMainTop({ top: 0 });
  } else if (type === "vip") {
    document.getElementById("vipSection").classList.remove("hidden");
    if (!isEliteUnlocked()) {
      document.getElementById("authBox").style.display = "block";
    }
    window.showVipTier(tier || currentVipTier || "elite");
    flashSectionLoading("vip");
  } else {
    document.getElementById("historySection").classList.remove("hidden");
    const histType = document.getElementById("historyVipWrap").classList.contains("hidden") ? "free" : "vip";
    showHistoryType(histType);
    scrollMainTop({ top: 0 });
  }
};

window.showHistoryType = function(type) {
  document.getElementById("historyFreeWrap").classList.toggle("hidden", type !== "free");
  document.getElementById("historyVipWrap").classList.toggle("hidden",  type !== "vip");
  if (type === "vip" && !window.__histVipTierChosen) window.showHistVipTier("elite");
};

window.showHistVipTier = function(tier) {
  window.__histVipTierChosen = true;
  document.getElementById("histVipPanelSingle")?.classList.toggle("hidden", tier !== "single");
  document.getElementById("histVipPanelElite")?.classList.toggle("hidden", tier !== "elite");
  document.getElementById("histVipPanelOverunder")?.classList.toggle("hidden", tier !== "overunder");

  renderHistoryPage(tier);
};

// ════════════════════════════════════════════════════════════════════
// VIP — ELITE TIER (plans, expiry, countdown, codes)
// ════════════════════════════════════════════════════════════════════

window.selectPlan = function(el) {
  (el.closest(".vip-plans, .full-package-plans") || document).querySelectorAll(".plan-card").forEach(c => {
    c.classList.remove("selected");
    c.setAttribute("aria-checked", "false");
  });
  el.classList.add("selected");
  el.setAttribute("aria-checked", "true");
  window.dispatchEvent(new Event("vip-plan-changed"));
};
window.selectFullPlan = window.selectPlan;

window.showVipTier = function(tier) {
  currentVipTier = tier;
  currentCat = tier; updateCatTabs("today");

  document.getElementById("tierPanelSingle")?.classList.toggle("hidden", tier !== "single");
  document.getElementById("tierPanelElite")?.classList.toggle("hidden", tier !== "elite");
  document.getElementById("tierPanelOverunder")?.classList.toggle("hidden", tier !== "overunder");
  document.getElementById("tierPanelFull")?.classList.toggle("hidden", tier !== "full");

  document.getElementById("vipTierDetail")?.classList.remove("hidden");
  syncLockState();
  scrollMainTop({ top: 0, behavior: "smooth" });
};

function scheduleAutoLogout(expiryDate) {
  if (autoLogoutTimer) clearTimeout(autoLogoutTimer);
  const msLeft = expiryDate - now();
  if (msLeft <= 0) { performExpiryLogout(); return; }
  const maxTimeout = 2147483647;
  if (msLeft > maxTimeout) {
    autoLogoutTimer = setTimeout(() => scheduleAutoLogout(expiryDate), maxTimeout);
  } else {
    autoLogoutTimer = setTimeout(performExpiryLogout, msLeft);
  }
}

function performExpiryLogout() {
  clearStoredCode();
  vipUnlocked   = false;
  vipExpiryDate = null;
  document.getElementById("vipRequestCard")?.remove();
  if (!fullPackageActive) {
    showPopup(t('vip_expired_popup'));
    addNotification(t('vip_expired_notif'));
  }
  renderEliteFullPackageStatus();
  window.dispatchEvent(new Event("vip-status-changed"));
}

function verifyAllVipExpiries() {
  const n = now();
  if (vipUnlocked && vipExpiryDate && n > vipExpiryDate) performExpiryLogout();
  if (fullPackageActive && fullPackageExpiry && n > fullPackageExpiry) performExtraExpiryLogout("full");
  ["single", "overunder"].forEach(tier => {
    const st = extraTierState[tier];
    if (st && st.unlocked && st.expiryDate && n > st.expiryDate) performExtraExpiryLogout(tier);
  });
}
function startVipExpirySafetyNet() {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") verifyAllVipExpiries();
  });
  setInterval(() => { if (!document.hidden) verifyAllVipExpiries(); }, 30000);
}

let countdownInterval = null;

let activeCountdowns = {}; // elId -> intervalId

function startCountdownFor(elId, expiryDate) {
  if (!expiryDate) return;
  if (activeCountdowns[elId]) clearInterval(activeCountdowns[elId]);
  updateCountdownFor(elId, expiryDate);
  activeCountdowns[elId] = setInterval(() => { if (!document.hidden) updateCountdownFor(elId, expiryDate); }, 1000);
}
function stopCountdownFor(elId) {
  if (activeCountdowns[elId]) { clearInterval(activeCountdowns[elId]); delete activeCountdowns[elId]; }
}
function stopAllCountdowns() {
  Object.keys(activeCountdowns).forEach(stopCountdownFor);
}
function updateCountdownFor(elId, expiryDate) {
  const wrap = document.getElementById(elId);
  if (!wrap) { stopCountdownFor(elId); return; }
  const msLeft = expiryDate - now();
  if (msLeft <= 0) {
    wrap.innerHTML = `<div class="cd-unit"><b>0</b><span>${t('cd_expired')}</span></div>`;
    return;
  }
  const totalSeconds = Math.floor(msLeft / 1000);
  const days    = Math.floor(totalSeconds / 86400);
  const hours   = Math.floor((totalSeconds % 86400) / 3600);
  const mins    = Math.floor((totalSeconds % 3600) / 60);
  const secs    = totalSeconds % 60;

  wrap.innerHTML = `
    <div class="cd-unit"><b>${days}</b><span>${t('cd_days')}</span></div>
    <span class="cd-sep">:</span>
    <div class="cd-unit"><b>${String(hours).padStart(2,"0")}</b><span>${t('cd_hrs')}</span></div>
    <span class="cd-sep">:</span>
    <div class="cd-unit"><b>${String(mins).padStart(2,"0")}</b><span>${t('cd_min')}</span></div>
    <span class="cd-sep">:</span>
    <div class="cd-unit"><b>${String(secs).padStart(2,"0")}</b><span>${t('cd_sec')}</span></div>`;
  wrap.classList.toggle("urgent", days < 1);
}

function startCountdownDisplay() {
  if (countdownInterval) clearInterval(countdownInterval);
  if (!vipExpiryDate) return;
  updateCountdownFor("vipCountdownWrap", vipExpiryDate);
  countdownInterval = setInterval(() => { if (!document.hidden) updateCountdownFor("vipCountdownWrap", vipExpiryDate); }, 1000);
}

function buildVipCard(html) {
  const slot = document.getElementById("vipStatusSlot");
  if (!slot) return;
  slot.innerHTML = `<div id="vipRequestCard">${html}</div>`;
}

function clearStoredCode() {
  localStorage.removeItem("vipCode");
  localStorage.removeItem("vipWasUnlocked");
  currentVipCode = null;
}

function buildVipTierBadge(data) {
  if (!data.redeemedAt || !data.expiry) return "";
  const redeemed = new Date(data.redeemedAt);
  const expiry   = new Date(data.expiry + "T23:59:59");
  const days     = Math.round((expiry - redeemed) / 86400000);
  if (!isFinite(days) || days <= 0) return "";

  const tier = days >= 60 ? "diamond" : days >= 21 ? "gold" : "bronze";

  return `<span class="vip-tier ${tier} vip-tier-pill">${tier.toUpperCase()}</span>`;
}

const SUPPORT_EMAIL = "info@oddzatips.com";
window.ODDZA_SUPPORT_EMAIL = SUPPORT_EMAIL;

// One compact info box per section: [VIP status + countdown] / [booking codes] / [support email]
function bookingChipsHTML(codes) {
  if (!codes) return "";
  const chip = (cls, name, code) => code ? `
    <div class="booking-code-item ${cls}" data-bc-code="${escapeHtml(code)}">
      <span class="bc-platform">${name}</span>
      <span class="bc-code">${escapeHtml(code)}</span>
    </div>` : "";
  return chip("betpawa", "BetPawa", codes.betpawaCode) + chip("sportybet", "SportyBet", codes.sportybetCode);
}


// "2026-11-30" / "30.11.2026" / Date -> "2026-11-30"
function isoDay(v) {
  if (!v) return "";
  if (typeof v === "string") {
    let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    m = v.match(/^(\d{2})\.(\d{2})\.(\d{4})$/); if (m) return m[3] + "-" + m[2] + "-" + m[1];
  }
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return "";
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// Active-subscription row: an ACTIVE pill and the expiry day (the live countdown element stays in the DOM, hidden).
function buildStatusRow({ expLabel, startAt, badge, countdownId }) {
  const until = isoDay(expLabel) || "—";
  return `
    <div class="ti-status">
      <span class="ti-pill">${t('pk_active')}</span>
      <span class="ti-until">${t('pk_to')} ${escapeHtml(until)}</span>
      <div class="vip-countdown-live" id="${countdownId}" hidden></div>
    </div>`;
}

// ── Locked (not subscribed) VIP pages ───────────────────────────────────
// A visitor without access never sees "no matches": the tips list is replaced by a faint blurred
// preview, followed directly by the plans / payment card.
const VP_PANELS = { elite: "tierPanelElite", single: "tierPanelSingle", overunder: "tierPanelOverunder", full: "tierPanelFull" };

window.__tierHasAccess = tier => { try { return tierHasAccess(tier); } catch { return false; } };
// Expiry (YYYY-MM-DD) of a package, used by the app-style package list. Full Package covers every tier.
window.__tierUntil = tier => {
  try {
    const p2 = n => String(n).padStart(2, "0");
    const iso = d => (d instanceof Date && !isNaN(d)) ? d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()) : "";
    const fullOn = fullPackageActive && fullPackageExpiry && now() <= fullPackageExpiry;
    const c = [];
    if (tier === "elite") { if (vipUnlocked && vipExpiryDate) c.push(vipExpiryDate); }
    else { const st = extraTierState[tier]; if (st && st.unlocked && st.expiryDate) c.push(st.expiryDate); }
    if (fullOn) c.push(fullPackageExpiry);
    const d = c.filter(x => x instanceof Date && !isNaN(x)).sort((a, b) => b - a)[0];
    return iso(d);
  } catch { return ""; }
};
window.__t = (k) => t(k);
function tierHasAccess(tier) {
  return tier === "elite" ? isEliteUnlocked() : isExtraTierUnlocked(tier);
}

function syncLockState() {
  Object.keys(VP_PANELS).forEach(tier => {
    const panel = document.getElementById(VP_PANELS[tier]);
    if (!panel) return;
    let locked = true;
    try { locked = !tierHasAccess(tier); } catch { /* not ready yet */ }
    panel.classList.toggle("is-locked", locked);
    const ghost = panel.querySelector(".vp-ghost");
    if (ghost && locked) {
      // Same number of locked tips as the real list (public count); 4 if the count isn't known yet.
      const n = (tier !== "full" && teaserCount(tier)) || 4;
      if (ghost.dataset.filled !== String(n)) { ghost.innerHTML = lockedPlaceholderHTML(n); ghost.dataset.filled = String(n); }
    }
    // Visible "how many tips today" badge above the locked cards (only when the public count is known).
    const tn = (tier !== "full" && locked) ? teaserCount(tier) : 0;
    let cnt = panel.querySelector(".vp-count");
    if (ghost && tn > 0) {
      if (!cnt) { cnt = document.createElement("div"); cnt.className = "vp-count"; ghost.parentNode.insertBefore(cnt, ghost); }
      if (cnt.dataset.n !== String(tn)) {
        cnt.dataset.n = String(tn);
        const lock = '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg></i>';
        cnt.innerHTML = '<b></b><span></span><div class="vp-dots" aria-hidden="true">' + lock.repeat(Math.min(tn, 12)) + '</div><p class="vp-sub2"></p>';
        cnt.children[0].textContent = String(tn);
        cnt.children[1].textContent = t(tn === 1 ? "vp_count_one" : "vp_count_many", { n: tn }).replace(String(tn), "").trim();
        cnt.children[3].textContent = t("vp_count_sub");
      }
    } else if (cnt) { cnt.remove(); }
  });
}

// Tapping a locked tip ("UNLOCK TO REVEAL") jumps straight to the "Continue to payment" button of that page.
document.addEventListener("click", e => {
  const card = e.target.closest && e.target.closest("#vipSection .match-card.is-locked");
  if (!card) return;
  const panel = card.closest(".tier-panel");
  const btn = panel && panel.querySelector(".vp-pay");
  if (!btn) return;
  btn.scrollIntoView({ behavior: "smooth", block: "center" });
  btn.classList.remove("vp-pay-flash"); void btn.offsetWidth; btn.classList.add("vp-pay-flash");
});

// No pinch / double-tap zoom anywhere in the app
document.addEventListener("gesturestart", e => e.preventDefault());

function buildTierInfoBox({ status = "", codes = null, after = "" } = {}) {
  const chips = bookingChipsHTML(codes);
  return `
    <div class="tier-info">
      ${status}
      ${after}
      ${chips ? `<div class="ti-codes">${chips}</div>` : ""}
    </div>`;
}

function renderFreeInfo() {
  const slot = document.getElementById("tierInfo_free");
  if (slot) slot.innerHTML = buildTierInfoBox({ codes: bookingCodes.free });
}

let eliteOwnData = null;
function renderEliteInfo() {
  if (vipUnlocked && eliteOwnData) {
    buildVipCard(buildTierInfoBox({
      status: buildStatusRow({ expLabel: eliteOwnData.expiry, startAt: eliteOwnData.redeemedAt, badge: buildVipTierBadge(eliteOwnData), countdownId: "vipCountdownWrap" }),
      codes: bookingCodes.vip,
      after: buildRenewalBanner(vipExpiryDate, "elite")
    }));
    startCountdownDisplay();
  } else {
    renderEliteFullPackageStatus();
  }
}

const RENEWAL_WARNING_DAYS = 2;   // the day before expiry and the expiry day

function tierDisplayName(tier) {
  return tier === "single" ? t('tier_single_name') :
         tier === "overunder" ? t('tier_overunder_name') :
         tier === "full" ? t('tier_full_name') : t('tier_elite_name');
}

function buildRenewalBanner(expDate, tier) {
  if (!expDate) return "";
  const msLeft = expDate - now();
  if (msLeft <= 0 || Math.ceil(msLeft / 86400000) > RENEWAL_WARNING_DAYS) return "";
  // Whole days left: the same number the countdown above shows, so the two never disagree.
  const days  = Math.floor(msLeft / 86400000);
  const label = days < 1 ? t('vip_renewal_today') : t('vip_renewal_days', { days });
  return `
    <div class="ti-renew">
      <span class="ti-renew-txt">${label}</span>
      <button type="button" class="vip-renewal-btn" onclick="renewVip('${tier}')">${t('btn_renew_now')}</button>
      ${tier === "full" ? "" : `<button type="button" class="vip-renewal-btn" onclick="showSection('vip','full')">Full Package</button>`}
    </div>`;
}

// Renewal goes straight to secure checkout (same verified flow as a first purchase).
window.renewVip = function(tier) {
  // The plans are hidden while VIP is active, and checkout needs a chosen plan: show them so the person can pick one
  window.showSection("vip", tier);
  const box = document.getElementById(tier === "elite" ? "authBox" : "authBox_" + tier);
  if (!box) return;
  box.classList.add("renew-open");
  setTimeout(() => box.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
};
document.head.insertAdjacentHTML("beforeend", "<style>.renew-open{display:block!important}.ti-renew{flex-wrap:wrap;gap:8px}</style>");

// A failed claim transaction is NOT the same as "already claimed" (that case
// is handled by status "in_use"). Show the real reason instead.
function claimErrorText(o) {
  const c = o && o.code;
  if (c === "permission-denied" || c === "unauthenticated") return t('code_denied');
  if (c === "unavailable" || c === "deadline-exceeded") return t('code_network');
  return t('code_error', { msg: (o && o.message) || "" });
}

function renderCodeError(msgEl, text, tier) {
  if (!msgEl) return;
  msgEl.style.color = "var(--coral)";
  msgEl.innerText = text;
}

async function recordVipHistory(tier, expiry) {
  try {
    if (isGuestAccount) return;
    const myId = getVisitorId();
    if (!myId) return;
    await setDoc(doc(db, "analytics_visitors", myId), {
      vipHistory: arrayUnion({ tier, redeemedAt: now().toISOString(), expiry: expiry || null })
    }, { merge: true });
  } catch { /* non-critical */ }
}

// ── Server-side VIP entitlement ─────────────────────────────────────────
// Firestore rules only serve VIP tips to a user whose vip_access/{uid} points
// to a live code redeemed by that same uid. The UI lock is no longer the gate.
const grantedThisSession = new Set();

async function grantVipAccess(key, code) {
  if (isGuestAccount) return false;
  const myId = getVisitorId();
  if (!myId || !code) return false;
  const k = key + ":" + code;
  if (grantedThisSession.has(k)) return "cached";
  try {
    await setDoc(doc(db, "vip_access", myId), { [key]: code }, { merge: true });
    grantedThisSession.add(k);
    return "new";
  } catch (e) {
    console.error("grantVipAccess failed:", e && e.code, e && e.message);
    return false;
  }
}

async function claimCodeForMe(col, code) {
  const myId = getVisitorId();
  if (!myId) return false;
  const ref = doc(db, col, code);
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return false;
      const d = snap.data();
      if (d.redeemedBy && d.redeemedBy !== myId) return false;
      if (!d.redeemedBy) tx.update(ref, { redeemedBy: myId, redeemedAt: now().toISOString() });
      return true;
    });
  } catch { return false; }
}

// Called when a live code is seen (also migrates users who unlocked before
// entitlements existed). Restarts the gated listeners once access is granted.
function ensureVipAccess(col, key, code, data) {
  if (isGuestAccount) return;
  (async () => {
    const myId = getVisitorId();
    if (data && !data.redeemedBy && !(await claimCodeForMe(col, code))) return;
    if (data && data.redeemedBy && data.redeemedBy !== myId) return;
    const r = await grantVipAccess(key, code);
    if (r === "new") window.dispatchEvent(new Event("vip-access-granted"));
  })();
}

// Public counts only (no names / tips) so locked users can see "N premium tips".
let vipTeaser = { date: null, elite: 0, single: 0, overunder: 0 };
function teaserCount(tier) { return vipTeaser.date === date ? (vipTeaser[tier] || 0) : 0; }

function startVipTeaserListener() {
  onSnapshot(doc(db, "_meta", "vipTeaser"), snap => {
    const d = snap.exists() ? snap.data() : {};
    vipTeaser = { date: d.date || null, elite: +d.elite || 0, single: +d.single || 0, overunder: +d.overunder || 0 };
    processTodayMatches();
    processExtraTierMatches("single");
    processExtraTierMatches("overunder");
  }, () => { /* teaser is optional */ });
}

function lockedPlaceholderHTML(n) {
  let h = "";
  for (let i = 0; i < n; i++) {
    h += `
    <div class="league-group"><div class="match-list">
      <div class="match-card is-locked" style="--i:${i}" data-status="locked">
        <div class="match-body">
          <div class="locked-teams-wrap">
            <div class="match-teams locked-teams-blur"><span class="match-team home">••••••••</span><span class="match-vs">VS</span><span class="match-team away">••••••••</span></div>
            <div class="lock-badge">${t('lock_reveal')}</div>
          </div>
        </div>
        <div class="match-tip-bar"><div><span class="tip-label vip-premium">${t('tip_premium')}</span></div><span class="odd-badge dim">•••</span></div>
      </div>
    </div></div>`;
  }
  return h;
}

function subscribeToCode(code) {
  if (codeUnsub) codeUnsub();
  const codeRef = doc(db, "vip_codes", code);
  codeUnsub = onSnapshot(codeRef, snap => {
    vipUnlocked   = false;
    vipExpiryDate = null;
    vipRedeemedAt = null;
    eliteOwnData  = null;
    if (autoLogoutTimer)   clearTimeout(autoLogoutTimer);
    if (countdownInterval) clearInterval(countdownInterval);
    document.getElementById("vipRequestCard")?.remove();

    if (!snap.exists()) {
      clearStoredCode();
      renderEliteFullPackageStatus();
      window.dispatchEvent(new Event("vip-status-changed"));
      return;
    }

    const data = snap.data();
    const n    = now();
    const exp  = data.expiry ? new Date(data.expiry + "T23:59:59") : null;
    const myId = getVisitorId();

    if (data.redeemedBy && data.redeemedBy !== myId) {
      clearStoredCode();
      renderEliteFullPackageStatus();
      window.dispatchEvent(new Event("vip-status-changed"));
      return;
    }

    if (data.active && exp && n <= exp) {
      vipUnlocked   = true;
      vipExpiryDate = exp;
      vipRedeemedAt = data.redeemedAt || null;

      scheduleAutoLogout(exp);
      ensureVipAccess("vip_codes", "elite", code, data);
      document.getElementById("authBox").style.display = "none";

      if (!localStorage.getItem("vipWasUnlocked")) {
        localStorage.setItem("vipWasUnlocked", "1");
        setTimeout(() => { showToast(t('vip_unlocked_toast')); }, 500);
        addNotification(t('vip_unlocked_notif'));
        markVisitorVipUnlocked();
      }

      eliteOwnData = data;
      renderEliteInfo();
      window.dispatchEvent(new Event("vip-status-changed"));
    } else {
      const wasStored = currentVipCode === code;
      clearStoredCode();
      if (wasStored) {
        showPopup(!data.active ? t('code_disabled_popup') : t('code_expired_popup'));
      }
      renderEliteFullPackageStatus();
      window.dispatchEvent(new Event("vip-status-changed"));
    }
  });
}

function initVipCode() {
  if (currentVipCode && !isGuestAccount) {
    subscribeToCode(currentVipCode);
  } else {
    renderEliteFullPackageStatus();
  }
}

const VIP_NOEL = () => ({ style: {}, innerText: "", innerHTML: "", disabled: false });
// Internal activation: called by checkout.js with the server-issued code after
// payment is verified. There is no user-facing code entry any more.
window.unlockVipCode = async function(codeArg) {
  if (isGuestAccount) { window.openAuthModal(); return { ok: false, reason: "login" }; }
  const msgEl = document.getElementById("codeMsg") || VIP_NOEL();
  const btn   = document.getElementById("authBtn") || VIP_NOEL();
  const code  = String(codeArg || "").trim().toUpperCase();
  const result = { ok: false, reason: "" };

  if (!code) { result.reason = "empty"; return result; }

  btn.disabled = true; btn.innerText = t('btn_checking');
  msgEl.style.color = "var(--slate)";
  msgEl.innerText = "";

  try {
    const codeRef  = doc(db, "vip_codes", code);
    const snap = await getDoc(codeRef);

    if (!snap.exists()) {
      renderCodeError(msgEl, t('code_invalid'), "elite");
    } else {
      const myId    = getVisitorId();
      const n       = now();

      let outcome;
      try {
        outcome = await runTransaction(db, async (tx) => {
          const freshSnap = await tx.get(codeRef);
          if (!freshSnap.exists()) return { status: "invalid" };
          const data = freshSnap.data();
          const exp  = data.expiry ? new Date(data.expiry + "T23:59:59") : null;

          if (!data.active) return { status: "disabled" };
          if (!exp || n > exp) return { status: "expired" };
          if (data.redeemedBy && data.redeemedBy !== myId) return { status: "in_use" };

          if (!data.redeemedBy) {
            tx.update(codeRef, { redeemedBy: myId, redeemedAt: n.toISOString() });
          }
          return { status: "ok", expiry: data.expiry || null };
        });
      } catch (txErr) {
        console.error("claim transaction failed:", txErr.code, txErr.message);
        outcome = { status: "claim_error", code: txErr.code, message: txErr.message };
      }

      if (outcome.status === "disabled") {
        renderCodeError(msgEl, t('code_disabled'), "elite");
      } else if (outcome.status === "expired") {
        renderCodeError(msgEl, t('code_expired'), "elite");
      } else if (outcome.status === "in_use") {
        renderCodeError(msgEl, t('code_in_use'), "elite");
      } else if (outcome.status === "invalid") {
        renderCodeError(msgEl, t('code_invalid'), "elite");
      } else if (outcome.status === "claim_error") {
        renderCodeError(msgEl, claimErrorText(outcome), "elite");
      } else {
        localStorage.setItem("vipCode", code);
        currentVipCode = code;
        msgEl.style.color = "var(--pitch)";
        msgEl.innerText = t('code_accepted');
        recordVipHistory("elite", outcome.expiry);
        await grantVipAccess("elite", code);
        subscribeToCode(code);
        result.ok = true;
      }
    }
  } catch (e) {
    console.error("unlockVipCode failed:", e.code, e.message);
    msgEl.style.color = "var(--coral)";
    msgEl.innerText = t('code_error', { msg: e.message || "" });
  }

  btn.disabled = false; btn.innerText = t('btn_unlock_vip');
  return result;
};

// ════════════════════════════════════════════════════════════════════
// VIP — EXTRA TIERS (Single, Over-Under, Full Package)
// ════════════════════════════════════════════════════════════════════

const EXTRA_TIERS = {
  single:    { matchesCol: "matches_vip_single",    codesCol: "vip_codes_single" },
  overunder: { matchesCol: "matches_vip_overunder",  codesCol: "vip_codes_overunder" },
  full:      { matchesCol: null,                     codesCol: "vip_codes_full" },
};

let fullPackageActive     = false;
let fullPackageExpiry     = null; // Date
let fullPackageExpiryText = null; // raw "DD.MM.YYYY" string, for display

function markFullPackageUnlocked(exp, expiryText) {
  fullPackageActive     = true;
  fullPackageExpiry     = exp;
  fullPackageExpiryText = expiryText;
}
function clearFullPackage() {
  fullPackageActive     = false;
  fullPackageExpiry     = null;
  fullPackageExpiryText = null;
}
function isEliteUnlocked() {
  return vipUnlocked || (fullPackageActive && fullPackageExpiry && now() <= fullPackageExpiry);
}

function renderEliteFullPackageStatus() {
  const authBox   = document.getElementById("authBox");
  if (vipUnlocked) return; // Elite's own code already governs the UI

  if (fullPackageActive) {
    vipExpiryDate = fullPackageExpiry;
    if (autoLogoutTimer) clearTimeout(autoLogoutTimer);
    if (authBox)   authBox.style.display = "none";
    buildVipCard(buildTierInfoBox({
      status: buildStatusRow({ expLabel: fullPackageExpiryText, startAt: extraTierState.full.redeemedAt, badge: buildVipTierBadge({ redeemedAt: extraTierState.full.redeemedAt, expiry: fullPackageExpiryText }), countdownId: "vipCountdownWrap" }),
      codes: bookingCodes.vip,
      after: buildRenewalBanner(fullPackageExpiry, "full")
    }));
    startCountdownDisplay();
  } else {
    vipExpiryDate = null;
    buildVipCard(buildTierInfoBox({}));
    if (authBox)   authBox.style.display = "block";
  }
}

function refreshExtraTiersFromFullPackage() {
  Object.keys(EXTRA_TIERS).forEach(tier => {
    if (tier === "full") return; // the Full Package box manages its own status itself
    renderExtraTierStatus(tier);
    processExtraTierMatches(tier);
  });
  renderEliteFullPackageStatus();
  processTodayMatches();
}

let extraTierState = {};
let extraTierMatches = { single: [], overunder: [] };
let extraTierLoaded  = { single: false, overunder: false };

Object.keys(EXTRA_TIERS).forEach(tier => {
  extraTierState[tier] = {
    unlocked: false, expiryDate: null, expiryText: null, redeemedAt: null,
    code: localStorage.getItem("vipCode_" + tier) || null,
    unsub: null, autoLogoutTimer: null
  };
});

function isExtraTierUnlocked(tier) {
  return extraTierState[tier].unlocked ||
    (fullPackageActive && fullPackageExpiry && now() <= fullPackageExpiry);
}

function extraTierIds(tier) {
  return {
    authBox:    "authBox_" + tier,
    msg:        "codeMsg_" + tier,
    btn:        "authBtn_" + tier,
    dataEl:     "vipData_" + tier,
    emptyEl:    "empty_" + tier,
    statusSlot: "vipStatusSlot_" + tier,
    summaryBox: "summary_" + tier,
    skeleton:   "skeleton_" + tier,
    oddsBanner: "oddsBanner_" + tier,
    oddsVal:    "oddsHeroVal_" + tier,
  };
}

function scheduleExtraAutoLogout(tier, expiryDate) {
  const st = extraTierState[tier];
  if (st.autoLogoutTimer) clearTimeout(st.autoLogoutTimer);
  const msLeft = expiryDate - now();
  const maxTimeout = 2147483647;
  if (msLeft <= 0) { performExtraExpiryLogout(tier); return; }
  if (msLeft > maxTimeout) st.autoLogoutTimer = setTimeout(() => scheduleExtraAutoLogout(tier, expiryDate), maxTimeout);
  else st.autoLogoutTimer = setTimeout(() => performExtraExpiryLogout(tier), msLeft);
}

function performExtraExpiryLogout(tier) {
  localStorage.removeItem("vipCode_" + tier);
  const st = extraTierState[tier];
  st.code = null; st.unlocked = false; st.expiryDate = null; st.expiryText = null;

  if (tier === "full") {
    clearFullPackage();
    showPopup(t('vip_expired_popup'));
    addNotification(t('vip_expired_notif'));
    refreshExtraTiersFromFullPackage();
    window.dispatchEvent(new Event("vip-status-changed"));
    renderExtraTierStatus(tier);
    processExtraTierMatches(tier);
    return;
  }

  const ids = extraTierIds(tier);
  const authBox = document.getElementById(ids.authBox);
  if (authBox && !isExtraTierUnlocked(tier)) authBox.style.display = "block";
  if (!fullPackageActive) {
    showPopup(t('vip_expired_popup'));
    addNotification(t('vip_expired_notif'));
  }
  renderExtraTierStatus(tier);
  processExtraTierMatches(tier);
}

function renderExtraTierStatus(tier) {
  const ids  = extraTierIds(tier);
  const slot = document.getElementById(ids.statusSlot);
  if (!slot) return;
  const st       = extraTierState[tier];
  const unlocked = isExtraTierUnlocked(tier);
  const authBox  = document.getElementById(ids.authBox);

  if (unlocked) {
    if (authBox) authBox.style.display = "none";
    const expLabel   = st.unlocked ? st.expiryText  : fullPackageExpiryText;
    const expDate    = st.unlocked ? st.expiryDate  : fullPackageExpiry;
    const redeemedAt = st.unlocked ? st.redeemedAt  : extraTierState.full.redeemedAt;
    const countdownId = "vipCountdownWrap_" + tier;
    slot.innerHTML = buildTierInfoBox({
      status: buildStatusRow({ expLabel, startAt: redeemedAt, badge: buildVipTierBadge({ redeemedAt, expiry: expLabel }), countdownId }),
      codes: bookingCodes[tier],
      after: buildRenewalBanner(expDate, st.unlocked ? tier : "full")
    });
    startCountdownFor(countdownId, expDate);
  } else {
    slot.innerHTML = buildTierInfoBox({});
    stopCountdownFor("vipCountdownWrap_" + tier);
    if (authBox) authBox.style.display = "block";
  }
}

function subscribeExtraCode(tier, code) {
  const st = extraTierState[tier];
  if (st.unsub) st.unsub();
  const codeRef = doc(db, EXTRA_TIERS[tier].codesCol, code);
  st.unsub = onSnapshot(codeRef, snap => {
    st.unlocked = false; st.expiryDate = null; st.expiryText = null; st.redeemedAt = null;
    if (st.autoLogoutTimer) clearTimeout(st.autoLogoutTimer);
    stopCountdownFor("vipCountdownWrap_" + tier);

    if (!snap.exists()) {
      localStorage.removeItem("vipCode_" + tier); st.code = null;
    } else {
      const data = snap.data();
      const n    = now();
      const exp  = data.expiry ? new Date(data.expiry + "T23:59:59") : null;
      const myId = getVisitorId();

      if (data.redeemedBy && data.redeemedBy !== myId) {
        localStorage.removeItem("vipCode_" + tier); st.code = null;
      } else if (data.active && exp && n <= exp) {
        st.unlocked = true; st.expiryDate = exp; st.expiryText = data.expiry || null;
        st.redeemedAt = data.redeemedAt || null;
        scheduleExtraAutoLogout(tier, exp);
        ensureVipAccess(EXTRA_TIERS[tier].codesCol, tier, code, data);
      } else {
        const wasStored = st.code === code;
        localStorage.removeItem("vipCode_" + tier); st.code = null;
        if (wasStored && !fullPackageActive) {
          showPopup(!data.active ? t('code_disabled_popup') : t('code_expired_popup'));
        }
      }
    }

    if (tier === "full") {
      if (st.unlocked) markFullPackageUnlocked(st.expiryDate, st.expiryText);
      else clearFullPackage();
      refreshExtraTiersFromFullPackage();
      window.dispatchEvent(new Event("vip-status-changed"));
    }

    if (tier !== "full") syncExtraTierListener(tier, false);
    renderExtraTierStatus(tier);
    processExtraTierMatches(tier);
  });
}

function initExtraTier(tier) {
  const st = extraTierState[tier];
  if (st.code && !isGuestAccount) subscribeExtraCode(tier, st.code);
  else renderExtraTierStatus(tier);
}

// ── Restore VIP on a new device / after clearing data ──────────────────
// The code used to live only in this browser's localStorage, so a new device (or cleared data) lost VIP even
// though the subscription was still valid. Now the server lists this user's paid codes and we re-attach the
// ones that are still active. Every code is re-checked against Firestore (active, not expired, same owner).
const PAY_API = "https://pxsayqtnrrqwwtivxqdo.supabase.co/functions/v1";
let vipRestoreDoneFor = null;

// Try the given codes for one tier; attach the first one that is active, not expired and owned by this user.
async function tryRestoreTier(tier, codes, uid) {
  const col = tier === "elite" ? "vip_codes" : EXTRA_TIERS[tier].codesCol;
  for (const code of codes) {
    try {
      const snap = await getDoc(doc(db, col, code));
      if (!snap.exists()) continue;
      const d = snap.data();
      const exp = d.expiry ? new Date(d.expiry + "T23:59:59") : null;
      if (!d.active || !exp || now() > exp) continue;
      if (d.redeemedBy && d.redeemedBy !== uid) continue;
      if (!d.redeemedBy && !(await claimCodeForMe(col, code))) continue;
      if (getVisitorId() !== uid) return true;               // account changed meanwhile: stop quietly
      if (tier === "elite") { localStorage.setItem("vipCode", code); currentVipCode = code; subscribeToCode(code); }
      else { localStorage.setItem("vipCode_" + tier, code); extraTierState[tier].code = code; subscribeExtraCode(tier, code); }
      return true;
    } catch { /* try the next code */ }
  }
  return false;
}

async function restoreVipFromServer() {
  if (isGuestAccount) return;                               // guests have nothing to restore
  const uid = getVisitorId();
  if (!uid || vipRestoreDoneFor === uid) return;
  vipRestoreDoneFor = uid;
  await new Promise(r => setTimeout(r, 2500));              // let the codes already stored on this device load first
  if (getVisitorId() !== uid || !currentUser) return;
  let need = [];
  if (!vipUnlocked) need.push("elite");
  ["single", "overunder", "full"].forEach(tr => { if (!extraTierState[tr].unlocked) need.push(tr); });
  if (!need.length) return;

  // 1) The account's own entitlement pointer (covers every kind of VIP, including ones bought before online payments).
  try {
    const ptr = await getDoc(doc(db, "vip_access", uid));
    if (ptr.exists()) {
      const v = ptr.data();
      for (const tier of [...need]) {
        if (typeof v[tier] === "string" && v[tier] && await tryRestoreTier(tier, [v[tier]], uid)) need = need.filter(x => x !== tier);
      }
    }
  } catch { /* fall through to the server list */ }
  if (!need.length || getVisitorId() !== uid) return;

  // 2) The server's list of this user's paid codes (newest first).
  let list = [];
  try {
    const r = await fetch(PAY_API + "/payment-status?restore=1", { headers: { Authorization: "Bearer " + await currentUser.getIdToken() } });
    if (!r.ok) { vipRestoreDoneFor = null; return; }
    list = (await r.json()).codes || [];
  } catch { vipRestoreDoneFor = null; return; }
  for (const tier of need) await tryRestoreTier(tier, list.filter(x => x.tier === tier).map(x => x.code), uid);
}

function applyDirectGrants(directGrants) {
  if (!directGrants) return;
  Object.keys(directGrants).forEach(tier => {
    const grant = directGrants[tier];
    if (!grant || !grant.code) return;

    const seenKey = "directGrantSeen_" + tier;
    if (localStorage.getItem(seenKey) === grant.code) return;
    localStorage.setItem(seenKey, grant.code);

    if (tier === "vip") {
      if (currentVipCode === grant.code) return;
      localStorage.setItem("vipCode", grant.code);
      currentVipCode = grant.code;
      subscribeToCode(grant.code);
      recordVipHistory("elite", grant.expiry || null);
    } else if (EXTRA_TIERS[tier]) {
      const st = extraTierState[tier];
      if (!st || st.code === grant.code) return;
      localStorage.setItem("vipCode_" + tier, grant.code);
      st.code = grant.code;
      subscribeExtraCode(tier, grant.code);
      recordVipHistory(tier, grant.expiry || null);
    }
  });
}

window.unlockExtraVipCode = async function(tier, codeArg) {
  if (isGuestAccount) { window.openAuthModal(); return { ok: false, reason: "login" }; }
  const ids   = extraTierIds(tier);
  const msgEl = document.getElementById(ids.msg) || VIP_NOEL();
  const btn   = document.getElementById(ids.btn) || VIP_NOEL();
  const code  = String(codeArg || "").trim().toUpperCase();
  const result = { ok: false, reason: "" };

  if (!code) { result.reason = "empty"; return result; }

  btn.disabled = true; btn.innerText = t('btn_checking');
  msgEl.style.color = "var(--slate)"; msgEl.innerText = "";

  try {
    const codeRef = doc(db, EXTRA_TIERS[tier].codesCol, code);
    const myId = getVisitorId();
    const n    = now();
    let outcome;
    try {
      outcome = await runTransaction(db, async (tx) => {
        const freshSnap = await tx.get(codeRef);
        if (!freshSnap.exists()) return { status: "invalid" };
        const data = freshSnap.data();
        const exp  = data.expiry ? new Date(data.expiry + "T23:59:59") : null;
        if (!data.active) return { status: "disabled" };
        if (!exp || n > exp) return { status: "expired" };
        if (data.redeemedBy && data.redeemedBy !== myId) return { status: "in_use" };
        if (!data.redeemedBy) tx.update(codeRef, { redeemedBy: myId, redeemedAt: n.toISOString() });
        return { status: "ok", expiry: data.expiry || null };
      });
    } catch (txErr) {
      console.error("extra claim transaction failed:", tier, txErr.code, txErr.message);
      outcome = { status: "claim_error", code: txErr.code, message: txErr.message };
    }

    if (outcome.status === "disabled")         { renderCodeError(msgEl, t('code_disabled'), tier); }
    else if (outcome.status === "expired")     { renderCodeError(msgEl, t('code_expired'), tier); }
    else if (outcome.status === "in_use")      { renderCodeError(msgEl, t('code_in_use'), tier); }
    else if (outcome.status === "invalid")     { renderCodeError(msgEl, t('code_invalid'), tier); }
    else if (outcome.status === "claim_error") { renderCodeError(msgEl, claimErrorText(outcome), tier); }
    else {
      localStorage.setItem("vipCode_" + tier, code);
      extraTierState[tier].code = code;
      msgEl.style.color = "var(--pitch)"; msgEl.innerText = t('code_accepted');
      recordVipHistory(tier, outcome.expiry);
      await grantVipAccess(tier, code);
      subscribeExtraCode(tier, code);
      result.ok = true;
    }
  } catch (e) {
    msgEl.style.color = "var(--coral)";
    msgEl.innerText = t('code_error', { msg: e.message || "" });
  }

  btn.disabled = false; btn.innerText = t('btn_unlock_vip');
  return result;
};

function renderExtraGroupedByLeague(builtRows, unlocked) {
  if (builtRows.length === 0) return "";
  return builtRows.map(row => {
    const timeLabel = kickoffLabel(row.m);
    if (unlocked) {
      const league = buildLeagueLabel(row.m) || t('other_matches');
      return `
        <div class="league-group">
          ${buildLeagueHeader(league, timeLabel, row.status)}
          <div class="match-list">${row.styledHtml}</div>
        </div>`;
    }
    return `
      <div class="league-group">
        ${buildVipHeader(timeLabel, row.status)}
        <div class="match-list">${row.styledHtml}</div>
      </div>`;
  }).join("");
}

function processExtraTierMatches(tier) {
  if (!extraTierLoaded[tier]) return;
  const ids      = extraTierIds(tier);
  const unlocked = isExtraTierUnlocked(tier);

  const rows = (unlocked ? extraTierMatches[tier] : [])
    .map(m => ({ m, matchTime: buildMatchTime(m.date, m.time) }))
    .sort((a, b) => a.matchTime - b.matchTime);

  let win = 0, lost = 0, pending = 0, odds = 1, streak = 0, prevWin = true;
  const built = rows.map(({ m, matchTime }, idx) => {
    const { html, status, oddVal } = buildRow(m, matchTime, false, unlocked);
    odds *= oddVal;
    if (status === "win")        { win++; if (prevWin) streak++; prevWin = true; }
    else if (status === "lost")  { lost++; prevWin = false; streak = 0; }
    else if (status !== "void")  { pending++; }
    return { m, styledHtml: html.replace('class="match-card', `style="--i:${idx}" class="match-card`), status };
  });

  swapSkeletonForContent(document.getElementById(ids.skeleton));
  const dataEl  = document.getElementById(ids.dataEl);
  const emptyEl = document.getElementById(ids.emptyEl);
  const total   = win + lost + pending;

  const teaseN = unlocked ? 0 : teaserCount(tier);
  if (dataEl)  dataEl.innerHTML = unlocked
    ? renderExtraGroupedByLeague(built, unlocked)
    : lockedPlaceholderHTML(teaseN);
  if (dataEl && emptyEl) {
    if (total > 0 || teaseN > 0) {
      dataEl.style.display = ""; dataEl.classList.add("fade-in-block"); emptyEl.classList.add("hidden");
    } else {
      dataEl.style.display = "none"; emptyEl.classList.remove("hidden"); emptyEl.classList.add("fade-in-block");
    }
  }

  const done = win + lost;
  const rate = done > 0 ? Math.round((win / done) * 100) : 0;
  const sb = document.getElementById(ids.summaryBox);
  if (sb) {
    if (total > 0) {
      sb.style.display = "";
      const set = (role, val) => { const el = sb.querySelector(`[data-role="${role}"]`); if (el) el.innerText = val; };
      set("win", win); set("lost", lost); set("rate", rate + "%"); set("odds", odds.toFixed(2));
    } else {
      sb.style.display = "none";
    }
  }

  const oddsBanner = document.getElementById(ids.oddsBanner);
  if (oddsBanner) {
    oddsBanner.style.display = total > 0 ? "flex" : "none";
    const oddsValEl = document.getElementById(ids.oddsVal);
    if (oddsValEl) oddsValEl.innerText = odds.toFixed(2);
  }
  syncLockState();
}

const extraTierUnsub = {};
const extraTierListenerMode = {};

function syncExtraTierListener(tier, force) {
  const want = isExtraTierUnlocked(tier) ? "on" : "off";
  if (!force && want === extraTierListenerMode[tier]) return;
  if (extraTierUnsub[tier]) { extraTierUnsub[tier](); extraTierUnsub[tier] = null; }
  extraTierListenerMode[tier] = want;

  if (want === "off") {
    extraTierMatches[tier] = [];
    extraTierLoaded[tier]  = true;
    processExtraTierMatches(tier);
    return;
  }
  const q = query(collection(db, EXTRA_TIERS[tier].matchesCol), where("date", "==", date));
  extraTierUnsub[tier] = onSnapshot(q, snapshot => {
    extraTierMatches[tier] = [];
    snapshot.forEach(docSnap => extraTierMatches[tier].push({ ...docSnap.data(), type: "vip" }));
    extraTierLoaded[tier] = true;
    processExtraTierMatches(tier);
  }, () => {
    extraTierUnsub[tier] = null;
    extraTierListenerMode[tier] = "error"; // retried on the next status change
    extraTierMatches[tier] = [];
    extraTierLoaded[tier]  = true;
    processExtraTierMatches(tier);
  });
}

function startExtraTierListener(tier) { syncExtraTierListener(tier, true); }

// ════════════════════════════════════════════════════════════════════
// MATCH EVALUATION — tip wording & win/lost logic
// ════════════════════════════════════════════════════════════════════

function humanizeTip(tip, m) {
  if (!tip) return tip;
  const teams = splitTeams(m.match);
  const home = teams ? teams.home : "Home";
  const away = teams ? teams.away : "Away";
  const t = tip.toUpperCase().trim();
  if (t.includes(" & ")) {
    return t.split(" & ").map(leg => humanizeSingle(leg.trim(), home, away, m.tipType)).join(" & ");
  }
  return humanizeSingle(t, home, away, m.tipType);
}

function humanizeSingle(tRaw, home, away, tipType) {
  const L = {
    en: {
      firstHalf: "1st Half: ", secondHalf: "2nd Half: ", wins: n => `${n} Wins`, draw: "Draw",
      dcHome: n => `Double Chance (${n} or Draw)`, dc12: `Double Chance (${home} or ${away})`,
      dnb: n => `${n} Wins (Draw No Bet)`,
      bttsYes: "Both Teams to Score - Yes", bttsNo: "Both Teams to Score - No",
      scoreBothHalvesYes: n => `${n} to Score in Both Halves - Yes`, scoreBothHalvesNo: n => `${n} to Score in Both Halves - No`,
      winBothHalves: n => `${n} Wins Both Halves`,
      qualify: n => `${n} to Qualify`, winEither: n => `${n} Wins Either Half`,
      over: (n, g) => `${n} Over ${g} Goals`, under: (n, g) => `${n} Under ${g} Goals`,
      totalOver: (g, isCorners) => `Over ${g} ${isCorners ? "Corners" : "Goals"}`, totalUnder: (g, isCorners) => `Under ${g} ${isCorners ? "Corners" : "Goals"}`,
      odd: "Total Goals - Odd", even: "Total Goals - Even",
      cleanSheet: n => `${n} Clean Sheet`, winToNil: n => `${n} Wins to Nil`,
      goalsRange: (n, a, b) => `${n} Goals ${a}-${b}`, totalGoalsRange: (a,b) => `Total Goals ${a}-${b}`,
      handicap: (n, line) => `${n} Handicap (${line})`,
      correctScore: s => `Correct Score ${s}`,
      handicap3w: (n, line, pickLabel) => `${n} Handicap ${line} → ${pickLabel}`,
    }
  };
  const lang = L.en;

  let t = tRaw;
  let prefix = "";

  const upm = t.match(/^(\d)UP\s+(1X|X2|12|1|2|X)$/);
  if (upm) {
    const pickMap = {
      "1": lang.wins(home), "X": lang.draw, "2": lang.wins(away),
      "1X": lang.dcHome(home), "X2": lang.dcHome(away), "12": lang.dc12
    };
    return pickMap[upm[2]] + " (" + upm[1] + "UP)";
  }

  if (t.startsWith("3W")) {
    const parts = t.split(" ");
    const side  = parts[1]; // HOME | AWAY
    const line  = parts[2]; // -2, -1, +1, +2 ...
    const pick  = parts[3]; // 1 | X | 2
    const pickMap = { "1": lang.wins(home), "X": lang.draw, "2": lang.wins(away) };
    const sideName = side === "AWAY" ? away : home;
    return lang.handicap3w(sideName, line, pickMap[pick] || pick);
  }

  if (t.startsWith("HT ") || t.startsWith("1H ")) {
    prefix = lang.firstHalf;
    t = t.replace(/^(HT|1H)\s+/, "");
  } else if (t.startsWith("2H ")) {
    prefix = lang.secondHalf;
    t = t.replace(/^2H\s+/, "");
  }

  const htft = t.match(/^(1|X|2)\s*\/\s*(1|X|2)$/);
  if (htft) {
    const map = { "1": home, "X": lang.draw, "2": away };
    return `HT/FT: ${map[htft[1]]} / ${map[htft[2]]}`;
  }

  if (t === "1" || t === "HOME") return prefix + lang.wins(home);
  if (t === "2" || t === "AWAY") return prefix + lang.wins(away);
  if (t === "X" || t === "DRAW") return prefix + lang.draw;
  if (t === "1X") return prefix + lang.dcHome(home);
  if (t === "X2") return prefix + lang.dcHome(away);
  if (t === "12") return prefix + lang.dc12;
  if (t === "DNB HOME") return prefix + lang.dnb(home);
  if (t === "DNB AWAY") return prefix + lang.dnb(away);

  if (t.startsWith("BTTS 1H")) return lang.firstHalf + (t.includes("YES") ? lang.bttsYes : lang.bttsNo);
  if (t.startsWith("BTTS 2H")) return lang.secondHalf + (t.includes("YES") ? lang.bttsYes : lang.bttsNo);

  if (t.startsWith("SCORE BOTH HALVES")) {
    const side = t.includes("HOME") ? home : away;
    return prefix + (t.includes("YES") ? lang.scoreBothHalvesYes(side) : lang.scoreBothHalvesNo(side));
  }

  if (t.startsWith("WIN BOTH HALVES")) {
    return prefix + lang.winBothHalves(t.includes("HOME") ? home : away);
  }

  if (t.includes("BTTS") || t.includes("BOTH")) {
    if (t.includes("YES")) return prefix + lang.bttsYes;
    if (t.includes("NO"))  return prefix + lang.bttsNo;
  }

  if (t.includes("QUALIFY")) {
    return prefix + (t.includes("HOME") ? lang.qualify(home) : lang.qualify(away));
  }

  if (t.includes("WIN EITHER HALF")) {
    return prefix + (t.includes("HOME") ? lang.winEither(home) : lang.winEither(away));
  }

  if (t.includes("HOME OVER"))  return prefix + lang.over(home, t.split(" ").pop());
  if (t.includes("AWAY OVER"))  return prefix + lang.over(away, t.split(" ").pop());
  if (t.includes("HOME UNDER")) return prefix + lang.under(home, t.split(" ").pop());
  if (t.includes("AWAY UNDER")) return prefix + lang.under(away, t.split(" ").pop());

  if (t.includes("GOALS") && /\d+\s*-\s*\d+/.test(t)) {
    const r = t.match(/(\d+)\s*-\s*(\d+)/);
    if (t.includes("HOME")) return prefix + lang.goalsRange(home, r[1], r[2]);
    if (t.includes("AWAY")) return prefix + lang.goalsRange(away, r[1], r[2]);
    return prefix + lang.totalGoalsRange(r[1], r[2]);
  }

  if (t.includes("AH")) {
    const line = t.split(" ").pop();
    return prefix + lang.handicap(t.includes("AWAY") ? away : home, line);
  }

  if (t.includes("OVER"))  return prefix + lang.totalOver(t.split(" ").pop(), tipType === "corners");
  if (t.includes("UNDER")) return prefix + lang.totalUnder(t.split(" ").pop(), tipType === "corners");
  if (t === "ODD")  return prefix + lang.odd;
  if (t === "EVEN") return prefix + lang.even;
  if (t === "HOME CLEAN SHEET") return prefix + lang.cleanSheet(home);
  if (t === "AWAY CLEAN SHEET") return prefix + lang.cleanSheet(away);
  if (t === "HOME WIN TO NIL") return prefix + lang.winToNil(home);
  if (t === "AWAY WIN TO NIL") return prefix + lang.winToNil(away);

  if (/^\d+-\d+$/.test(t)) return prefix + lang.correctScore(t);

  return prefix + tRaw;
}

function getHalves(m) {
  let h1 = null, h2 = null;
  if (m.ht && m.ht.includes("-")) {
    const [hh, ha] = m.ht.split("-").map(Number);
    if (!isNaN(hh) && !isNaN(ha)) h1 = { home: hh, away: ha };
  }
  if (h1 && m.ft && m.ft.includes("-")) {
    const [fh, fa] = m.ft.split("-").map(Number);
    if (!isNaN(fh) && !isNaN(fa) && fh >= h1.home && fa >= h1.away) {
      h2 = { home: fh - h1.home, away: fa - h1.away };
    }
  }
  return { h1, h2 };
}

// ── 1UP / 2UP (early payout) ────────────────────────────────────────────
// "1UP": if the picked team is ever 1 goal ahead before full time, the bet WINS (even if the team
// later draws or loses). "2UP": same, but the team must be 2 goals ahead. If that never happens the
// bet is settled on the normal full-time result (draw / double-chance wins at FT as usual).
// Works for 1X2 (1, X, 2) and Double Chance (1X, X2, 12).
// Uses the Goal Timeline typed in admin (e.g. "23H 60A 78H"); it is only trusted when it adds up to the FT score.
function parseGoalTimeline(goals, home, away) {
  const raw = String(goals || "").trim().toUpperCase();
  if (!raw) return null;
  const evs = [];
  for (const tk of raw.split(/[\s,;]+/).filter(Boolean)) {
    const mm = tk.match(/^(\d{1,3})(?:\+\d+)?'?([HA])$/) || tk.match(/^([HA])(\d{1,3})(?:\+\d+)?'?$/);
    if (!mm) return null;
    const minute = isNaN(mm[1]) ? Number(mm[2]) : Number(mm[1]);
    const side   = isNaN(mm[1]) ? mm[1] : mm[2];
    evs.push({ minute, side });
  }
  const h = evs.filter(e => e.side === "H").length;
  const a = evs.filter(e => e.side === "A").length;
  if (h !== home || a !== away) return null;      // timeline doesn't match the final score → don't trust it
  return evs.map((e, i) => ({ ...e, i })).sort((x, y) => x.minute - y.minute || x.i - y.i);
}

// true = the side was n goals ahead at some moment, false = never, null = can't tell (timeline missing)
function sideLedBy(side, n, home, away, goals) {
  const mine = side === "H" ? home : away;
  const opp  = side === "H" ? away : home;
  if (mine - opp >= n) return true;      // finished n+ goals ahead → certainly led by n
  if (mine < n) return false;            // scored fewer than n goals → can never lead by n
  const tl = parseGoalTimeline(goals, home, away);
  if (!tl) return null;
  let diff = 0;
  for (const e of tl) {
    diff += (e.side === side) ? 1 : -1;
    if (diff >= n) return true;
  }
  return false;
}

function evalUP(tip, home, away, goals) {
  const mm = tip.match(/^(\d)UP\s+(1X|X2|12|1|2|X)$/);
  if (!mm) return "pending";
  const n = Number(mm[1]), pick = mm[2];
  const ftOk = {
    "1": home > away, "2": away > home, "X": home === away,
    "1X": home >= away, "X2": away >= home, "12": home !== away
  }[pick];
  if (ftOk) return "win";                                  // normal full-time result already wins
  if (pick === "X") return "lost";                         // draw is settled at full time only
  if (pick === "12" && n === 1 && home + away > 0) return "win"; // any goal puts one team 1 ahead
  const sides = pick === "1" || pick === "1X" ? ["H"] : pick === "2" || pick === "X2" ? ["A"] : ["H", "A"];
  const res = sides.map(sd => sideLedBy(sd, n, home, away, goals));
  if (res.some(r => r === true)) return "win";
  if (res.some(r => r === null)) return "pending";         // needs the Goal Timeline in admin
  return "lost";
}

function evalAtomic(tip, home, away, goals) {
  const total = home + away;

  if (/^\dUP\s/.test(tip)) return evalUP(tip, home, away, goals);

  if (tip.startsWith("QUALIFY")) return null;

  if (tip.startsWith("3W")) {
    const parts = tip.split(" ");
    const side  = parts[1];
    const line  = parseFloat(parts[2]);
    const pick  = parts[3];
    if (isNaN(line) || !pick) return "pending";
    const adjHome = side === "AWAY" ? home : home + line;
    const adjAway = side === "AWAY" ? away + line : away;
    const outcome = adjHome > adjAway ? "1" : adjHome < adjAway ? "2" : "X";
    return outcome === pick ? "win" : "lost";
  }

  if (tip === "HOME" || tip === "1") return home > away ? "win" : "lost";
  if (tip === "AWAY" || tip === "2") return away > home ? "win" : "lost";
  if (tip === "DRAW" || tip === "X") return home === away ? "win" : "lost";
  if (tip === "1X") return home >= away ? "win" : "lost";
  if (tip === "X2") return away >= home ? "win" : "lost";
  if (tip === "12") return home !== away ? "win" : "lost";
  if (tip === "DNB HOME") return home > away ? "win" : home === away ? "void" : "lost";
  if (tip === "DNB AWAY") return away > home ? "win" : home === away ? "void" : "lost";
  if (tip.includes("BTTS") || tip.includes("BOTH")) {
    const both = home > 0 && away > 0;
    if (tip.includes("YES")) return both ? "win" : "lost";
    if (tip.includes("NO"))  return !both ? "win" : "lost";
  }
  if (tip.includes("HOME OVER"))  return home > parseFloat(tip.split(" ").pop()) ? "win" : "lost";
  if (tip.includes("AWAY OVER"))  return away > parseFloat(tip.split(" ").pop()) ? "win" : "lost";
  if (tip.includes("HOME UNDER")) return home < parseFloat(tip.split(" ").pop()) ? "win" : "lost";
  if (tip.includes("AWAY UNDER")) return away < parseFloat(tip.split(" ").pop()) ? "win" : "lost";

  if (tip.includes("GOALS") && /\d+\s*-\s*\d+/.test(tip)) {
    const rangeMatch = tip.match(/(\d+)\s*-\s*(\d+)/);
    const lo = Number(rangeMatch[1]);
    const hi = Number(rangeMatch[2]);
    if (isNaN(lo) || isNaN(hi)) return "pending";
    if (tip.includes("HOME")) return (home >= lo && home <= hi) ? "win" : "lost";
    if (tip.includes("AWAY")) return (away >= lo && away <= hi) ? "win" : "lost";
    return (total >= lo && total <= hi) ? "win" : "lost";
  }

  if (tip.includes("OVER"))  return total > parseFloat(tip.split(" ").pop()) ? "win" : "lost";
  if (tip.includes("UNDER")) return total < parseFloat(tip.split(" ").pop()) ? "win" : "lost";
  if (tip === "ODD")  return total % 2 === 1 ? "win" : "lost";
  if (tip === "EVEN") return total % 2 === 0 ? "win" : "lost";
  if (tip === "HOME CLEAN SHEET") return away === 0 ? "win" : "lost";
  if (tip === "AWAY CLEAN SHEET") return home === 0 ? "win" : "lost";
  if (tip === "HOME WIN TO NIL") return (home > away && away === 0) ? "win" : "lost";
  if (tip === "AWAY WIN TO NIL") return (away > home && home === 0) ? "win" : "lost";
  if (tip.includes("AH")) {
    const line = parseFloat(tip.split(" ").pop());
    if (isNaN(line)) return "pending";
    const diff = tip.includes("AWAY") ? (away - home) : (home - away);
    const adj = diff + line;
    return adj > 0 ? "win" : adj === 0 ? "void" : "lost";
  }
  if (/^\d+-\d+$/.test(tip)) return tip === `${home}-${away}` ? "win" : "lost";
  return null;
}

function combineStatuses(list) {
  if (list.some(s => s === "lost")) return "lost";
  if (list.some(s => s === "postponed")) return "postponed";
  if (list.some(s => s === "pending" || s === null)) return "pending";
  const decisive = list.filter(s => s !== "void");
  if (decisive.length === 0) return "void";
  if (decisive.some(s => s === "lost")) return "lost";
  return "win";
}

function getStatus(m) {
  if (m.ft && m.ft.toUpperCase().trim() === "PP") return "postponed";
  const ov = String(m.resultOverride || "").toLowerCase();
  if (["win", "lost", "void", "pending", "postponed"].includes(ov)) return ov; // admin's manual verdict wins
  if (!m.ft || m.ft === "???" || !m.ft.includes("-")) return "pending";
  const [home, away] = m.ft.split("-").map(Number);
  if (isNaN(home) || isNaN(away)) return "pending";
  const tip = m.tip.toUpperCase().trim();
  const { h1, h2 } = getHalves(m);
  const ftCode = home > away ? "1" : home < away ? "2" : "X";

  if (m.tipType === "htft" || /(^|:)\s*(1|X|2)\s*\/\s*(1|X|2)\s*$/.test(tip)) {
    if (!h1) return "pending";
    const htCode = h1.home > h1.away ? "1" : h1.home < h1.away ? "2" : "X";
    const match = tip.match(/(1|X|2)\s*\/\s*(1|X|2)\s*$/);
    return match ? ((htCode === match[1] && ftCode === match[2]) ? "win" : "lost") : "pending";
  }

  if (tip.includes("QUALIFY")) {
    if (!m.qualified) return "pending";
    const wantHome = tip.includes("HOME");
    return (m.qualified.toUpperCase() === (wantHome ? "HOME" : "AWAY")) ? "win" : "lost";
  }

  if (tip.includes("WIN EITHER HALF")) {
    if (!h1 || !h2) return "pending";
    const isHome = tip.includes("HOME");
    const wonH1 = isHome ? h1.home > h1.away : h1.away > h1.home;
    const wonH2 = isHome ? h2.home > h2.away : h2.away > h2.home;
    return (wonH1 || wonH2) ? "win" : "lost";
  }

  if (tip.startsWith("BTTS 1H")) {
    if (!h1) return "pending";
    const both = h1.home > 0 && h1.away > 0;
    return (tip.includes("YES") ? both : !both) ? "win" : "lost";
  }
  if (tip.startsWith("BTTS 2H")) {
    if (!h2) return "pending";
    const both = h2.home > 0 && h2.away > 0;
    return (tip.includes("YES") ? both : !both) ? "win" : "lost";
  }

  if (tip.startsWith("SCORE BOTH HALVES")) {
    if (!h1 || !h2) return "pending";
    const isHome = tip.includes("HOME");
    const scoredBoth = isHome ? (h1.home > 0 && h2.home > 0) : (h1.away > 0 && h2.away > 0);
    return (tip.includes("YES") ? scoredBoth : !scoredBoth) ? "win" : "lost";
  }

  if (tip.startsWith("WIN BOTH HALVES")) {
    if (!h1 || !h2) return "pending";
    const isHome = tip.includes("HOME");
    const wonH1 = isHome ? h1.home > h1.away : h1.away > h1.home;
    const wonH2 = isHome ? h2.home > h2.away : h2.away > h2.home;
    return (wonH1 && wonH2) ? "win" : "lost";
  }

  if (m.tipType === "corners") {
    const corners = Number(m.corners) || 0;
    const parts = tip.split(" ");
    const line = parseFloat(parts[parts.length - 1]);
    if (isNaN(line)) return "pending";
    if (tip.includes("OVER"))  return corners > line ? "win" : "lost";
    if (tip.includes("UNDER")) return corners < line ? "win" : "lost";
    return "pending";
  }

  if (tip.startsWith("HT ") || tip.startsWith("1H ")) {
    if (!h1) return "pending";
    const inner = tip.replace(/^(HT|1H)\s+/, "");
    return evalAtomic(inner, h1.home, h1.away) ?? "lost";
  }

  if (tip.startsWith("2H ")) {
    if (!h2) return "pending";
    const inner = tip.replace(/^2H\s+/, "");
    return evalAtomic(inner, h2.home, h2.away) ?? "lost";
  }

  if (tip.includes(" & ")) {
    const legs = tip.split(" & ").map(s => s.trim());
    const results = legs.map(leg => {
      if (leg.startsWith("HT ") || leg.startsWith("1H ")) {
        if (!h1) return "pending";
        return evalAtomic(leg.replace(/^(HT|1H)\s+/, ""), h1.home, h1.away) ?? "lost";
      }
      if (leg.startsWith("2H ")) {
        if (!h2) return "pending";
        return evalAtomic(leg.replace(/^2H\s+/, ""), h2.home, h2.away) ?? "lost";
      }
      return evalAtomic(leg.replace(/^DC\s+/, ""), home, away, m.goals) ?? "lost";
    });
    return combineStatuses(results);
  }

  return evalAtomic(tip, home, away, m.goals) ?? "lost";
}

// ════════════════════════════════════════════════════════════════════
// MATCH RENDERING & LIVE LISTENERS
// ════════════════════════════════════════════════════════════════════

function buildMatchTime(dateStr, timeStr) {
  // Stored date/time are EAT (UTC+3): read them as such so every viewer gets the same real instant.
  try {
    const [d, mo, y] = String(dateStr).split(".");
    const tm = /^(\d{1,2}):(\d{2})/.exec(String(timeStr || "00:00").trim());
    if (!tm || !d || !mo || !y) return new Date(NaN);
    return new Date(`${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}T${tm[1].padStart(2, "0")}:${tm[2]}:00+03:00`);
  } catch (e) { return new Date(NaN); }
}

// Kick-off label for a match card. Viewers on EAT see exactly what they always saw (m.time).
// Everybody else sees the same moment on their own clock ("+1" / "-1" when it falls on another day).
function kickoffLabel(m) {
  const raw = (m && m.time) || "--:--";
  try {
    const kt = buildMatchTime(m.date, m.time);
    if (isNaN(kt) || kt.getTimezoneOffset() === -180) return raw;
    const p2 = n => String(n).padStart(2, "0");
    const hhmm = p2(kt.getHours()) + ":" + p2(kt.getMinutes());
    const localDay = kt.getFullYear() * 10000 + (kt.getMonth() + 1) * 100 + kt.getDate();
    const diff = localDay - dmyToNumber(m.date);
    const tag = diff > 0 ? " +1" : diff < 0 ? " -1" : "";
    return hhmm + tag;
  } catch (e) { return raw; }
}

function teamLogoURL(u) {
  // Only plain https image URLs are accepted (tips are written by admin, but never trust a URL blindly).
  return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : "";
}

// One team cell: crest + name. Home = [crest name], Away = [name crest].
// Teams without a crest (or whose image fails to load) get a neat initials badge so every card keeps the same layout.
function teamInitials(name) {
  const w = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((w[0] || "?").charAt(0) + (w[1] ? w[1].charAt(0) : "")).toUpperCase();
}
function teamCellHTML(name, logo, side) {
  const url = teamLogoURL(logo);
  const nameHTML = `<span class="tname">${escapeHtml(name)}</span>`;
  const fb = `<b class="tfb" aria-hidden="true">${escapeHtml(teamInitials(name))}</b>`;
  const crest = url
    ? `<span class="tcrest"><img class="tlogo" src="${escapeHtml(url)}" alt="" width="48" height="48" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('no-img');this.remove()">${fb}</span>`
    : `<span class="tcrest no-img">${fb}</span>`;
  return `<span class="match-team ${side} has-logo">${side === "home" ? crest + nameHTML : nameHTML + crest}</span>`;
}

function splitTeams(matchStr) {
  if (!matchStr) return null;
  const seps = [" vs ", " VS ", " v ", " - ", " – "];
  for (const sep of seps) {
    if (matchStr.includes(sep)) {
      const [home, away] = matchStr.split(sep);
      if (home && away) return { home: home.trim(), away: away.trim() };
    }
  }
  return null;
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}

function buildLeagueLabel(m) {
  const league = (m.league && String(m.league).trim()) ? String(m.league).trim() : "";
  return league;
}

const STATUS_SVG = {
  pending:   `<svg class="mc-ico" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="12.5"/><path d="M16 8.5V16l4.8 3.2"/></svg>`,
  win:       `<svg class="mc-ico" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="14" fill="currentColor"/><path d="M9.5 16.5l4.5 4.5 8.5-9.5" stroke="#1a1a1a" stroke-width="3"/></svg>`,
  lost:      `<svg class="mc-ico" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="14" fill="currentColor"/><path d="M10.5 10.5l11 11M21.5 10.5l-11 11" stroke="#1a1a1a" stroke-width="3"/></svg>`,
  postponed: `<svg class="mc-ico" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="14" fill="currentColor"/><path d="M12.5 10.5v11M19.5 10.5v11" stroke="#1a1a1a" stroke-width="3"/></svg>`,
  void:      `<svg class="mc-ico" viewBox="0 0 32 32" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="16" cy="16" r="14" fill="currentColor"/><path d="M9.5 16h13" stroke="#1a1a1a" stroke-width="3"/></svg>`
};

function buildStatusMark(status) {
  const key = STATUS_SVG[status] ? status : "pending";
  return `<span class="lh-status is-${key}">${STATUS_SVG[key]}</span>`;
}

function buildLeagueHeader(league, timeLabel, status) {
  return `
    <div class="league-header">
      <span class="lh-time">${escapeHtml(timeLabel)}</span>
      <span class="lh-league">${escapeHtml(league)}</span>
      ${buildStatusMark(status)}
    </div>`;
}

function buildVipHeader(timeLabel, status) {
  return `
    <div class="league-header is-vip">
      <span class="lh-time">${escapeHtml(timeLabel)}</span>
      <span class="lh-league">${t('vip_match_label')}</span>
      ${buildStatusMark(status)}
    </div>`;
}

function buildScoreHTML(m, status) {
  const hasFt = m.ft && m.ft !== "???" && m.ft.includes("-");
  if (status === "postponed" && !hasFt) {
    return `<span class="match-score is-postponed">P-P</span>`;
  }
  const txt = hasFt ? String(m.ft).replace(/\s*-\s*/, " - ").trim() : "0 - 0";
  const cls = status === "win" ? "is-win" : status === "lost" ? "is-lost" : "";
  return `<span class="match-score ${cls}">${escapeHtml(txt)}</span>`;
}

function buildTipNote(m) {
  if (m.tipType === "corners" && m.corners) return `<span class="corners-note">corners: ${escapeHtml(m.corners)}</span>`;
  if (m.ht && (m.tipType === "htft" || /HT|1H|\//.test((m.tip||"").toUpperCase()))) {
    return `<span class="corners-note">HT: ${escapeHtml(m.ht)}</span>`;
  }
  return "";
}

document.addEventListener("click", e => {
  const item = e.target.closest(".booking-code-item");
  if (!item) return;
  const code = item.dataset.bcCode;
  if (!code) return;
  navigator.clipboard.writeText(code).then(() => {
    showToast(t('code_copied'));
  }).catch(() => showToast(t('clipboard_error')));
});

function buildRow(m, matchTime, isFree, unlockedFlag = isEliteUnlocked()) {
  const status    = getStatus(m);
  const oddVal    = parseFloat(m.odd) || 1;
  const locked    = !isFree && !unlockedFlag;

  const tipClass = isFree ? "free" : "vip-lock";
  let tipHTML, oddHTML;

  if (locked) {
    tipHTML = `<span class="tip-label vip-premium">${t('tip_premium')}</span>`;
    oddHTML = `<span class="odd-badge dim">•••</span>`;
  } else {
    tipHTML = `<span class="tip-label ${tipClass}">${escapeHtml(humanizeTip(m.tip, m))}</span>${buildTipNote(m)}`;
    oddHTML = `<span class="odd-badge">${escapeHtml(m.odd)}</span>`;
  }

  let teamsHTML;
  const teams = splitTeams(m.match);
  if (locked) {
    const blurredNamesHTML = teams
      ? `<div class="match-teams locked-teams-blur"><span class="match-team home">${escapeHtml(teams.home)}</span><span class="match-vs">VS</span><span class="match-team away">${escapeHtml(teams.away)}</span></div>`
      : `<div class="match-single-name locked-teams-blur">${escapeHtml(m.match)}</div>`;
    teamsHTML = `
      <div class="locked-teams-wrap">
        ${blurredNamesHTML}
        <div class="lock-badge">${t('lock_reveal')}</div>
      </div>`;
  } else if (teams) {
    const scoreHTML = buildScoreHTML(m, status);
    teamsHTML = `
      <div class="match-teams">
        ${teamCellHTML(teams.home, m.homeLogo, "home")}
        ${scoreHTML}
        ${teamCellHTML(teams.away, m.awayLogo, "away")}
      </div>`;
  } else {
    const hasFt = m.ft && m.ft !== "???" && m.ft.includes("-");
    const ftSuffix = hasFt
      ? ` <span style="opacity:.5;font-family:'JetBrains Mono',monospace;">(${escapeHtml(m.ft)})</span>`
      : status === "postponed"
        ? ` <span class="postponed-vs" style="font-family:'JetBrains Mono',monospace;">${t('postponed_flag')}</span>`
        : "";
    teamsHTML = `<div class="match-single-name">${escapeHtml(m.match)}${ftSuffix}</div>`;
  }

  const cardStateClass = locked ? "" : status === "win" ? "is-win" : status === "lost" ? "is-lost" : status === "postponed" ? "is-postponed" : "";
  const codesHTML = "";

  return {
    html: `
    <div class="match-card ${cardStateClass}${locked ? ' is-locked' : ''}" data-mtime="${matchTime.getTime()}" data-status="${locked ? 'locked' : status}">
      <div class="match-body">
        ${teamsHTML}
      </div>
      <div class="match-tip-bar">
        <div>${tipHTML}</div>
        ${oddHTML}
      </div>
      ${codesHTML}
    </div>`,
    status,
    oddVal
  };
}

let latestFreeMatches = [];
let latestVipMatches  = [];
let freeLoaded = false;
let vipLoaded  = false;

let bookingCodes = { free: null, vip: null, single: null, overunder: null, full: null };

const bcPick = (data, field) => (data[field + "BetpawaCode"] || data[field + "SportybetCode"])
  ? { betpawaCode: data[field + "BetpawaCode"] || "", sportybetCode: data[field + "SportybetCode"] || "" }
  : null;

function rerenderBookingCodes() {
  processTodayMatches();
  Object.keys(EXTRA_TIERS).forEach(tier => processExtraTierMatches(tier));
  renderFreeInfo();
  renderEliteInfo();
  Object.keys(EXTRA_TIERS).forEach(tier => renderExtraTierStatus(tier));
}

// Free codes: public doc. VIP codes: vip_booking/{tier}, readable only with a
// live entitlement (enforced by Firestore rules), so listeners are attached
// only while the matching tier is unlocked.
function startBookingCodesListener() {
  onSnapshot(doc(db, "_meta", "bookingCodes"), snap => {
    const data = snap.exists() ? (snap.data() || {}) : {};
    bookingCodes.free = bcPick(data, "free");
    rerenderBookingCodes();
  }, () => { /* ignore transient read errors */ });
  syncVipBookingListeners(true);
}

const vipBookingUnsub = {};
const vipBookingMode  = {};
const VIP_BOOKING_TIERS = {
  vip:       () => isEliteUnlocked(),
  single:    () => isExtraTierUnlocked("single"),
  overunder: () => isExtraTierUnlocked("overunder"),
  full:      () => isExtraTierUnlocked("full"),
};

function syncVipBookingListeners(force) {
  Object.keys(VIP_BOOKING_TIERS).forEach(tier => {
    let want = "off";
    try { want = VIP_BOOKING_TIERS[tier]() ? "on" : "off"; } catch { /* not ready yet */ }
    if (!force && want === vipBookingMode[tier]) return;
    if (vipBookingUnsub[tier]) { vipBookingUnsub[tier](); vipBookingUnsub[tier] = null; }
    vipBookingMode[tier] = want;

    if (want === "off") {
      if (bookingCodes[tier]) { bookingCodes[tier] = null; rerenderBookingCodes(); }
      return;
    }
    vipBookingUnsub[tier] = onSnapshot(doc(db, "vip_booking", tier), snap => {
      bookingCodes[tier] = snap.exists() ? bcPick(snap.data() || {}, tier) : null;
      rerenderBookingCodes();
    }, () => {
      vipBookingUnsub[tier] = null;
      vipBookingMode[tier]  = "error"; // retried on the next status change
      bookingCodes[tier] = null;
    });
  });
}

window.addEventListener("vip-status-changed", () => syncVipBookingListeners(false));
window.addEventListener("vip-access-granted", () => syncVipBookingListeners(true));

function renderGroupedByLeague(builtRows, isVip) {
  if (builtRows.length === 0) return "";
  return builtRows.map(row => {
    const timeLabel = kickoffLabel(row.m);
    if (isVip) {
      if (isEliteUnlocked()) {
        const league = buildLeagueLabel(row.m) || t('other_matches');
        return `
          <div class="league-group">
            ${buildLeagueHeader(league, timeLabel, row.status)}
            <div class="match-list">${row.styledHtml}</div>
          </div>`;
      }
      return `
        <div class="league-group">
          ${buildVipHeader(timeLabel, row.status)}
          <div class="match-list">${row.styledHtml}</div>
        </div>`;
    }
    const league = buildLeagueLabel(row.m) || t('other_matches');
    return `
      <div class="league-group">
        ${buildLeagueHeader(league, timeLabel, row.status)}
        <div class="match-list">${row.styledHtml}</div>
      </div>`;
  }).join("");
}

function processTodayMatches() {
  if (!freeLoaded || !vipLoaded) return;
  if (freeFromServer) trySplashHide();

  const rows = [...latestFreeMatches, ...(isEliteUnlocked() ? latestVipMatches : [])].map(m => ({
    m,
    matchTime: buildMatchTime(m.date, m.time)
  }));

  rows.forEach(({ m, matchTime }) => {
    const diff = matchTime - now();
    if (diff > 0 && diff <= 600000) {
      const isVipOnly = (m.type || "vip") !== "free";
      if (!isVipOnly || isEliteUnlocked()) {
        const key = m.match + m.time;
        if (!notifiedMatches[key]) {
          notifiedMatches[key] = true;
          localStorage.setItem("notifiedMatches", JSON.stringify(notifiedMatches));
          showPopup(t('starting_soon_popup', { match: m.match }));
          addNotification(t('starting_soon_notif', { match: m.match }));
        }
      }
    }
  });

  rows.sort((a, b) => a.matchTime - b.matchTime);

  let stats = { winF:0, lostF:0, pendingF:0, oddsF:1, winV:0, lostV:0, pendingV:0, oddsV:1 };
  let freeStreakCount = 0, vipStreakCount = 0;
  let prevFreeWin = true, prevVipWin = true;
  const freeBuilt = [], vipBuilt = [];

  rows.forEach(({ m, matchTime }, idx) => {
    const isFree = (m.type || "vip") === "free";
    const { html, status, oddVal } = buildRow(m, matchTime, isFree);

    if (!isFree && isEliteUnlocked()) {
      const key = "result_" + m.match + m.time;
      if (status !== "pending" && !notifiedMatches[key]) {
        notifiedMatches[key] = true;
        localStorage.setItem("notifiedMatches", JSON.stringify(notifiedMatches));
        if (status === "win")  addNotification(t('win_notif', { match: m.match }));
        if (status === "lost") addNotification(t('lost_notif', { match: m.match }));
        if (status === "postponed") addNotification(t('postponed_notif', { match: m.match }));
      }
    }

    const styledHtml = html.replace('class="match-card', `style="--i:${idx}" class="match-card`);

    if (isFree) {
      freeBuilt.push({ m, styledHtml, status });
      stats.oddsF *= oddVal;
      if (status === "win")        { stats.winF++; if(prevFreeWin) freeStreakCount++; prevFreeWin=true; }
      else if (status === "lost")  { stats.lostF++; prevFreeWin=false; freeStreakCount=0; }
      else if (status === "void")  { /* refunded — doesn't count toward win/lost */ }
      else                         { stats.pendingF++; }
    } else {
      vipBuilt.push({ m, styledHtml, status });
      stats.oddsV *= oddVal;
      if (status === "win")        { stats.winV++; if(prevVipWin) vipStreakCount++; prevVipWin=true; }
      else if (status === "lost")  { stats.lostV++; prevVipWin=false; vipStreakCount=0; }
      else if (status === "void")  { /* refunded — doesn't count toward win/lost */ }
      else                         { stats.pendingV++; }
    }
  });

  const fTotal = stats.winF + stats.lostF + stats.pendingF;
  const vTotal = stats.winV + stats.lostV + stats.pendingV;

  swapSkeletonForContent(document.getElementById("freeSkeletonRows"));
  swapSkeletonForContent(document.getElementById("vipSkeletonRows"));

  const freeDataEl  = document.getElementById("freeData");
  const vipDataEl   = document.getElementById("vipData");
  const emptyFreeEl = document.getElementById("emptyFree");
  const emptyVipEl  = document.getElementById("emptyVip");

  freeDataEl.innerHTML = renderGroupedByLeague(freeBuilt, false);
  const teaseN = isEliteUnlocked() ? 0 : teaserCount("elite");
  vipDataEl.innerHTML  = isEliteUnlocked()
    ? renderGroupedByLeague(vipBuilt, true)
    : lockedPlaceholderHTML(teaseN);

  if (fTotal > 0) {
    freeDataEl.style.display = "";
    freeDataEl.classList.add("fade-in-block");
    emptyFreeEl.classList.add("hidden");
  } else {
    freeDataEl.style.display = "none";
    emptyFreeEl.classList.remove("hidden");
    emptyFreeEl.classList.add("fade-in-block");
  }
  if (vTotal > 0 || teaseN > 0) {
    vipDataEl.style.display = "";
    vipDataEl.classList.add("fade-in-block");
    emptyVipEl.classList.add("hidden");
  } else {
    vipDataEl.style.display = "none";
    emptyVipEl.classList.remove("hidden");
    emptyVipEl.classList.add("fade-in-block");
  }
  syncLockState();
}

function startFreeMatchesListener() {
  const todayFreeQuery = query(collection(db, "matches_free"), where("date", "==", date));
  onSnapshot(todayFreeQuery, { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache) freeFromServer = true;
    latestFreeMatches = [];
    snapshot.forEach(docSnap => latestFreeMatches.push({ ...docSnap.data(), type: "free" }));
    freeLoaded = true;
    hideLoadError();
    processTodayMatches();
  }, err => {
    // Display only: explain the failure and offer a retry. Data flow is unchanged.
    console.warn("Free matches listener error:", err.code || err.message);
    showLoadError("freeSkeletonRows", startFreeMatchesListener);
  });
}

// Load-failure panel with retry (presentation only; retry re-runs the same listener).
function showLoadError(skeletonId, retryFn) {
  const sk = document.getElementById(skeletonId);
  if (!sk) return;
  sk.style.display = "block"; sk.style.opacity = "1";
  sk.innerHTML = '<div class="load-error" role="alert"><p class="le-title">Couldn\u2019t load matches</p><p class="le-sub">Check your connection and try again.</p><button type="button" class="le-retry">Try again</button></div>';
  const btn = sk.querySelector(".le-retry");
  btn.addEventListener("click", () => { sk.innerHTML = skeletonHtml(); retryFn(); });
}
function hideLoadError() {
  document.querySelectorAll(".load-error").forEach(el => { const p = el.parentElement; if (p) p.style.display = "none"; });
}

let vipMatchesUnsub  = null;
let vipListenerMode  = null;

function syncVipMatchesListener(force) {
  const want = isEliteUnlocked() ? "on" : "off";
  if (!force && want === vipListenerMode) return;
  if (vipMatchesUnsub) { vipMatchesUnsub(); vipMatchesUnsub = null; }
  vipListenerMode = want;

  if (want === "off") {
    latestVipMatches = [];
    vipLoaded = true;
    processTodayMatches();
    return;
  }
  const todayVipQuery = query(collection(db, "matches_vip"), where("date", "==", date));
  vipMatchesUnsub = onSnapshot(todayVipQuery, snapshot => {
    latestVipMatches = [];
    snapshot.forEach(docSnap => latestVipMatches.push({ ...docSnap.data(), type: "vip" }));
    vipLoaded = true;
    processTodayMatches();
  }, () => {
    vipMatchesUnsub = null;
    vipListenerMode = "error"; // retried on the next status change
    latestVipMatches = [];
    vipLoaded = true;
    processTodayMatches();
  });
}

function startVipMatchesListener() { syncVipMatchesListener(true); }

window.addEventListener("vip-status-changed", () => {
  syncVipMatchesListener(false);
  ["single", "overunder"].forEach(tr => syncExtraTierListener(tr, false));
});
window.addEventListener("vip-access-granted", () => {
  syncVipMatchesListener(true);
  ["single", "overunder"].forEach(tr => syncExtraTierListener(tr, true));
});

window.addEventListener("vip-status-changed", () => { processTodayMatches(); checkVipLossMessage(); syncLockState(); });

// ════════════════════════════════════════════════════════════════════
// HISTORY — loaded on demand
// ════════════════════════════════════════════════════════════════════

let latestFreeAll = null;
let latestVipAll  = null;
let latestSingleAll = null;
let latestOverunderAll = null;

let freeHistGroups = {}, vipHistGroups = {}, singleHistGroups = {}, overunderHistGroups = {};
let freeHistDates  = [], vipHistDates  = [], singleHistDates  = [], overunderHistDates  = [];

function sortDatesDesc(groups) {
  const toISO = d => d.split(".").reverse().join("-");
  return Object.keys(groups).sort((a, b) => new Date(toISO(b)) - new Date(toISO(a)));
}

function buildHistoryCard(m, isFree) {
  const status = getStatus(m);
  const tipClass = isFree ? "free" : "vip-lock";
  const teams = splitTeams(m.match);
  const hasFt = m.ft && m.ft !== "???" && m.ft.includes("-");

  let teamsHTML;
  if (teams) {
    const scoreHTML = buildScoreHTML(m, status);
    teamsHTML = `
      <div class="match-teams">
        ${teamCellHTML(teams.home, m.homeLogo, "home")}
        ${scoreHTML}
        ${teamCellHTML(teams.away, m.awayLogo, "away")}
      </div>`;
  } else {
    const ftSuffix = hasFt
      ? ` <span style="opacity:.5;font-family:'JetBrains Mono',monospace;">(${escapeHtml(m.ft)})</span>`
      : status === "postponed"
        ? ` <span class="postponed-vs" style="font-family:'JetBrains Mono',monospace;">${t('postponed_flag')}</span>`
        : "";
    teamsHTML = `<div class="match-single-name">${escapeHtml(m.match)}${ftSuffix}</div>`;
  }

  return `
    <div class="match-card ${status === 'win' ? 'is-win' : status === 'lost' ? 'is-lost' : status === 'postponed' ? 'is-postponed' : ''}">
      <div class="match-body">${teamsHTML}</div>
      <div class="match-tip-bar">
        <div>
          <span class="tip-label ${tipClass}">${escapeHtml(humanizeTip(m.tip, m))}</span>
          ${buildTipNote(m)}
        </div>
        <span class="odd-badge">${escapeHtml(m.odd)}</span>
      </div>
    </div>`;
}

const HIST_CHIPS = ["free", "elite", "single", "overunder"];
function histChipsHTML(active) {
  return `<div class="hist-chips" role="tablist">` + HIST_CHIPS.map(k =>
    `<button type="button" role="tab" class="hist-chip${k === active ? " is-on" : ""}" aria-selected="${k === active}" onclick="histSwitch('${k}')">${t('hist_chip_' + k)}</button>`
  ).join("") + `</div>`;
}
// Won / lost over the last 7 days (today's pending tips are not part of history).
function histSummaryHTML() {
  return `<div class="hist-summary"><span>Last 7 days results</span></div>`;
}

window.histSwitch = function(tier) {
  currentCat = tier;
  window.showCatHistory();
};

const histPage = {};
window.histGo = function(type, step) {
  histPage[type] = Math.max(0, (histPage[type] || 0) + step);
  renderHistoryPage(type);
  scrollMainTop({ top: 0, behavior: "instant" });
};

function renderHistoryPage(type) {
  const isFree   = type === "free";
  const groupsByType = { free: freeHistGroups, elite: vipHistGroups, single: singleHistGroups, overunder: overunderHistGroups };
  const datesByType  = { free: freeHistDates,  elite: vipHistDates,  single: singleHistDates,  overunder: overunderHistDates };
  const targetIdByType = { free: "historyFree", elite: "historyVip", single: "historySingle", overunder: "historyOverunder" };

  const groups   = groupsByType[type];
  const dates    = datesByType[type];
  const targetEl = document.getElementById(targetIdByType[type]);
  if (!targetEl) return;

  if (dates.length === 0) {
    renderWithFade(targetEl, `${histChipsHTML(type)}<div class="empty-state"><h3>${t('empty_hist_title')}</h3><p>${t('empty_hist_sub')}</p></div>`);
    return;
  }

  // Ukurasa mmoja = siku moja
  const page = Math.min(histPage[type] || 0, dates.length - 1);
  histPage[type] = page;
  const daysHTML = dates.slice(page, page + 1).map(d => {
    const matches = groups[d];
    const cards = matches.map(m => `
      <div class="league-group">
        ${buildLeagueHeader(buildLeagueLabel(m) || t('other_matches'), kickoffLabel(m), getStatus(m))}
        <div class="match-list">${buildHistoryCard(m, isFree)}</div>
      </div>`).join("");
    return `<div class="date-group"><span class="dg-date">${d}</span><span class="dg-count">${matches.length} ${t('hist_tips')}</span></div>${cards}`;
  }).join("");
  const pager = `<div class="hist-pager">
    <button type="button" onclick="histGo('${type}',-1)" ${page === 0 ? "disabled" : ""}>&#8249; Prev Page</button>
    <button type="button" onclick="histGo('${type}',1)" ${page >= dates.length - 1 ? "disabled" : ""}>Next Page &#8250;</button></div>`;

  renderWithFade(targetEl, `
    ${histChipsHTML(type)}
    ${histSummaryHTML(groups)}
    ${daysHTML}
    ${pager}`);
}

function processHistory() {
  if (!latestFreeAll || !latestVipAll) return;

  const freeGroups = {}, vipGroups = {}, singleGroups = {}, overunderGroups = {};
  const RANGE = new Set(pastDateStrings(HIST_DAYS));

  latestFreeAll.forEach(docSnap => {
    const m = docSnap.data();
    if (m.date === date) return;
    if (!RANGE.has(m.date)) return;
    if (!freeGroups[m.date]) freeGroups[m.date] = [];
    freeGroups[m.date].push(m);
  });

  latestVipAll.forEach(docSnap => {
    const m = docSnap.data();
    if (m.date === date) return;
    if (!RANGE.has(m.date)) return;
    if (!vipGroups[m.date]) vipGroups[m.date] = [];
    vipGroups[m.date].push(m);
  });

  (latestSingleAll || []).forEach(docSnap => {
    const m = docSnap.data();
    if (m.date === date) return;
    if (!RANGE.has(m.date)) return;
    if (!singleGroups[m.date]) singleGroups[m.date] = [];
    singleGroups[m.date].push(m);
  });

  (latestOverunderAll || []).forEach(docSnap => {
    const m = docSnap.data();
    if (m.date === date) return;
    if (!RANGE.has(m.date)) return;
    if (!overunderGroups[m.date]) overunderGroups[m.date] = [];
    overunderGroups[m.date].push(m);
  });

  freeHistGroups = freeGroups;
  vipHistGroups  = vipGroups;
  singleHistGroups = singleGroups;
  overunderHistGroups = overunderGroups;
  freeHistDates  = sortDatesDesc(freeGroups);
  vipHistDates   = sortDatesDesc(vipGroups);
  singleHistDates = sortDatesDesc(singleGroups);
  overunderHistDates = sortDatesDesc(overunderGroups);

  renderHistoryPage("free");
  renderHistoryPage("elite");
  renderHistoryPage("single");
  renderHistoryPage("overunder");
}

// ── History: loaded ON DEMAND, only the last HIST_DAYS days, cached 10 min ──
// Before, every app start opened 4 live listeners on the WHOLE collections,
// so each visit re-read every match ever stored (and it grew every day).
const HIST_DAYS = 7;                   // last 7 EAT days (Firestore "in" allows at most 30 values)
const HIST_CACHE_MS = 60 * 1000;      // history refreshes at most once a minute
let histLoadedAt = 0;
let histLoading  = null;

function pastDateStrings(n) {
  const out = [];
  for (let i = 1; i <= n; i++) out.push(eatDateString(-i));   // previous EAT calendar days
  return out;
}

window.ensureHistoryLoaded = function(force) {
  if (!date) return Promise.resolve();
  if (!force && histLoadedAt && Date.now() - histLoadedAt < HIST_CACHE_MS) return Promise.resolve();
  if (histLoading) return histLoading;

  const dates = pastDateStrings(HIST_DAYS);
  const load = (col) =>
    getDocs(query(collection(db, col), where("date", "in", dates))).then(s => s.docs);

  histLoading = Promise.all([
    load("matches_free"),
    load("matches_vip_history"),
    load(EXTRA_TIERS.single.matchesCol + "_history"),
    load(EXTRA_TIERS.overunder.matchesCol + "_history")
  ]).then(([f, v, s, o]) => {
    latestFreeAll = f; latestVipAll = v; latestSingleAll = s; latestOverunderAll = o;
    histLoadedAt = Date.now();
    processHistory();
  }).catch(e => {
    console.error("history load failed:", e && e.code, e && e.message);
  }).finally(() => { histLoading = null; });

  return histLoading;
};

// When the app comes back to the foreground, make the next History open fetch fresh data.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") histLoadedAt = 0;
});

// ════════════════════════════════════════════════════════════════════
// APP BOOTSTRAP
// ════════════════════════════════════════════════════════════════════

async function initApp() {
  applyStaticTranslations();
  await checkGoogleRedirectResult();
  initAuthListener();
}

// Let the browser paint / handle touches between start-up steps, so opening the app stays smooth.
const nextIdle = () => new Promise(r =>
  (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 300 }) : setTimeout(r, 16)));

let appStarting = false;
async function startAppForUser() {
  if (appStarting) return; // already starting (start-up is spread over a few frames)
  appStarting = true;
  // 1) Only what the first screen needs
  computeDateFromNow(); // device clock first so the page shows immediately
  syncServerTime().then(computeDateFromNow); // refine in background; rollover watcher reloads if the day differs
  startDateRolloverWatcher();
  startBlockedWatcher();
  if (!isGuestAccount) startDeviceResetWatcher();
  renderFreeInfo();
  startFreeMatchesListener();

  // 2) VIP, right after the first frame
  await nextIdle();
  startVipTeaserListener();
  startVipMatchesListener();
  startVipExpirySafetyNet();
  initVipCode();                                            // guests: only draws the locked state

  // 3) Everything else, in the next idle slot
  await nextIdle();
  startBookingCodesListener();
  startVipLossMessageListener();
  startExtraTierListener("single");
  startExtraTierListener("overunder");
  initExtraTier("single");
  initExtraTier("overunder");
  initExtraTier("full"); // no startExtraTierListener ? Full Package has no matches of its own (guests: locked state only)
  restoreVipFromServer();   // new device / cleared data: bring back the VIP the account already paid for

  await nextIdle();
  await trackVisit();
  startVisitorHeartbeat();
  updateAccountUI();
  appInitialized = true;
  scrollMainTop({ top: 0, behavior: "instant" });
}

document.addEventListener("keydown", e => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const el = e.target.closest('[role="button"]');
  if (!el) return;
  e.preventDefault();
  el.click();
});

initApp();

history.replaceState({ v: "home" }, "");
document.body.classList.add("home-active");

// ════════════════════════════════════════════════════════════════════
// LAYOUT, HOME SWIPE & CONSENT
// ════════════════════════════════════════════════════════════════════

// keep --topbar-h in sync so the category bar sits right under the header
(function syncTopbarHeight() {
  const tb=document.querySelector(".topbar");
  if(!tb||!window.ResizeObserver) return;
  new ResizeObserver(()=>document.documentElement.style.setProperty("--topbar-h",tb.offsetHeight+"px")).observe(tb);
})();

// ── HOME swipe: finger-following slide between Free ⇄ VIP ─────────────
(function initHomeSwipe() {
  const home  = document.getElementById("homeSection");
  const pager = document.getElementById("hmPager");
  const track = document.getElementById("hmTrack");
  const gFree = document.getElementById("hmGridFree");
  const gVip  = document.getElementById("hmGridVip");
  if (!home || !pager || !track || !gFree || !gVip) return;

  const SETTLE = "transform .4s cubic-bezier(.22,.8,.28,1)";
  const pill   = document.getElementById("hmPill");
  const btnFree = document.getElementById("hmBtnFree");
  const btnVip  = document.getElementById("hmBtnVip");
  const isVipMode = () => document.getElementById("hmToggle")?.getAttribute("data-mode") === "vip";

  let pw = 1;                 // pager width, measured once per drag
  let raf = 0, nextX = 0;     // paint at most once per frame
  let litVip = null;          // which label is currently highlighted
  // where the track visually is right now (also mid-slide), so a new touch can take over without a jump
  const curX = () => { try { return new DOMMatrixReadOnly(getComputedStyle(track).transform).m41 || 0; } catch (e) { return isVipMode() ? -(pager.offsetWidth || 0) : 0; } };

  function light(vip) {       // label colours only (the green pill is a separate sliding element)
    if (litVip === vip) return;
    litVip = vip;
    btnFree?.classList.toggle("is-on", !vip);
    btnVip?.classList.toggle("is-on", vip);
  }
  function paint(x) {         // track + pill move together, transform only (GPU, no layout)
    track.style.transform = "translate3d(" + x + "px,0,0)";
    const p = Math.min(1, Math.max(0, -x / pw));
    if (pill) pill.style.transform = "translate3d(" + (p * 100) + "%,0,0)";
    light(p > 0.5);
  }
  function position(animate) {
    const vip = isVipMode();
    const tr = animate ? SETTLE : "none";
    track.style.transition = tr;
    track.style.transform = vip ? "translate3d(-100%,0,0)" : "translate3d(0,0,0)";
    if (pill) { pill.style.transition = tr; pill.style.transform = vip ? "translate3d(100%,0,0)" : "translate3d(0,0,0)"; }
    light(vip);
    gFree.inert = vip;   // off-screen side can't be tapped / tabbed into
    gVip.inert  = !vip;
  }

  // Any mode change (toggle buttons, back from a category, swipe) slides smoothly
  syncHomePager = position;
  position(false);

  let sx = 0, sy = 0, st = 0, dx = 0, startX = 0, dragging = false, state = "idle"; // idle | pending | drag | ignore

  home.addEventListener("touchstart", e => {
    if (e.touches.length !== 1) { state = "ignore"; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now(); dx = 0; dragging = false;
    state = "pending";
  }, { passive: true });

  home.addEventListener("touchmove", e => {
    if (state === "ignore" || state === "idle") return;
    const t = e.touches[0];
    const mx = t.clientX - sx, my = t.clientY - sy;
    if (state === "pending") {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      state = Math.abs(mx) > Math.abs(my) ? "drag" : "ignore";
      if (state === "ignore") return;
    }
    if (!dragging) {   // drag starts: freeze track + pill exactly where they are, then follow the finger
      dragging = true; pw = pager.offsetWidth || 1; startX = curX();
      home.classList.add("is-swiping");
      track.style.transition = "none";
      if (pill) pill.style.transition = "none";
      paint(startX);
    }
    dx = mx;
    let x = startX + dx;
    // rubber-band at the edges (can't go left of Free or right of VIP)
    if (x > 0)   x = x * 0.25;
    if (x < -pw) x = -pw + (x + pw) * 0.25;
    nextX = x;
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(nextX); });
  }, { passive: true });

  function finish() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    home.classList.remove("is-swiping");
    if (state !== "drag") { state = "idle"; return; }
    state = "idle"; dragging = false;
    const w = pw;
    const dt = Math.max(1, Date.now() - st);
    const v = dx / dt;                                  // px per ms
    const passed = Math.abs(dx) > w * 0.25 || (Math.abs(v) > 0.45 && Math.abs(dx) > 30);
    const vip = isVipMode();
    let target = vip ? "vip" : "free";
    if (passed) target = dx < 0 ? "vip" : "free";
    if (target !== (vip ? "vip" : "free")) window.setHomeMode(target); // slides + updates buttons
    else position(true);                                 // not far enough -> glide back
  }
  home.addEventListener("touchend", finish, { passive: true });
  home.addEventListener("touchcancel", finish, { passive: true });
})();


// ---- Terms / Privacy consent (remembered on this device) ----
window.saveAuthConsent = function(on) {
  try { on ? localStorage.setItem("bm_terms_ok", "1") : localStorage.removeItem("bm_terms_ok"); } catch {}
  document.getElementById("authConsent")?.classList.remove("shake");
  if (on) setFieldError("Consent", "");
};
(function initAuthConsent() {
  const chk = document.getElementById("authConsentChk");
  if (!chk) return;
  try { chk.checked = localStorage.getItem("bm_terms_ok") === "1"; } catch {}
})();
