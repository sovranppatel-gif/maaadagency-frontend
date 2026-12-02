"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TeamChatWorkspace } from "@/components/chat/TeamChatWorkspace";

function EmployeeChatInner() {
  const searchParams = useSearchParams();
  const room = searchParams.get("room") || undefined;
  return <TeamChatWorkspace portal="employee" initialRoomId={room} />;
}

export default function EmployeeChatPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-xs text-muted">Loading team chat…</div>}>
      <EmployeeChatInner />
    </Suspense>
  );
}
