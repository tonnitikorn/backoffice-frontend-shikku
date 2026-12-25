"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { isSaving, subscribeSaving } from "@/lib/savingState";

/**
 * Covers the whole page while anything is being saved, so nothing else can be clicked or typed.
 * Blocks at once; the dimming fades in slightly later so quick saves don't flash.
 */
export function SavingOverlay() {
  const requests = useSyncExternalStore(subscribeSaving, isSaving, () => false);
  // Also covers the refetch some saves wait for. Paused = offline and not sent yet: never lock the page for that.
  const mutating = useIsMutating({ predicate: (m) => !m.state.isPaused }) > 0;
  const locked = requests || mutating;

  useEffect(() => {
    if (!locked) return;
    const block = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, [locked]);

  if (!locked) return null;
  return (
    <div role="alert" aria-live="assertive" className="saving-overlay fixed inset-0 z-[100] flex cursor-progress items-center justify-center bg-zinc-900/40 print:hidden">
      <div className="flex items-center gap-3 rounded-2xl bg-white px-6 py-5 text-base font-medium text-zinc-900 shadow-xl">
        <span className="h-6 w-6 animate-spin rounded-full border-[3px] border-primary-600 border-r-transparent" />
        กำลังทำรายการ กรุณารอสักครู่...
      </div>
    </div>
  );
}
