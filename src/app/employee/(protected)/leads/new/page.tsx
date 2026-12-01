"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, PlusCircle } from "lucide-react";
import { Card, CardHeader } from "@/components/master-admin/ui/Card";
import { useToast } from "@/components/master-admin/ui/ToastProvider";
import { createLeadWithMeta } from "@/lib/api/leads";
import { getServices } from "@/lib/api/services";
import type { LeadSource, Priority } from "@/lib/types";

const employeeSources: Array<{ value: LeadSource; label: string }> = [
  { value: "EMPLOYEE_MANUAL", label: "Employee Direct Entry (Default)" },
  { value: "Phone Call", label: "Phone Call" },
  { value: "Office Walk-in", label: "Office Walk-in" },
  { value: "Referral", label: "Referral" },
  { value: "Website", label: "Website" },
  { value: "Other", label: "Other" },
];

const priorities: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];
const fallbackServices = ["Hoarding", "LED Signage", "Printing", "Digital Marketing", "Branding", "Other"];

const inputClass =
  "mt-1.5 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent";

export default function EmployeeNewLeadPage() {
  const router = useRouter();
  const { push } = useToast();
  const [services, setServices] = useState<string[]>(fallbackServices);
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [service, setService] = useState("");
  const [requirement, setRequirement] = useState("");
  const [source, setSource] = useState<LeadSource>("EMPLOYEE_MANUAL");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [locationAddress, setLocationAddress] = useState("");
  const [preferredContactTime, setPreferredContactTime] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const idempotencyKey = useRef<string | null>(null);
  const submitLock = useRef(false);

  useEffect(() => {
    let active = true;
    getServices()
      .then((list) => {
        if (!active) return;
        const activeNames = list.filter((item) => item.status === "Active").map((item) => item.name);
        if (activeNames.length > 0) setServices(activeNames);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitLock.current) return;

    setError("");
    if (!clientName.trim() || !phone.trim() || !service.trim() || !requirement.trim()) {
      setError("Please fill all required fields: Customer Name, Mobile Number, Required Service, and Requirement.");
      return;
    }

    if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
    submitLock.current = true;
    setSubmitting(true);

    try {
      const { lead, warnings } = await createLeadWithMeta(
        {
          clientName: clientName.trim(),
          contactPersonName: clientName.trim(),
          phone: phone.trim(),
          alternatePhone: alternatePhone.trim() || undefined,
          email: email.trim() || undefined,
          company: company.trim() || undefined,
          service: service.trim(),
          requirement: requirement.trim(),
          description: requirement.trim(),
          source,
          priority,
          locationAddress: locationAddress.trim() || undefined,
          preferredContactTime: preferredContactTime.trim() || undefined,
          notes: notes.trim() || undefined,
        },
        idempotencyKey.current
      );
      idempotencyKey.current = null;
      push({
        kind: "success",
        title: `Lead ${lead.code ?? ""} created`,
        description: warnings.length > 0 ? warnings[0] : "Assigned to your account and synced to the central CRM.",
      });
      router.push(`/employee/leads/${lead.code ?? lead.id}`);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not create lead. Please review inputs and retry.";
      setError(message);
      push({ kind: "error", title: "Could not create lead", description: message });
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/employee/leads" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to My Leads
        </Link>
      </div>

      <Card>
        <CardHeader
          title="Register New Lead"
          subtitle="Newly created leads are stored in the central agency database, assigned to you as Sales Owner, and visible to Master Admin immediately."
        />

        {error && (
          <p role="alert" className="mb-4 rounded-card border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-muted">
              Customer Name *
              <input
                required
                maxLength={160}
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Rajesh Sharma"
                className={inputClass}
              />
            </label>

            <label className="text-xs font-semibold text-muted">
              Primary Mobile Number *
              <input
                required
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className={inputClass}
              />
            </label>

            <label className="text-xs font-semibold text-muted">
              Alternate Mobile Number (optional)
              <input
                type="tel"
                maxLength={30}
                value={alternatePhone}
                onChange={(e) => setAlternatePhone(e.target.value)}
                placeholder="Optional second number"
                className={inputClass}
              />
            </label>

            <label className="text-xs font-semibold text-muted">
              Email (optional)
              <input
                type="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="client@company.com"
                className={inputClass}
              />
            </label>

            <label className="text-xs font-semibold text-muted">
              Business / Company Name (optional)
              <input
                maxLength={160}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Apex Mart Pvt Ltd"
                className={inputClass}
              />
            </label>

            <label className="text-xs font-semibold text-muted">
              Required Service *
              <select
                required
                value={service}
                onChange={(e) => setService(e.target.value)}
                className={inputClass}
              >
                <option value="" disabled>
                  Select required service…
                </option>
                {services.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-muted">
              Lead Source
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className={inputClass}
              >
                {employeeSources.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-muted">
              Priority
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
                className={inputClass}
              >
                {priorities.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-muted">
              Location / Address (optional)
              <input
                maxLength={500}
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                placeholder="Area, city, or site address"
                className={inputClass}
              />
            </label>

            <label className="text-xs font-semibold text-muted">
              Preferred Contact Time (optional)
              <input
                maxLength={120}
                value={preferredContactTime}
                onChange={(e) => setPreferredContactTime(e.target.value)}
                placeholder="e.g. Weekdays 11 AM - 2 PM"
                className={inputClass}
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-muted">
            Requirement Description *
            <textarea
              required
              rows={3}
              maxLength={5000}
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              placeholder="Describe branding, dimensions, locations, quantity, or campaign requirements..."
              className={inputClass}
            />
          </label>

          <label className="block text-xs font-semibold text-muted">
            Notes (optional)
            <textarea
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Additional conversation context or remarks..."
              className={inputClass}
            />
          </label>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            <Link
              href="/employee/leads"
              className="rounded-control border border-border bg-surface px-4 py-2.5 text-sm font-bold text-fg transition-colors hover:bg-surface-2"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-control bg-accent px-5 py-2.5 text-sm font-bold text-accent-fg transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <PlusCircle className="h-4 w-4" aria-hidden />}
              Create Lead
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
