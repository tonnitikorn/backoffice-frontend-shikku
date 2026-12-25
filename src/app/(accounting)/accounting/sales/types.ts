export interface SalesLine {
  description: string;
  code?: string;
  qty: number;
  unit?: string;
  unitPrice: number;
  discount: number;
  vatRate: number;
  amount?: number;
  base?: number;
  vat?: number;
}

export interface SalesDoc {
  _id: string;
  docType: "quotation" | "invoice" | "receipt" | "credit_note";
  docNo?: string;
  status: "draft" | "issued" | "voided";
  dateKey: string;
  dueDateKey?: string;
  branchId: string | { _id: string; name: string; code?: string };
  contactId?: string;
  customer: { name: string; taxId?: string; branchCode?: string; address?: string };
  priceType: "include" | "exclude" | "none";
  lines: SalesLine[];
  base: number;
  vat: number;
  total: number;
  notes?: string;
  refDocId?: string | { _id: string; docNo: string; docType: string; dateKey: string; total: number };
  reason?: string;
  paymentAccountId?: string | { _id: string; code: string; name: string };
  paymentSplit?: { accountId: { _id: string; code: string; name: string } | string; amount: number; label: string }[];
  payments: { receiptNo: string; dateKey: string; accountId: { code: string; name: string } | string; amount: number; whtAmount: number; voided?: boolean }[];
  paidTotal: number;
  source?: { type: "daily_sales"; branchId: string; dateKey: string };
  voidReason?: string;
  createdBy?: { name: string };
  issuedBy?: { name: string };
}

export const idOf = (v: string | { _id: string } | undefined) => (typeof v === "string" ? v : v?._id ?? "");
