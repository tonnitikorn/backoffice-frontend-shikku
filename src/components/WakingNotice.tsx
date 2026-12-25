"use client";

import { useSyncExternalStore } from "react";
import { isWaking, subscribeWaking } from "@/lib/serverWake";

/** Shown while the sleeping server starts. Sits above SavingOverlay, which may be up at the same time. */
export function WakingNotice() {
  const waking = useSyncExternalStore(subscribeWaking, isWaking, () => false);
  if (!waking) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-4 z-[110] flex justify-center px-4 print:hidden">
      <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-3 shadow-xl ring-1 ring-zinc-200">
        <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-[3px] border-primary-600 border-r-transparent" />
        <div>
          <p className="text-sm font-semibold text-zinc-900">กำลังปลุกเซิร์ฟเวอร์...</p>
          <p className="text-xs text-zinc-500">อาจใช้เวลาถึง 1 นาที ไม่ต้องกดอะไร หน้านี้จะทำงานต่อเอง</p>
        </div>
      </div>
    </div>
  );
}
