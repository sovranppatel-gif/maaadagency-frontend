import { collection, getFirestore, onSnapshot, orderBy, query } from "firebase/firestore";
import { getFirebaseClientApp } from "./client";
import { ensureFirebaseSignedIn } from "./auth";
import type { ChatMessageItem } from "@/lib/types";

export async function subscribeFirestoreChatMessages(
  roomKey: string,
  onMessages: (messages: ChatMessageItem[]) => void,
  onFallback?: (reason: string) => void
): Promise<() => void> {
  const app = getFirebaseClientApp();
  if (!app || !roomKey) {
    onFallback?.("Firestore unavailable");
    return () => {};
  }

  const authCheck = await ensureFirebaseSignedIn();
  if (!authCheck.ok) {
    onFallback?.(authCheck.reason || "Firebase auth bridge unavailable");
    return () => {};
  }

  try {
    const db = getFirestore(app);
    const messagesRef = collection(db, "crm_conversations", roomKey, "messages");
    const q = query(messagesRef, orderBy("createdAt", "asc"));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: ChatMessageItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            conversationId: roomKey,
            roomKey,
            senderUserId: String(data.senderUserId || ""),
            senderUid: String(data.senderUid || ""),
            senderName: String(data.senderName || "Team Member"),
            senderRole: String(data.senderRole || "EMPLOYEE"),
            body: String(data.body || ""),
            readByUids: Array.isArray(data.readByUids) ? data.readByUids : [],
            createdAt: String(data.createdAt || new Date().toISOString()),
          };
        });
        onMessages(list);
      },
      (err) => {
        onFallback?.(err?.message || "Firestore listener closed");
      }
    );
    return unsubscribe;
  } catch (err) {
    onFallback?.(err instanceof Error ? err.message : "Firestore connection error");
    return () => {};
  }
}
