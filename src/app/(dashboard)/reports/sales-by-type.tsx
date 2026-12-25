"use client";

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { formatMoney } from "@/lib/format";
import { EmptyRow, errorMessage } from "@/components/ui";
import { KpiCard, rangeQuery, rangeValid, type DateRange } from "@/components/report";

interface Cell {
  qty: number; // sold
  freeQty: number; // given away
  amount: number;
}
interface TypeRow extends Cell {
  key: string;
  name: string;
  unitLabel: string;
  isLens: boolean;
}
interface DayTotals {
  billCount: number;
  lineAmount: number;
  billDiscount: number;
  refundTotal: number;
  netTotal: number;
}
interface DayRow extends DayTotals {
  date: string; // YYYY-MM-DD
  types: Record<string, Cell>;
}
interface Report {
  types: TypeRow[];
  days: DayRow[];
  summary: DayTotals;
}

type Metric = "qty" | "amount" | "freeQty";
const METRICS: { key: Metric; label: string; note: string }[] = [
  { key: "qty", label: "จำนวนขาย", note: "ของแถมแยกไว้คอลัมน์ขวาสุด" },
  { key: "amount", label: "ยอดเงิน", note: "ยอดขายเป็นบาท ของแถมเป็นชิ้น" },
  { key: "freeQty", label: "ของแถม", note: "จำนวนที่แถมไปแต่ละประเภท" },
];

const dayLabel = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("th-TH", { day: "2-digit", month: "2-digit", year: "2-digit" });
const total = (rows: (Cell | undefined)[], key: keyof Cell) => rows.reduce((s, r) => s + (r?.[key] ?? 0), 0);
const count = (n: number) => n.toLocaleString();
const faded = (v: number) => (v === 0 ? "text-zinc-400" : "");

