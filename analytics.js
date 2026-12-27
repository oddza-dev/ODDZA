/* ==========================================================================
   ODDZA — Analytics (Google Analytics via Firebase) + consent banner
   --------------------------------------------------------------------------
   - Nothing is tracked until the visitor taps "Accept".
   - After "Accept", basic device info (country, device, OS, browser, source) is saved
     into that visitor's own record (analytics_visitors/<uid>.cookieData) for the admin panel.
   - Choice is remembered on the device (localStorage key below).
   - Does not touch login, Firestore, VIP, payments or any other feature.
   - To re-open the choice later:  window.oddzaCookieSettings()
   ========================================================================== */
import { getApps } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";
import { getFirestore, doc, setDoc, deleteField } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-firestore.js";

const KEY = "oddza_analytics_consent";          // "granted" | "denied"
const SDK = "https://www.gstatic.com/firebasejs/12.12.1/";
const MEASUREMENT_ID = "G-1M0H58GZ95";            // same id as in app.js firebaseConfig
let analytics = null;

const getChoice = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
const setChoice = (v) => { try { localStorage.setItem(KEY, v); } catch (e) { /* ignore */ } };

async function waitForApp() {
  for (let i = 0; i < 80; i++) {                  // wait up to ~20s for app.js to create the Firebase app
    const apps = getApps();
    if (apps.length) return apps[0];
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

async function enableAnalytics() {
  startUsage();
  recordChoice(true);                              // save device info for the admin panel (own try/catch)
  try {
    window["ga-disable-" + MEASUREMENT_ID] = false;
    const app = await waitForApp();
    if (!app) return;
    const mod = await import(SDK + "firebase-analytics.js");
    if (!(await mod.isSupported())) return;
    if (!analytics) analytics = mod.getAnalytics(app);
    mod.setAnalyticsCollectionEnabled(analytics, true);
  } catch (e) { /* analytics must never break the app */ }
}

async function disableAnalytics() {
  window["ga-disable-" + MEASUREMENT_ID] = true;
  try {
    if (analytics) {
      const mod = await import(SDK + "firebase-analytics.js");
      mod.setAnalyticsCollectionEnabled(analytics, false);
    }
  } catch (e) { /* ignore */ }
}


/* ------------------- Device info (only after "Accept") ------------------- */
// <parse>
const TZ_COUNTRY = {
  "Africa/Dar_es_Salaam":"TZ","Africa/Nairobi":"KE","Africa/Kampala":"UG","Africa/Kigali":"RW","Africa/Bujumbura":"BI",
  "Africa/Lusaka":"ZM","Africa/Harare":"ZW","Africa/Maputo":"MZ","Africa/Blantyre":"MW","Africa/Lagos":"NG","Africa/Accra":"GH",
  "Africa/Johannesburg":"ZA","Africa/Kinshasa":"CD","Africa/Lubumbashi":"CD","Africa/Addis_Ababa":"ET","Africa/Mogadishu":"SO",
  "Africa/Juba":"SS","Africa/Khartoum":"SD","Africa/Djibouti":"DJ","Africa/Luanda":"AO","Africa/Gaborone":"BW","Africa/Windhoek":"NA",
  "Africa/Cairo":"EG","Africa/Algiers":"DZ","Africa/Tunis":"TN","Africa/Casablanca":"MA","Africa/Abidjan":"CI","Africa/Dakar":"SN",
  "Indian/Comoro":"KM","Indian/Mayotte":"YT","Indian/Antananarivo":"MG","Indian/Mauritius":"MU",
  "Asia/Dubai":"AE","Asia/Riyadh":"SA","Asia/Qatar":"QA","Asia/Kolkata":"IN","Asia/Calcutta":"IN","Asia/Karachi":"PK","Asia/Shanghai":"CN",
  "Europe/London":"GB","Europe/Paris":"FR","Europe/Berlin":"DE","Europe/Madrid":"ES","Europe/Rome":"IT","Europe/Amsterdam":"NL",
  "America/New_York":"US","America/Chicago":"US","America/Denver":"US","America/Los_Angeles":"US","America/Toronto":"CA",
  "Australia/Sydney":"AU","Australia/Melbourne":"AU"
};

function guessCountry(tz, lang) {
  if (TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
  const m = /[-_]([A-Za-z]{2})\b/.exec(lang || "");
  return m ? m[1].toUpperCase() : "";
}

function parseUA(ua, isNativeApp) {
  ua = ua || "";
  let deviceType = "desktop";
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) deviceType = "tablet";
  else if (/Mobi|iPhone|iPod|Android/i.test(ua)) deviceType = "mobile";

  let os = "Other";
  if (/Android/i.test(ua)) { const v = /Android\s([\d.]+)/i.exec(ua); os = "Android" + (v ? " " + v[1].split(".")[0] : ""); }
  else if (/iPhone|iPad|iPod/i.test(ua)) { const v = /OS\s(\d+)[_\d]*/i.exec(ua); os = "iOS" + (v ? " " + v[1] : ""); }
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/CrOS/i.test(ua)) os = "ChromeOS";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "Other";
  if (isNativeApp) browser = "ODDZA Android app";
  else if (/; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/[\d.]+/i.test(ua) && /Chrome\//i.test(ua))) browser = "Android WebView";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/Edg(e|A|iOS)?\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/UCBrowser/i.test(ua)) browser = "UC Browser";
  else if (/Firefox|FxiOS/i.test(ua)) browser = "Firefox";
  else if (/Chrome|CriOS/i.test(ua)) browser = "Chrome";
  else if (/Safari/i.test(ua)) browser = "Safari";

  let model = "";
  const mm = /Android\s[\d.]+;\s([^;)]+?)(?:\sBuild|\))/i.exec(ua);
  if (mm && mm[1] && mm[1].trim().length > 1 && !/^(K|Mobile|Linux)$/i.test(mm[1].trim())) model = mm[1].trim();
  else if (/iPhone/i.test(ua)) model = "iPhone";
  else if (/iPad/i.test(ua)) model = "iPad";
  return { deviceType, os, browser, model };
}

