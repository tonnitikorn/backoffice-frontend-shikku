"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bangkokToday, moneyAccounts, useAccounts, useAcctSettings, useContacts } from "@/lib/acct";
import { AccountSelect, ActionError, BranchSelect, ContactSelect, Money, MoneyInput } from "@/components/acct";
import { Field } from "@/components/ui";
import { PAY_LABEL, type ExpenseDoc, type ExpenseLine, type WhtType } from "./types";

const blank = (): ExpenseLine => ({ accountId: "", description: "", qty: 1, unitPrice: 0, vatRate: 7, whtType: "", whtRate: 0 });

/** Rough preview; the server recomputes with the same per-rate VAT method on save. */
function preview(priceType: ExpenseDoc["priceType"], lines: ExpenseLine[]) {
  const amounts = lines.map((l) => Math.round(l.qty * l.unitPrice));
  const groups = new Map<number, number>();
  lines.forEach((l, i) => {
    const r = priceType === "none" ? 0 : l.vatRate;
    if (r > 0) groups.set(r, (groups.get(r) ?? 0) + amounts[i]);
  });
  let vat = 0;
  for (const [rate, amt] of groups) vat += priceType === "include" ? amt - Math.round((amt * 100) / (100 + rate)) : Math.round((amt * rate) / 100);
  const sum = amounts.reduce((s, a) => s + a, 0);
  const base = priceType === "include" ? sum - vat : sum;
  const wht = lines.reduce((s, l, i) => {
    const lineBase = priceType === "include" && l.vatRate > 0 ? Math.round((amounts[i] * 100) / (100 + l.vatRate)) : amounts[i];
    return s + Math.round((lineBase * (l.whtRate ?? 0)) / 100);
  }, 0);
  return { base, vat, total: base + vat, wht, net: base + vat - wht };
}

