"use client";

import { useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import {
  calculatePreviewLine,
  formatPaise,
  groupQuotationCatalog,
  parseQuantityToMilli,
  parseRateToBps,
  parseRupeesToPaise,
  type AdvancePaymentType,
  type Quotation,
  type QuotationCatalogService,
  type QuotationDraftInput,
  type QuotationLineItemInput,
} from "@/lib/api/quotations";

export interface QuotationEditorLine {
  key: string;
  serviceId: string;
  serviceName: string;
  description: string;
  quantity: string;
  unit: string;
  unitRate: string;
  discountPercent: string;
  taxPercent: string;
}

export interface QuotationFormState {
  title: string;
  scopeOfWork: string;
  deliverables: string;
  estimatedTimeline: string;
  exclusions: string;
  advancePaymentType: AdvancePaymentType;
  advancePaymentInput: string;
  advancePaymentNeedsUnitReview: boolean;
  paymentMilestones: string;
  validFrom: string;
  validUntil: string;
  paymentTerms: string;
  termsAndConditions: string;
  internalNotes: string;
  lines: QuotationEditorLine[];
}

const COMMON_UNITS = ["Unit", "Sq.ft", "Month", "Piece", "Campaign", "Page", "Package", "Service"] as const;
const GST_PRESETS = ["0", "5", "12", "18", "28"] as const;

export function formatQuotationDateInput(value?: string): string {
  if (!value) return "";
  return value.slice(0, 10);
}

export function defaultQuotationValidityDates(): { validFrom: string; validUntil: string } {
  const from = new Date();
  const until = new Date(from.getTime() + 15 * 24 * 60 * 60 * 1000);
  return {
    validFrom: from.toISOString().slice(0, 10),
    validUntil: until.toISOString().slice(0, 10),
  };
}

function emptyEditorLine(service?: { id?: string; name?: string }): QuotationEditorLine {
  return {
    key: crypto.randomUUID(),
    serviceId: service?.id ?? "",
    serviceName: service?.name ?? "",
    description: "",
    quantity: "1",
    unit: "Unit",
    unitRate: "0",
    discountPercent: "0",
    taxPercent: "18",
  };
}

export function buildQuotationFormState({
  initialQuotation,
  defaultTitle,
  defaultServiceName,
  defaultScope,
  services = [],
}: {
  initialQuotation?: Quotation | null;
  defaultTitle?: string;
  defaultServiceName?: string;
  defaultScope?: string;
  services?: QuotationCatalogService[];
} = {}): QuotationFormState {
  const defaults = defaultQuotationValidityDates();
  if (initialQuotation) {
    const advanceType: AdvancePaymentType = initialQuotation.advancePaymentType ?? "NONE";
    const rawAdvance = initialQuotation.advancePaymentValue ?? 0;
    const expectedUnit = advanceType === "PERCENTAGE" ? "BASIS_POINTS" : advanceType === "FIXED_INR" ? "PAISE" : undefined;
    const hasSafeUnit = rawAdvance === 0 || advanceType === "NONE" || initialQuotation.advancePaymentValueUnit === expectedUnit;
    const advancePaymentInput =
      !hasSafeUnit
        ? ""
        : advanceType === "PERCENTAGE"
        ? String(Number((rawAdvance / 100).toFixed(2)))
        : advanceType === "FIXED_INR"
          ? (rawAdvance / 100).toFixed(2)
          : "";
    return {
      title: initialQuotation.title ?? "",
      scopeOfWork: initialQuotation.scopeOfWork ?? "",
      deliverables: initialQuotation.deliverables ?? "",
      estimatedTimeline: initialQuotation.estimatedTimeline ?? "",
      exclusions: initialQuotation.exclusions ?? "",
      advancePaymentType: advanceType,
      advancePaymentInput,
      advancePaymentNeedsUnitReview: !hasSafeUnit,
      paymentMilestones: initialQuotation.paymentMilestones ?? "",
      validFrom: formatQuotationDateInput(initialQuotation.validFrom) || defaults.validFrom,
      validUntil: formatQuotationDateInput(initialQuotation.validUntil) || defaults.validUntil,
      paymentTerms: initialQuotation.paymentTerms ?? "",
      termsAndConditions: initialQuotation.termsAndConditions ?? "",
      internalNotes: initialQuotation.internalNotes ?? "",
      lines: initialQuotation.lineItems.length
        ? initialQuotation.lineItems.map((item, index) => ({
            key: item.id || `line-${index}`,
            serviceId: item.serviceId ?? "",
            serviceName: item.serviceName,
            description: item.description ?? "",
            quantity: (item.quantityMilli / 1000).toFixed(3).replace(/\.?0+$/, ""),
            unit: item.unit,
            unitRate: (item.unitRatePaise / 100).toFixed(2),
            discountPercent: (item.discountBps / 100).toFixed(2).replace(/\.?0+$/, ""),
            taxPercent: (item.taxRateBps / 100).toFixed(2).replace(/\.?0+$/, ""),
          }))
        : [emptyEditorLine()],
    };
  }

  const matchedService = defaultServiceName
    ? services.find((svc) => svc.name.trim().toLowerCase() === defaultServiceName.trim().toLowerCase())
    : undefined;

  return {
    title: defaultTitle ?? "",
    scopeOfWork: defaultScope ?? "",
    deliverables: "",
    estimatedTimeline: "",
    exclusions: "",
    advancePaymentType: "NONE",
    advancePaymentInput: "",
    advancePaymentNeedsUnitReview: false,
    paymentMilestones: "",
    validFrom: defaults.validFrom,
    validUntil: defaults.validUntil,
    paymentTerms: "50% advance on approval, balance prior to final handover.",
    termsAndConditions: "Valid until the date stated above. Any additional scope beyond listed deliverables will be quoted separately.",
    internalNotes: "",
    lines: [
      emptyEditorLine(
        matchedService ?? (defaultServiceName ? { id: "", name: defaultServiceName } : undefined)
      ),
    ],
  };
}

export function buildQuotationDraftPayload(
  state: QuotationFormState,
  options: { requireTitle?: boolean } = {}
): { payload: QuotationDraftInput | null; error: string } {
  if (state.advancePaymentNeedsUnitReview) {
    return {
      payload: null,
      error: "This quotation has a legacy advance with an unknown unit. Choose the correct advance type and re-enter its value before saving.",
    };
  }
  const title = state.title.trim();
  if (options.requireTitle && title.length < 2) {
    return { payload: null, error: "Please enter a quotation title (at least 2 characters)." };
  }
  if (!state.validFrom || !state.validUntil) {
    return { payload: null, error: "Select both Valid from and Valid until dates." };
  }
  if (new Date(state.validUntil) < new Date(state.validFrom)) {
    return { payload: null, error: "Valid until date must be on or after Valid from date." };
  }

  const lineItems: QuotationLineItemInput[] = [];
  let grandTotalPaise = 0;

  for (const [index, line] of state.lines.entries()) {
    const quantityMilli = parseQuantityToMilli(line.quantity);
    const unitRatePaise = parseRupeesToPaise(line.unitRate);
    const discountBps = parseRateToBps(line.discountPercent);
    const taxRateBps = parseRateToBps(line.taxPercent);
    if (!line.serviceName.trim()) {
      return { payload: null, error: `Select or enter a service name for line item ${index + 1}.` };
    }
    if (!quantityMilli) {
      return { payload: null, error: `Line item ${index + 1}: enter a valid positive quantity.` };
    }
    if (unitRatePaise === null) {
      return { payload: null, error: `Line item ${index + 1}: enter a valid INR unit rate.` };
    }
    if (discountBps === null || taxRateBps === null) {
      return { payload: null, error: `Line item ${index + 1}: discount and tax percentages must be between 0 and 100.` };
    }
    try {
      const calc = calculatePreviewLine({ quantityMilli, unitRatePaise, discountBps, taxRateBps });
      grandTotalPaise += calc.totalPaise;
    } catch (err) {
      return { payload: null, error: err instanceof Error ? err.message : `Line item ${index + 1} exceeds max total.` };
    }

    lineItems.push({
      serviceId: line.serviceId || undefined,
      serviceName: line.serviceName.trim(),
      description: line.description.trim(),
      quantityMilli,
      unit: line.unit.trim() || "Unit",
      unitRatePaise,
      discountBps,
      taxRateBps,
    });
  }

  let advancePaymentValue = 0;
  if (state.advancePaymentType === "PERCENTAGE") {
    const parsedBps = parseRateToBps(state.advancePaymentInput || "0");
    if (parsedBps === null) {
      return { payload: null, error: "Advance payment percentage must be between 0 and 100%." };
    }
    advancePaymentValue = parsedBps;
  } else if (state.advancePaymentType === "FIXED_INR") {
    const parsedPaise = parseRupeesToPaise(state.advancePaymentInput || "0");
    if (parsedPaise === null) {
      return { payload: null, error: "Enter a valid INR amount for fixed advance payment." };
    }
    if (parsedPaise > grandTotalPaise) {
      return { payload: null, error: `Fixed advance payment (${formatPaise(parsedPaise)}) cannot exceed grand total (${formatPaise(grandTotalPaise)}).` };
    }
    advancePaymentValue = parsedPaise;
  }

  return {
    payload: {
      title,
      scopeOfWork: state.scopeOfWork.trim(),
      deliverables: state.deliverables.trim(),
      estimatedTimeline: state.estimatedTimeline.trim(),
      exclusions: state.exclusions.trim(),
      advancePaymentType: state.advancePaymentType,
      advancePaymentValue,
      advancePaymentValueUnit:
        state.advancePaymentType === "PERCENTAGE"
          ? "BASIS_POINTS"
          : state.advancePaymentType === "FIXED_INR"
            ? "PAISE"
            : undefined,
      paymentMilestones: state.paymentMilestones.trim(),
      lineItems,
      validFrom: new Date(`${state.validFrom}T00:00:00.000Z`).toISOString(),
      validUntil: new Date(`${state.validUntil}T23:59:59.000Z`).toISOString(),
      currency: "INR",
      paymentTerms: state.paymentTerms.trim(),
      termsAndConditions: state.termsAndConditions.trim(),
      internalNotes: state.internalNotes.trim(),
    },
    error: "",
  };
}

export function computeQuotationPreviewTotals(state: QuotationFormState) {
  let subtotalPaise = 0;
  let discountPaise = 0;
  let taxPaise = 0;
  let totalPaise = 0;
  let overflow = false;

  for (const line of state.lines) {
    const quantityMilli = parseQuantityToMilli(line.quantity) ?? 0;
    const unitRatePaise = parseRupeesToPaise(line.unitRate) ?? 0;
    const discountBps = parseRateToBps(line.discountPercent) ?? 0;
    const taxRateBps = parseRateToBps(line.taxPercent) ?? 0;
    if (!quantityMilli) continue;
    try {
      const calc = calculatePreviewLine({ quantityMilli, unitRatePaise, discountBps, taxRateBps });
      subtotalPaise += calc.subtotalPaise;
      discountPaise += calc.discountPaise;
      taxPaise += calc.taxPaise;
      totalPaise += calc.totalPaise;
    } catch {
      overflow = true;
    }
  }

  let advancePaise = 0;
  if (state.advancePaymentType === "PERCENTAGE") {
    const bps = parseRateToBps(state.advancePaymentInput || "0") ?? 0;
    advancePaise = Math.round((totalPaise * bps) / 10_000);
  } else if (state.advancePaymentType === "FIXED_INR") {
    advancePaise = parseRupeesToPaise(state.advancePaymentInput || "0") ?? 0;
  }

  return { subtotalPaise, discountPaise, taxPaise, totalPaise, advancePaise, overflow };
}

export function QuotationFormFields({
  value,
  onChange,
  services,
  isEmployee,
  compact = false,
}: {
  value: QuotationFormState;
  onChange: (next: QuotationFormState) => void;
  services: QuotationCatalogService[];
  isEmployee: boolean;
  compact?: boolean;
}) {
  const [serviceFilter, setServiceFilter] = useState("");
  const { grouped, flat } = useMemo(() => groupQuotationCatalog(services), [services]);
  const preview = useMemo(() => computeQuotationPreviewTotals(value), [value]);

  const filteredGrouped = useMemo(() => {
    const q = serviceFilter.trim().toLowerCase();
    if (!q) return grouped;
    return grouped
      .map((grp) => ({
        group: grp.group,
        items: grp.items.filter((svc) => svc.name.toLowerCase().includes(q)),
      }))
      .filter((grp) => grp.items.length > 0);
  }, [grouped, serviceFilter]);

  function updateField<K extends keyof QuotationFormState>(field: K, val: QuotationFormState[K]) {
    onChange({
      ...value,
      [field]: val,
      ...(field === "advancePaymentType" || field === "advancePaymentInput"
        ? { advancePaymentNeedsUnitReview: false }
        : {}),
    });
  }

  function updateLine(index: number, patch: Partial<QuotationEditorLine>) {
    onChange({
      ...value,
      lines: value.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    });
  }

  function selectServiceForLine(index: number, selectedValue: string) {
    if (selectedValue === "__CUSTOM__") {
      updateLine(index, { serviceId: "", serviceName: "" });
      return;
    }
    const found = flat.find((svc) => (svc.id ? svc.id === selectedValue : `name:${svc.name}` === selectedValue));
    if (found) {
      updateLine(index, { serviceId: found.id || "", serviceName: found.name });
    }
  }

  function addLine() {
    onChange({
      ...value,
      lines: [...value.lines, emptyEditorLine()],
    });
  }

  function removeLine(index: number) {
    onChange({
      ...value,
      lines: value.lines.length <= 1 ? value.lines : value.lines.filter((_, i) => i !== index),
    });
  }

  const inputCls =
    "mt-1 w-full rounded-control border border-border bg-surface px-3 py-2 text-sm text-fg outline-none transition-colors focus:border-accent";

  return (
    <div className="space-y-4">
      <div className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        <label className={`text-xs font-semibold text-muted ${compact ? "sm:col-span-2" : "sm:col-span-1"}`}>
          Quotation title *
          <input
            type="text"
            maxLength={200}
            value={value.title}
            onChange={(e) => updateField("title", e.target.value)}
            placeholder="e.g. Digital Marketing & Outdoor Campaign"
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Valid from *
          <input
            type="date"
            value={value.validFrom}
            onChange={(e) => updateField("validFrom", e.target.value)}
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Valid until *
          <input
            type="date"
            value={value.validUntil}
            onChange={(e) => updateField("validUntil", e.target.value)}
            className={inputCls}
          />
        </label>
      </div>

      {/* Line Items */}
      <div className="space-y-3 rounded-card border border-border bg-surface p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-fg">Service line items</p>
            <p className="text-xs text-muted">Select services from catalog or enter a custom item. Amounts calculate live in INR.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 rounded-control border border-border bg-surface-2 px-2.5 py-1.5 text-xs">
              <Search className="h-3.5 w-3.5 text-subtle" aria-hidden />
              <input
                type="text"
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                placeholder="Filter catalog…"
                aria-label="Filter service catalog"
                className="w-32 bg-transparent text-xs text-fg outline-none placeholder:text-subtle"
              />
            </label>
            <button
              type="button"
              onClick={addLine}
              className="inline-flex items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-xs font-bold text-fg transition-colors hover:bg-surface-2"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Add item
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {value.lines.map((line, index) => {
            const qtyMilli = parseQuantityToMilli(line.quantity) ?? 0;
            const ratePaise = parseRupeesToPaise(line.unitRate) ?? 0;
            const discBps = parseRateToBps(line.discountPercent) ?? 0;
            const taxBps = parseRateToBps(line.taxPercent) ?? 0;
            let lineTotalText = formatPaise(0);
            if (qtyMilli > 0) {
              try {
                const lineCalc = calculatePreviewLine({
                  quantityMilli: qtyMilli,
                  unitRatePaise: ratePaise,
                  discountBps: discBps,
                  taxRateBps: taxBps,
                });
                lineTotalText = formatPaise(lineCalc.totalPaise);
              } catch {
                lineTotalText = "Exceeds max";
              }
            }

            const matchedOption = flat.find((svc) =>
              line.serviceId ? svc.id === line.serviceId : svc.name.toLowerCase() === line.serviceName.trim().toLowerCase()
            );
            const selectValue = matchedOption
              ? matchedOption.id || `name:${matchedOption.name}`
              : "__CUSTOM__";

            return (
              <div key={line.key} className="rounded-control border border-border bg-surface-2/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Item #{index + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-num text-xs font-bold text-fg">
                      Line total: {lineTotalText}
                    </span>
                    {value.lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(index)}
                        aria-label={`Remove line item ${index + 1}`}
                        className="inline-flex items-center gap-1 rounded-control px-2 py-1 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-semibold text-muted lg:col-span-2">
                    Service category
                    <select
                      value={selectValue}
                      onChange={(e) => selectServiceForLine(index, e.target.value)}
                      className={inputCls}
                    >
                      <option value="__CUSTOM__">Custom service / manual entry</option>
                      {filteredGrouped.map((grp) => (
                        <optgroup key={grp.group} label={grp.group}>
                          {grp.items.map((svc) => (
                            <option key={svc.id || svc.name} value={svc.id || `name:${svc.name}`}>
                              {svc.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-muted lg:col-span-2">
                    Service / item title *
                    <input
                      type="text"
                      maxLength={160}
                      value={line.serviceName}
                      onChange={(e) => updateLine(index, { serviceName: e.target.value, serviceId: "" })}
                      placeholder="Service display name"
                      className={inputCls}
                    />
                  </label>
                </div>

                <label className="block text-xs font-semibold text-muted">
                  Description / specifications
                  <input
                    type="text"
                    maxLength={2000}
                    value={line.description}
                    onChange={(e) => updateLine(index, { description: e.target.value })}
                    placeholder="Dimensions, duration, ad placements, deliverables for this line"
                    className={inputCls}
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <label className="text-xs font-semibold text-muted">
                    Qty *
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.quantity}
                      onChange={(e) => updateLine(index, { quantity: e.target.value })}
                      className={inputCls}
                    />
                  </label>
                  <label className="text-xs font-semibold text-muted">
                    Unit
                    <select
                      value={COMMON_UNITS.includes(line.unit as (typeof COMMON_UNITS)[number]) ? line.unit : "Unit"}
                      onChange={(e) => updateLine(index, { unit: e.target.value })}
                      className={inputCls}
                    >
                      {COMMON_UNITS.map((unitOpt) => (
                        <option key={unitOpt} value={unitOpt}>
                          {unitOpt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-muted">
                    Rate (INR) *
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.unitRate}
                      onChange={(e) => updateLine(index, { unitRate: e.target.value })}
                      className={inputCls}
                    />
                  </label>
                  <label className="text-xs font-semibold text-muted">
                    Discount (%)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={line.discountPercent}
                      onChange={(e) => updateLine(index, { discountPercent: e.target.value })}
                      className={inputCls}
                    />
                  </label>
                  <label className="text-xs font-semibold text-muted col-span-2 sm:col-span-1">
                    Tax / GST (%)
                    <div className="mt-1 flex gap-1">
                      <select
                        value={GST_PRESETS.includes(line.taxPercent as (typeof GST_PRESETS)[number]) ? line.taxPercent : "custom"}
                        onChange={(e) => {
                          if (e.target.value !== "custom") updateLine(index, { taxPercent: e.target.value });
                        }}
                        aria-label={`GST preset for item ${index + 1}`}
                        className="w-20 rounded-control border border-border bg-surface px-2 py-2 text-xs text-fg outline-none focus:border-accent"
                      >
                        {GST_PRESETS.map((pct) => (
                          <option key={pct} value={pct}>
                            {pct}%
                          </option>
                        ))}
                        <option value="custom">Custom</option>
                      </select>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={line.taxPercent}
                        onChange={(e) => updateLine(index, { taxPercent: e.target.value })}
                        className="w-full min-w-0 rounded-control border border-border bg-surface px-2.5 py-2 text-sm text-fg outline-none focus:border-accent"
                      />
                    </div>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scope, Deliverables & Delivery */}
      <div className="grid gap-3 sm:grid-cols-2 rounded-card border border-border bg-surface p-3.5 sm:p-4">
        <p className="text-sm font-bold text-fg sm:col-span-2">Scope, deliverables &amp; timeline</p>
        <label className="text-xs font-semibold text-muted">
          Scope of work
          <textarea
            rows={2}
            maxLength={5000}
            value={value.scopeOfWork}
            onChange={(e) => updateField("scopeOfWork", e.target.value)}
            placeholder="Overall project/campaign scope included in this quote"
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Deliverables
          <textarea
            rows={2}
            maxLength={5000}
            value={value.deliverables}
            onChange={(e) => updateField("deliverables", e.target.value)}
            placeholder="Tangible files, installations, media schedule or milestones"
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Estimated delivery timeline
          <input
            type="text"
            maxLength={300}
            value={value.estimatedTimeline}
            onChange={(e) => updateField("estimatedTimeline", e.target.value)}
            placeholder="e.g. 14 working days from advance confirmation"
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Exclusions
          <input
            type="text"
            maxLength={3000}
            value={value.exclusions}
            onChange={(e) => updateField("exclusions", e.target.value)}
            placeholder="Items excluded (e.g. third-party ad spend, municipal permits)"
            className={inputCls}
          />
        </label>
      </div>

      {/* Commercial Terms & Advance Payment */}
      <div className="grid gap-3 sm:grid-cols-2 rounded-card border border-border bg-surface p-3.5 sm:p-4">
        <p className="text-sm font-bold text-fg sm:col-span-2">Commercial terms &amp; advance</p>
        {value.advancePaymentNeedsUnitReview && (
          <p role="alert" className="rounded-control border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning sm:col-span-2">
            This legacy advance has no unit metadata. Confirm its type and re-enter the amount; it will not be silently reinterpreted.
          </p>
        )}
        <label className="text-xs font-semibold text-muted">
          Advance payment type
          <select
            value={value.advancePaymentType}
            onChange={(e) =>
              updateField("advancePaymentType", e.target.value as AdvancePaymentType)
            }
            className={inputCls}
          >
            <option value="NONE">No advance required</option>
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED_INR">Fixed amount (INR)</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-muted">
          {value.advancePaymentType === "PERCENTAGE"
            ? "Advance percentage (%)"
            : value.advancePaymentType === "FIXED_INR"
              ? "Advance amount (INR)"
              : "Advance value"}
          <input
            type="text"
            inputMode="decimal"
            disabled={value.advancePaymentType === "NONE"}
            value={value.advancePaymentType === "NONE" ? "" : value.advancePaymentInput}
            onChange={(e) => updateField("advancePaymentInput", e.target.value)}
            placeholder={
              value.advancePaymentType === "PERCENTAGE"
                ? "e.g. 50"
                : value.advancePaymentType === "FIXED_INR"
                  ? "e.g. 15000"
                  : "N/A"
            }
            className={`${inputCls} disabled:opacity-50`}
          />
        </label>
        <label className="text-xs font-semibold text-muted sm:col-span-2">
          Payment milestones
          <input
            type="text"
            maxLength={3000}
            value={value.paymentMilestones}
            onChange={(e) => updateField("paymentMilestones", e.target.value)}
            placeholder="e.g. 50% booking advance · 30% artwork approval · 20% completion"
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Payment terms
          <textarea
            rows={2}
            maxLength={3000}
            value={value.paymentTerms}
            onChange={(e) => updateField("paymentTerms", e.target.value)}
            className={inputCls}
          />
        </label>
        <label className="text-xs font-semibold text-muted">
          Terms &amp; conditions
          <textarea
            rows={2}
            maxLength={8000}
            value={value.termsAndConditions}
            onChange={(e) => updateField("termsAndConditions", e.target.value)}
            className={inputCls}
          />
        </label>
        {!isEmployee && (
          <label className="text-xs font-semibold text-muted sm:col-span-2">
            Internal notes (Master Admin / Admin only)
            <textarea
              rows={2}
              maxLength={3000}
              value={value.internalNotes}
              onChange={(e) => updateField("internalNotes", e.target.value)}
              placeholder="Margin notes or internal remarks (never shown to employee or PDF)"
              className={inputCls}
            />
          </label>
        )}
      </div>

      {/* Live Pricing Summary */}
      <div className="rounded-card border border-border bg-surface-2/60 p-4">
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
          <div>
            <p className="text-muted">Subtotal</p>
            <p className="mt-1 font-num text-sm font-bold text-fg">{formatPaise(preview.subtotalPaise)}</p>
          </div>
          <div>
            <p className="text-muted">Discount</p>
            <p className="mt-1 font-num text-sm font-bold text-fg">− {formatPaise(preview.discountPaise)}</p>
          </div>
          <div>
            <p className="text-muted">GST / Tax</p>
            <p className="mt-1 font-num text-sm font-bold text-fg">{formatPaise(preview.taxPaise)}</p>
          </div>
          <div>
            <p className="text-muted">Advance payable</p>
            <p className="mt-1 font-num text-sm font-bold text-fg">
              {value.advancePaymentType === "NONE" ? "—" : formatPaise(preview.advancePaise)}
            </p>
          </div>
          <div>
            <p className="text-muted">Grand total</p>
            <p className="mt-1 font-num text-base font-extrabold text-fg">
              {preview.overflow ? "Exceeds max" : formatPaise(preview.totalPaise)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
