"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bahtToSatang, formatDateTime, formatMoney } from "@/lib/format";
import { TextField, errorMessage } from "@/components/ui";
import { SaveShiftImagesButton } from "@/components/SaveShiftImages";
import { ShiftSummaryModal, StockSheet, useShiftStockCount } from "@/components/ShiftStock";

interface ShiftTotals {
  systemCashExpected: number;
  systemTransferExpected: number;
  cashSales: number;
  grabSales: number;
  cashRefunds: number;
  cashIn: number;
  cashOut: number;
  deposits: number;
}

interface ClosableShift {
  _id: string;
  openedAt: string;
  openingFloat: number;
}

/**
 * Closing a shift in one place: the stock sheet ("Stock หลังขาย") first, then the cash count.
 * Used by the POS close window and the shifts page.
 */
export function CloseShiftPanel({ branchId, shift, onClosed }: { branchId: string; shift: ClosableShift; onClosed: () => void }) {
  const qc = useQueryClient();
  const totalsQuery = useQuery({
    queryKey: ["shift-totals", shift._id],
    queryFn: () => apiFetch<ShiftTotals>(`/shifts/sessions/${shift._id}/expected-totals`),
    refetchOnMount: "always",
  });

  const [cashCounted, setCashCounted] = useState("");
  const [transferCounted, setTransferCounted] = useState("");
  const [carryForward, setCarryForward] = useState("");
  const [varianceReason, setVarianceReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const closeMutation = useMutation({
    mutationFn: () => {
      const cashCountedSatang = bahtToSatang(Number(cashCounted));
      const carryForwardSatang = bahtToSatang(Number(carryForward));
      return apiFetch(`/shifts/sessions/${shift._id}/close`, {
        method: "POST",
        body: {
          closingCashCounted: cashCountedSatang,
          closingTransferCounted: bahtToSatang(Number(transferCounted) || 0),
          carryForwardFloat: carryForwardSatang,
          cashHandedIn: Math.max(0, cashCountedSatang - carryForwardSatang),
          varianceReason: varianceReason || undefined,
        },
      });
    },
    onSuccess: () => {
      onClosed();
      qc.setQueriesData({ queryKey: ["my-open-shift"] }, { item: null }); // or StaffBranchGate would pull staff back here
      qc.invalidateQueries({ queryKey: ["current-shift", branchId] });
      qc.invalidateQueries({ queryKey: ["shift-open-preview", branchId] });
      qc.invalidateQueries({ queryKey: ["shift-summary", shift._id] });
      qc.invalidateQueries({ queryKey: ["pending-shifts"] });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const stockQuery = useShiftStockCount(shift._id);
  const [showSummary, setShowSummary] = useState(false);

  // Checked while typing, so a swapped or wrong figure is caught before pressing the button.
  const counted = cashCounted === "" ? null : bahtToSatang(Number(cashCounted));
  const carry = carryForward === "" ? null : bahtToSatang(Number(carryForward));
  const variance = counted !== null && totalsQuery.data ? counted - totalsQuery.data.systemCashExpected : null;
  const carryTooMuch = counted !== null && carry !== null && carry > counted;
  const needsReason = variance !== null && variance !== 0 && varianceReason.trim() === "";

  // How the drawer figure is made up, so "ควรมี" is not mistaken for the cash sales.
  const t = totalsQuery.data;
  const drawerParts = [
    `เงินทอนตั้งต้น ${formatMoney(shift.openingFloat)}`,
    `+ ขาย ${formatMoney(t?.cashSales)}`,
    t?.cashIn ? `+ นำเข้า ${formatMoney(t.cashIn)}` : "",
    t?.cashRefunds ? `− คืนลูกค้า ${formatMoney(t.cashRefunds)}` : "",
    t?.cashOut ? `− เบิกออก ${formatMoney(t.cashOut)}` : "",
    t?.deposits ? `− นำฝาก ${formatMoney(t.deposits)}` : "",
  ].filter(Boolean);

  const usesStockSheet = (stockQuery.data?.groups.length ?? 0) > 0;
  const closeCounted = Boolean(stockQuery.data?.close);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-zinc-500">
          เปิดกะเมื่อ {formatDateTime(shift.openedAt)} · เงินทอนตั้งต้น ฿{formatMoney(shift.openingFloat)}
        </p>
        <div className="flex items-start gap-2">
          {(closeCounted || !usesStockSheet) && <SaveShiftImagesButton shiftId={shift._id} className="btn-secondary" />}
          <button className="btn-secondary" onClick={() => setShowSummary(true)}>
            ดูสรุปกะ
          </button>
        </div>
      </div>
      {usesStockSheet && (
        <StepCard
          step={1}
          title="ใบนับสต๊อก (ก่อนขาย / หลังขาย)"
          done={closeCounted}
          status={closeCounted ? "นับครบแล้ว ✓" : stockQuery.data?.open ? "นับก่อนขายแล้ว · รอนับหลังขาย" : "ยังไม่ได้นับ"}
        >
          <StockSheet shiftId={shift._id} />
        </StepCard>
      )}
      {showSummary && <ShiftSummaryModal shiftId={shift._id} onClose={() => setShowSummary(false)} />}
    <div className="card max-w-md p-6">
      <h2 className="font-semibold text-zinc-900">{usesStockSheet ? "2. " : ""}ปิดกะ — นับเงิน</h2>
      <div className="my-4 grid grid-cols-3 gap-2">
        <MoneyBox label="เงินสดที่ขาย" value={t?.cashSales} />
        <MoneyBox label="เงินโอนหน้าร้าน" value={t?.systemTransferExpected} />
        <MoneyBox label="เงิน Grab" value={t?.grabSales} />
        <div className="col-span-3 rounded-lg bg-primary-50 p-3">
          <p className="text-xs text-primary-700">เงินสดที่ควรมีในลิ้นชัก</p>
          <p className="font-semibold text-primary-900 tabular-nums">฿{formatMoney(t?.systemCashExpected)}</p>
          {t && <p className="mt-0.5 text-xs text-primary-700 tabular-nums">{drawerParts.join(" ")}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <TextField label="เงินสดที่นับจริง (บาท)" type="number" value={cashCounted} onChange={setCashCounted} />
        {variance !== null && (
          <p className={`-mt-2 text-xs ${variance === 0 ? "text-primary-700" : "text-amber-600"}`}>
            {variance === 0 ? "ตรงกับเงินสดที่ควรมี ✓" : `${variance < 0 ? "ขาด" : "เกิน"} ฿${formatMoney(Math.abs(variance))} จากเงินสดที่ควรมี — ต้องระบุเหตุผลด้านล่าง`}
          </p>
        )}
        <TextField label="เงินโอนหน้าร้านที่ตรวจจริง (บาท)" type="number" value={transferCounted} onChange={setTransferCounted} />
        <TextField label="เงินทอนที่เหลือไว้ให้กะถัดไป (บาท)" type="number" value={carryForward} onChange={setCarryForward} />
        {carryTooMuch && <p className="error-text -mt-2">เงินทอนที่เหลือไว้ (฿{formatMoney(carry)}) มากกว่าเงินสดที่นับได้ (฿{formatMoney(counted)}) — ตรวจว่ากรอกเงินสดกับยอดโอนสลับช่องกันหรือไม่</p>}
        {counted !== null && carry !== null && !carryTooMuch && <p className="-mt-2 text-xs text-zinc-500">เงินสดที่ต้องนำส่ง ฿{formatMoney(counted - carry)}</p>}
        <TextField label="เหตุผล (ถ้ามีส่วนต่าง)" value={varianceReason} onChange={setVarianceReason} />
      </div>
      {error && <p className="error-text mt-3">{error}</p>}
      {usesStockSheet && !closeCounted && <p className="mt-3 text-xs text-amber-600">ต้องบันทึก Stock หลังขายก่อนจึงจะปิดกะได้</p>}
      <button
        className="btn-primary mt-5 w-full"
        disabled={!cashCounted || !carryForward || carryTooMuch || needsReason || closeMutation.isPending || (usesStockSheet && !closeCounted)}
        aria-busy={closeMutation.isPending}
        onClick={() => closeMutation.mutate()}
      >
        {closeMutation.isPending ? "กำลังปิดกะ..." : "ปิดกะ"}
      </button>
    </div>
    </div>
  );
}

function MoneyBox({ label, value }: { label: string; value?: number }) {
  return (
    <div className="rounded-lg bg-zinc-50 p-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="font-semibold text-zinc-900 tabular-nums">{value === undefined ? "-" : `฿${formatMoney(value)}`}</p>
    </div>
  );
}

function StepCard({ step, title, done, status, children }: { step: number; title: string; done: boolean; status?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(!done);
  return (
    <div className="card p-5">
      <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)}>
        <h2 className="font-semibold text-zinc-900">
          {step}. {title}
        </h2>
        <span className={`text-xs ${done ? "text-primary-700" : "text-amber-600"}`}>{status ?? (done ? "นับแล้ว ✓" : "ยังไม่ได้นับ")}</span>
      </button>
      {open && <div className="mt-4">{children}</div>}
    </div>
  );
}