/** Sales per product type: one row per day, then totals for the whole period. */
export function SalesByTypeReport({ branchId, range }: { branchId?: string; range: DateRange }) {
  const [metric, setMetric] = useState<Metric>("qty");
  const query = useQuery({
    queryKey: ["report-sales-by-type", branchId, range],
    enabled: rangeValid(range),
    queryFn: () => apiFetch<Report>("/reports/sales-by-type", { query: { branchId, ...rangeQuery(range) } }),
  });

  if (query.error) return <p className="error-text">{errorMessage(query.error)}</p>;
  if (!query.data) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;

  const { types, days, summary } = query.data;
  const sections = [
    { label: "เลนส์", rows: types.filter((t) => t.isLens) },
    { label: "สินค้าอื่น", rows: types.filter((t) => !t.isLens) },
  ];
  const [lens, other] = sections;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="ยอดขายสุทธิ" value={formatMoney(summary.netTotal)} unit="บาท" note={`จาก ${count(summary.billCount)} บิล`} icon="reports" />
        <KpiCard label="เลนส์ที่ขายได้" value={count(total(lens.rows, "qty"))} unit="คู่" note={`${formatMoney(total(lens.rows, "amount"))} บาท`} icon="products" tone="blue" />
        <KpiCard label="สินค้าอื่นที่ขายได้" value={count(total(other.rows, "qty"))} unit="ชิ้น" note={`${formatMoney(total(other.rows, "amount"))} บาท`} icon="pos" tone="amber" />
        <KpiCard label="ของแถม" value={count(total(types, "freeQty"))} unit="ชิ้น" note="ไม่นับรวมในจำนวนขาย" icon="promotion" tone="red" />
      </div>

      <DailyTable types={types} days={days} summary={summary} metric={metric} onMetric={setMetric} />

      <div>
        <h2 className="text-base font-semibold text-zinc-900">รวมทั้งช่วง</h2>
        <p className="text-xs text-zinc-500">รวมบิลหน้าร้านและออเดอร์ออนไลน์</p>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ประเภท</th>
              <th className="text-right">ขายได้</th>
              <th className="text-right">แถม</th>
              <th className="text-right">ยอดเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            {sections.map((s) => (
              <Fragment key={s.label}>
                {s.rows.map((t) => (
                  <tr key={t.key}>
                    <td className="font-medium text-zinc-900">{t.name}</td>
                    <td className={`text-right ${faded(t.qty)}`}>
                      {count(t.qty)} {t.unitLabel}
                    </td>
                    <td className={`text-right ${faded(t.freeQty)}`}>{count(t.freeQty)}</td>
                    <td className={`text-right ${faded(t.amount)}`}>{formatMoney(t.amount)}</td>
                  </tr>
                ))}
                <tr className="bg-primary-50 font-semibold text-zinc-900">
                  <td>รวม{s.label}</td>
                  <td className="text-right">{count(total(s.rows, "qty"))}</td>
                  <td className="text-right">{count(total(s.rows, "freeQty"))}</td>
                  <td className="text-right">{formatMoney(total(s.rows, "amount"))}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            {(summary.billDiscount !== 0 || summary.refundTotal !== 0) && (
              <>
                <TotalRow label="รวมก่อนหักส่วนลดและคืนเงิน" value={summary.lineAmount} />
                {summary.billDiscount !== 0 && <TotalRow label="ส่วนลดท้ายบิล" value={-summary.billDiscount} />}
                {summary.refundTotal !== 0 && <TotalRow label="คืนเงิน" value={-summary.refundTotal} />}
              </>
            )}
            <tr>
              <td>รวมทั้งหมด</td>
              <td className="text-right">{count(total(types, "qty"))}</td>
              <td className="text-right">{count(total(types, "freeQty"))}</td>
              <td className="text-right">{formatMoney(summary.netTotal)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function TotalRow({ label, value }: { label: string; value: number }) {
  return (
    <tr>
      <td colSpan={3}>{label}</td>
      <td className="text-right">{formatMoney(value)}</td>
    </tr>
  );
}

function DailyTable({ types, days, summary, metric, onMetric }: { types: TypeRow[]; days: DayRow[]; summary: DayTotals; metric: Metric; onMetric: (m: Metric) => void }) {
  // Types that never moved in the period would only add empty columns.
  const freeView = metric === "freeQty";
  const shown = types.filter((t) => t.freeQty > 0 || (!freeView && t.qty > 0));
  const freeOf = (d: DayRow) => total(Object.values(d.types), "freeQty");
  const dayRows = [...days].reverse().filter((d) => !freeView || freeOf(d) > 0);
  const lens = shown.filter((t) => t.isLens);
  const other = shown.filter((t) => !t.isLens);
  const show = metric === "amount" ? formatMoney : count;
  const sumOf = (day: DayRow, rows: TypeRow[]) => total(rows.map((t) => day.types[t.key]), metric);
  const columns = [
    ...lens.map((t) => ({ key: t.key, label: t.name, strong: false, of: (d: DayRow) => d.types[t.key]?.[metric] ?? 0, sum: t[metric] })),
    { key: "lens", label: "รวมเลนส์", strong: true, of: (d: DayRow) => sumOf(d, lens), sum: total(lens, metric) },
    ...other.map((t) => ({ key: t.key, label: t.name, strong: false, of: (d: DayRow) => d.types[t.key]?.[metric] ?? 0, sum: t[metric] })),
    { key: "other", label: "รวมสินค้าอื่น", strong: true, of: (d: DayRow) => sumOf(d, other), sum: total(other, metric) },
  ];
  const deducted = metric === "amount" && (summary.billDiscount !== 0 || summary.refundTotal !== 0);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">แต่ละวัน</h2>
          <p className="text-xs text-zinc-500">เรียงจากล่าสุด เลื่อนตารางไปทางขวาเพื่อดูประเภทอื่น {METRICS.find((m) => m.key === metric)!.note}</p>
        </div>
        <div className="tabs">
          {METRICS.map((m) => (
            <button key={m.key} type="button" aria-pressed={metric === m.key} className={`tab ${metric === m.key ? "tab-active" : ""}`} onClick={() => onMetric(m.key)}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-primary-100">วันที่</th>
              {columns.map((c) => (
                <th key={c.key} className="text-right whitespace-nowrap">
                  {c.label}
                </th>
              ))}
              {deducted && <th className="text-right whitespace-nowrap">ส่วนลดท้ายบิล / คืนเงิน</th>}
              <th className="text-right whitespace-nowrap">{metric === "amount" ? "ยอดสุทธิ" : freeView ? "รวมของแถม" : "รวมขาย"}</th>
              {!freeView && <th className="text-right whitespace-nowrap">ของแถม (ชิ้น)</th>}
            </tr>
          </thead>
          <tbody>
            {dayRows.length === 0 && <EmptyRow colSpan={columns.length + 4} text={freeView ? "ไม่มีของแถมในช่วงนี้" : "ไม่มียอดขายในช่วงนี้"} />}
            {dayRows.map((d) => (
              <tr key={d.date}>
                <td className="sticky left-0 z-10 bg-white font-medium whitespace-nowrap text-zinc-900">{dayLabel(d.date)}</td>
                {columns.map((c) => {
                  const v = c.of(d);
                  return (
                    <td key={c.key} className={`text-right ${v === 0 ? "text-zinc-400" : c.strong ? "font-semibold text-zinc-900" : ""} ${c.strong ? "bg-primary-50" : ""}`}>
                      {show(v)}
                    </td>
                  );
                })}
                {deducted && <td className={`text-right ${faded(d.billDiscount + d.refundTotal)}`}>{formatMoney(-(d.billDiscount + d.refundTotal))}</td>}
                <td className="text-right font-semibold text-zinc-900">{metric === "amount" ? formatMoney(d.netTotal) : count(sumOf(d, shown))}</td>
                {!freeView && <td className={`text-right ${faded(freeOf(d))}`}>{count(freeOf(d))}</td>}
              </tr>
            ))}
          </tbody>
          {dayRows.length > 0 && (
            <tfoot>
              <tr>
                <td className="sticky left-0 z-10 bg-primary-100">รวม</td>
                {columns.map((c) => (
                  <td key={c.key} className="text-right">
                    {show(c.sum)}
                  </td>
                ))}
                {deducted && <td className="text-right">{formatMoney(-(summary.billDiscount + summary.refundTotal))}</td>}
                <td className="text-right">{metric === "amount" ? formatMoney(summary.netTotal) : count(total(shown, metric))}</td>
                {!freeView && <td className="text-right">{count(total(types, "freeQty"))}</td>}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}
