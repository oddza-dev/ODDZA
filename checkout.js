// ODDZA checkout: choose package -> choose method -> pay -> server-verified activation.
// Nothing here grants VIP. The browser only (1) asks the server to start a payment and (2) asks the server whether
// the payment was verified. Access is issued by the backend after it verifies the payment; this file then
// redeems the server-issued entitlement for the signed-in user.
import { getApp } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.12.1/firebase-auth.js";

const API = "https://pxsayqtnrrqwwtivxqdo.supabase.co/functions/v1";   // <- your Supabase project URL
const TIERS = { elite: "Elite VIP", single: "Top Picks VIP", overunder: "Daily 10+ Odds", full: "Full Package", weekend: "Weekend 100+" };
const PENDING = "oddza_pending";
const FRESH_MS = 20 * 60e3;   // a payment started this recently is treated as "in progress"
const KEEP_MS = 24 * 3600e3;  // how long we keep reconciling a started payment
const WATCH_MS = 45e3;        // how long one verification session polls before offering "check again"

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const auth = () => getAuth(getApp());
const token = async () => { const u = auth().currentUser; if (!u) throw new Error("no-user"); return u.getIdToken(); };
const store = {
  get() { try { return JSON.parse(localStorage.getItem(PENDING) || "null"); } catch { return null; } },
  set(v) { try { localStorage.setItem(PENDING, JSON.stringify(v)); } catch {} },
  clear() { try { localStorage.removeItem(PENDING); } catch {} }
};
const ICON = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  cross: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
};
const PREF = "oddza_pay_pref";
const NETS = [
  { id: "tigo",    name: "Mixx by Yas",  logo: "mixx.png" },
  { id: "vodacom", name: "M-Pesa",       logo: "vodacom.png" },
  { id: "airtel",  name: "Airtel Money", logo: "airtel.png" },
  { id: "halotel", name: "HaloPesa",     logo: "halopesa.png" }
];
// Load the network logos once, in the background, so they are already there when the Select network screen opens.
NETS.forEach(n => { const i = new Image(); i.decoding = "async"; i.src = n.logo; });
const netOf = id => NETS.find(n => n.id === id) || NETS[0];
const digits9 = v => { let d = String(v || "").replace(/\D/g, ""); if (d.startsWith(cc().code)) d = d.slice(3); else if (d.startsWith("0")) d = d.slice(1); return d.slice(0, 9); };
const fmt9 = d => (d.match(/\d{1,3}/g) || []).join(" ");
// Dial code and number rule per mobile-money country. Card has no phone.
const CC = { tz: { code: "255", re: /^[67]\d{8}$/, eg: "743 546 913" }, ug: { code: "256", re: /^7\d{8}$/, eg: "771 234 567" } };
const cc = () => CC[S && S.method === "ug" ? "ug" : "tz"];
const validPhone = d => cc().re.test(d || "");
const prefs = {
  get() { try { return JSON.parse(localStorage.getItem(PREF) || "null") || {}; } catch { return {}; } },
  set(v) { try { localStorage.setItem(PREF, JSON.stringify(v)); } catch {} }
};
// Remove any phone number saved by earlier versions.
(() => { const p = prefs.get(); if (p && "phone" in p) { delete p.phone; prefs.set(p); } })();
let S = null, run = 0, activating = false;
// Phone/browser Back button support: while the checkout sheet is open it owns exactly ONE history entry.
// Back steps through the sheet (number -> network -> review) and then closes it, returning to the page underneath.
let hasEntry = false, swallow = false, CUR = "", ckN = 0;   // ckN = how many sheet entries are on the browser history stack (one per step)

