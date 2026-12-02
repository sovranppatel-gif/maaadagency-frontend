/* eslint-disable no-undef */
/* MAAAD Agency CRM — Firebase Cloud Messaging Service Worker (public identifiers only) */

function resolveFirebaseConfigFromUrl() {
  try {
    const params = new URL(self.location.href).searchParams;
    const apiKey = params.get("apiKey");
    const projectId = params.get("projectId");
    const messagingSenderId = params.get("messagingSenderId");
    const appId = params.get("appId");
    if (!apiKey || !projectId || !messagingSenderId || !appId) return null;
    return {
      apiKey,
      authDomain: params.get("authDomain") || undefined,
      projectId,
      storageBucket: params.get("storageBucket") || undefined,
      messagingSenderId,
      appId,
    };
  } catch {
    return null;
  }
}

let fcmInitialized = false;
try {
  importScripts(
    "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js",
    "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js"
  );
  const cfg = resolveFirebaseConfigFromUrl();
  if (cfg && typeof firebase !== "undefined") {
    firebase.initializeApp(cfg);
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const title = payload?.notification?.title || payload?.data?.title || "MAAAD Agency CRM";
      const body = payload?.notification?.body || payload?.data?.body || "";
      const href = payload?.fcmOptions?.link || payload?.data?.href || "/";
      self.registration.showNotification(title, {
        body,
        icon: "/images/logo.png",
        badge: "/images/logo.png",
        data: { href },
      });
    });
    fcmInitialized = true;
  }
} catch {
  fcmInitialized = false;
}

if (!fcmInitialized) {
  self.addEventListener("push", (event) => {
    try {
      const raw = event.data ? event.data.json() : {};
      const title = raw?.notification?.title || raw?.data?.title || "MAAAD Agency CRM";
      const body = raw?.notification?.body || raw?.data?.body || "";
      const href = raw?.fcmOptions?.link || raw?.data?.href || "/";
      event.waitUntil(
        self.registration.showNotification(title, {
          body,
          icon: "/images/logo.png",
          data: { href },
        })
      );
    } catch {
      // Ignore malformed push payload
    }
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.href || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
