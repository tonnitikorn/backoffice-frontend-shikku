"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { formatDateTime } from "@/lib/format";
import { errorMessage } from "@/components/ui";
import { STATUS_LABEL, baht, bangkokToday, peakDate, shiftDateKey, thaiWeekday, type AccountingBranch, type DailyReceipt } from "@/lib/accounting";

export default function DailyReceiptPage() {
  const { branchId, date } = useParams<{ branchId: string; date: string }>();
  const qc = useQueryClient();
  const isAdmin = useAuthStore((s) => s.user?.role === "admin");
  const [docNo, setDocNo] = useState("");
  const [copied, setCopied] = useState(false);

  const branches = useQuery({ queryKey: ["accounting-branches"], queryFn: () => apiFetch<{ items: AccountingBranch[] }>("/accounting/branches") });
  const branch = branches.data?.items.find((b) => b._id === branchId);

  const receiptKey = ["accounting-receipt", branchId, date];
  const receipt = useQuery({
    queryKey: receiptKey,
    queryFn: () => apiFetch<{ item: DailyReceipt }>("/accounting/daily-summary", { query: { branchId, date } }),
  });
  const r = receipt.data?.item;

  const onSaved = (data: { item: DailyReceipt }) => {
    qc.setQueryData(receiptKey, data);
    qc.invalidateQueries({ queryKey: ["accounting-days"] });
  };
  const mark = useMutation({
    mutationFn: () => apiFetch<{ item: DailyReceipt }>("/accounting/daily-summary/mark-exported", { method: "POST", body: { branchId, date, peakDocNo: docNo || undefined } }),
    onSuccess: (data) => {
      setDocNo("");
      onSaved(data);
    },
  });
  const unmark = useMutation({
    mutationFn: () => apiFetch<{ item: DailyReceipt }>("/accounting/daily-summary/mark-exported", { method: "DELETE", query: { branchId, date } }),
    onSuccess: onSaved,
  });

  /** Tab-separated rows paste straight into a spreadsheet, or serve as a checklist. */
  async function copyLines() {
    if (!r) return;
    const rows = [["รหัส", "ชื่อ", "จำนวน", "หน่วย", "ราคา/หน่วย"], ...r.lines.map((l) => [l.peakCode, l.peakName, String(l.qty), l.unit, (l.unitPrice / 100).toFixed(2)])];
    await navigator.clipboard.writeText(rows.map((row) => row.join("\t")).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const next = shiftDateKey(date, 1);
  const canMark = r && (r.status === "ready" || r.status === "changed") && r.unmapped.length === 0 && r.total === r.expectedTotal;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/accounting" className="text-sm text-primary-700 hover:underline">
          ← สรุปยอดขายรายวัน
        </Link>
        <div className="flex items-center gap-2">
          <Link href={`/accounting/${branchId}/${shiftDateKey(date, -1)}`} className="btn-secondary btn-sm">
            ← วันก่อน
          </Link>
          {next <= bangkokToday() && (
            <Link href={`/accounting/${branchId}/${next}`} className="btn-secondary btn-sm">
              วันถัดไป →
            </Link>
          )}
        </div>
      </div>

      {receipt.isLoading && <p className="py-10 text-center text-sm text-zinc-400">กำลังโหลด...</p>}
      {receipt.isError && <p className="text-sm text-red-600">{errorMessage(receipt.error)}</p>}

      {r && (
        <>
          {/* Warnings the accountant must act on before (or after) confirming the day */}
          <div className="flex flex-col gap-2 print:hidden">
            {r.unmapped.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                <p className="font-semibold">มีสินค้า {r.unmapped.length} รายการที่ยังไม่ได้จับคู่รหัสบัญชี — ยังยืนยันยอดวันนี้ไม่ได้</p>
                <ul className="mt-2 list-disc pl-5">
                  {r.unmapped.map((u) => (
                    <li key={u.skuId}>
                      {u.productName} <span className="text-red-600/70">({u.skuCode})</span> × {u.qty} · ฿{baht(u.amount)}
                    </li>
                  ))}
                </ul>
                <p className="mt-2">
                  {isAdmin ? (
                    <Link href="/accounting/mappings" className="font-medium underline">
                      ไปจับคู่รหัสสินค้า
                    </Link>
                  ) : (
                    "แจ้งเจ้าของร้านให้จับคู่รหัสสินค้า"
                  )}
                </p>
              </div>
            )}
            {r.unmapped.length === 0 && r.saleCount > 0 && r.total !== r.expectedTotal && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                ยอดรวมใบ ฿{baht(r.total)} ไม่ตรงกับยอดบิลรวม ฿{baht(r.expectedTotal)} — แจ้งเจ้าของร้านตรวจสอบ
              </div>
            )}
            {r.exported?.changedSinceExport && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                ยอดเปลี่ยนหลังยืนยัน ({formatDateTime(r.exported.exportedAt)}): ตอนยืนยัน ฿{baht(r.exported.total)} → ตอนนี้ ฿{baht(r.total)} (ต่าง{" "}
                {r.exported.totalDifference > 0 ? "+" : ""}
                {baht(r.exported.totalDifference)}) — ตรวจยอด{r.exported.peakDocNo ? ` (เอกสาร ${r.exported.peakDocNo})` : ""} แล้วกดยืนยันใหม่ด้านล่าง
              </div>
            )}
            {r.refunds.count > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
                วันนี้มีการคืนเงิน {r.refunds.count} รายการ รวม ฿{baht(r.refunds.total)} — <b>ยังไม่ได้หักในใบนี้</b>
              </div>
            )}
            {r.onlineOrders.count > 0 && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">
                ออเดอร์ออนไลน์ {r.onlineOrders.count} รายการ รวม ฿{baht(r.onlineOrders.total)} ไม่ได้รวมในใบนี้ (ใบนี้นับเฉพาะบิลจาก POS)
              </div>
            )}
            {!r.dayClosed && r.saleCount > 0 && (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">วันนี้ยังปิดกะไม่ครบ ยอดอาจยังเปลี่ยนได้</div>
            )}
          </div>

          {/* The receipt, laid out as a ใบเสร็จรับเงิน/ใบกำกับภาษี */}
          <div className="card flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-zinc-400">ใบเสร็จรับเงิน/ใบกำกับภาษี · สรุปยอดขายรายวัน</p>
                <h1 className="text-lg font-semibold text-zinc-900">
                  {branch?.name ?? "สาขา"} · {thaiWeekday(date)} {peakDate(date)}
                </h1>
              </div>
              <span className={STATUS_LABEL[r.status].className}>{STATUS_LABEL[r.status].text}</span>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
              <Info label="ชื่อลูกค้า" value="ลูกค้าทั่วไป" />
              <Info label="ที่อยู่" value="-" />
              <Info label="วันที่ออก" value={peakDate(date)} />
              <Info label="สาขา (ในเอกสาร)" value={branch?.peakLabel || "ยังไม่ได้ตั้งค่า"} muted={!branch?.peakLabel} />
              <Info label="ประเภทราคา" value="รวมภาษี" />
              <Info label="ประเภทใบกำกับภาษี" value="เป็นใบกำกับภาษี" />
              <Info label="รับชำระ" value={`เงินสด ฿${baht(r.total)}`} />
              <Info label="จำนวนบิล" value={String(r.saleCount)} />
            </dl>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="w-10">#</th>
                    <th>สินค้า/บริการ</th>
                    <th className="text-right">จำนวน</th>
                    <th>หน่วย</th>
                    <th className="text-right">ราคา/หน่วย</th>
                    <th className="text-right">ส่วนลด/หน่วย</th>
                    <th className="text-right">ภาษี</th>
                    <th className="text-right">มูลค่าก่อนภาษี</th>
                  </tr>
                </thead>
                <tbody>
                  {r.lines.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-sm text-zinc-400">
                        ไม่มีรายการ
                      </td>
                    </tr>
                  )}
                  {r.lines.map((l, i) => (
                    <tr key={`${l.peakCode}-${l.unitPrice}`} className={l.unitPrice === 0 ? "text-zinc-500" : ""}>
                      <td className="tabular-nums text-zinc-400">{i + 1}</td>
                      <td>
                        <span className="font-medium tabular-nums">{l.peakCode}</span>
                        <span className="ml-2 text-zinc-500">{l.peakName}</span>
                        {l.unitPrice === 0 && <span className="badge-muted ml-2">ของแถม</span>}
                      </td>
                      <td className="text-right tabular-nums">{l.qty.toFixed(2)}</td>
                      <td>{l.unit}</td>
                      <td className="text-right tabular-nums">{baht(l.unitPrice)}</td>
                      <td className="text-right tabular-nums text-zinc-400">0.00</td>
                      <td className="text-right text-zinc-500">7%</td>
                      <td className="text-right tabular-nums">{baht(l.vatBase)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <dl className="ml-auto grid w-full max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
              <dt className="text-zinc-500">มูลค่าที่คำนวณภาษี 7%</dt>
              <dd className="text-right tabular-nums">{baht(r.vatBase)} บาท</dd>
              <dt className="text-zinc-500">ภาษีมูลค่าเพิ่ม 7%</dt>
              <dd className="text-right tabular-nums">{baht(r.vat)} บาท</dd>
              <dt className="border-t border-zinc-200 pt-1.5 font-semibold">จำนวนเงินทั้งสิ้น</dt>
              <dd className="border-t border-zinc-200 pt-1.5 text-right text-base font-semibold tabular-nums">{baht(r.total)} บาท</dd>
            </dl>

            <div className="flex flex-wrap gap-2 print:hidden">
              <button className="btn-secondary btn-sm" onClick={copyLines} disabled={r.lines.length === 0}>
                {copied ? "คัดลอกแล้ว" : "คัดลอกรายการ"}
              </button>
              <button className="btn-secondary btn-sm" onClick={() => window.print()}>
                พิมพ์
              </button>
            </div>
          </div>

          {/* Confirm the day: freezes the figures so later bill edits are flagged */}
          <div className="card flex flex-col gap-3 p-5 print:hidden">
            <h2 className="font-semibold text-zinc-900">ยืนยันยอดประจำวัน</h2>
            {r.exported && (
              <p className="text-sm text-zinc-600">
                ยืนยันแล้วเมื่อ {formatDateTime(r.exported.exportedAt)}
                {r.exported.peakDocNo && (
                  <>
                    {" "}
                    · เลขที่เอกสาร <b>{r.exported.peakDocNo}</b>
                  </>
                )}{" "}
                · ยอด ฿{baht(r.exported.total)}
              </p>
            )}
            {(!r.exported || r.exported.changedSinceExport) && (
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 text-sm text-zinc-600">
                  เลขที่เอกสารอ้างอิง (ไม่บังคับ)
                  <input className="input w-56" placeholder="RT-2026110000xx" value={docNo} onChange={(e) => setDocNo(e.target.value)} />
                </label>
                <button className="btn-primary" disabled={!canMark || mark.isPending} aria-busy={mark.isPending} onClick={() => mark.mutate()}>
                  {r.exported ? "ยืนยันยอดใหม่" : "ยืนยันยอด"}
                </button>
              </div>
            )}
            {!canMark && !r.exported && r.saleCount > 0 && <p className="text-xs text-zinc-500">ต้องจับคู่สินค้าให้ครบและยอดตรงก่อนจึงยืนยันได้</p>}
            {isAdmin && r.exported && (
              <button className="btn-ghost btn-sm self-start text-red-600" disabled={unmark.isPending} aria-busy={unmark.isPending} onClick={() => unmark.mutate()}>
                ยกเลิกการยืนยันยอด (เจ้าของร้าน)
              </button>
            )}
            {(mark.isError || unmark.isError) && <p className="text-sm text-red-600">{errorMessage(mark.error ?? unmark.error)}</p>}
          </div>
        </>
      )}
    </>
  );
}

function Info({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd className={muted ? "text-zinc-400" : "text-zinc-800"}>{value}</dd>
    </div>
  );
}