function sourceFromReferrer(ref, search) {
  const q = /[?&]utm_source=([^&#]+)/i.exec(search || "");
  if (q) return decodeURIComponent(q[1]).toLowerCase().slice(0, 40);
  ref = ref || "";
  if (!ref) return "direct";
  if (/^android-app:\/\//i.test(ref)) {
    if (/whatsapp/i.test(ref)) return "whatsapp";
    if (/telegram/i.test(ref)) return "telegram";
    if (/instagram/i.test(ref)) return "instagram";
    if (/facebook|katana/i.test(ref)) return "facebook";
    if (/tiktok|musically/i.test(ref)) return "tiktok";
    if (/google\.android\.googlequicksearchbox/i.test(ref)) return "google";
    return "android-app";
  }
  let host = "";
  try { host = new URL(ref).hostname.replace(/^www\./, "").toLowerCase(); } catch (e) { return "other"; }
  if (/(^|\.)oddzatips\.com$/.test(host)) return "direct";
  if (/(^|\.)google\./.test(host)) return "google";
  if (/bing\.com|duckduckgo\.com|yahoo\.com/.test(host)) return host.split(".")[0];
  if (/(^|\.)(facebook\.com|fb\.com|l\.facebook\.com|lm\.facebook\.com)$/.test(host)) return "facebook";
  if (/instagram\.com/.test(host)) return "instagram";
  if (/(^|\.)(t\.co|twitter\.com|x\.com)$/.test(host)) return "x/twitter";
  if (/(^|\.)(t\.me|telegram\.org|web\.telegram\.org)$/.test(host)) return "telegram";
  if (/whatsapp\.com|wa\.me/.test(host)) return "whatsapp";
  if (/tiktok\.com/.test(host)) return "tiktok";
  if (/youtube\.com|youtu\.be/.test(host)) return "youtube";
  return host.slice(0, 40);
}
// </parse>

/* ------------------- Usage (only after "Accept") ------------------- */
const readNum = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch (e) { return 0; } };
const write = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } };

