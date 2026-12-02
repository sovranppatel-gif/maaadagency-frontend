import { getAuth, signInWithCustomToken, signOut } from "firebase/auth";
import { http } from "@/lib/http";
import { getFirebaseClientApp } from "./client";

interface FirebaseTokenResponse {
  configured: boolean;
  firebaseToken: string | null;
  uid: string;
  reason?: string;
}

let inFlightSignIn: Promise<boolean> | null = null;

export async function ensureFirebaseSignedIn(): Promise<{ ok: boolean; reason?: string }> {
  const app = getFirebaseClientApp();
  if (!app) {
    return { ok: false, reason: "Firebase Web SDK environment config missing" };
  }

  const auth = getAuth(app);
  if (auth.currentUser) {
    return { ok: true };
  }

  if (!inFlightSignIn) {
    inFlightSignIn = (async () => {
      try {
        const res = await http.post<FirebaseTokenResponse>("/auth/firebase-token");
        if (!res.configured || !res.firebaseToken) {
          return false;
        }
        await signInWithCustomToken(auth, res.firebaseToken);
        return true;
      } catch {
        return false;
      } finally {
        inFlightSignIn = null;
      }
    })();
  }

  const ok = await inFlightSignIn;
  return ok
    ? { ok: true }
    : { ok: false, reason: "Firebase Admin custom token bridge unavailable" };
}

export async function signOutFirebase(): Promise<void> {
  const app = getFirebaseClientApp();
  if (!app) return;
  try {
    const auth = getAuth(app);
    if (auth.currentUser) {
      await signOut(auth);
    }
  } catch {
    // Non-fatal
  }
}
