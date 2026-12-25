"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { useEffectiveBranchId } from "@/lib/useEffectiveBranch";
import { formatMoney, formatDate } from "@/lib/format";
import { EmptyRow, PageHeader, Tabs, errorMessage } from "@/components/ui";
import { CHART_GRID, CHART_INK, DateRangeBar, KpiCard, Panel, SERIES, ShareBars, daysAgo, rangeQuery, rangeValid, toDateInput, type DateRange } from "@/components/report";
import { ShiftSummaryModal } from "@/components/ShiftStock";
import { SoldItemsModal } from "../pos/sold-items";
import { skuLabel } from "../pos/product-grid";
import { SalesByTypeReport } from "./sales-by-type";
import { RoleGate } from "@/components/RoleGate";
import type { Branch, ProductSku } from "@/lib/types";

type ReportTab = "sales" | "types" | "products" | "profit" | "time" | "expiry" | "dead-stock" | "cash-variance";

const TABS: { key: ReportTab; label: string }[] = [
  { key: "sales", label: "ยอดขาย" },
  { key: "types", label: "แยกประเภทสินค้า" },
  { key: "products", label: "สินค้าขายดี" },
  { key: "profit", label: "กำไร" },
  { key: "time", label: "ช่วงเวลาขายดี" },
  { key: "expiry", label: "ใกล้หมดอายุ" },
  { key: "dead-stock", label: "ค้างสต๊อก" },
  { key: "cash-variance", label: "ส่วนต่างเงินสด" },
];

/** Reports about stock on hand right now; the date range doesn't apply to them. */
const SNAPSHOT_TABS: ReportTab[] = ["expiry", "dead-stock"];

interface ReportProps {
  branchId?: string;
  range: DateRange;
}

export default function ReportsPage() {
  const branchId = useEffectiveBranchId();
  const isStaff = useAuthStore((s) => s.user?.role === "staff");
  const [tab, setTab] = useState<ReportTab>("sales");
  // Staff may only look back a limited number of days, so they start on today.
  const [range, setRange] = useState<DateRange>({ from: isStaff ? toDateInput(new Date()) : daysAgo(29), to: toDateInput(new Date()) });
  const props = { branchId, range };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="รายงาน" description={branchId ? "เฉพาะสาขาที่เลือกด้านบน" : "รวมทุกสาขา เลือกสาขาได้จากด้านบน"} />
      <Tabs value={tab} onChange={setTab} items={TABS} />
      {!SNAPSHOT_TABS.includes(tab) && <DateRangeBar value={range} onChange={setRange} />}

      {tab === "sales" && <SalesReport {...props} />}
      {tab === "types" && <SalesByTypeReport {...props} />}
      {tab === "products" && <ProductPerformanceReport {...props} />}
      {tab === "profit" && (
        <RoleGate roles={["admin", "branch_manager"]}>
          <ProfitReport {...props} />
        </RoleGate>
      )}
      {tab === "time" && <SalesByTimeReport {...props} />}
      {tab === "expiry" && <ExpiryReport branchId={branchId} />}
      {tab === "dead-stock" && <DeadStockReport branchId={branchId} />}
      {tab === "cash-variance" && (
        <RoleGate roles={["admin", "branch_manager"]}>
          <CashVarianceReport {...props} />
        </RoleGate>
      )}
    </div>
  );
}

function QueryState({ query }: { query: { isLoading: boolean; error: unknown } }) {
  if (query.error) return <p className="error-text">{errorMessage(query.error)}</p>;
  if (query.isLoading) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  return null;
}

/** Money cell: zeros fade back so real amounts stand out. */
function Amount({ value, strong }: { value: number; strong?: boolean }) {
  return <span className={value === 0 ? "text-zinc-400" : strong ? "font-semibold text-zinc-900" : ""}>{formatMoney(value)}</span>;
}

const skuName = (sku: ProductSku | null | undefined) => (sku ? skuLabel(typeof sku.productId === "object" && sku.productId ? sku.productId.name : sku.skuCode, undefined, sku.power) : "(สินค้าถูกลบ)");

const axisTick = { fontSize: 12, fill: CHART_INK };
const compactBaht = (v: number) => (Math.abs(v) >= 10_000 ? `${(v / 1000).toLocaleString()}K` : v.toLocaleString());
const tooltipBaht = (v: unknown) => `${Number(v).toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท`;