function deviceId() {                              // random id for this browser; stays after logout
  try {
    let id = localStorage.getItem("oddza_device_id");
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      localStorage.setItem("oddza_device_id", id);
    }
    return id;
  } catch (e) { return ""; }
}

let usageStarted = false;
function startUsage() {
  if (usageStarted) return;
  usageStarted = true;
  const touch = () => {                            // a new session = 30+ minutes away
    const now = Date.now();
    if (now - readNum("oddza_last_active") > 30 * 60000) write("oddza_sessions", readNum("oddza_sessions") + 1);
    write("oddza_last_active", now);
  };
  touch();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") touch(); });
  setInterval(() => {
    if (document.visibilityState !== "visible") return;
    write("oddza_minutes", readNum("oddza_minutes") + 1);
    write("oddza_last_active", Date.now());
  }, 60000);
}

async function collectInfo() {
  const nav = navigator;
  const nativeApp = !!window.AndroidBridge;
  const info = parseUA(nav.userAgent, nativeApp);
  try {                                            // newer Chrome hides the phone model in the UA string
    if (!info.model && nav.userAgentData && nav.userAgentData.getHighEntropyValues) {
      const h = await nav.userAgentData.getHighEntropyValues(["model"]);
      if (h && h.model && h.model.length > 1) info.model = String(h.model).slice(0, 40);
    }
  } catch (e) { /* ignore */ }
  let tz = "";
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* ignore */ }
  const lang = nav.language || "";
  let mode = "browser";
  try {
    if (nativeApp) mode = "android-app";
    else if (window.matchMedia && (matchMedia("(display-mode: standalone)").matches || nav.standalone)) mode = "installed-pwa";
  } catch (e) { /* ignore */ }
  const source = sourceFromReferrer(document.referrer, location.search);
  let firstSource = source;
  try {
    const stored = localStorage.getItem("oddza_first_source");
    if (stored) firstSource = stored; else localStorage.setItem("oddza_first_source", source);
  } catch (e) { /* ignore */ }
  const clip = (v, n) => String(v == null ? "" : v).slice(0, n);   // same limits as the Firestore rules
  return {
    country: clip(guessCountry(tz, lang), 8),
    timezone: clip(tz, 64),
    deviceType: clip(info.deviceType, 20),
    model: clip(info.model, 60),
    os: clip(info.os, 30),
    browser: clip(info.browser, 40),
    mode: clip(mode, 20),
    screen: clip((screen.width || 0) + "x" + (screen.height || 0), 20),
    language: clip(lang, 20),
    source: clip(source, 60),
    firstSource: clip(firstSource, 60),
    updatedAt: new Date().toISOString(),
    deviceId: clip(deviceId(), 40),
    sessions: readNum("oddza_sessions"),
    minutes: readNum("oddza_minutes"),
    network: clip(nav.connection && nav.connection.effectiveType, 10),
    push: clip(window.Notification ? Notification.permission : "", 10)
  };
}

let profileTried = false;
async function saveProfile(app, uid) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    const k = "oddza_cd_" + uid;
    let last = null; try { last = localStorage.getItem(k); } catch (e) { /* ignore */ }
    if (last === day) return;                                    // at most one write per day per device
    const db = getFirestore(app);                                 // same instance app.js created
    await setDoc(doc(db, "analytics_visitors", uid),
      { consent: true, consentAt: new Date().toISOString(), cookieData: await collectInfo() },
      { merge: true });
    try { localStorage.setItem(k, day); localStorage.removeItem("oddza_cd_err"); } catch (e) { /* ignore */ }
  } catch (e) {
    // never break the app; keep the reason so it can be diagnosed (e.g. Firestore rules refusing the write)
    try { localStorage.setItem("oddza_cd_err", String((e && (e.code || e.message)) || e).slice(0, 120)); } catch (_) { /* ignore */ }
    console.warn("[ODDZA] cookie info not saved:", (e && (e.code || e.message)) || e);
  }
}

async function withUser(fn) {
  const app = await waitForApp();
  if (!app) return;
  const auth = getAuth(app);
  const unsub = onAuthStateChanged(auth, (u) => { if (u && u.uid) { try { unsub(); } catch (e) { /* ignore */ } fn(app, u.uid); } });
}

