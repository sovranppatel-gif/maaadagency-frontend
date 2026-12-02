import type { ChatConversationItem, ChatMessageItem } from "@/lib/types";
import { http } from "../http";

export async function listChatConversations(): Promise<{
  myUid: string;
  conversations: ChatConversationItem[];
  peers: Array<{ userId: string; name: string; role: string }>;
}> {
  return http.get("/chat/conversations", { cache: "no-store" });
}

export async function createOrOpenChatConversation(payload: {
  type: "DIRECT" | "LEAD" | "WORK";
  targetUserId?: string;
  leadId?: string;
  workId?: string;
}): Promise<ChatConversationItem> {
  return http.post<ChatConversationItem>("/chat/conversations", payload);
}

export async function listChatMessages(conversationId: string): Promise<ChatMessageItem[]> {
  return http.get<ChatMessageItem[]>(`/chat/conversations/${conversationId}/messages`, {
    cache: "no-store",
  });
}

export async function sendChatMessage(
  conversationId: string,
  body: string,
  clientMessageId?: string
): Promise<ChatMessageItem> {
  return http.post<ChatMessageItem>(`/chat/conversations/${conversationId}/messages`, {
    body,
    clientMessageId,
  });
}

export async function markChatConversationRead(conversationId: string): Promise<ChatConversationItem> {
  return http.post<ChatConversationItem>(`/chat/conversations/${conversationId}/read`);
}