function useBranches() {
  const query = useQuery({ queryKey: ["branches"], queryFn: () => apiFetch<{ items: Branch[] }>("/branches") });
  return query.data?.items ?? [];
}

/** Baht columns stacked by branch. Colour belongs to the branch, so filtering to one branch keeps its colour. */
function BranchColumns({ data, branchId }: { data: Record<string, string | number>[]; branchId?: string }) {
  const branches = useBranches();
  const shown = branches.map((b, i) => ({ ...b, color: SERIES[i] ?? CHART_INK })).filter((b) => !branchId || b._id === branchId);
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          <XAxis dataKey="label" tick={axisTick} axisLine={{ stroke: CHART_GRID }} tickLine={false} minTickGap={16} />
          <YAxis tick={axisTick} axisLine={false} tickLine={false} tickFormatter={compactBaht} width={52} />
          <Tooltip formatter={tooltipBaht} cursor={{ fill: CHART_GRID, opacity: 0.6 }} contentStyle={{ borderRadius: 10, border: "none", boxShadow: "0 4px 16px rgb(18 63 59 / 0.18)", fontSize: 13 }} labelStyle={{ fontWeight: 600 }} itemStyle={{ color: "#1d2e33" }} />
          {shown.length > 1 && <Legend verticalAlign="top" align="right" iconType="circle" iconSize={8} height={32} formatter={(v) => <span className="text-xs text-zinc-700">{v}</span>} />}
          {shown.map((b) => (
            <Bar key={b._id} dataKey={b._id} name={b.name} stackId="branch" fill={b.color} stroke="#fff" strokeWidth={1} maxBarSize={24} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface ShiftSalesRow {
  shiftSessionId: string;
  branch: { _id: string; name: string } | null;
  user: { _id: string; name: string } | null;
  shiftDefinition: { _id: string; name: string; startTime: string; endTime: string } | null;
  openedAt: string | null;
  closedAt: string | null;
  saleCount: number;
  discountTotal: number;
  netTotal: number;
  refundTotal: number;
  netAfterRefund: number;
  cash: number;
  transfer: number;
  qr: number;
  platform: number;
  online: number;
}
type ShiftSalesSummary = Omit<ShiftSalesRow, "shiftSessionId" | "branch" | "user" | "shiftDefinition" | "openedAt" | "closedAt"> & { shiftCount: number };

const METHODS = [
  { key: "cash", label: "เงินสด" },
  { key: "transfer", label: "โอน" },
  { key: "qr", label: "QR" },
  { key: "platform", label: "แพลตฟอร์ม (Grab)" },
  { key: "online", label: "Online" },
] as const;

const timeOnly = (iso: string) => new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

/** Net sales per calendar day and branch, with a zero column for days without sales. */
function dailySeries(rows: ShiftSalesRow[], range: DateRange) {
  const days = new Map<string, Record<string, string | number>>();
  const label = (d: Date) => d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
  for (const d = new Date(`${range.from}T00:00:00`), end = new Date(`${range.to}T00:00:00`); d <= end && days.size < 366; d.setDate(d.getDate() + 1)) days.set(toDateInput(d), { label: label(d) });
  for (const r of rows) {
    if (!r.openedAt || !r.branch) continue;
    const opened = new Date(r.openedAt);
    const key = toDateInput(opened);
    const day = days.get(key) ?? { label: label(opened) };
    day[r.branch._id] = Number(day[r.branch._id] ?? 0) + r.netAfterRefund / 100;
    days.set(key, day);
  }
  return Array.from(days.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => v);
}

function SalesReport({ branchId, range }: ReportProps) {
  const [shiftDefinitionId, setShiftDefinitionId] = useState("");
  const [viewingShift, setViewingShift] = useState<string | null>(null);
  const [viewingBills, setViewingBills] = useState<string | null>(null);

  const definitionsQuery = useQuery({
    queryKey: ["shift-definitions", branchId],
    queryFn: () => apiFetch<{ items: { _id: string; name: string; startTime: string; endTime: string }[] }>("/shifts/definitions", { query: { branchId } }),
  });

  const query = useQuery({
    queryKey: ["report-sales-by-shift", branchId, range, shiftDefinitionId],
    enabled: rangeValid(range),
    queryFn: () =>
      apiFetch<{ summary: ShiftSalesSummary; rows: ShiftSalesRow[] }>("/reports/sales-by-shift", {
        query: { branchId, ...rangeQuery(range), shiftDefinitionId: shiftDefinitionId || undefined },
      }),
  });

  const rows = query.data?.rows ?? [];
  const summary = query.data?.summary;
  // Cash and transfer always show; the rest only when the period has any.
  const methods = METHODS.filter((m) => m.key === "cash" || m.key === "transfer" || (summary?.[m.key] ?? 0) !== 0);
  const colCount = 7 + methods.length + (branchId ? 0 : 1);

  return (
    <div className="flex flex-col gap-4">
      <QueryState query={query} />

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="ยอดขายสุทธิ" value={formatMoney(summary.netAfterRefund)} unit="บาท" note="หลังหักส่วนลดและคืนเงิน" icon="reports" />
            <KpiCard label="จำนวนบิล" value={summary.saleCount.toLocaleString()} unit="บิล" note={`จาก ${summary.shiftCount.toLocaleString()} กะ`} icon="expense" tone="blue" />
            <KpiCard label="เฉลี่ยต่อบิล" value={formatMoney(summary.saleCount ? Math.round(summary.netTotal / summary.saleCount) : 0)} unit="บาท" note="ก่อนหักคืนเงิน" icon="pos" tone="amber" />
            <KpiCard label="ส่วนลด" value={formatMoney(summary.discountTotal)} unit="บาท" note={`คืนเงิน ${formatMoney(summary.refundTotal)} บาท`} icon="promotion" tone="red" />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            {range.from !== range.to && (
              <Panel title="ยอดขายสุทธิรายวัน" description="บาท นับตามวันที่เปิดกะ" className="min-w-0 xl:col-span-2">
                <BranchColumns data={dailySeries(rows, range)} branchId={branchId} />
              </Panel>
            )}
            <Panel title="ช่องทางรับเงิน" description="ก่อนหักคืนเงิน" className="self-start">
              <ShareBars items={methods.map((m) => ({ label: m.label, value: summary[m.key] }))} format={formatMoney} />
            </Panel>
          </div>
        </>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">รายละเอียดตามกะ</h2>
          <p className="text-xs text-zinc-500">เรียงจากล่าสุด ตัวเลขเป็นบาท</p>
        </div>
        <select aria-label="กรองตามกะ" className="input w-auto" value={shiftDefinitionId} onChange={(e) => setShiftDefinitionId(e.target.value)}>
          <option value="">ทุกกะ</option>
          {definitionsQuery.data?.items.map((d) => (
            <option key={d._id} value={d._id}>
              {d.name} ({d.startTime}–{d.endTime})
            </option>
          ))}
          <option value="unscheduled">นอกตารางกะ</option>
        </select>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>วันที่</th>
              {!branchId && <th>สาขา</th>}
              <th>กะ / พนักงาน</th>
              <th className="text-right">บิล</th>
              <th className="text-right">ส่วนลด</th>
              <th className="text-right">คืนเงิน</th>
              {methods.map((m) => (
                <th key={m.key} className="text-right">
                  {m.label}
                </th>
              ))}
              <th className="text-right">ยอดสุทธิ</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <EmptyRow colSpan={colCount} text={query.isLoading ? "กำลังโหลด..." : "ไม่มียอดขายในช่วงนี้"} />}
            {[...rows].reverse().map((r) => (
              <tr key={r.shiftSessionId}>
                <td className="whitespace-nowrap">
                  <div className="font-medium text-zinc-900">{formatDate(r.openedAt ?? undefined)}</div>
                  <div className="text-xs text-zinc-500">
                    {r.openedAt && timeOnly(r.openedAt)} – {r.closedAt ? timeOnly(r.closedAt) : "ยังเปิดอยู่"}
                  </div>
                </td>
                {!branchId && <td>{r.branch?.name ?? "-"}</td>}
                <td>
                  <div>{r.shiftDefinition?.name ?? "นอกตารางกะ"}</div>
                  <div className="text-xs text-zinc-500">{r.user?.name ?? "-"}</div>
                </td>
                <td className="text-right">{r.saleCount.toLocaleString()}</td>
                <td className="text-right">
                  <Amount value={r.discountTotal} />
                </td>
                <td className="text-right">
                  <Amount value={r.refundTotal} />
                </td>
                {methods.map((m) => (
                  <td key={m.key} className="text-right">
                    <Amount value={r[m.key]} />
                  </td>
                ))}
                <td className="text-right">
                  <Amount value={r.netAfterRefund} strong />
                </td>
                <td className="text-right">
                  <div className="flex justify-end gap-2">
                    <button className="btn-secondary btn-sm" onClick={() => setViewingBills(r.shiftSessionId)}>
                      ดูบิล
                    </button>
                    <button className="btn-secondary btn-sm" onClick={() => setViewingShift(r.shiftSessionId)}>
                      สรุปกะ
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {summary && rows.length > 0 && (
            <tfoot>
              <tr>
                <td>รวม</td>
                {!branchId && <td />}
                <td />
                <td className="text-right">{summary.saleCount.toLocaleString()}</td>
                <td className="text-right">{formatMoney(summary.discountTotal)}</td>
                <td className="text-right">{formatMoney(summary.refundTotal)}</td>
                {methods.map((m) => (
                  <td key={m.key} className="text-right">
                    {formatMoney(summary[m.key])}
                  </td>
                ))}
                <td className="text-right">{formatMoney(summary.netAfterRefund)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {viewingShift && <ShiftSummaryModal shiftId={viewingShift} onClose={() => setViewingShift(null)} />}
      {viewingBills && <SoldItemsModal shiftId={viewingBills} initialView="bills" onClose={() => setViewingBills(null)} />}
    </div>
  );
}

function ProductPerformanceReport({ branchId, range }: ReportProps) {
  const query = useQuery({
    queryKey: ["report-products", branchId, range],
    enabled: rangeValid(range),
    queryFn: () =>
      apiFetch<{ items: { sku?: ProductSku; qtySold: number; revenue: number; qtyOnHand: number }[] }>("/reports/product-performance", { query: { branchId, ...rangeQuery(range) } }),
  });
  const items = query.data?.items ?? [];
  const max = items[0]?.qtySold ?? 0;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-600">เรียงตามจำนวนที่ขายได้ สูงสุด 100 รายการ</p>
      {query.error && <p className="error-text">{errorMessage(query.error)}</p>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-14">ลำดับ</th>
              <th>สินค้า</th>
              <th className="w-1/3">ขายได้ (ชิ้น)</th>
              <th className="text-right">ยอดขาย (บาท)</th>
              <th className="text-right">คงเหลือ</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && <EmptyRow colSpan={5} text={query.isLoading ? "กำลังโหลด..." : "ไม่มียอดขายในช่วงนี้"} />}
            {items.map((row, i) => (
              <tr key={row.sku?._id ?? i}>
                <td className="text-zinc-500">{i + 1}</td>
                <td>
                  <div className="font-medium text-zinc-900">{skuName(row.sku)}</div>
                  <div className="text-xs text-zinc-500">{row.sku?.skuCode}</div>
                </td>
                <td>
                  <div className="flex min-w-32 items-center gap-3">
                    <span className="w-12 shrink-0 text-right font-semibold text-zinc-900">{row.qtySold.toLocaleString()}</span>
                    <div className="h-2 flex-1">
                      <div className="h-full rounded-r-full" style={{ width: `${max ? (row.qtySold / max) * 100 : 0}%`, background: SERIES[0] }} />
                    </div>
                  </div>
                </td>
                <td className="text-right">
                  <Amount value={row.revenue} />
                </td>
                <td className={`text-right ${row.qtyOnHand <= 0 ? "font-semibold text-red-600" : ""}`}>{row.qtyOnHand.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProfitReport({ branchId, range }: ReportProps) {
  const query = useQuery({
    queryKey: ["report-profit", branchId, range],
    enabled: rangeValid(range),
    queryFn: () =>
      apiFetch<{ revenue: number; cogs: number; discountTotal: number; expenseTotal: number; refundTotal: number; grossProfit: number; netProfit: number }>("/reports/profit", {
        query: { branchId, ...rangeQuery(range) },
      }),
  });
  if (!query.data) return <QueryState query={query} />;
  const d = query.data;
  const netSales = d.revenue - d.discountTotal;
  const pct = (v: number) => (netSales > 0 ? `${((v / netSales) * 100).toFixed(1)}% ของยอดขาย` : undefined);

  return (
    <div className="flex flex-col gap-4">
      {d.revenue > 0 && d.cogs === 0 && (
        <p className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-900">สินค้าที่ขายในช่วงนี้ยังไม่ได้ใส่ต้นทุน กำไรที่เห็นจึงสูงกว่าความจริง</p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard label="ยอดขาย" value={formatMoney(netSales)} unit="บาท" note="หลังหักส่วนลด" icon="reports" tone="blue" />
        <KpiCard label="กำไรขั้นต้น" value={formatMoney(d.grossProfit)} unit="บาท" note={pct(d.grossProfit)} icon="expense" tone="amber" />
        <KpiCard label="กำไรสุทธิ" value={formatMoney(d.netProfit)} unit="บาท" note={pct(d.netProfit)} icon="dashboard" />
      </div>
      <Panel title="ที่มาของกำไร" description="ตัวเลขเป็นบาท" className="max-w-2xl">
        <dl className="text-sm">
          <ProfitLine label="ยอดขายก่อนส่วนลด" value={d.revenue} />
          <ProfitLine label="หัก ส่วนลด" value={-d.discountTotal} />
          <ProfitLine label="หัก ต้นทุนสินค้า" value={-d.cogs} />
          <ProfitLine label="กำไรขั้นต้น" value={d.grossProfit} total />
          <ProfitLine label="หัก ค่าใช้จ่าย" value={-d.expenseTotal} />
          <ProfitLine label="หัก คืนเงิน" value={-d.refundTotal} />
          <ProfitLine label="กำไรสุทธิ" value={d.netProfit} total />
        </dl>
      </Panel>
    </div>
  );
}

function ProfitLine({ label, value, total }: { label: string; value: number; total?: boolean }) {
  const shown = value === 0 ? 0 : value; // -0 would print as "-0.00"
  return (
    <div className={`flex justify-between gap-4 px-3 py-2 ${total ? "rounded-lg bg-primary-50 font-semibold text-zinc-900" : "text-zinc-700"}`}>
      <dt>{label}</dt>
      <dd className={`tabular-nums ${total && value < 0 ? "text-red-600" : ""}`}>{formatMoney(shown)}</dd>
    </div>
  );
}

function SalesByTimeReport({ branchId, range }: ReportProps) {
  const query = useQuery({
    queryKey: ["report-sales-by-time", branchId, range],
    enabled: rangeValid(range),
    queryFn: () =>
      apiFetch<{ items: { _id: { bucket: number; branchId: string }; saleCount: number; netTotal: number }[] }>("/reports/sales-by-time", {
        query: { branchId, ...rangeQuery(range), granularity: "hour" },
      }),
  });

  const items = query.data?.items ?? [];
  const totals = Array.from({ length: 24 }, () => 0);
  const data: Record<string, string | number>[] = totals.map((_, hour) => ({ label: `${hour}:00` }));
  for (const row of items) {
    data[row._id.bucket][row._id.branchId] = row.netTotal / 100;
    totals[row._id.bucket] += row.netTotal;
  }
  const best = totals.indexOf(Math.max(...totals));

  return (
    <>
      <QueryState query={query} />
      {query.data && (
        <Panel title="ยอดขายตามชั่วโมงของวัน" description={items.length ? `บาท ขายได้มากที่สุดช่วง ${best}:00–${best + 1}:00 น. รวม ${formatMoney(totals[best])} บาท` : "ไม่มียอดขายในช่วงนี้"}>
          <BranchColumns data={data} branchId={branchId} />
        </Panel>
      )}
    </>
  );
}

function ExpiryReport({ branchId }: { branchId?: string }) {
  const branches = useBranches();
  const query = useQuery({
    queryKey: ["report-expiry", branchId],
    queryFn: () =>
      apiFetch<{ items: { skuId: string; branchId: string; sku?: ProductSku | null; lot?: string; expiryDate: string; qtyRemaining: number; daysRemaining: number }[] }>("/reports/expiry", { query: { branchId } }),
  });
  const items = query.data?.items ?? [];

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>สินค้า</th>
            {!branchId && <th>สาขา</th>}
            <th>Lot</th>
            <th>วันหมดอายุ</th>
            <th className="text-right">คงเหลือ</th>
            <th className="text-right">เหลือเวลา</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && <EmptyRow colSpan={branchId ? 5 : 6} text={query.error ? errorMessage(query.error) : query.isLoading ? "กำลังโหลด..." : "ไม่มีสินค้าใกล้หมดอายุ"} />}
          {items.map((row) => (
            <tr key={`${row.branchId}-${row.skuId}-${row.lot ?? ""}`}>
              <td>
                <div className="font-medium text-zinc-900">{skuName(row.sku)}</div>
                <div className="text-xs text-zinc-500">{row.sku?.skuCode}</div>
              </td>
              {!branchId && <td>{branches.find((b) => b._id === row.branchId)?.name ?? "-"}</td>}
              <td>{row.lot || "-"}</td>
              <td>{formatDate(row.expiryDate)}</td>
              <td className="text-right">{row.qtyRemaining.toLocaleString()}</td>
              <td className="text-right">
                <span className={row.daysRemaining < 30 ? "badge-danger" : "badge-warn"}>{row.daysRemaining < 0 ? `หมดแล้ว ${-row.daysRemaining} วัน` : `${row.daysRemaining} วัน`}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DEAD_STOCK_PAGE = 100;

function DeadStockReport({ branchId }: { branchId?: string }) {
  const branches = useBranches();
  const [limit, setLimit] = useState(DEAD_STOCK_PAGE);
  const query = useQuery({
    queryKey: ["report-dead-stock", branchId],
    queryFn: () =>
      apiFetch<{ items: { sku: ProductSku | null; branchId: string; qtyOnHand: number; daysSinceLastSale: number | null }[] }>("/reports/dead-stock", { query: { branchId } }),
  });
  const items = [...(query.data?.items ?? [])].sort((a, b) => b.qtyOnHand - a.qtyOnHand);

  return (
    <div className="flex flex-col gap-3">
      {items.length > 0 && (
        <p className="text-sm text-zinc-600">
          {items.length.toLocaleString()} รายการ รวม {items.reduce((s, i) => s + i.qtyOnHand, 0).toLocaleString()} ชิ้น เรียงจากที่ค้างมากที่สุด
        </p>
      )}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>สินค้า</th>
              {!branchId && <th>สาขา</th>}
              <th className="text-right">คงเหลือ</th>
              <th className="text-right">ขายครั้งล่าสุด</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && <EmptyRow colSpan={branchId ? 3 : 4} text={query.error ? errorMessage(query.error) : query.isLoading ? "กำลังโหลด... รายงานนี้อาจใช้เวลาสักครู่" : "ไม่มีสินค้าค้างสต๊อก"} />}
            {items.slice(0, limit).map((row, i) => (
              <tr key={`${row.branchId}-${row.sku?._id ?? i}`}>
                <td>
                  <div className="font-medium text-zinc-900">{skuName(row.sku)}</div>
                  <div className="text-xs text-zinc-500">{row.sku?.skuCode}</div>
                </td>
                {!branchId && <td>{branches.find((b) => b._id === row.branchId)?.name ?? "-"}</td>}
                <td className="text-right font-semibold">{row.qtyOnHand.toLocaleString()}</td>
                <td className="text-right">{row.daysSinceLastSale === null ? <span className="text-zinc-500">ไม่เคยขาย</span> : `${row.daysSinceLastSale} วันก่อน`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {items.length > limit && (
        <button className="btn-secondary self-center" onClick={() => setLimit((l) => l + DEAD_STOCK_PAGE)}>
          แสดงเพิ่ม (เหลือ {(items.length - limit).toLocaleString()} รายการ)
        </button>
      )}
    </div>
  );
}

function CashVarianceReport({ branchId, range }: ReportProps) {
  const query = useQuery({
    queryKey: ["report-cash-variance", branchId, range],
    enabled: rangeValid(range),
    queryFn: () =>
      apiFetch<{ summaryByUser: { userId: string; totalVariance: number; sessions: number }[]; sessions: { userId: { _id: string; name: string } | null }[] }>("/reports/cash-variance", {
        query: { branchId, ...rangeQuery(range) },
      }),
  });
  const names = new Map((query.data?.sessions ?? []).map((s) => [s.userId?._id, s.userId?.name]));
  const items = query.data?.summaryByUser ?? [];

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>พนักงาน</th>
            <th className="text-right">จำนวนกะ</th>
            <th className="text-right">ส่วนต่างรวม (บาท)</th>
          </tr>
        </thead>
        <tbody>
          {items.length === 0 && <EmptyRow colSpan={3} text={query.error ? errorMessage(query.error) : query.isLoading ? "กำลังโหลด..." : "ไม่มีกะที่อนุมัติแล้วในช่วงนี้"} />}
          {items.map((row) => (
            <tr key={row.userId}>
              <td className="font-medium text-zinc-900">{names.get(row.userId) ?? row.userId}</td>
              <td className="text-right">{row.sessions.toLocaleString()}</td>
              <td className="text-right">
                {row.totalVariance === 0 ? <span className="text-zinc-400">ตรง</span> : <span className="font-semibold text-red-600">{row.totalVariance > 0 ? `เกิน ${formatMoney(row.totalVariance)}` : `ขาด ${formatMoney(-row.totalVariance)}`}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
