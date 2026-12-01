"use client";

import { Pagination } from "@/components/master-admin/ui/Pagination";

export function EmployeePagination({
  page,
  totalPages,
  disabled,
  onChange,
}: {
  page: number;
  totalPages: number;
  disabled?: boolean;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className={disabled ? "pointer-events-none px-4 pb-3 opacity-60 sm:px-5" : "px-4 pb-3 sm:px-5"}>
      <Pagination page={page} totalPages={totalPages} onChange={onChange} />
    </div>
  );
}
