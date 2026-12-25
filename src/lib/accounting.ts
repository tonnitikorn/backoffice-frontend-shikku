/** Shapes returned by /api/accounting (money in satang). */

export type ReceiptStatus = "empty" | "unmapped" | "mismatch" | "ready" | "exported" | "changed";

export interface ReceiptLine {
  peakCode: string;
  peakName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  amount: number;
  vatBase: number;
}

export interface UnmappedItem {
  skuId: string;
  skuCode: string;
  productName: string;
  qty: number;
  amount: number;
}

interface ReceiptBase {
  branchId: string;
  dateKey: string;
  saleCount: number;
  total: number;
  vatBase: number;
  vat: number;
  expectedTotal: number;
  refunds: { count: number; total: number };
  onlineOrders: { count: number; total: number };
  dayClosed: boolean;
  exported: null | {
    exportedAt: string;
    exportedBy: string;
    peakDocNo?: string;
    total: number;
    changedSinceExport: boolean;
    totalDifference: number;
  };
  status: ReceiptStatus;
}

export interface DailyReceipt extends ReceiptBase {
  lines: ReceiptLine[];
  unmapped: UnmappedItem[];
}

export interface DailyReceiptRow extends ReceiptBase {
  lineCount: number;
  unmappedCount: number;
}

export interface AccountingBranch {
  _id: string;
  name: string;
  code: string;
  active: boolean;
  peakLabel: string;
}

export interface PeakMapping {
  _id: string;
  peakCode: string;
  peakName: string;
  unit: string;
  productIds: string[];
  categoryIds: string[];
  products: { _id: string; name: string }[];
  categories: { _id: string; name: string }[];
  power?: "zero" | "nonzero";
  priority: number;
  active: boolean;
}

export const STATUS_LABEL: Record<ReceiptStatus, { text: string; className: string }> = {
  empty: { text: "ไม่มียอดขาย", className: "badge-muted" },
  unmapped: { text: "มีสินค้ายังไม่จับคู่", className: "badge-danger" },
  mismatch: { text: "ยอดไม่ตรง", className: "badge-danger" },
  ready: { text: "รอยืนยันยอด", className: "badge-primary" },
  exported: { text: "ยืนยันแล้ว", className: "badge-muted" },
  changed: { text: "ยอดเปลี่ยนหลังยืนยัน", className: "badge-warn" },
};

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Today's date in Bangkok as YYYY-MM-DD, regardless of the device's timezone. */
export function bangkokToday(): string {
  return new Date(Date.now() + BANGKOK_OFFSET_MS).toISOString().slice(0, 10);
}

export function shiftDateKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-11-30" -> "30/11/2026". */
export function peakDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-");
  return `${d}/${m}/${y}`;
}

export function thaiWeekday(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString("th-TH", { weekday: "short", timeZone: "UTC" });
}

/** Satang -> "1,387.85" without the currency sign. */
export function baht(satang: number): string {
  return (satang / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