/* ---------- plan helpers ---------- */
function selectedPlan(tier) {
  const box = $(tier === "elite" ? "authBox" : "authBox_" + tier);
  const el = box && box.querySelector(".plan-card.selected");
  if (!el) return null;
  const dur = el.querySelector(".vp-dur");
  const name = el.querySelector(".vp-name");
  return {
    plan: el.dataset.plan.replace(/^(single|overunder|full|weekend)-/, ""),
    label: el.dataset.label, price: el.dataset.price,
    name: name ? name.textContent.trim() : (el.dataset.label.split("·")[1] || "").trim(),
    dur: dur ? dur.textContent.trim() : ""
  };
}
// Under each plan: price per day and how much cheaper it is than the shortest plan.
function decoratePlans() {
  const DAYS = { "1day": 1, "1week": 7, "2weeks": 14, "1month": 30, "3months": 90, "6months": 180 };
  document.querySelectorAll("#vipSection .vp-plans").forEach(group => {
    const rows = [...group.querySelectorAll(".plan-card")].map(card => {
      const plan = String(card.dataset.plan || "").replace(/^(single|overunder|full|weekend)-/, "");
      const price = parseInt(String(card.dataset.price).replace(/\D/g, ""), 10);
      return { card, perDay: DAYS[plan] && price ? price / DAYS[plan] : 0 };
    });
    const base = Math.max(0, ...rows.map(r => r.perDay));   // savings are measured against the priciest per-day plan (the shortest one)
    rows.forEach(({ card, perDay }) => {
      const info = card.querySelector(".vp-info"), end = card.querySelector(".vp-end"), dur = card.querySelector(".vp-dur");
      if (!info || !end || !dur || !perDay || info.querySelector(".vp-perday")) return;
      const pct = base ? Math.round((1 - perDay / base) * 100) : 0;
      const meta = document.createElement("span");
      meta.className = "vp-meta";
      info.insertBefore(meta, dur);
      meta.appendChild(dur);
      const per = document.createElement("span");
      per.className = "vp-perday";
      per.textContent = "TZS " + Math.round(perDay).toLocaleString("en-US") + "/day";
      meta.appendChild(per);
      if (pct >= 5) {
        const save = document.createElement("span");
        save.className = "vp-save";
        save.textContent = "Save " + pct + "%";
        end.appendChild(save);
      }
    });
  });
}
document.addEventListener("keydown", e => {
  const card = e.target && e.target.closest && e.target.closest("#vipSection .plan-card");
  if (card && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); card.click(); }
});
decoratePlans();

/* ---------- sheet shell ---------- */
function shell() {
  let el = $("ckBack");
  if (el) return el;
  el = document.createElement("div"); el.id = "ckBack"; el.className = "ck-back";
  el.innerHTML = '<div class="ck-sheet" role="dialog" aria-modal="true" aria-label="Checkout" aria-live="polite"></div>';
  document.body.appendChild(el); return el;
}
const sheet = () => shell().querySelector(".ck-sheet");
let DIR = "fwd";   // "fwd" slides in from the right, "back" from the left, "none" swaps without motion (errors, in-place updates)
const show = html => {
  const b = shell(), wasOpen = b.classList.contains("open"), dir = wasOpen ? DIR : "none";
  DIR = "fwd";
  sheet().innerHTML = `<div class="ck-step" data-dir="${dir}">${html}</div>`;
  CUR = "";   // step screens set this right after show()
  if (!wasOpen) {
    b.classList.add("open"); document.documentElement.style.overflow = "hidden";
    if (!hasEntry) { try { history.pushState({ v: "ck", n: 1 }, ""); hasEntry = true; ckN = 1; } catch {} }
  }
  if (dir !== "none") b.scrollTop = 0;
};
const goBack = fn => { DIR = "back"; fn(); };
// Every forward step (Review -> Network -> Number) gets its own history entry, pushed from the user's tap, so the phone Back
// button walks back one step at a time and only leaves the sheet from the first screen.
const pushTo = n => { if (hasEntry && ckN < n) { try { history.pushState({ v: "ck", n }, ""); ckN = n; } catch {} } };
const hideSheet = () => { const b = $("ckBack"); if (b) b.classList.remove("open"); document.documentElement.style.overflow = ""; };
// In-app Back button: go through the browser history so the in-app and phone Back buttons behave the same.
const stepBack = fn => hasEntry ? history.back() : goBack(fn);
const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
// No "x": the page has a back button only on safe screens; processing screens have none (nobody leaves by accident).
const head = title => `<div class="ck-head"><button class="ck-bk" type="button" onclick="closeCheckout()">${BACK}<span>Back</span></button><div class="ck-title">${esc(title)}</div></div>`;
const headB = (title, backLabel) => `<div class="ck-head"><button class="ck-bk" id="ckBk" type="button">${BACK}<span>${esc(backLabel)}</span></button><div class="ck-title">${esc(title)}</div></div>`;
const headL = title => `<div class="ck-head"><div class="ck-title">${esc(title)}</div></div>`;
const support = () => { const m = window.ODDZA_SUPPORT_EMAIL; return m ? `<a href="mailto:${esc(m)}">${esc(m)}</a>` : "support"; };
const methods = () => { const m = document.querySelector("#vipSection .vp-methods"); return m ? `<div class="ck-methods">${m.innerHTML}</div>` : ""; };

