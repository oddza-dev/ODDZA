// Weekend 100+: Friday to Sunday combined slip. No history, not part of the Full Package.
import { getApp } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, collection, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-firestore.js";

const app = getApp(), auth = getAuth(app), db = getFirestore(app);
const root = document.getElementById("weekendRoot");
const $ = s => root.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const H = 3600e3, DAY = 24 * H;
const fmt = t => new Date(t).toLocaleString("en-GB", { timeZone: "Africa/Dar_es_Salaam", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const kick = m => Date.parse(`${String(m.date).split(".").reverse().join("-")}T${m.time}:00+03:00`);

// Current (or next) weekend: Friday 00:00 to Sunday 23:59 EAT
function weekend() {
  const d = new Date(Date.now() + 3 * H), dow = d.getUTCDay();
  const offset = dow === 0 ? -2 : 5 - dow;
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + offset) - 3 * H;
  return { start, end: start + 3 * DAY - 1000 };
}
const inWeek = (t, w) => t >= w.start && t <= w.end;
let teaser = null, games = null;
// access: null = still checking, true = has Weekend VIP, false = confirmed no VIP
let access = null, owner, seq = 0, latest, retry;

let until = "", isOpen = false;

$("#wkSlip").innerHTML = `
<section class="wk" aria-label="Weekend 100+ slip">
  <div class="wk-stats"><div><b id="wkOdds">—</b><span>total odds</span></div><div><b id="wkCount">—</b><span>matches</span></div></div>
  <div class="wk-time"><span id="wkLabel"></span><strong id="wkClock"></strong><small id="wkDates"></small><small>Weekend games start on Friday and end on Sunday (East Africa Time). A new slip is posted for each weekend.</small></div>
  <ol class="wk-legs" id="wkLegs"></ol>
  <div class="wk-codes" id="wkRenew" hidden><span class="wk-codes-title">Your VIP ends soon</span><button type="button" class="vip-renewal-btn" onclick="renewVip('weekend')">Renew Now</button></div><div class="wk-codes" id="wkCodes" hidden><span class="wk-codes-title">Booking code</span><div class="ti-codes" id="wkBooking"></div><p id="wkNoCode">This weekend’s booking code is coming soon.</p></div>
</section>`;

function paintTile() {
  const card = document.querySelector('.pk-card[data-pk="weekend"]');
  if (!card) return;
  if (access === null) return;                 // still checking: leave the tile as it is
  const open = access;
  card.classList.toggle("is-open", open);
  let badge = card.querySelector(".pk-badge"), line = card.querySelector(".pk-until");
  if (!open) { badge?.remove(); line?.remove(); return; }
  if (!badge) { badge = document.createElement("span"); badge.className = "pk-badge"; badge.textContent = "ACTIVE"; card.appendChild(badge); }
  if (!line) { line = document.createElement("span"); line.className = "pk-until"; card.querySelector(".pk-t").appendChild(line); }
  const text = until ? "Active until " + until : "";
  if (line.textContent !== text) line.textContent = text;
}

function paint() {
  const w = weekend();
  const list = (games || []).filter(g => inWeek(g.kickoff, w)).sort((a, b) => a.kickoff - b.kickoff);
  const t = teaser && inWeek(teaser.start, w) ? teaser : null;
  const count = list.length || t?.count || 0;
  const odds = list.length ? list.reduce((x, g) => x * g.odds, 1) : t?.totalOdds;
  const start = list[0]?.kickoff ?? t?.start ?? w.start;
  const end = list.length ? list[list.length - 1].kickoff + 2 * H : t?.end ?? w.end;
  const now = Date.now(), s = Math.max(0, Math.floor(((now < start ? start : end) - now) / 1000));
  const p = n => String(n).padStart(2, "0");
  $("#wkOdds").textContent = odds ? odds.toFixed(2) : "—";
  $("#wkCount").textContent = count || "—";
  $("#wkLabel").textContent = !count ? "This weekend’s slip is coming soon" : now < start ? "Starts in" : s ? "Ends in" : "This weekend's slip has closed";
  $("#wkClock").textContent = count && s ? `${Math.floor(s / 86400)}d ${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : "";
  $("#wkDates").textContent = `From ${fmt(start)} to ${fmt(end)}`;
  const html = list.map(g => `<li><span>${esc(g.match)}<em class="wk-pick">Pick: ${esc(g.pick)}</em><small>${fmt(g.kickoff)}</small></span><b>${g.odds.toFixed(2)}</b></li>`).join("");
  if ($("#wkLegs").innerHTML !== html) $("#wkLegs").innerHTML = html;
  $("#authBox_weekend").style.display = access === false ? "block" : "none";
  const soon = new Date(Date.now() + 27 * 3600e3).toISOString().slice(0, 10);   // tomorrow in EAT (UTC+3)
  $("#wkRenew").hidden = !(access === true && until && until <= soon);
  $("#wkCodes").hidden = access !== true;          // codes are for VIP holders only
  $("#wkNoCode").hidden = $("#wkBooking").childElementCount > 0;
  paintTile();
}

function load() { return latest = run(++seq); }

// Keeps the last known answer while re-checking, so a slow network never shows the prices to a VIP
async function run(id) {
  clearTimeout(retry);
  const u = auth.currentUser, uid = u?.uid || null;
  if (uid !== owner) { owner = uid; access = null; games = null; until = ""; $("#wkBooking").innerHTML = ""; paint(); }
  const stale = () => id !== seq;               // a newer check has started

  try { const t = (await getDoc(doc(db, "_meta", "weekendTeaser"))).data() || null; if (!stale()) teaser = t; } catch {}
  if (stale()) return latest;

  // Firestore rules only let a holder of a live code read the slip
  let list = null, denied = !u;
  if (u) try {
    list = (await getDocs(collection(db, "matches_vip_weekend"))).docs.map(d => d.data()).filter(m => m.date).map(m => ({ match: m.match, pick: m.tip, odds: Number(String(m.odd).replace(",", ".")) || 1, kickoff: kick(m) }));
  } catch (e) { denied = e.code === "permission-denied"; console.warn("weekend slip:", e.code || e.message); }
  if (stale()) return latest;

  if (list) { access = true; games = list; }
  else if (denied) { access = false; games = null; until = ""; $("#wkBooking").innerHTML = ""; }
  else retry = setTimeout(load, 5000);          // network problem: try again, do not lock
  paint();
  if (!list) return;

  // Booking codes for this weekend only (saved from Monday on)
  try {
    const b = (await getDoc(doc(db, "vip_booking", "weekend"))).data();
    if (stale()) return latest;
    const fresh = b && Date.parse(b.updatedAt) >= weekend().start - 4 * DAY;
    // Same chips as the other packages: app.js copies the code when one is tapped
    const chip = (cls, name, code) => code ? `<div class="booking-code-item ${cls}" data-bc-code="${esc(code)}"><span class="bc-platform">${name}</span><span class="bc-code">${esc(code)}</span></div>` : "";
    $("#wkBooking").innerHTML = fresh ? chip("betpawa", "BetPawa", b.weekendBetpawaCode) + chip("sportybet", "SportyBet", b.weekendSportybetCode) : "";
    paint();
  } catch {}
  try {
    const code = (await getDoc(doc(db, "vip_access", uid))).data()?.weekend;
    const exp = code ? (await getDoc(doc(db, "vip_codes_weekend", code))).data()?.expiry || "" : "";
    if (stale()) return latest;
    until = exp; paint();
  } catch {}
}

// Called by checkout.js once the payment is confirmed
window.unlockWeekendCode = async code => {
  const u = auth.currentUser;
  if (!u || u.isAnonymous) return { ok: false };
  try {
    const ref = doc(db, "vip_codes_weekend", code), c = (await getDoc(ref)).data();
    if (!c || (c.redeemedBy && c.redeemedBy !== u.uid)) return { ok: false };
    if (!c.redeemedBy) await updateDoc(ref, { redeemedBy: u.uid, redeemedAt: new Date().toISOString() });
    await setDoc(doc(db, "vip_access", u.uid), { weekend: code }, { merge: true });
    await load();
    return { ok: access === true };
  } catch { return { ok: false }; }
};

// The Weekend tile opens its own panel inside the VIP page
const showOriginal = window.showSection;
window.showSection = function (type, tier) {
  if (type === "vip") isOpen = tier === "weekend";
  else isOpen = false;
  showOriginal.call(this, type, isOpen ? "elite" : tier);
  root.hidden = !isOpen;
  document.body.classList.toggle("wk-cat", isOpen);
  if (isOpen) document.getElementById("catTitle").textContent = "Weekend 100+";
  document.getElementById("vipSection").classList.toggle("wk-open", isOpen);
  if (isOpen) load();
};

onAuthStateChanged(auth, load);
paint(); setInterval(paint, 1000);
