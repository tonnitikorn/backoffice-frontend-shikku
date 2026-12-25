"use client";

/** Shared types, formatting and data hooks for the accounting area (money in satang). */
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./apiClient";

export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";
export interface Account {
  _id: string;
  code: string;
  name: string;
  type: AccountType;
  isHeader: boolean;
  systemKey?: string;
  bank?: { bankName?: string; accountNo?: string; accountName?: string };
  active: boolean;
}

export interface Contact {
  _id: string;
  code: string;
  name: string;
  role: "customer" | "vendor" | "both";
  entityType: "individual" | "juristic";
  taxId?: string;
  branchCode?: string;
  address?: string;
  phone?: string;
  email?: string;
  contactPerson?: string;
  notes?: string;
  active: boolean;
}

export interface Company {
  name: string;
  nameEn?: string;
  taxId: string;
  address: string;
  phone?: string;
  email?: string;
  ssoEmployerNo?: string;
  ssoBranchNo?: string;
}

export interface TaxRules {
  vatRate: number;
  sso: { rate: number; minWage: number; maxWage: number };
  pit: { expenseRate: number; expenseCap: number; personalAllowance: number; brackets: [number | null, number][] };
  otMultiplier: number;
  lateGraceMinutes: number;
}

export interface AcctSettings {
  company: Company;
  branchCodes: Record<string, string>;
  taxRules: TaxRules;
  lockDate: string;
  branches: { _id: string; code: string; name: string; address?: string; active: boolean }[];
}

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  asset: "สินทรัพย์",
  liability: "หนี้สิน",
  equity: "ส่วนของเจ้าของ",
  income: "รายได้",
  expense: "ค่าใช้จ่าย",
};

export const SALES_DOC_LABEL: Record<string, string> = {
  quotation: "ใบเสนอราคา",
  invoice: "ใบแจ้งหนี้/ใบกำกับภาษี",
  receipt: "ใบเสร็จรับเงิน/ใบกำกับภาษี",
  credit_note: "ใบลดหนี้",
};

export const DOC_STATUS: Record<string, { text: string; className: string }> = {
  draft: { text: "ร่าง", className: "badge-warn" },
  issued: { text: "ออกแล้ว", className: "badge-primary" },
  approved: { text: "อนุมัติแล้ว", className: "badge-primary" },
  paid: { text: "จ่ายแล้ว", className: "badge-muted" },
  voided: { text: "ยกเลิก", className: "badge-danger" },
};

// --- Formatting ---

export function money(satang: number | undefined | null): string {
  return ((satang ?? 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "123.45" / "1,234" → satang; NaN for anything that is not a number. */
export function parseBaht(text: string): number {
  const cleaned = text.replace(/,/g, "").trim();
  if (cleaned === "" || !/^-?\d*(\.\d{0,2})?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned) * 100);
}

export function bahtInput(satang: number | undefined): string {
  return satang === undefined || Number.isNaN(satang) ? "" : (satang / 100).toFixed(2);
}

const THAI_MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
const THAI_MONTHS_SHORT = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-12-15" → "15 ธันวาคม 2569" */
export function thaiDate(dateKey: string | undefined, short = false): string {
  if (!dateKey) return "-";
  const [y, m, d] = dateKey.split("-").map(Number);
  return `${d} ${(short ? THAI_MONTHS_SHORT : THAI_MONTHS)[m - 1]} ${y + 543}`;
}

/** "2026-12" → "ธันวาคม 2569" */
export function thaiPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  return `${THAI_MONTHS[m - 1]} ${y + 543}`;
}

export function bangkokToday(): string {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

export function monthBounds(period: string) {
  const [y, m] = period.split("-").map(Number);
  return { from: `${period}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

const DIGITS = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACES = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

function readBelowMillion(n: number, hasHigher: boolean): string {
  let out = "";
  const s = String(n);
  for (let i = 0; i < s.length; i += 1) {
    const d = Number(s[i]);
    const place = s.length - i - 1;
    if (d === 0) continue;
    if (place === 1) out += d === 1 ? "สิบ" : d === 2 ? "ยี่สิบ" : `${DIGITS[d]}สิบ`;
    else if (place === 0) out += d === 1 && (hasHigher || n > 9) ? "เอ็ด" : DIGITS[d];
    else out += DIGITS[d] + PLACES[place];
  }
  return out;
}

function readNumber(n: number): string {
  if (n >= 1_000_000) return `${readNumber(Math.floor(n / 1_000_000))}ล้าน${readBelowMillion(n % 1_000_000, true)}`;
  return readBelowMillion(n, false);
}

/** Satang → Thai words as printed on receipts, e.g. 107050 → "หนึ่งพันเจ็ดสิบบาทห้าสิบสตางค์". */
export function bahtText(satang: number): string {
  const negative = satang < 0;
  const abs = Math.abs(Math.round(satang));
  const baht = Math.floor(abs / 100);
  const st = abs % 100;
  if (baht === 0 && st === 0) return "ศูนย์บาทถ้วน";
  const text = (baht > 0 ? `${readNumber(baht)}บาท` : "") + (st > 0 ? `${readNumber(st)}สตางค์` : "ถ้วน");
  return negative ? `ลบ${text}` : text;
}

/** How a branch appears on tax documents: "สำนักงานใหญ่" or "สาขาที่ 00001". */
export function branchTaxLabel(code: string | undefined): string {
  if (!code) return "";
  return code === "00000" ? "สำนักงานใหญ่" : `สาขาที่ ${code}`;
}

/** Download rows as a UTF-8 CSV that Excel opens with Thai intact. */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// --- Data hooks ---

export function useAcctSettings() {
  return useQuery({ queryKey: ["acct-settings"], queryFn: () => apiFetch<AcctSettings>("/accounting/settings"), staleTime: 60_000 });
}

export function useAccounts() {
  return useQuery({ queryKey: ["acct-accounts"], queryFn: () => apiFetch<{ items: Account[] }>("/accounting/accounts"), staleTime: 60_000 });
}

export function useContacts(role?: "customer" | "vendor") {
  return useQuery({ queryKey: ["acct-contacts", role ?? "all"], queryFn: () => apiFetch<{ items: Contact[] }>("/accounting/contacts", { query: { role, active: "true" } }) });
}

/** Cash and bank accounts money can move through. */
export function moneyAccounts(accounts: Account[] | undefined): Account[] {
  return (accounts ?? []).filter((a) => a.active && !a.isHeader && a.type === "asset" && (["cash", "petty_cash", "bank"].includes(a.systemKey ?? "") || a.bank?.accountNo || a.code.startsWith("111") || a.code.startsWith("112")));
}
