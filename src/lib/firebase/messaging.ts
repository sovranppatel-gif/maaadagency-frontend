import { deleteToken, getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { getFirebaseClientApp, getFirebasePublicConfig, getFirebaseVapidKey } from "./client";
import { registerPushDevice, unregisterPushDevice } from "@/lib/api/notifications";

const TOKEN_STORAGE_KEY = "maaad_fcm_device_token";

export function getStoredFcmToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function storeFcmToken(token: string) {
  if (typeof window === "undefined") return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getBrowserNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

/**
 * Only called on explicit user action (button toggle) — never on mount/page-load.
 */
export async function enableWebPushNotifications(): Promise<{
  ok: boolean;
  token?: string;
  reason?: string;
}> {
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) {
    return { ok: false, reason: "Browser does not support web push notifications" };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return { ok: false, reason: "Firebase Cloud Messaging is not supported in this browser context" };
  }

  const app = getFirebaseClientApp();
  const cfg = getFirebasePublicConfig();
  const vapidKey = getFirebaseVapidKey();
  if (!app || !cfg) {
    return { ok: false, reason: "Firebase client config is missing" };
  }
  if (!vapidKey) {
    return { ok: false, reason: "VAPID Web Push key (NEXT_PUBLIC_FIREBASE_VAPID_KEY) is not configured" };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      reason: permission === "denied" ? "Browser notification permission denied" : "Permission dismissed",
    };
  }

  const swParams = new URLSearchParams({
    apiKey: cfg.apiKey,
    projectId: cfg.projectId,
    messagingSenderId: cfg.messagingSenderId,
    appId: cfg.appId,
    ...(cfg.authDomain ? { authDomain: cfg.authDomain } : {}),
    ...(cfg.storageBucket ? { storageBucket: cfg.storageBucket } : {}),
  });

  const registration = await navigator.serviceWorker.register(
    `/firebase-messaging-sw.js?${swParams.toString()}`
  );
  const messaging = getMessaging(app);
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return { ok: false, reason: "Could not obtain FCM registration token" };
  }

  await registerPushDevice({
    token,
    platform: "WEB",
    deviceLabel: navigator.userAgent.includes("Mobile") ? "Mobile Web" : "Desktop Web",
  });
  storeFcmToken(token);
  return { ok: true, token };
}

export async function disableWebPushNotifications(): Promise<void> {
  const token = getStoredFcmToken();
  if (token) {
    await unregisterPushDevice(token).catch(() => {});
  }
  try {
    const app = getFirebaseClientApp();
    if (app && (await isSupported().catch(() => false))) {
      await deleteToken(getMessaging(app)).catch(() => {});
    }
  } catch {
    // Non-fatal
  }
  storeFcmToken("");
}

export async function subscribeForegroundPush(
  onReceive: (payload: { title: string; body: string; href: string }) => void
): Promise<() => void> {
  const app = getFirebaseClientApp();
  if (!app || !(await isSupported().catch(() => false))) {
    return () => {};
  }
  if (getBrowserNotificationPermission() !== "granted") {
    return () => {};
  }
  const messaging = getMessaging(app);
  return onMessage(messaging, (payload) => {
    onReceive({
      title: payload.notification?.title || payload.data?.title || "MAAAD Agency CRM",
      body: payload.notification?.body || payload.data?.body || "",
      href: payload.fcmOptions?.link || payload.data?.href || "/",
    });
  });
}
