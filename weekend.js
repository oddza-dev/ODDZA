// Weekend 100+ : combo ya Ijumaa–Jumapili. Haina history na haimo kwenye Full Package.
import { getApp } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, collection, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-firestore.js";

const PAY_READY = true; // server ina package "weekend"
const PLANS = [["1month","Mwezi 1",1,"105,000",""],["3months","Miezi 3",3,"270,000","Unaokoa 45,000"],["6months","Miezi 6",6,"480,000","Unaokoa 150,000"]];
const app = getApp(), auth = getAuth(app), db = getFirestore(app);
const root = document.getElementById("weekendRoot");
const $ = s => root.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const H = 3600e3, DAY = 24 * H;
const fmt = t => new Date(t).toLocaleString("sw-TZ", { timeZone: "Africa/Dar_es_Salaam", weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const kick = m => Date.parse(`${String(m.date).split(".").reverse().join("-")}T${m.time}:00+03:00`);

// Wikendi ya sasa (au inayokuja): Ijumaa 00:00 hadi Jumapili 23:59 EAT
function weekend() {
  const d = new Date(Date.now() + 3 * H), dow = d.getUTCDay();
  const offset = dow === 0 ? -2 : 5 - dow;
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + offset) - 3 * H;
  return { start, end: start + 3 * DAY - 1000 };
}
const inWeek = (t, w) => t >= w.start && t <= w.end;
let teaser = null, games = null;

root.innerHTML = `
<section class="wk" aria-labelledby="wkTitle">
  <header><h2 id="wkTitle">Weekend 100+</h2>
  <p>Mechi za Ijumaa hadi Jumapili zimeunganishwa kwenye mkeka mmoja. Lazima zote zishinde, na mkeka unakamilika Jumapili.</p></header>
  <div class="wk-stats"><div><b id="wkOdds">—</b><span>jumla ya odds</span></div><div><b id="wkCount">—</b><span>mechi</span></div></div>
  <div class="wk-time"><span id="wkLabel"></span><strong id="wkClock"></strong><small id="wkDates"></small></div>
  <ol class="wk-legs" id="wkLegs"></ol>
  <div id="wkBuy">
    <div id="authBox_weekend" class="wk-plans">${PLANS.map(([id,name,,price,save],i) => `<button type="button" class="plan-card${i ? "" : " selected"}" data-plan="weekend-${id}" data-label="Weekend 100+ · ${name}" data-price="${price}"><span class="vp-name">${name}</span><span class="vp-dur">${save}</span><b>Tsh ${price}</b></button>`).join("")}</div>
    <button type="button" class="wk-main" id="wkPay">${PAY_READY ? "Lipa sasa" : "Omba code kwa barua pepe"}</button>
    <div class="wk-code"><input id="wkCode" placeholder="Weka code ya Weekend" aria-label="Code ya Weekend" maxlength="64"><button type="button" id="wkRedeem">Fungua</button></div>
    <p class="wk-note">Package hii inajitegemea, haimo kwenye Full Package. Odds kubwa zina hatari kubwa ya kupoteza. Miaka 18+ tu.</p>
  </div>
  <p id="wkMsg" role="status"></p>
</section>`;

const say = t => $("#wkMsg").textContent = t;

function paint() {
  const w = weekend();
  const list = (games || []).filter(g => inWeek(g.kickoff, w)).sort((a, b) => a.kickoff - b.kickoff);
  const t = teaser && inWeek(teaser.start, w) ? teaser : null;
  const count = list.length || t?.count || 0;
  const odds = list.length ? list.reduce((x, g) => x * g.odds, 1) : t?.totalOdds;
  const start = list[0]?.kickoff ?? t?.start ?? w.start;
  const end = list.length ? list[list.length - 1].kickoff + 2 * H : t?.end ?? w.end;
  const now = Date.now(), target = now < start ? start : end, s = Math.max(0, Math.floor((target - now) / 1000));
  const p = n => String(n).padStart(2, "0");
  $("#wkOdds").textContent = odds ? odds.toFixed(2) : "—";
  $("#wkCount").textContent = count || "—";
  $("#wkLabel").textContent = !count ? "Mkeka wa wikendi hii bado haujawekwa" : now < start ? "Inaanza baada ya" : s ? "Inaisha baada ya" : "Mkeka wa wikendi hii umefungwa";
  $("#wkClock").textContent = count && s ? `Siku ${Math.floor(s / 86400)}, ${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : "";
  $("#wkDates").textContent = `Kuanzia ${fmt(start)} hadi ${fmt(end)}`;
  const html = list.map(g => `<li><span>${esc(g.match)}<small>${esc(g.pick)}, ${fmt(g.kickoff)}</small></span><b>${g.odds.toFixed(2)}</b></li>`).join("");
  if ($("#wkLegs").innerHTML !== html) $("#wkLegs").innerHTML = html;
  $("#wkBuy").hidden = games !== null;
}

async function load() {
  games = null; teaser = null;
  try { teaser = (await getDoc(doc(db, "_meta", "weekendTeaser"))).data() || null; } catch {}
  // Rules zinaruhusu kusoma mkeka kwa mwenye code hai tu
  if (auth.currentUser) try { games = (await getDocs(collection(db, "matches_vip_weekend"))).docs.map(d => d.data()).filter(m => m.date).map(m => ({ match: m.match, pick: m.tip, odds: Number(String(m.odd).replace(",", ".")) || 1, kickoff: kick(m) })); } catch {}
  paint();
}

window.unlockWeekendCode = async code => {
  const u = auth.currentUser;
  if (!u || u.isAnonymous) { say("Ingia kwenye akaunti yako kwanza."); return { ok: false }; }
  try {
    const ref = doc(db, "vip_codes_weekend", code), c = (await getDoc(ref)).data();
    if (!c) { say("Code haipo. Hakikisha umeiandika sawa."); return { ok: false }; }
    if (!c.redeemedBy) await updateDoc(ref, { redeemedBy: u.uid, redeemedAt: new Date().toISOString() });
    else if (c.redeemedBy !== u.uid) { say("Code hii imeshatumika."); return { ok: false }; }
    await setDoc(doc(db, "vip_access", u.uid), { weekend: code }, { merge: true });
    await load();
    if (games === null) { say("Code imeisha muda au imezimwa."); return { ok: false }; }
    say("Weekend 100+ imefunguliwa."); return { ok: true };
  } catch { say("Imeshindikana kufungua. Angalia code na mtandao, kisha jaribu tena."); return { ok: false }; }
};

root.addEventListener("click", async e => {
  const card = e.target.closest(".plan-card");
  if (card) { root.querySelectorAll(".plan-card").forEach(c => c.classList.toggle("selected", c === card)); return; }
  const id = e.target.id;
  if (id === "wkRedeem") { const code = $("#wkCode").value.trim().toUpperCase(); if (code && !code.includes("/")) window.unlockWeekendCode(code); }
  if (id === "wkPay") {
    if (PAY_READY) window.openCheckout("weekend");
    else location.href = "mailto:info@oddzatips.com?subject=" + encodeURIComponent($(".plan-card.selected").dataset.label);
  }
});

onAuthStateChanged(auth, load);
paint(); setInterval(paint, 1000);
