export interface PayItem {
  key: string;
  label: string;
  amount: number;
  system: boolean;
  systemAmount?: number;
  note?: string;
}

export interface Payslip {
  _id: string;
  runId: string;
  employee: { code: string; name: string; position?: string; branchName?: string; nationalId?: string; bank?: { bankName?: string; accountNo?: string; accountName?: string } };
  earnings: PayItem[];
  deductions: PayItem[];
  work: { scheduledDays: number; workedDays: number; absentDays: number; workedHours: number; otHours: number; lateMinutes: number; salesTotal: number; cashShortages: { shiftSessionId: string; dateKey: string; amount: number; include: boolean }[] };
  gross: number;
  ssoWage: number;
  ssoEmployee: number;
  ssoEmployer: number;
  wht: number;
  whtSystem: number;
  whtOverrideNote?: string;
  totalDeductions: number;
  netPay: number;
  ytd: { income: number; wht: number; sso: number };
}

export interface PayrollRun {
  _id: string;
  docNo?: string;
  period: string;
  payDateKey: string;
  status: "draft" | "approved" | "paid" | "voided";
  totals: { gross: number; ssoEmployee: number; ssoEmployer: number; wht: number; deductions: number; netPay: number; headcount: number };
  voidReason?: string;
}