/* ---------- screens ---------- */
// Tanzania: which network?
const PM = { tigo: "pm-mixx", vodacom: "pm-vodacom", airtel: "pm-airtel", halotel: "pm-halopesa" };
// Uganda prices (UGX) come from the server's price table; they are never typed into the app.
let UGX = null, TZS = null;
async function loadPrices() {
  if (UGX) return;
  try { const r = await fetch(`${API}/vip-prices`); if (r.ok) { const p = (await r.json()).prices; UGX = p?.UGX || null; TZS = p?.TZS || null; } } catch {}
}
const ugPrice = () => UGX?.[S.tier]?.[S.plan.plan];
// Card only: an APPROXIMATE dollar value for display. Abliner sets the real rate when it charges. Change this number when the rate moves.
const TZS_PER_USD = 2800;
// Card price is 7% above the mobile money price. Must match CARD_MARKUP_PCT in the abliner-pay-create server function.
const CARD_MARKUP_PCT = 7;
const cardTzs = tzs => Math.round(tzs * (100 + CARD_MARKUP_PCT) / 100);
const usd = tzs => "\u2248 USD " + (cardTzs(tzs) / TZS_PER_USD).toFixed(2);
const tzsOf = () => Number(String(S.plan.price).replace(/\D/g, ""));
const priceText = m => m === "ug" ? (ugPrice() ? "UGX " + ugPrice().toLocaleString("en-US") : "") : m === "card" ? usd(tzsOf()) : "TZS " + S.plan.price;
const planText = () => `${TIERS[S.tier]} \u2022 ${(S.plan.name || "").toLowerCase()}`;
const sumLine = () => esc(`${planText()} \u2022 ${priceText(S.method)}`);
/* ---------- currency switch above the plans ---------- */
const DAYS_IN = { "1day": 1, "1week": 7, "2weeks": 14, "1month": 30, "3months": 90, "6months": 180 };
const CURS = [["tz", "Tanzania", "TZS"], ["ug", "Uganda", "UGX"], ["card", "Card", "Visa, Mastercard"]];
const NOTE = { tz: "Prices in Tanzanian shillings (TZS).", ug: "Prices in Ugandan shillings (UGX).", card: "Card prices in US dollars (approximate), including the card fee. The exact amount is set when you pay." };
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return ""; } };
let pick = prefs.get().method || ({ "Africa/Kampala": "ug", "Africa/Dar_es_Salaam": "tz" })[zone()] || "card";
const INFO = {
  tz:   ["Mobile money, Tanzania", "Tap a plan, then pay with M-Pesa, Mixx by Yas, Airtel Money or HaloPesa."],
  ug:   ["Mobile money, Uganda", "Tap a plan, then pay with MTN or Airtel."],
  card: ["Visa or Mastercard", "Tap a plan, then pay by card from any country."]
};
const LOGOS = {
  tz:   [["mixx.png", "Mixx by Yas"], ["vodacom.png", "M-Pesa"], ["airtel.png", "Airtel Money"], ["halopesa.png", "HaloPesa"]],
  ug:   [["", "MTN", "#ffcc00", "#000"], ["airtel.png", "Airtel Money"]],
  card: [["visa.png", "Visa", "#fff", "#1a1f71"], ["mastercard.png", "Mastercard", "#fff", "#000"]]
};
// A logo image, or a named colour badge when there is no image file (or it fails to load).
function logo([src, name, bg = "#fff", fg = "#000"]) {
  const size = "width:70px;height:36px;border-radius:8px;";
  const badge = () => {
    const b = document.createElement("span");
    b.textContent = name;
    b.style.cssText = size + `display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;background:${bg};color:${fg}`;
    return b;
  };
  if (!src) return badge();
  const i = document.createElement("img");
  i.alt = name; i.onerror = () => i.replaceWith(badge()); i.src = src;
  i.style.cssText = size + `object-fit:contain;background:${bg}`;
  return i;
}
function paintMethods() {
  document.querySelectorAll("#vipSection .vp-methods").forEach(box => {
    const set = (sel, text) => { const el = box.querySelector(sel); if (el) { el.removeAttribute("data-i18n"); el.textContent = text; } };
    set(".vp-mm-t", INFO[pick][0]); set(".vp-mm-s", INFO[pick][1]);
    // Our own logo row: only the logos for the chosen tab. The old groups are hidden with inline styles
    // because the page CSS overrides the "hidden" attribute.
    box.querySelectorAll(".vp-mgroup").forEach(g => g.style.setProperty("display", "none", "important"));
    let row = box.querySelector(".ck-logos");
    if (!row) { row = document.createElement("div"); row.className = "ck-logos"; row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;margin-top:12px"; box.appendChild(row); }
    if (row.dataset.c === pick) return;
    row.dataset.c = pick;
    row.replaceChildren(...LOGOS[pick].map(logo));
  });
}
// The Continue button shows the selected plan's price in the SAME currency as the plan list.
// checkout.js owns this button: anything another script writes inside it is replaced.
function paintPay() {
  document.querySelectorAll("#vipSection .vp-pay").forEach(btn => {
    const tier = (String(btn.getAttribute("onclick")).match(/openCheckout\('(\w+)'\)/) || [])[1];
    const plan = tier && selectedPlan(tier);
    let price = "";
    if (plan) {
      const tzs = Number(String(plan.price).replace(/\D/g, ""));
      const ug = pick === "ug" && UGX?.[tier]?.[plan.plan];
      price = pick === "card" ? usd(tzs) : ug ? "UGX " + ug.toLocaleString("en-US") : "TZS " + tzs.toLocaleString("en-US");
    }
    const text = price ? "Continue \u00b7 " + price : "Continue";
    const lab = btn.firstElementChild;
    if (btn.childNodes.length === 1 && lab?.className === "vp-pay-label" && lab.textContent === text) return;   // already right
    const span = document.createElement("span");
    span.className = "vp-pay-label"; span.textContent = text;
    btn.replaceChildren(span);
  });
}
const payStyle = document.createElement("style");
payStyle.textContent = ".vp-pay::before,.vp-pay::after,.vp-pay *::before,.vp-pay *::after{content:none!important}";
document.head.appendChild(payStyle);
document.querySelectorAll("#vipSection .vp-pay").forEach(btn => new MutationObserver(paintPay).observe(btn, { childList: true, subtree: true, characterData: true }));
window.addEventListener("vip-plan-changed", paintPay);
document.addEventListener("click", e => { if (e.target.closest?.("#vipSection .plan-card")) setTimeout(paintPay, 0); });
function paintPrices() {
  const ug = pick === "ug" && !!UGX, code = ug ? "UGX" : "TZS", num = n => Math.round(n).toLocaleString("en-US");
  document.querySelectorAll("#vipSection .vp-plans").forEach(group => {
    const rows = [...group.querySelectorAll(".plan-card")].map(card => {
      const raw = card.dataset.plan, plan = raw.replace(/^(single|overunder|full|weekend)-/, "");
      const tier = raw === plan ? "elite" : raw.split("-")[0];
      if (TZS?.[tier]?.[plan]) card.dataset.price = num(TZS[tier][plan]);   // same table the server charges from
      const amount = ug ? UGX[tier]?.[plan] : Number(card.dataset.price.replace(/\D/g, ""));
      return { card, amount, day: amount / DAYS_IN[plan] };
    });
    const base = Math.max(...rows.map(r => r.day || 0));
    rows.forEach(({ card, amount, day }) => {
      const set = (sel, text) => { const el = card.querySelector(sel); if (el) el.textContent = text; };
      set(".vp-price", !amount ? "" : pick === "card" ? usd(amount) : code + " " + num(amount));
      set(".vp-perday", !day ? "" : (pick === "card" ? usd(day) : code + " " + num(day)) + "/day");
      set(".vp-save", "Save " + Math.round((1 - day / base) * 100) + "%");
    });
  });
  paintMethods();
  document.querySelectorAll(".ck-cur button").forEach(b => b.setAttribute("aria-checked", b.dataset.c === pick));
  document.querySelectorAll(".ck-cur-note").forEach(n => { n.textContent = pick === "ug" && !UGX ? "Loading Uganda prices. Showing TZS for now." : NOTE[pick]; });
  paintPay();
}
document.querySelectorAll("#vipSection .vp-plans").forEach(group => {
  const box = document.createElement("div");
  box.innerHTML = `<div class="ck-cur" role="radiogroup" aria-label="Country or card">${CURS.map(([id, name, sub]) => `<button type="button" role="radio" data-c="${id}"><b>${name}</b><small>${sub}</small></button>`).join("")}</div><p class="ck-cur-note" aria-live="polite"></p>`;
  group.before(box);
  box.querySelectorAll("button").forEach(b => b.onclick = () => { pick = b.dataset.c; prefs.set({ ...prefs.get(), method: pick }); paintPrices(); loadPrices().then(paintPrices); });
});
paintPrices();
loadPrices().then(paintPrices);
function renderCard(err) {
  if (err) DIR = "none";
  show(`${headB("Card payment", "Back")}
    <div class="ck-sum-mini"><span>${esc(planText())}</span><b>${esc(priceText("card"))}</b></div>
    <p class="ck-ask">The dollar amount is approximate (from TZS ${cardTzs(tzsOf()).toLocaleString("en-US")}, including the card fee). After paying, come back to ODDZA and your VIP opens once the payment is confirmed.</p>
    <div class="ck-err" role="alert">${esc(err || "")}</div>
    <button class="ck-pay" id="ckPay">Pay by card</button>`);
  CUR = "card";
  $("ckBk").onclick = closeCheckout;
  $("ckPay").onclick = payCard;
}
function renderNetwork() {
  const pr = prefs.get();
  if (!S.network) S.network = pr.network || "tigo";
  const n = netOf(S.network);
  show(`${headB("Select network", "Back")}
    <div class="ck-line">${sumLine()}</div>
    <div class="ck-nets" role="radiogroup" aria-label="Mobile network">
      ${NETS.map(x => `<button type="button" class="ck-net${x.id === S.network ? " on" : ""}" role="radio" aria-checked="${x.id === S.network}" data-n="${x.id}">
        <span class="ck-radio"></span><span class="ck-net-name">${esc(x.name)}</span>
        <img class="ck-netimg" src="${x.logo}" alt="" width="514" height="257" decoding="async"></button>`).join("")}
    </div>
    <button class="ck-pay" id="ckPay">Continue with ${esc(n.name)}</button>`);
  CUR = "net";
  document.querySelectorAll(".ck-net").forEach(b => b.onclick = () => {
    S.network = b.dataset.n;
    document.querySelectorAll(".ck-net").forEach(o => { const on = o === b; o.classList.toggle("on", on); o.setAttribute("aria-checked", on); });
    $("ckPay").textContent = "Continue with " + netOf(S.network).name;
  });
  $("ckPay").onclick = () => renderNumber();
  $("ckBk").onclick = closeCheckout;
}
// Step 3 (mobile money prompt): phone number, then Pay now.
function renderNumber(err) {
  const ug = S.method === "ug";
  if (!ug) pushTo(2);
  if (err) DIR = "none";
  const net = ug ? "MTN or Airtel" : netOf(S.network).name;
  if (S.phone == null) S.phone = "";   // never pre-filled: the user types their own number each time
  show(`${headB("Mobile number", "Back")}
    <p class="ck-ask">Enter your <b>${esc(net)}</b> number to get a payment request on your phone.</p>
    <label class="ck-phone" for="ckPhone"><span class="ck-cc">+${cc().code}</span>
      <input class="ck-in" id="ckPhone" name="ck_msisdn" type="tel" inputmode="numeric" enterkeyhint="go" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="7XX XXX XXX" value="${esc(fmt9(S.phone))}"></label>
    <div class="ck-sum-mini"><span>${esc(planText())}</span><b>${esc(priceText(S.method))}</b></div>
    <div class="ck-err" role="alert">${esc(err || "")}</div>
    <button class="ck-pay" id="ckPay"${validPhone(S.phone) ? "" : " disabled"}>Pay now</button>`);
  CUR = "num";
  $("ckBk").onclick = () => ug ? closeCheckout() : stepBack(renderNetwork);
  const inp = $("ckPhone");
  inp.oninput = () => { S.phone = digits9(inp.value); inp.value = fmt9(S.phone); $("ckPay").disabled = !validPhone(S.phone); const e = document.querySelector(".ck-err"); if (e) e.textContent = ""; };
  inp.onkeydown = e => { if (e.key === "Enter" && validPhone(S.phone)) { e.preventDefault(); inp.blur(); launchUssd(); } };
  $("ckPay").onclick = launchUssd;
  if (!err || !validPhone(S.phone)) setTimeout(() => inp.focus(), 60);
}
function renderSignIn() {
  show(`${head("Sign in to continue")}<div class="ck-state"><div class="ck-ico ck-wait">${ICON.clock}</div>
    <h3>Create your account to continue</h3><p>Free tips and history stay open to everyone. To buy VIP, create a free account or log in, so your VIP is saved and works on any phone.</p>
    <button class="ck-pay" id="ckLogin">Log in or sign up</button></div>`);
  $("ckLogin").onclick = () => { closeCheckout(); if (window.openAuthModal) window.openAuthModal(); };
}
function renderPendingChoice(p) {
  const mins = Math.max(1, Math.round((Date.now() - p.at) / 60000));
  show(`${head("Payment already started")}<div class="ck-state"><div class="ck-ico ck-wait">${ICON.clock}</div>
    <h3>You have a payment in progress</h3>
    <p>You started a ${esc(TIERS[p.tier] || "VIP")} payment ${mins} min ago. If you already paid, check its status instead of paying again.</p>
    <button class="ck-pay" id="ckStatus">Check payment status</button>
    <button class="ck-ghost" id="ckNew">Start a new payment</button></div>`);
  $("ckStatus").onclick = () => watch(true);
  $("ckNew").onclick = () => { store.clear(); start(); };
}
function renderRedirect() {
  show(`${headL("Payment")}<div class="ck-state"><div class="ck-spin"></div>
    <h3>Opening payment</h3><p>Taking you to the payment page. Complete the payment there, then return to ODDZA.</p></div>`);
}
function renderVerifying(p) {
  const ussd = p && p.via === "ussd";
  show(`${headL(ussd ? "Approve on your phone" : "Verifying payment")}<div class="ck-state"><div class="ck-spin"></div>
    <h3>${ussd ? "Processing payment…" : "Verifying your payment"}</h3>
    <span class="ck-warn">Please stay on this screen. Your VIP opens automatically once the payment is confirmed.</span>
    <p>${ussd ? "A payment request was sent to your phone. Enter your mobile money PIN to approve it. Your VIP activates automatically once the payment is confirmed." : "We are waiting for confirmation from the payment provider. This usually takes a few seconds and updates by itself. Your VIP stays locked until the payment is confirmed."}</p>
    <div class="ck-timer" id="ckTimer" aria-hidden="true">0:00</div>
    <button class="ck-ghost" onclick="closeCheckout()">Leave this screen (payment keeps verifying in the background)</button></div>`);
  const t0 = p ? p.at : Date.now(), el = $("ckTimer"), my = run;
  const tick = () => { if (my !== run || !el.isConnected) return; const s = Math.max(0, Math.floor((Date.now() - t0) / 1000)); el.textContent = Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); setTimeout(tick, 1000); };
  tick();
}
function renderActivating() {
  show(`${headL("Payment confirmed")}<div class="ck-state"><div class="ck-spin"></div><h3>Activating your VIP</h3><p>Payment confirmed. Unlocking your access…</p></div>`);
}
function renderDone(tier) {
  show(`${head("Payment confirmed")}<div class="ck-state"><div class="ck-ico ck-ok">${ICON.check}</div>
    <h3>VIP activated</h3><p>Your ${esc(TIERS[tier] || "VIP")} is now active. Thank you for subscribing.</p>
    <button class="ck-pay" onclick="closeCheckout()">View my tips</button></div>`);
}
function renderTerminal(kind, p) {
  const cancelled = kind === "cancelled";
  show(`${head(cancelled ? "Payment cancelled" : "Payment failed")}<div class="ck-state"><div class="ck-ico ck-bad">${ICON.cross}</div>
    <h3>${cancelled ? "Payment cancelled" : "Payment not completed"}</h3>
    <p>${cancelled ? "The payment was cancelled and you have not been charged." : "The payment did not go through. If money was deducted it is normally returned automatically; otherwise contact " + support() + " with your payment confirmation message."}</p>
    <button class="ck-pay" id="ckAgain">Try again</button><button class="ck-ghost" onclick="closeCheckout()">Close</button></div>`);
  $("ckAgain").onclick = () => { const tier = (p && p.tier) || (S && S.tier); const plan = tier && selectedPlan(tier); if (!plan) return closeCheckout(); S = { tier, plan }; start(); };
}
function renderLate() {
  show(`${head("Still confirming")}<div class="ck-state"><div class="ck-ico ck-wait">${ICON.clock}</div>
    <h3>Still waiting for confirmation</h3>
    <p>If you completed the payment, your VIP activates automatically as soon as it is confirmed. You do not need to pay again, and you can safely close this screen. Need help? Contact ${support()}.</p>
    <button class="ck-pay" id="ckRecheck">Check again</button><button class="ck-ghost" onclick="closeCheckout()">Close</button></div>`);
  $("ckRecheck").onclick = () => { const p = store.get(); if (p) { p.at = Date.now(); store.set(p); } watch(true); };
}
function renderActivationIssue(tier) {
  show(`${head("Almost there")}<div class="ck-state"><div class="ck-ico ck-wait">${ICON.clock}</div>
    <h3>Payment confirmed, activation pending</h3>
    <p>Your payment was confirmed but we could not finish unlocking ${esc(TIERS[tier] || "your VIP")} on this device. Check your connection and try again. If it keeps failing, contact ${support()}.</p>
    <button class="ck-pay" id="ckRetry">Try again</button><button class="ck-ghost" onclick="closeCheckout()">Close</button></div>`);
  $("ckRetry").onclick = () => watch(true);
}

