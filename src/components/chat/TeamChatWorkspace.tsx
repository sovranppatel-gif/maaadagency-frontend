"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  Check,
  CheckCheck,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  UserPlus,
  Users,
  Wifi,
} from "lucide-react";
import {
  createOrOpenChatConversation,
  listChatConversations,
  listChatMessages,
  markChatConversationRead,
  sendChatMessage,
} from "@/lib/api/chat";
import { getLeads } from "@/lib/api/leads";
import { getWorks } from "@/lib/api/works";
import { subscribeFirestoreChatMessages } from "@/lib/firebase/firestore";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChatConversationItem, ChatMessageItem, Lead, Work } from "@/lib/types";

export function TeamChatWorkspace({
  portal,
  initialRoomId,
}: {
  portal: "admin" | "employee";
  initialRoomId?: string;
}) {
  const [conversations, setConversations] = useState<ChatConversationItem[]>([]);
  const [peers, setPeers] = useState<Array<{ userId: string; name: string; role: string }>>([]);
  const [myUid, setMyUid] = useState("");
  const [selectedId, setSelectedId] = useState<string>(initialRoomId || "");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [realtimeMode, setRealtimeMode] = useState<"firestore" | "rest">("rest");
  const [draftBody, setDraftBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  // Start-new-chat drawer state
  const [newChatMode, setNewChatMode] = useState<"NONE" | "DIRECT" | "LEAD" | "WORK">("NONE");
  const [leadOptions, setLeadOptions] = useState<Lead[]>([]);
  const [workOptions, setWorkOptions] = useState<Work[]>([]);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const selectedConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) || null,
    [conversations, selectedId]
  );

  const loadConversations = useCallback(async () => {
    try {
      const data = await listChatConversations();
      setConversations(data.conversations);
      setPeers(data.peers);
      setMyUid(data.myUid);
      setSelectedId((prev) => {
        if (prev && data.conversations.some((c) => c.id === prev)) return prev;
        return data.conversations[0]?.id || "";
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load team chat.");
    } finally {
      setLoadingConvos(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadConversations();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadConversations]);

  // Subscribe to selected room messages (Firestore primary, REST polling fallback)
  useEffect(() => {
    const convId = selectedConversation?.id;
    const roomKey = selectedConversation?.roomKey;
    const hasUnread = Boolean(selectedConversation && selectedConversation.unreadCount > 0);
    if (!convId || !roomKey) {
      return;
    }

    let cancelled = false;
    let unsubFirestore = () => {};
    let pollTimer: number | null = null;

    async function loadRestMessages(showSpinner: boolean) {
      if (!convId) return;
      if (showSpinner) setLoadingMessages(true);
      try {
        const list = await listChatMessages(convId);
        if (!cancelled) {
          setMessages(list);
          if (hasUnread) {
            void markChatConversationRead(convId)
              .then((updated) => {
                if (!cancelled) {
                  setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                }
              })
              .catch(() => {});
          }
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load messages.");
      } finally {
        if (!cancelled && showSpinner) setLoadingMessages(false);
      }
    }

    void loadRestMessages(true);

    void subscribeFirestoreChatMessages(
      roomKey,
      (fsMessages) => {
        if (cancelled) return;
        setRealtimeMode("firestore");
        setMessages(fsMessages);
      },
      () => {
        if (cancelled) return;
        setRealtimeMode("rest");
        if (!pollTimer) {
          pollTimer = window.setInterval(() => {
            void loadRestMessages(false);
            void loadConversations();
          }, 8000);
        }
      }
    ).then((unsub) => {
      if (cancelled) unsub();
      else unsubFirestore = unsub;
    });

    return () => {
      cancelled = true;
      unsubFirestore();
      if (pollTimer) window.clearInterval(pollTimer);
    };
  }, [selectedConversation, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  async function openNewChatDrawer(mode: "DIRECT" | "LEAD" | "WORK") {
    setNewChatMode((prev) => (prev === mode ? "NONE" : mode));
    if (mode === "LEAD" && leadOptions.length === 0) {
      getLeads().then((list) => setLeadOptions(list.slice(0, 30))).catch(() => {});
    }
    if (mode === "WORK" && workOptions.length === 0) {
      getWorks().then((list) => setWorkOptions(list.slice(0, 30))).catch(() => {});
    }
  }

  async function handleStartRoom(payload: {
    type: "DIRECT" | "LEAD" | "WORK";
    targetUserId?: string;
    leadId?: string;
    workId?: string;
  }) {
    setCreatingRoom(true);
    setError("");
    try {
      const created = await createOrOpenChatConversation(payload);
      await loadConversations();
      setSelectedId(created.id);
      setNewChatMode("NONE");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat room.");
    } finally {
      setCreatingRoom(false);
    }
  }

  async function handleSendMessage(event: FormEvent) {
    event.preventDefault();
    if (!selectedConversation || !draftBody.trim() || sending) return;
    const body = draftBody.trim();
    setSending(true);
    setError("");
    try {
      const msg = await sendChatMessage(selectedConversation.id, body, crypto.randomUUID());
      setDraftBody("");
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-fg sm:text-2xl">Internal Team Chat</h1>
          <p className="mt-1 text-sm text-muted">
            {portal === "admin"
              ? "Coordinate with Sales & Execution team members across Direct, Lead, and Work Order rooms."
              : "Message Master Admin and team leads directly on your assigned Leads and Work Orders."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void openNewChatDrawer("DIRECT")}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <UserPlus className="h-3.5 w-3.5 text-accent" /> Direct Message
          </button>
          <button
            type="button"
            onClick={() => void openNewChatDrawer("LEAD")}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <Users className="h-3.5 w-3.5 text-accent" /> Lead Room
          </button>
          <button
            type="button"
            onClick={() => void openNewChatDrawer("WORK")}
            className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-2 text-xs font-bold text-fg hover:bg-surface-2"
          >
            <Briefcase className="h-3.5 w-3.5 text-accent" /> Work Room
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-control border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
          {error}
        </p>
      )}

      {newChatMode !== "NONE" && (
        <div className="rounded-card border border-border bg-surface p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">
              {newChatMode === "DIRECT" && "Start Direct Conversation"}
              {newChatMode === "LEAD" && "Open Lead Discussion Room"}
              {newChatMode === "WORK" && "Open Work Order Discussion Room"}
            </p>
            <button
              type="button"
              onClick={() => setNewChatMode("NONE")}
              className="text-xs font-semibold text-muted hover:text-fg"
            >
              Close
            </button>
          </div>
          {newChatMode === "DIRECT" && (
            <div className="flex flex-wrap gap-2">
              {peers.length === 0 && <p className="text-xs text-muted">No other active team members found.</p>}
              {peers.map((peer) => (
                <button
                  key={peer.userId}
                  type="button"
                  disabled={creatingRoom}
                  onClick={() => void handleStartRoom({ type: "DIRECT", targetUserId: peer.userId })}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-3 py-1.5 text-xs font-semibold text-fg hover:border-accent"
                >
                  <Plus className="h-3 w-3" /> {peer.name} ({peer.role === "MASTER_ADMIN" ? "Admin" : "Employee"})
                </button>
              ))}
            </div>
          )}
          {newChatMode === "LEAD" && (
            <div className="grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {leadOptions.length === 0 && <p className="text-xs text-muted">No leads available.</p>}
              {leadOptions.map((lead) => (
                <button
                  key={lead.id}
                  type="button"
                  disabled={creatingRoom}
                  onClick={() => void handleStartRoom({ type: "LEAD", leadId: lead.id })}
                  className="rounded-control border border-border bg-surface-2/60 p-2.5 text-left text-xs hover:border-accent"
                >
                  <p className="font-bold text-fg truncate">{lead.code || "Lead"} — {lead.clientName}</p>
                  <p className="text-muted truncate">{lead.service}</p>
                </button>
              ))}
            </div>
          )}
          {newChatMode === "WORK" && (
            <div className="grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {workOptions.length === 0 && <p className="text-xs text-muted">No work orders available.</p>}
              {workOptions.map((work) => (
                <button
                  key={work.id}
                  type="button"
                  disabled={creatingRoom}
                  onClick={() => void handleStartRoom({ type: "WORK", workId: work.id })}
                  className="rounded-control border border-border bg-surface-2/60 p-2.5 text-left text-xs hover:border-accent"
                >
                  <p className="font-bold text-fg truncate">{work.code} — {work.title}</p>
                  <p className="text-muted truncate">{work.clientName}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-card border border-border bg-surface shadow-sm lg:grid-cols-[300px_1fr]">
        {/* Conversation list */}
        <aside className="border-b border-border bg-surface-2/30 lg:border-b-0 lg:border-r">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wider text-muted">Conversations ({conversations.length})</p>
            <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-muted border border-border">
              <Wifi className="h-2.5 w-2.5 text-success" />
              {realtimeMode === "firestore" ? "Firestore Live" : "REST Sync"}
            </span>
          </div>

          {loadingConvos ? (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading rooms…
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted">
              No active conversations yet. Start a Direct, Lead, or Work room above.
            </div>
          ) : (
            <ul className="divide-y divide-border/70 max-h-[520px] overflow-y-auto">
              {conversations.map((convo) => {
                const active = convo.id === selectedId;
                return (
                  <li key={convo.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(convo.id)}
                      className={cn(
                        "flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors",
                        active ? "bg-accent-soft/40 border-l-2 border-accent" : "hover:bg-surface-2"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-surface px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted border border-border">
                            {convo.type}
                          </span>
                          <p className="truncate text-xs font-bold text-fg">{convo.title}</p>
                        </div>
                        <p className="mt-1 truncate text-[11px] text-muted">
                          {convo.lastMessagePreview || `${convo.participantSummary.length} participants`}
                        </p>
                      </div>
                      {convo.unreadCount > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-bold text-accent-fg">
                          {convo.unreadCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Active thread */}
        <section className="flex flex-col bg-surface">
          {!selectedConversation ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-muted">
              <MessageSquare className="h-10 w-10 opacity-30" />
              <p className="mt-3 text-sm font-semibold text-fg">Select a conversation</p>
              <p className="mt-1 text-xs">Choose an existing channel or start a Direct, Lead, or Work Order thread.</p>
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-extrabold text-fg">{selectedConversation.title}</h2>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {selectedConversation.participantSummary.map((p) => (
                      <span
                        key={p.userId}
                        className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted"
                      >
                        {p.name} ({p.role === "MASTER_ADMIN" ? "Admin" : p.employeeRole || "Staff"})
                      </span>
                    ))}
                  </div>
                </div>
                {selectedConversation.unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void markChatConversationRead(selectedConversation.id).then(loadConversations)}
                    className="inline-flex items-center gap-1 rounded-control border border-border px-2.5 py-1 text-xs font-semibold text-fg hover:bg-surface-2"
                  >
                    <CheckCheck className="h-3.5 w-3.5 text-success" /> Mark Read
                  </button>
                )}
              </header>

              <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5 max-h-[420px]">
                {loadingMessages && messages.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading messages…
                  </div>
                ) : messages.length === 0 ? (
                  <p className="py-12 text-center text-xs text-muted">No messages yet. Say hello to get started.</p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderUid === myUid;
                    return (
                      <div key={msg.id} className={cn("flex flex-col", isMine ? "items-end" : "items-start")}>
                        <div className="mb-1 flex items-center gap-1.5 text-[10px] text-muted">
                          <span className="font-bold text-fg">{isMine ? "You" : msg.senderName}</span>
                          <span>·</span>
                          <span>{formatDateTime(msg.createdAt)}</span>
                        </div>
                        <div
                          className={cn(
                            "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap",
                            isMine
                              ? "bg-accent text-accent-fg rounded-br-sm"
                              : "bg-surface-2 text-fg border border-border rounded-bl-sm"
                          )}
                        >
                          {msg.body}
                        </div>
                        {isMine && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-muted">
                            {msg.readByUids.length > 1 ? (
                              <>
                                <CheckCheck className="h-3 w-3 text-success" /> Seen
                              </>
                            ) : (
                              <>
                                <Check className="h-3 w-3" /> Sent
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={handleSendMessage} className="flex items-center gap-2 border-t border-border p-3 sm:p-4">
                <input
                  type="text"
                  maxLength={4000}
                  value={draftBody}
                  onChange={(e) => setDraftBody(e.target.value)}
                  placeholder="Write a message to this team thread…"
                  className="flex-1 rounded-control border border-border bg-surface px-3.5 py-2.5 text-sm text-fg outline-none focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={sending || !draftBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-control bg-accent px-4 py-2.5 text-xs font-bold text-accent-fg hover:bg-accent-hover disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  Send
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
