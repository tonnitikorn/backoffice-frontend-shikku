"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useEffectiveBranchId } from "@/lib/useEffectiveBranch";
import { formatDate, formatMoney } from "@/lib/format";
import { EmptyRow, errorMessage } from "@/components/ui";
import { DateRangeBar, KpiCard, daysAgo, rangeQuery, rangeValid, type DateRange } from "@/components/report";
import { ShiftSummaryModal } from "@/components/ShiftStock";

interface ApprovedShiftRow {
  shiftSessionId: string;
  branch: { _id: string; name: string } | null;
  userName: string | null;
  shiftDefinition: { name: string } | null;
  openedAt: string;
  closedAt: string | null;
  approvedAt: string | null;
  approvedByName: string | null;
  billCount: number;
  store: number;
  grab: number;
  online: number;
  refundTotal: number;
  netTotal: number;
  cashCounted: number | null;
  cashVariance: number | null;
  varianceReason: string | null;
  editedAfterClose: boolean;
}
interface ApprovedShiftReport {
  summary: { shiftCount: number; billCount: number; netTotal: number; cashShort: number; cashOver: number; varianceCount: number };
  rows: ApprovedShiftRow[];
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
const money = (satang: number) => (satang === 0 ? "-" : formatMoney(satang));

/** Owner only: every approved shift in the range; the backend refuses other roles. */
export function ApprovedShiftsPanel() {
  const branchId = useEffectiveBranchId();
  const [range, setRange] = useState<DateRange>(() => ({ from: daysAgo(29), to: daysAgo(0) }));
  const [viewing, setViewing] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["approved-shifts", branchId, range],
    enabled: rangeValid(range),
    queryFn: () => apiFetch<ApprovedShiftReport>("/shifts/sessions/approved", { query: { branchId, ...rangeQuery(range) } }),
  });
  const summary = query.data?.summary;
  const rows = query.data?.rows ?? [];

  return (
    <>
      <DateRangeBar value={range} onChange={setRange} />
      {query.error && <p className="error-text">{errorMessage(query.error)}</p>}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard label="ยอดขายสุทธิ" value={`฿${formatMoney(summary.netTotal)}`} note="หักเงินคืนแล้ว" icon="reports" />
          <KpiCard label="กะที่อนุมัติแล้ว" value={summary.shiftCount.toLocaleString()} unit="กะ" note={`${summary.billCount.toLocaleString()} บิล`} icon="shift" tone="blue" />
          <KpiCard label="เงินสดขาดรวม" value={`฿${formatMoney(Math.abs(summary.cashShort))}`} icon="expense" tone="red" />
          <KpiCard label="เงินสดเกินรวม" value={`฿${formatMoney(summary.cashOver)}`} note={`เงินไม่ตรง ${summary.varianceCount.toLocaleString()} กะ`} icon="expense" tone="amber" />
        </div>
      )}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>สาขา / พนักงาน</th>
              <th className="text-right">บิล</th>
              <th className="text-right">หน้าร้าน</th>
              <th className="text-right">Grab</th>
              <th className="text-right">Online</th>
              <th className="text-right">คืนเงิน</th>
              <th className="text-right">ยอดสุทธิ</th>
              <th className="text-right">เงินสดนับจริง</th>
              <th className="text-right">ส่วนต่าง</th>
              <th>อนุมัติโดย</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <EmptyRow colSpan={12} text={query.isLoading ? "กำลังโหลด..." : "ไม่มีกะที่อนุมัติแล้วในช่วงนี้"} />}
            {rows.map((r) => (
              <tr key={r.shiftSessionId}>
                <td className="whitespace-nowrap">
                  {formatDate(r.openedAt)}
                  <span className="block text-xs text-zinc-500">
                    {time(r.openedAt)}–{r.closedAt ? time(r.closedAt) : ""}
                  </span>
                </td>
                <td>
                  <span className="font-medium text-zinc-800">{r.branch?.name ?? "-"}</span>
                  <span className="block text-xs text-zinc-500">
                    {r.userName ?? "-"}
                    {r.shiftDefinition && ` · ${r.shiftDefinition.name}`}
                  </span>
                  {r.editedAfterClose && <span className="block text-xs text-amber-600">มีการแก้บิลหลังปิดกะ</span>}
                </td>
                <td className="text-right tabular-nums">{r.billCount}</td>
                <td className="text-right tabular-nums">{money(r.store)}</td>
                <td className="text-right tabular-nums">{money(r.grab)}</td>
                <td className="text-right tabular-nums">{money(r.online)}</td>
                <td className="text-right tabular-nums">{money(-r.refundTotal)}</td>
                <td className="text-right font-semibold text-zinc-900 tabular-nums">{formatMoney(r.netTotal)}</td>
                <td className="text-right tabular-nums">{formatMoney(r.cashCounted)}</td>
                <td className={`text-right tabular-nums ${r.cashVariance ? "font-medium text-red-600" : "text-zinc-500"}`}>
                  {r.cashVariance === null ? "-" : r.cashVariance === 0 ? "ตรง" : `${r.cashVariance > 0 ? "+" : ""}${formatMoney(r.cashVariance)}`}
                  {r.cashVariance !== 0 && r.varianceReason && <span className="block text-xs font-normal text-zinc-500">{r.varianceReason}</span>}
                </td>
                <td className="whitespace-nowrap">
                  {r.approvedByName ?? "-"}
                  {r.approvedAt && <span className="block text-xs text-zinc-500">{formatDate(r.approvedAt)}</span>}
                </td>
                <td className="text-right">
                  <button className="link whitespace-nowrap" onClick={() => setViewing(r.shiftSessionId)}>
                    ดูสรุป
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {viewing && <ShiftSummaryModal shiftId={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
