"use client";

import { NavIcon, type NavIconName } from "@/components/NavIcon";

/** Chart colours in fixed order, checked for contrast and colour-blind separation on white. */
export const SERIES = ["#0d9488", "#d9722e", "#4a72c9"];
export const CHART_INK = "#566b70";
export const CHART_GRID = "#e6eff0";

const TONES = {
  mint: "bg-primary-100 text-primary-700",
  blue: "bg-blue-100 text-blue-700",
  amber: "bg-amber-100 text-amber-700",
  red: "bg-red-100 text-red-700",
} as const;

/** Headline number: label, big value with its unit, an optional second line, and a tinted icon. */
export function KpiCard({ label, value, unit, note, icon, tone = "mint" }: { label: string; value: string; unit?: string; note?: string; icon: NavIconName; tone?: keyof typeof TONES }) {
  return (
    <div className="card flex items-start justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-zinc-700">{label}</p>
        <p className="mt-2 text-xl font-bold break-words text-zinc-900 sm:text-2xl">
          {value} {unit && <span className="text-xs font-normal text-zinc-500">{unit}</span>}
        </p>
        {note && <p className="mt-0.5 text-xs text-zinc-500">{note}</p>}
      </div>
      <span className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:flex ${TONES[tone]}`}>
        <NavIcon name={icon} />
      </span>
    </div>
  );
}

export function Panel({ title, description, children, className = "" }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card p-5 ${className}`}>
      <h2 className="font-semibold text-zinc-900">{title}</h2>
      {description && <p className="text-xs text-zinc-500">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Parts of a total as labelled bars; `format` turns the raw value into text. */
export function ShareBars({ items, format }: { items: { label: string; value: number }[]; format: (v: number) => string }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  return (
    <ul className="flex flex-col gap-4">
      {items.map((i) => {
        const pct = total > 0 ? (i.value / total) * 100 : 0;
        return (
          <li key={i.label}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium text-zinc-800">{i.label}</span>
              <span className="text-zinc-700 tabular-nums">
                {format(i.value)} · {pct.toFixed(1)}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-primary-100">
              <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: SERIES[0] }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export interface DateRange {
  from: string;
  to: string;
}

/** YYYY-MM-DD in local time, for <input type="date">. */
export function toDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toDateInput(d);
}

export const rangeValid = (r: DateRange) => Boolean(r.from && r.to && r.from <= r.to);

/** Local day boundaries, so the range matches the calendar days the user picked. */
export const rangeQuery = (r: DateRange) => ({
  from: new Date(`${r.from}T00:00:00`).toISOString(),
  to: new Date(`${r.to}T23:59:59.999`).toISOString(),
});

function presets(): { label: string; range: DateRange }[] {
  const now = new Date();
  const today = toDateInput(now);
  const day = (offset: number, date: number) => toDateInput(new Date(now.getFullYear(), now.getMonth() + offset, date));
  return [
    { label: "วันนี้", range: { from: today, to: today } },
    { label: "เมื่อวาน", range: { from: daysAgo(1), to: daysAgo(1) } },
    { label: "7 วัน", range: { from: daysAgo(6), to: today } },
    { label: "30 วัน", range: { from: daysAgo(29), to: today } },
    { label: "เดือนนี้", range: { from: day(0, 1), to: today } },
    { label: "เดือนที่แล้ว", range: { from: day(-1, 1), to: day(0, 0) } },
  ];
}

export function DateRangeBar({ value, onChange, children }: { value: DateRange; onChange: (r: DateRange) => void; children?: React.ReactNode }) {
  const all = presets();
  const current = all.find((p) => p.range.from === value.from && p.range.to === value.to);
  return (
    <div className="card flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
      <div className="min-w-0">
        <p className="label">ช่วงเวลา</p>
        <div className="tabs shadow-none ring-1 ring-zinc-300 ring-inset">
          {all.map((p) => (
            <button key={p.label} type="button" aria-pressed={p === current} className={`tab ${p === current ? "tab-active" : ""}`} onClick={() => onChange(p.range)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="report-from">
          กำหนดวันที่เอง
        </label>
        <div className="flex items-center gap-2">
          <input id="report-from" type="date" className="input w-auto" value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} />
          <span className="text-sm text-zinc-500">ถึง</span>
          <input type="date" aria-label="ถึงวันที่" className="input w-auto" value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} />
        </div>
      </div>
      {children}
      {!rangeValid(value) && <p className="error-text w-full">ช่วงวันที่ไม่ถูกต้อง</p>}
    </div>
  );
}
