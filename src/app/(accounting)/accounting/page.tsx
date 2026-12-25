"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { EmptyRow, PageHeader, errorMessage } from "@/components/ui";
import { STATUS_LABEL, baht, bangkokToday, peakDate, thaiWeekday, type AccountingBranch, type DailyReceiptRow, type ReceiptStatus } from "@/lib/accounting";

export default function AccountingDaysPage() {
  const today = bangkokToday();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [branchId, setBranchId] = useState("");
  const [hideEmpty, setHideEmpty] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ReceiptStatus | "">("");

  const branches = useQuery({
    queryKey: ["accounting-branches"],
    queryFn: () => apiFetch<{ items: AccountingBranch[] }>("/accounting/branches"),
  });
  const branchById = useMemo(() => new Map((branches.data?.items ?? []).map((b) => [b._id, b])), [branches.data]);

  const days = useQuery({
    queryKey: ["accounting-days", from, to, branchId],
    queryFn: () => apiFetch<{ items: DailyReceiptRow[] }>("/accounting/daily-summary/range", { query: { from, to, branchId } }),
    enabled: Boolean(from && to && from <= to),
  });

  const rows = (days.data?.items ?? [])
    .filter((r) => !hideEmpty || r.status !== "empty" || r.exported)
    .filter((r) => !statusFilter || r.status === statusFilter)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey) || (branchById.get(a.branchId)?.name ?? "").localeCompare(branchById.get(b.branchId)?.name ?? "", "th"));

  const counts = (days.data?.items ?? []).reduce<Partial<Record<ReceiptStatus, number>>>((acc, r) => ({ ...acc, [r.status]: (acc[r.status] ?? 0) + 1 }), {});
  const grand = rows.reduce((acc, r) => ({ total: acc.total + r.total, vat: acc.vat + r.vat }), { total: 0, vat: 0 });

  return (
    <>
      <PageHeader
        title="สรุปยอดขายรายวัน"
        description="ใบเสร็จรับเงิน/ใบกำกับภาษี วันละ 1 ใบต่อสาขา · ราคารวม VAT 7% · รับชำระเป็นเงินสดเต็มจำนวน"
      />

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          ตั้งแต่
          <input type="date" className="input w-auto" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          ถึง
          <input type="date" className="input w-auto" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          สาขา
          <select className="input w-auto" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            <option value="">ทุกสาขา</option>
            {(branches.data?.items ?? []).map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-zinc-600">
          สถานะ
          <select className="input w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as ReceiptStatus | "")}>
            <option value="">ทั้งหมด</option>
            {(Object.keys(STATUS_LABEL) as ReceiptStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s].text}
                {counts[s] ? ` (${counts[s]})` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-10 items-center gap-2 text-sm text-zinc-600">
          <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} />
          ซ่อนวันที่ไม่มียอดขาย
        </label>
      </div>

      {days.isError && <p className="text-sm text-red-600">{errorMessage(days.error)}</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>สาขา</th>
              <th className="text-right">บิล</th>
              <th className="text-right">จำนวนเงินทั้งสิ้น</th>
              <th className="text-right">VAT 7%</th>
              <th>สถานะ</th>
              <th>หมายเหตุ</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {days.isLoading && <EmptyRow colSpan={8} text="กำลังโหลด..." />}
            {!days.isLoading && rows.length === 0 && <EmptyRow colSpan={8} text="ไม่มีรายการในช่วงนี้" />}
            {rows.map((r) => {
              const branch = branchById.get(r.branchId);
              const notes = [
                !r.dayClosed && r.saleCount > 0 ? "ยังปิดกะไม่ครบ" : null,
                r.refunds.count > 0 ? `คืนเงิน ${r.refunds.count} รายการ ฿${baht(r.refunds.total)}` : null,
                r.onlineOrders.count > 0 ? `ออเดอร์ออนไลน์ ${r.onlineOrders.count} (ไม่รวมในใบ)` : null,
                r.exported?.peakDocNo ? r.exported.peakDocNo : null,
              ].filter(Boolean);
              return (
                <tr key={`${r.branchId}-${r.dateKey}`}>
                  <td className="whitespace-nowrap tabular-nums">
                    <span className="text-zinc-400">{thaiWeekday(r.dateKey)}</span> {peakDate(r.dateKey)}
                  </td>
                  <td>
                    {branch?.name ?? "-"}
                    {branch?.peakLabel && <span className="ml-1 text-xs text-zinc-400">({branch.peakLabel})</span>}
                  </td>
                  <td className="text-right tabular-nums">{r.saleCount}</td>
                  <td className="text-right font-medium tabular-nums">{baht(r.total)}</td>
                  <td className="text-right tabular-nums text-zinc-500">{baht(r.vat)}</td>
                  <td>
                    <span className={STATUS_LABEL[r.status].className}>{STATUS_LABEL[r.status].text}</span>
                  </td>
                  <td className="text-xs text-zinc-500">{notes.join(" · ")}</td>
                  <td className="text-right">
                    {r.saleCount > 0 || r.exported ? (
                      <Link href={`/accounting/${r.branchId}/${r.dateKey}`} className="btn-secondary btn-sm">
                        ดูใบ
                      </Link>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={3}>รวม {rows.length} ใบ</td>
                <td className="text-right tabular-nums">{baht(grand.total)}</td>
                <td className="text-right tabular-nums">{baht(grand.vat)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}
