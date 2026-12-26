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

let until = "", isOpen = false;

$("#wkSlip").innerHTML = `
<section class="wk" aria-label="Weekend 100+ slip">
  <div class="wk-stats"><div><b id="wkOdds">—</b><span>total odds</span></div><div><b id="wkCount">—</b><span>matches</span></div></div>
  <div class="wk-time"><span id="wkLabel"></span><strong id="wkClock"></strong><small id="wkDates"></small><small>Weekend games start on Friday and end on Sunday (East Africa Time). A new slip is posted for each weekend.</small></div>
  <ol class="wk-legs" id="wkLegs"></ol>
  <p id="wkBooking"></p>
</section>`;

function paintTile() {
  const card = document.querySelector('.pk-card[data-pk="weekend"]');
  if (!card) return;
  const open = games !== null;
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
  $("#wkLabel").textContent = !count ? "This weekend's slip is not posted yet" : now < start ? "Starts in" : s ? "Ends in" : "This weekend's slip has closed";
  $("#wkClock").textContent = count && s ? `${Math.floor(s / 86400)}d ${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : "";
  $("#wkDates").textContent = `From ${fmt(start)} to ${fmt(end)}`;
  const html = list.map(g => `<li><span>${esc(g.match)}<small>${esc(g.pick)}, ${fmt(g.kickoff)}</small></span><b>${g.odds.toFixed(2)}</b></li>`).join("");
  if ($("#wkLegs").innerHTML !== html) $("#wkLegs").innerHTML = html;
  $("#authBox_weekend").style.display = games === null ? "block" : "none";
  paintTile();
}

async function load() {
  games = null; teaser = null; until = ""; $("#wkBooking").textContent = "";
  const u = auth.currentUser;
  try { teaser = (await getDoc(doc(db, "_meta", "weekendTeaser"))).data() || null; } catch {}
  // Firestore rules only let a holder of a live code read the slip
  if (auth.currentUser) try { games = (await getDocs(collection(db, "matches_vip_weekend"))).docs.map(d => d.data()).filter(m => m.date).map(m => ({ match: m.match, pick: m.tip, odds: Number(String(m.odd).replace(",", ".")) || 1, kickoff: kick(m) })); } catch {}
  // Booking codes for this weekend only (saved from Monday on)
  if (games !== null) try {
    const b = (await getDoc(doc(db, "vip_booking", "weekend"))).data();
    if (b && Date.parse(b.updatedAt) >= weekend().start - 4 * DAY) $("#wkBooking").textContent = [b.weekendBetpawaCode && `BetPawa: ${b.weekendBetpawaCode}`, b.weekendSportybetCode && `SportyBet: ${b.weekendSportybetCode}`].filter(Boolean).join(" · ");
  } catch {}
  if (games !== null) try {
    const code = (await getDoc(doc(db, "vip_access", u.uid))).data()?.weekend;
    until = code ? (await getDoc(doc(db, "vip_codes_weekend", code))).data()?.expiry || "" : "";
  } catch {}
  paint();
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
    return { ok: games !== null };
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