export function ExpenseEditor({ initial }: { initial?: ExpenseDoc }) {
  const router = useRouter();
  const qc = useQueryClient();
  const settings = useAcctSettings();
  const accounts = useAccounts();
  const contacts = useContacts("vendor");
  const whtTypes = useQuery({ queryKey: ["acct-wht-types"], queryFn: () => apiFetch<{ items: WhtType[] }>("/accounting/wht-types"), staleTime: Infinity });
  const [form, setForm] = useState(() => ({
    dateKey: initial?.dateKey ?? bangkokToday(),
    branchId: initial ? (typeof initial.branchId === "object" ? initial.branchId._id : initial.branchId) : "",
    contactId: initial?.contactId ?? "",
    vendorName: initial && !initial.contactId ? initial.vendor.name : "",
    taxInvoiceNo: initial?.taxInvoiceNo ?? "",
    taxInvoiceDateKey: initial?.taxInvoiceDateKey ?? "",
    priceType: initial?.priceType ?? ("include" as ExpenseDoc["priceType"]),
    lines: initial?.lines.map((l) => ({ ...l, whtType: l.whtType ?? "", whtRate: l.whtRate ?? 0 })) ?? [blank()],
    notes: initial?.notes ?? "",
    payment: { method: initial?.payment.method ?? ("cash" as ExpenseDoc["payment"]["method"]), accountId: initial?.payment.accountId ?? "", dateKey: initial?.payment.dateKey ?? "" },
  }));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setLine = (i: number, patch: Partial<ExpenseLine>) => setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  if (!form.branchId && settings.data?.branches[0]) set("branchId", settings.data.branches[0]._id);

  const totals = useMemo(() => preview(form.priceType, form.lines), [form.priceType, form.lines]);
  const acctList = accounts.data?.items ?? [];

  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...form,
        lines: form.lines.filter((l) => l.description.trim()).map((l) => ({ ...l, whtType: l.whtType || undefined, whtRate: l.whtRate || undefined })),
        payment: { ...form.payment, dateKey: form.payment.method === "unpaid" ? "" : form.payment.dateKey || form.dateKey },
      };
      return initial
        ? apiFetch<{ item: ExpenseDoc }>(`/accounting/expenses/${initial._id}`, { method: "PUT", body })
        : apiFetch<{ item: ExpenseDoc }>("/accounting/expenses", { method: "POST", body });
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["acct-expenses"] });
      qc.invalidateQueries({ queryKey: ["acct-expense", data.item._id] });
      router.push(`/accounting/expenses/${data.item._id}`);
    },
  });

  return (
    <div className="card flex flex-col gap-5 p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="วันที่"><input type="date" className="input" value={form.dateKey} onChange={(e) => set("dateKey", e.target.value)} /></Field>
        <Field label="สาขา"><BranchSelect className="w-full" value={form.branchId} onChange={(v) => set("branchId", v)} /></Field>
        <Field label="ผู้ขาย / ผู้รับเงิน"><ContactSelect contacts={contacts.data?.items ?? []} value={form.contactId} onChange={(v) => set("contactId", v)} emptyLabel="— พิมพ์ชื่อเอง —" /></Field>
        {!form.contactId && <Field label="ชื่อผู้ขาย"><input className="input" value={form.vendorName} onChange={(e) => set("vendorName", e.target.value)} /></Field>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="ประเภทราคา">
          <select className="input" value={form.priceType} onChange={(e) => set("priceType", e.target.value as ExpenseDoc["priceType"])}>
            <option value="include">ราคารวม VAT</option>
            <option value="exclude">ราคาไม่รวม VAT</option>
            <option value="none">ไม่มี VAT</option>
          </select>
        </Field>
        <Field label="เลขที่ใบกำกับภาษีผู้ขาย"><input className="input" value={form.taxInvoiceNo} onChange={(e) => set("taxInvoiceNo", e.target.value)} /></Field>
        <Field label="วันที่ใบกำกับภาษี"><input type="date" className="input" value={form.taxInvoiceDateKey} onChange={(e) => set("taxInvoiceDateKey", e.target.value)} /></Field>
      </div>

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="min-w-56">บัญชีค่าใช้จ่าย</th>
              <th className="min-w-48">รายการ</th>
              <th className="w-20 text-right">จำนวน</th>
              <th className="w-32 text-right">ราคา/หน่วย</th>
              <th className="w-20">VAT</th>
              <th className="min-w-44">หัก ณ ที่จ่าย</th>
              <th className="text-right">จำนวนเงิน</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {form.lines.map((l, i) => (
              <tr key={i}>
                <td><AccountSelect accounts={acctList} types={["expense", "asset"]} value={l.accountId} onChange={(v) => setLine(i, { accountId: v })} /></td>
                <td><input className="input" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} /></td>
                <td><input type="number" min="0" step="any" className="input text-right" value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} /></td>
                <td><MoneyInput value={l.unitPrice} onChange={(v) => setLine(i, { unitPrice: v })} /></td>
                <td>
                  <select className="input w-20" value={l.vatRate} disabled={form.priceType === "none"} onChange={(e) => setLine(i, { vatRate: Number(e.target.value) })}>
                    <option value={7}>7%</option>
                    <option value={0}>0%</option>
                  </select>
                </td>
                <td>
                  <select
                    className="input"
                    value={l.whtType ?? ""}
                    onChange={(e) => {
                      const t = whtTypes.data?.items.find((w) => w.key === e.target.value);
                      setLine(i, { whtType: e.target.value, whtRate: t?.rate ?? 0 });
                    }}
                  >
                    <option value="">ไม่หัก</option>
                    {whtTypes.data?.items.map((w) => <option key={w.key} value={w.key}>{w.label} {w.rate}%</option>)}
                  </select>
                </td>
                <td className="text-right"><Money value={Math.round(l.qty * l.unitPrice)} /></td>
                <td><button className="link-danger" disabled={form.lines.length === 1} onClick={() => set("lines", form.lines.filter((_, j) => j !== i))}>ลบ</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn-secondary btn-sm self-start" onClick={() => set("lines", [...form.lines, blank()])}>+ เพิ่มรายการ</button>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="การจ่ายเงิน">
          <select className="input" value={form.payment.method} onChange={(e) => set("payment", { ...form.payment, method: e.target.value as ExpenseDoc["payment"]["method"] })}>
            {Object.entries(PAY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        {form.payment.method !== "unpaid" && (
          <>
            <Field label="จ่ายจากบัญชี">
              <select className="input" value={form.payment.accountId} onChange={(e) => set("payment", { ...form.payment, accountId: e.target.value })}>
                <option value="">— เลือก —</option>
                {moneyAccounts(acctList).map((a) => <option key={a._id} value={a._id}>{a.code} {a.name}</option>)}
              </select>
            </Field>
            <Field label="วันที่จ่าย"><input type="date" className="input" value={form.payment.dateKey || form.dateKey} onChange={(e) => set("payment", { ...form.payment, dateKey: e.target.value })} /></Field>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <Field label="หมายเหตุ" className="min-w-64 flex-1"><textarea className="input min-h-20" value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <dl className="grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          <dt className="text-zinc-500">มูลค่าก่อนภาษี</dt><dd className="text-right"><Money value={totals.base} /></dd>
          <dt className="text-zinc-500">ภาษีซื้อ</dt><dd className="text-right"><Money value={totals.vat} /></dd>
          <dt className="font-semibold">รวม</dt><dd className="text-right font-semibold"><Money value={totals.total} /></dd>
          <dt className="text-zinc-500">หัก ณ ที่จ่าย</dt><dd className="text-right"><Money value={totals.wht} /></dd>
          <dt className="border-t pt-1 font-semibold">ยอดจ่ายจริง</dt><dd className="border-t pt-1 text-right font-semibold"><Money value={totals.net} /></dd>
        </dl>
      </div>
      <ActionError error={save.error} />
      <div className="flex gap-2">
        <button className="btn-primary" disabled={save.isPending || !form.branchId} aria-busy={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "กำลังบันทึก..." : "บันทึกร่าง"}</button>
        <button className="btn-secondary" onClick={() => router.back()}>ยกเลิก</button>
      </div>
    </div>
  );
}