function recordChoice(granted) {
  withUser(async (app, uid) => {
    try {
      if (granted) { await saveProfile(app, uid); return; }
      const db = getFirestore(app);
      await setDoc(doc(db, "analytics_visitors", uid), { consent: false, cookieData: deleteField() }, { merge: true });
      try { localStorage.removeItem("oddza_cd_" + uid); } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  });
}

/* ------------------------------ Banner ---------------------------------- */
function injectStyles() {
  if (document.getElementById("oddzaConsentCss")) return;
  const st = document.createElement("style");
  st.id = "oddzaConsentCss";
  st.textContent =
    "#oddzaConsent{--cb-bg:#1d2127;--cb-fg:#e8ecf2;--cb-mute:#a7b0bd;--cb-line:rgba(224,232,248,.12);--cb-accent:#22c58b;--cb-accent-fg:#06281c;" +
    "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:99990;max-width:480px;margin:0 auto;" +
    "background:var(--cb-bg);color:var(--cb-fg);border:1px solid var(--cb-line);border-radius:16px;padding:14px 16px;" +
    "box-shadow:0 18px 40px -16px rgba(0,0,0,.6);font:14px/1.45 Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
    "transform:translateY(24px);opacity:0;transition:transform .35s cubic-bezier(.22,.8,.28,1),opacity .35s}" +
    "#oddzaConsent.show{transform:none;opacity:1}" +
    "#oddzaConsent p{margin:0 0 12px}#oddzaConsent small{display:block;color:var(--cb-mute);margin-top:2px}" +
    "#oddzaConsent a{color:var(--cb-accent);text-decoration:underline}" +
    "#oddzaConsent .cb-row{display:flex;gap:10px}" +
    "#oddzaConsent button{flex:1;min-height:44px;border-radius:12px;font:600 15px Inter,system-ui,sans-serif;cursor:pointer;border:1px solid var(--cb-line);background:transparent;color:var(--cb-fg)}" +
    "#oddzaConsent button.cb-yes{background:var(--cb-accent);border-color:var(--cb-accent);color:var(--cb-accent-fg)}" +
    "@media (prefers-color-scheme:light){#oddzaConsent{--cb-bg:#ffffff;--cb-fg:#15181c;--cb-mute:#5c6673;--cb-line:rgba(21,24,28,.14);--cb-accent:#0f9d6b;--cb-accent-fg:#ffffff;box-shadow:0 18px 40px -16px rgba(0,0,0,.25)}}" +
    "@media (prefers-reduced-motion:reduce){#oddzaConsent{transition:none}}";
  document.head.appendChild(st);
}

function closeBanner(el) {
  el.classList.remove("show");
  setTimeout(() => { try { el.remove(); } catch (e) { /* ignore */ } }, 400);
}

function showBanner() {
  if (document.getElementById("oddzaConsent")) return;
  injectStyles();
  const box = document.createElement("div");
  box.id = "oddzaConsent";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Cookies");

  const p = document.createElement("p");
  p.textContent = "We use analytics cookies and basic device and app usage info (country, device, browser, visits, time in app) to improve ODDZA. ";
  const link = document.createElement("a");
  link.href = "privacy.html";
  link.textContent = "Privacy Policy";
  p.appendChild(link);

  const row = document.createElement("div");
  row.className = "cb-row";
  const yes = document.createElement("button");
  yes.type = "button";
  yes.className = "cb-yes";
  yes.textContent = "Accept";

  yes.addEventListener("click", () => { setChoice("granted"); enableAnalytics(); closeBanner(box); });

  row.appendChild(yes);
  box.appendChild(p);
  box.appendChild(row);
  document.body.appendChild(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add("show")));
}

window.oddzaCookieSettings = showBanner;

/* ------------------------------ Start-up -------------------------------- */
function start() {
  const choice = getChoice();
  if (choice === "granted") { setTimeout(enableAnalytics, 3000); }       // after the app has opened
  else if (choice === "denied") { window["ga-disable-" + MEASUREMENT_ID] = true; }
  else { setTimeout(showBanner, 3500); }                                // first visit: ask after the splash
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();
