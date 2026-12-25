export interface Employee {
  _id: string;
  code: string;
  title?: string;
  firstName: string;
  lastName: string;
  nickname?: string;
  nationalId?: string;
  birthDateKey?: string;
  address?: string;
  phone?: string;
  email?: string;
  branchId?: string | { _id: string; name: string };
  position?: string;
  startDateKey: string;
  endDateKey?: string;
  payType: "monthly" | "daily" | "hourly";
  rate: number;
  hoursPerDay?: number;
  bank?: { bankName?: string; accountNo?: string; accountName?: string };
  sso?: { enrolled: boolean; hospital?: string };
  taxDeductions?: number;
  commission?: { type: "none" | "percent"; rate: number };
  fixedAllowances?: { label: string; amount: number }[];
  userId?: string | { _id: string; name: string; email: string };
  active: boolean;
}

export const PAY_TYPE_LABEL = { monthly: "รายเดือน", daily: "รายวัน", hourly: "รายชั่วโมง" } as const;

export const fullName = (e: Pick<Employee, "title" | "firstName" | "lastName">) => `${e.title ?? ""}${e.firstName} ${e.lastName}`.trim();
