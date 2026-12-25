"use client";

import { useEffect } from "react";
import { formatMoney } from "@/lib/format";

export type SaleResult = { id: number } & ({ ok: true; total: number; paidBy: string } | { ok: false; reason: string; unsure: boolean });

const SUCCESS_MS = 3500;

/**
 * Tells the cashier how the sale ended. Success goes away by itself and never blocks the next sale;
 * a failure stays until it is dismissed, so it can't be missed. `unsure` = the connection dropped, so the
 * bill may have been saved after all: pressing again blindly would record it twice.
 */
export function SaleNotice({ result, onClose }: { result: SaleResult; onClose: () => void }) {
  const { id, ok } = result;
  useEffect(() => {
    if (!ok) return;
    const timer = setTimeout(onClose, SUCCESS_MS);
    return () => clearTimeout(timer);
  }, [id, ok, onClose]);

  return (
    <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center px-4 print:hidden">
      <button
        type="button"
        role={ok ? "status" : "alert"}
        onClick={onClose}
        className={`sale-notice pointer-events-auto flex w-full max-w-xs cursor-pointer flex-col items-center gap-1 rounded-3xl bg-white px-6 py-7 text-center shadow-2xl ring-2 ${ok ? "ring-green-500" : "ring-red-500"}`}
      >
        <span aria-hidden className={`mb-2 flex h-16 w-16 items-center justify-center rounded-full text-4xl font-bold text-white ${ok ? "bg-green-500" : "bg-red-500"}`}>
          {ok ? "✓" : "!"}
        </span>
        <span className="text-xl font-bold text-zinc-900">{result.ok ? "ขายสำเร็จ" : result.unsure ? "ไม่แน่ใจว่าบิลบันทึกแล้วหรือยัง" : "ขายไม่สำเร็จ"}</span>
        {result.ok ? (
          <>
            <span className="text-3xl font-bold tabular-nums text-green-700">฿{formatMoney(result.total)}</span>
            {result.paidBy && <span className="text-sm text-zinc-500">{result.paidBy}</span>}
          </>
        ) : (
          <>
            <span className="text-sm text-red-600">{result.reason}</span>
            {result.unsure && <span className="text-sm font-medium text-zinc-800">เปิด “ขายอะไรไปแล้ว” ดูก่อน ถ้ายังไม่มีบิลนี้ค่อยกดยืนยันอีกครั้ง</span>}
          </>
        )}
        <span className="mt-2 text-xs text-zinc-400">แตะเพื่อปิด</span>
      </button>
    </div>
  );
}
