"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/apiClient";
import { formatDateTime, formatMoney } from "@/lib/format";
import { makeShiftImages, saveImages, type SalesPage, type StockPage, type StockPageCell } from "@/lib/shiftImages";
import {
  activityNote,
  baht,
  checkText,
  formulaText,
  notebookDate,
  notebookFormulas,
  notebookLabel,
  notebookSections,
  shiftPerson,
  shiftPlace,
  splitPrice,
  type ShiftSummary,
  type StockCountState,
} from "@/components/ShiftStock";
import { errorMessage } from "@/components/ui";

function salesPage(d: ShiftSummary): SalesPage {
  const { totals } = d;
  const { lens, other, free } = notebookSections(d.salesLines);
  const pageRows = (lines: ShiftSummary["salesLines"]) => lines.map((r) => ({ label: notebookLabel(r), qty: r.qty, amount: r.unitPrice === 0 ? "" : baht(r.amount) }));
  return {
    person: shiftPerson(d.shift),
    place: shiftPlace(d.shift),
    float: `เงินทอนตั้งต้น ฿${formatMoney(d.shift.openingFloat)}`,
    date: notebookDate(d.shift.openedAt),
    bills: `${totals.saleCount} บิล${totals.onlineOrderCount > 0 ? ` (ออเดอร์ออนไลน์ ${totals.onlineOrderCount})` : ""}`,
    sections: [
      { rows: pageRows(lens), qty: `${totals.lensQty} คู่`, amount: baht(totals.lensAmount) },
      { rows: pageRows(other), amount: baht(totals.otherAmount) },
    ].filter((s) => s.rows.length > 0),
    discount: totals.cartDiscount ? `-${baht(totals.cartDiscount)}` : null,
    giveaways: pageRows(free),
    formulas: notebookFormulas(d).map((f) => ({ label: f.label, expression: f.parts.length > 1 ? `${formulaText(f.parts)} = ` : "", total: baht(f.total) })),
  };
}

function stockPage(s: StockCountState): StockPage | null {
  if (s.groups.length === 0) return null;
  const cell = (phase: "open" | "close", groupId: string): StockPageCell => {
    const counted = s[phase]?.lines.find((l) => l.groupId === groupId)?.countedQty;
    const ref = s.reference?.lines.find((l) => l.groupId === groupId);
    const { text, diff } = checkText(phase, ref, counted);
    return { value: counted === undefined ? "-" : String(counted), note: phase === "close" ? activityNote(ref) : "", check: text, tone: diff ? "bad" : diff === undefined ? "none" : "ok" };
  };
  const rows = (lens: boolean) =>
    s.groups
      .filter((g) => (g.unitLabel === "คู่") === lens)
      .map((g) => {
        const [title, price] = splitPrice(g.name);
        return { title, price, before: cell("open", g._id), after: cell("close", g._id) };
      });
  const saved = (doc: StockCountState["open"]) => (doc ? `บันทึกเมื่อ ${formatDateTime(doc.countedAt)}` : "ยังไม่ได้บันทึก");
  return { sections: [rows(true), rows(false)].filter((r) => r.length > 0), beforeSaved: saved(s.open), afterSaved: saved(s.close) };
}

/** One press saves two pictures: the sales page and the stock sheet. */
export function SaveShiftImagesButton({ shiftId, className = "btn-primary" }: { shiftId: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<File[] | null>(null); // made, waiting for a second tap (see saveImages)
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    setBusy(true);
    try {
      let files = ready;
      if (!files) {
        // Always the latest figures, not what the screen loaded earlier.
        const [summary, stock] = await Promise.all([apiFetch<ShiftSummary>(`/shifts/sessions/${shiftId}/summary`), apiFetch<StockCountState>(`/shifts/sessions/${shiftId}/stock-count`)]);
        const day = notebookDate(summary.shift.openedAt).replaceAll("/", "-");
        files = await makeShiftImages(salesPage(summary), stockPage(stock), `สรุปกะ-${summary.shift.branch?.name ?? ""}-${day}`);
      }
      setReady((await saveImages(files)) === "tap-again" ? files : null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" className={className} disabled={busy} aria-busy={busy} onClick={save}>
        {busy ? "กำลังสร้างรูป..." : ready ? "รูปพร้อมแล้ว แตะเพื่อบันทึก" : "บันทึกรูป"}
      </button>
      {error && <span className="error-text">{error}</span>}
    </span>
  );
}
