import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";

export interface FirebasePublicConfig {
  apiKey: string;
  authDomain?: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
}

function cleanEnv(value: string | undefined): string {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.startsWith("YOUR_")) return "";
  return trimmed;
}

export function getFirebasePublicConfig(): FirebasePublicConfig | null {
  const apiKey = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY);
  const projectId = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const messagingSenderId = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID);
  const appId = cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID);

  if (!apiKey || !projectId || !messagingSenderId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN) || undefined,
    projectId,
    storageBucket: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET) || undefined,
    messagingSenderId,
    appId,
    measurementId: cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID) || undefined,
  };
}

export function getFirebaseVapidKey(): string {
  return cleanEnv(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY);
}

export function isFirebaseClientConfigured(): boolean {
  return Boolean(getFirebasePublicConfig());
}

export function getFirebaseClientApp(): FirebaseApp | null {
  const cfg = getFirebasePublicConfig();
  if (!cfg) return null;
  if (getApps().length > 0) return getApp();
  return initializeApp(cfg);
}