/* ---------- start a payment ---------- */
function go() {
  const u = auth().currentUser;
  if (!u || u.isAnonymous) return renderSignIn();       // guests can browse; paying needs an account
  const p = store.get();
  if (p && p.tier === S.tier && Date.now() - p.at < FRESH_MS) return renderPendingChoice(p);   // avoid double charges
  start();
}
// Goes straight to the way of paying already chosen above the plans.
async function start() {
  S.method = pick;
  if (pick === "card") return renderCard();
  if (pick === "tz") return renderNetwork();
  const my = run;
  await loadPrices();
  if (my !== run) return;
  if (!ugPrice()) return renderNumber("Uganda prices did not load. Check your connection, then close and try again.");
  renderNumber();
}
const signedOut = () => { const u = auth().currentUser; return !u || u.isAnonymous; };
const busy = text => { const b = $("ckPay"); if (b) { b.disabled = true; b.innerHTML = `<span class="ck-btn-spin"></span><span>${text}</span>`; } };
// The server decides the amount from tier + plan; the app never sends a price.
async function createPayment(fn, extra) {
  const r = await fetch(`${API}/${fn}`, {
    method: "POST",
    headers: { Authorization: "Bearer " + await token(), "Content-Type": "application/json" },
    body: JSON.stringify({ tier: S.tier, plan: S.plan.plan, ...extra })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ok) throw new Error(d.message || "Could not start the payment. Please try again.");
  return d;
}
const failText = e => e instanceof TypeError ? "Network problem. Check your connection and try again." : e.message;
const remember = (via, at) => { prefs.set({ network: S.network, method: S.method }); store.set({ tier: S.tier, plan: S.plan.plan, since: at - 60000, at, via }); };
// Mobile money (USSD push): Tanzania through Settlo, Uganda through Abliner.
async function launchUssd() {
  if (signedOut()) return renderSignIn();
  if (S.method === "ug" && !ugPrice()) { await loadPrices(); if (!ugPrice()) return renderNumber("Uganda prices did not load. Check your connection and try again."); }
  if (!validPhone(S.phone)) return renderNumber(`Enter a valid mobile number, e.g. ${cc().eg}.`);
  busy("Sending request to your phone\u2026");
  const at = Date.now(), ug = S.method === "ug";
  try {
    await createPayment(ug ? "abliner-pay-create" : "settlo-pay-create",
      ug ? { method: "mobile_ug", phone: "+256" + S.phone } : { phone: "+255" + S.phone, network: S.network });
    remember("ussd", at); watch(true);
  } catch (e) { renderNumber(failText(e)); }
}
// Visa / Mastercard: the server creates the payment and returns the secure card page.
async function payCard() {
  if (signedOut()) return renderSignIn();
  busy("Preparing payment\u2026");
  const at = Date.now(), my = run;
  try {
    const d = await createPayment("abliner-pay-create", { method: "card" });
    if (my !== run || !sheetOpen()) return;   // the person left: do not redirect them
    if (!/^https:\/\/abliner\.net\//i.test(d.payment_url || "")) throw new Error("Card payment is temporarily unavailable.");
    remember("card", at); renderRedirect(); location.href = d.payment_url;
  } catch (e) { if (CUR === "card") renderCard(failText(e)); }
}

/* ---------- verification (server is the only source of truth) ---------- */
async function check(p) {
  const r = await fetch(`${API}/payment-status?since=${p.since}`, { headers: { Authorization: "Bearer " + await token() } });
  if (!r.ok) throw new Error("status-" + r.status);
  const d = await r.json(), s = String(d.status || "").toLowerCase();
  if (s === "paid" && d.code) return { kind: "paid", d };
  if (s === "cancelled" || s === "canceled") return { kind: "cancelled" };
  if (s === "failed" || s === "declined" || s === "expired") return { kind: "failed" };
  return { kind: "pending" };
}
async function activate(tier, code) {
  if (activating) return; activating = true;
  try {
    renderActivating();
    const res = tier === "weekend" ? await window.unlockWeekendCode(code) : tier === "elite" ? await window.unlockVipCode(code) : await window.unlockExtraVipCode(tier, code);
    if (res && res.ok) { store.clear(); document.querySelectorAll(".renew-open").forEach(el => el.classList.remove("renew-open")); renderDone(tier); } else renderActivationIssue(tier);
  } catch { renderActivationIssue(tier); } finally { activating = false; }
}
const sheetOpen = () => { const b = $("ckBack"); return !!b && b.classList.contains("open"); };
// forceUi=true: the person asked ("Check again" etc.). Otherwise the sheet opens by itself only ONCE per payment;
// every later return to the app is a silent check that only speaks up when the payment is confirmed.
async function watch(forceUi) {
  const p = store.get();
  if (!p || Date.now() - p.at > KEEP_MS) { store.clear(); return; }
  const my = ++run, fresh = Date.now() - p.at < FRESH_MS;
  try { await auth().authStateReady?.(); } catch {}
  if (my !== run) return;
  if (!auth().currentUser || auth().currentUser.isAnonymous) return;   // signed out / guest: nothing to verify, stay quiet
  const ui = forceUi === true || (fresh && !p.seen) || sheetOpen();
  if (ui) { if (!p.seen) { p.seen = true; store.set(p); } renderVerifying(p); }
  const t0 = Date.now();
  let late = false;
  const tick = async () => {
    if (my !== run) return;
    try {
      const res = await check(p);
      if (my !== run) return;
      if (res.kind === "paid") return activate(res.d.tier || p.tier, res.d.code);
      if (res.kind === "cancelled" || res.kind === "failed") { store.clear(); if (sheetOpen()) renderTerminal(res.kind, p); return; }
    } catch { /* offline or signed out: try again on the next tick */ }
    if (!fresh) return;                                    // old payment: one quiet check
    if (Date.now() - p.at > FRESH_MS) return;              // stop after 20 minutes
    if (!late && Date.now() - t0 > WATCH_MS) { late = true; if (sheetOpen()) renderLate(); }
    setTimeout(tick, late ? 10000 : 3000);                 // after the "still waiting" notice, keep checking quietly
  };
  tick();
}

window.openCheckout = function (tier) {
  const plan = selectedPlan(tier); if (!plan) return;
  run++; S = { tier, plan }; go();
};
window.closeCheckout = function () {
  hideSheet();
  if (hasEntry) { const n = ckN; hasEntry = false; ckN = 0; if (n > 0) { swallow = true; setTimeout(() => { swallow = false; }, 600); history.go(-n); } }   // drop every history entry the sheet added
};   // keeps verifying in the background
window.ckCheck = () => watch(true);

// Phone/browser Back while the sheet is open. Runs before the app's own popstate handler and stops it,
// so the page underneath keeps its current view.
window.addEventListener("popstate", e => {
  if (swallow) { swallow = false; e.stopImmediatePropagation(); return; }          // our own history.go() from closeCheckout
  if (hasEntry) {
    e.stopImmediatePropagation();
    const n = e.state && e.state.v === "ck" ? (e.state.n || 1) : 0;
    ckN = n;
    if (!sheetOpen()) { hasEntry = false; ckN = 0; return; }
    const prev = CUR === "num" && S.method !== "ug" ? renderNetwork : null;
    if (n >= 1 && prev) { goBack(prev); return; }   // one step back inside the sheet
    // first screen, or a status screen: leave the sheet (and unwind any entries still above the page)
    hasEntry = false; ckN = 0; hideSheet();
    if (n > 0) { swallow = true; setTimeout(() => { swallow = false; }, 600); history.go(-n); }
    return;
  }
  if (e.state && e.state.v === "ck") { e.stopImmediatePropagation(); swallow = true; setTimeout(() => { swallow = false; }, 600); history.back(); }   // Forward onto a stale sheet entry
}, true);

// Coming back from the payment page (tab switch, back button, or a fresh page load): reconcile with the server.
const resume = () => { if (store.get() && !activating) setTimeout(watch, 600); };
document.addEventListener("visibilitychange", () => { if (!document.hidden) resume(); });
window.addEventListener("pageshow", e => { if (e.persisted) resume(); });
resume();
