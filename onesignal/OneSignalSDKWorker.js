// Support chat pushes get "Reply" and "Mark as read", like the Android app. Everything else is left to OneSignal.
// This code must stay ABOVE importScripts so it runs before OneSignal's own handlers.
const REPLY_URL = "https://pxsayqtnrrqwwtivxqdo.supabase.co/functions/v1/chat-reply";
const show = self.registration.showNotification.bind(self.registration);

// The reply token travels in the push's additional data; its exact place depends on the SDK
function findToken(o, depth = 0) {
  if (!o || typeof o !== "object" || depth > 4) return "";
  if (o.type === "support" && typeof o.reply === "string") return o.reply;
  for (const v of Object.values(o)) { const t = findToken(v, depth + 1); if (t) return t; }
  return "";
}

self.registration.showNotification = (title, options = {}) => {
  if (!String(title).startsWith("Oddza Support")) return show(title, options);
  const token = findToken(options.data);
  // One bullet per message: a list when expanded, and still readable when Android squeezes it into one line
  const lines = String(options.body || "").split("\n").filter(Boolean);
  const body = lines.length > 1 ? lines.map(l => "• " + l).join("\n") : lines[0] || "";
  return show(title, {
    ...options,
    body,
    tag: "oddza-chat", renotify: true,
    data: { ...options.data, ozChat: { token, title } },
    actions: [
      { action: "oz-reply", title: "Reply", ...(token ? { type: "text", placeholder: "Type a message" } : {}) },
      { action: "oz-read", title: "Mark as read" }
    ]
  });
};

self.addEventListener("notificationclick", event => {
  const chat = event.notification.data && event.notification.data.ozChat;
  if (!chat || !event.action.startsWith("oz-")) return;     // a tap on the message itself: OneSignal opens the site
  event.stopImmediatePropagation();
  const isReply = event.action === "oz-reply";
  const text = (event.reply || "").trim();
  const n = event.notification;
  n.close();
  const open = () => clients.openWindow("/?push=" + (isReply ? "chat" : "read"));
  if (!chat.token || (isReply && !text)) return event.waitUntil(open());

  const again = body => show(chat.title, { body, tag: "oddza-chat", icon: n.icon, badge: n.badge, data: n.data, silent: true });
  event.waitUntil(fetch(REPLY_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },               // no CORS preflight
    body: JSON.stringify({ token: chat.token, text: isReply ? text : "" })
  }).then(r => {
    if (!r.ok) throw new Error(r.status);
    if (isReply) return again("You: " + text);
  }).catch(() => again(isReply ? "Not confirmed. Open the chat to check: " + text : "Not marked as read. Open the chat.")));
});

self.addEventListener("install", () => self.skipWaiting());   // a new version takes over at once

importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
