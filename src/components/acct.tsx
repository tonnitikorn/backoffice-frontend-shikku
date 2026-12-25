"use client";

import { useState } from "react";
import { type Account, type AccountType, type Contact, bahtInput, branchTaxLabel, parseBaht, thaiDate, useAcctSettings } from "@/lib/acct";

/** Baht text box that reports satang; keeps what the user types until it parses. */
export function MoneyInput({ value, onChange, className = "", placeholder = "0.00", disabled }: { value: number; onChange: (satang: number) => void; className?: string; placeholder?: string; disabled?: boolean }) {
  const [text, setText] = useState(value ? bahtInput(value) : "");
  const [seen, setSeen] = useState(value);
  // Value changed from outside (not by typing here): show it.
  if (value !== seen) {
    setSeen(value);
    if ((Number.isNaN(parseBaht(text)) ? 0 : parseBaht(text)) !== value) setText(value ? bahtInput(value) : "");
  }
  return (
    <input
      inputMode="decimal"
      className={`input text-right tabular-nums ${className}`}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => {
        setText(e.target.value);
        const v = parseBaht(e.target.value);
        onChange(Number.isNaN(v) ? 0 : v);
      }}
      onBlur={() => setText(value ? bahtInput(value) : "")}
    />
  );
}

export function AccountSelect({ accounts, value, onChange, types, className = "", allowEmpty = false }: { accounts: Account[]; value: string; onChange: (id: string) => void; types?: AccountType[]; className?: string; allowEmpty?: boolean }) {
  const list = accounts.filter((a) => a.active && !a.isHeader && (!types || types.includes(a.type)));
  return (
    <select className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {(allowEmpty || !value) && <option value="">— เลือกบัญชี —</option>}
      {list.map((a) => (
        <option key={a._id} value={a._id}>
          {a.code} {a.name}
        </option>
      ))}
    </select>
  );
}

export function ContactSelect({ contacts, value, onChange, emptyLabel = "— ไม่ระบุ —" }: { contacts: Contact[]; value: string; onChange: (id: string) => void; emptyLabel?: string }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {contacts.map((c) => (
        <option key={c._id} value={c._id}>
          {c.name}
          {c.taxId ? ` (${c.taxId})` : ""}
        </option>
      ))}
    </select>
  );
}

export function BranchSelect({ value, onChange, allowAll = false, className = "w-auto" }: { value: string; onChange: (id: string) => void; allowAll?: boolean; className?: string }) {
  const settings = useAcctSettings();
  return (
    <select className={`input ${className}`} value={value} onChange={(e) => onChange(e.target.value)}>
      {allowAll ? <option value="">ทุกสาขา</option> : !value && <option value="">— เลือกสาขา —</option>}
      {(settings.data?.branches ?? []).map((b) => (
        <option key={b._id} value={b._id}>
          {b.name}
        </option>
      ))}
    </select>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="card flex flex-wrap items-end gap-3 p-4 print:hidden">{children}</div>;
}

export function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm text-zinc-600">
      {label}
      {children}
    </label>
  );
}

/**
 * A4 document shell: company block with tax ID and branch, document title on the
 * right, then the body. Screen shows it as a white sheet; print shows only it.
 */
export function PrintDoc({ title, subtitle, branchId, meta, children, copyLabel }: { title: string; subtitle?: string; branchId?: string; meta?: [string, string][]; children: React.ReactNode; copyLabel?: string }) {
  const settings = useAcctSettings();
  const company = settings.data?.company;
  const branchCode = branchId ? settings.data?.branchCodes[branchId] : undefined;
  return (
    <div className="print-doc mx-auto w-full max-w-[210mm] bg-white p-8 text-[13px] leading-relaxed text-zinc-900 shadow-sm ring-1 ring-zinc-200 print:max-w-none print:p-0 print:shadow-none print:ring-0">
      <div className="flex items-start justify-between gap-6 border-b border-zinc-300 pb-4">
        <div className="min-w-0">
          <div className="text-base font-bold">{company?.name ?? ""}</div>
          <div className="text-zinc-600">{company?.address}</div>
          <div className="text-zinc-600">
            เลขประจำตัวผู้เสียภาษี {company?.taxId} {branchCode !== undefined && `· ${branchTaxLabel(branchCode)}`}
          </div>
          {company?.phone && <div className="text-zinc-600">โทร {company.phone}</div>}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-lg font-bold">{title}</div>
          {subtitle && <div className="text-zinc-500">{subtitle}</div>}
          {copyLabel && <div className="mt-1 inline-block rounded border border-zinc-400 px-2 text-xs">{copyLabel}</div>}
          {meta && (
            <dl className="mt-2 grid grid-cols-[auto_auto] justify-end gap-x-3 text-left">
              {meta.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
      <div className="pt-4">{children}</div>
    </div>
  );
}

export function Signatures({ labels }: { labels: string[] }) {
  return (
    <div className="mt-12 grid gap-8" style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}>
      {labels.map((l) => (
        <div key={l} className="text-center">
          <div className="mx-auto mb-1 w-4/5 border-b border-dotted border-zinc-500 pt-8" />
          <div>{l}</div>
          <div className="text-zinc-500">วันที่ ........./........./.........</div>
        </div>
      ))}
    </div>
  );
}

export function Money({ value, className = "" }: { value: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{((value ?? 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>;
}

export function DateText({ dateKey }: { dateKey?: string }) {
  return <span className="whitespace-nowrap">{thaiDate(dateKey, true)}</span>;
}

/** Inline async error / pending wrapper for action buttons. */
export function ActionError({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <p className="text-sm text-red-600">{msg}</p>;
}
