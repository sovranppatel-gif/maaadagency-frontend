"use client";

import { Suspense } from "react";
import { QuotationList } from "@/components/quotations/QuotationList";

export default function MasterAdminQuotationsPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-muted">Loading quotations…</div>}>
      <QuotationList audience="admin" />
    </Suspense>
  );
}
