export interface ExpenseLine {
  accountId: string;
  description: string;
  qty: number;
  unitPrice: number;
  vatRate: number;
  whtType?: string;
  whtRate?: number;
  amount?: number;
  base?: number;
  vat?: number;
  wht?: number;
}

export interface ExpenseDoc {
  _id: string;
  docNo?: string;
  status: "draft" | "approved" | "voided";
  dateKey: string;
  branchId: string | { _id: string; name: string };
  contactId?: string;
  vendor: { name: string; taxId?: string; branchCode?: string; address?: string; entityType: "individual" | "juristic" };
  taxInvoiceNo?: string;
  taxInvoiceDateKey?: string;
  priceType: "include" | "exclude" | "none";
  lines: ExpenseLine[];
  base: number;
  vat: number;
  total: number;
  wht: number;
  netPay: number;
  payment: { method: "cash" | "bank" | "unpaid"; accountId?: string; dateKey?: string };
  paid: boolean;
  pvNo?: string;
  notes?: string;
  source?: { type: string; id: string };
  whtCertificateId?: string;
  voidReason?: string;
}

export interface WhtType {
  key: string;
  label: string;
  rate: number;
  row: number;
}

export interface WhtCert {
  _id: string;
  docNo: string;
  form: "pnd1" | "pnd3" | "pnd53";
  dateKey: string;
  payee: { name: string; taxId?: string; address?: string; entityType: string };
  items: { row: number; incomeType: string; description: string; dateKey: string; amount: number; tax: number }[];
  totalAmount: number;
  totalTax: number;
  payerCondition: 1 | 2 | 3;
  sourceType: string;
  status: "issued" | "voided";
}

export const PAY_LABEL = { cash: "เงินสด", bank: "โอน/ธนาคาร", unpaid: "ยังไม่จ่าย (ตั้งเจ้าหนี้)" } as const;
