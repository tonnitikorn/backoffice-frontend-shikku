"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { SALES_DOC_LABEL, bangkokToday, moneyAccounts, useAccounts, useAcctSettings, useContacts } from "@/lib/acct";
import { ActionError, BranchSelect, ContactSelect, Money, MoneyInput } from "@/components/acct";
import { Field } from "@/components/ui";
import { type SalesDoc, type SalesLine, idOf } from "./types";

/** Same VAT method as the server: once per rate on the group total. */
export function previewTotals(priceType: SalesDoc["priceType"], lines: SalesLine[]) {
  const amounts = lines.map((l) => Math.round(l.qty * l.unitPrice) - (l.discount || 0));
  const groups = new Map<number, number>();
  lines.forEach((l, i) => {
    const r = priceType === "none" ? 0 : l.vatRate;
    if (r > 0) groups.set(r, (groups.get(r) ?? 0) + amounts[i]);
  });
  let vat = 0;
  for (const [rate, amt] of groups) vat += priceType === "include" ? amt - Math.round((amt * 100) / (100 + rate)) : Math.round((amt * rate) / 100);
  const sum = amounts.reduce((s, a) => s + a, 0);
  const base = priceType === "include" ? sum - vat : sum;
  return { base, vat, total: base + vat };
}

const blankLine = (): SalesLine => ({ description: "", qty: 1, unit: "", unitPrice: 0, discount: 0, vatRate: 7 });

export function SalesEditor({ docType, initial }: { docType: SalesDoc["docType"]; initial?: SalesDoc }) {
  const router = useRouter();
  const qc = useQueryClient();
  const settings = useAcctSettings();
  const accounts = useAccounts();
  const contacts = useContacts("customer");
  const [form, setForm] = useState(() => ({
    dateKey: initial?.dateKey ?? bangkokToday(),
    dueDateKey: initial?.dueDateKey ?? "",
    branchId: initial ? idOf(initial.branchId) : "",
    contactId: initial?.contactId ?? "",
    customerName: initial && !initial.contactId ? initial.customer.name : "",
    priceType: initial?.priceType ?? ("include" as SalesDoc["priceType"]),
    lines: initial?.lines.map((l) => ({ ...l, discount: l.discount ?? 0 })) ?? [blankLine()],
    notes: initial?.notes ?? "",
    refDocId: initial ? idOf(initial.refDocId) : "",
    reason: initial?.reason ?? "",
    paymentAccountId: initial ? idOf(initial.paymentAccountId) : "",
  }));
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setLine = (i: number, patch: Partial<SalesLine>) => setForm((f) => ({ ...f, lines: f.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

  const refDocs = useQuery({
    queryKey: ["acct-sales-refs"],
    queryFn: () => apiFetch<{ items: SalesDoc[] }>("/accounting/sales-docs", { query: { status: "issued" } }),
    enabled: docType === "credit_note",
  });
  const totals = useMemo(() => previewTotals(form.priceType, form.lines), [form.priceType, form.lines]);
  const branchDefault = !form.branchId && settings.data?.branches[0]?._id;
  if (branchDefault) set("branchId", branchDefault);

  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, docType, lines: form.lines.filter((l) => l.description.trim()) };
      return initial
        ? apiFetch<{ item: SalesDoc }>(`/accounting/sales-docs/${initial._id}`, { method: "PUT", body })
        : apiFetch<{ item: SalesDoc }>("/accounting/sales-docs", { method: "POST", body });
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["acct-sales"] });
      qc.invalidateQueries({ queryKey: ["acct-sales-doc", data.item._id] });
      router.push(`/accounting/sales/${data.item._id}`);
    },
  });

  const payAccounts = moneyAccounts(accounts.data?.items);

  return (
    <div className="card flex flex-col gap-5 p-5">
      <h2 className="font-semibold text-zinc-900">{initial ? "แก้ไข" : "สร้าง"}{SALES_DOC_LABEL[docType]} (ร่าง)</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="วันที่เอกสาร"><input type="date" className="input" value={form.dateKey} onChange={(e) => set("dateKey", e.target.value)} /></Field>
        {(docType === "invoice" || docType === "quotation") && (
          <Field label={docType === "invoice" ? "ครบกำหนดชำระ" : "ยืนราคาถึง"}><input type="date" className="input" value={form.dueDateKey} onChange={(e) => set("dueDateKey", e.target.value)} /></Field>
        )}
        <Field label="สาขาที่ออกเอกสาร"><BranchSelect className="w-full" value={form.branchId} onChange={(v) => set("branchId", v)} /></Field>
        <Field label="ประเภทราคา">
          <select className="input" value={form.priceType} onChange={(e) => set("priceType", e.target.value as SalesDoc["priceType"])}>
            <option value="include">ราคารวม VAT</option>
            <option value="exclude">ราคาไม่รวม VAT</option>
            <option value="none">ไม่มี VAT</option>
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ลูกค้า (จากรายชื่อ — ใบกำกับภาษีเต็มรูปต้องมีเลขผู้เสียภาษี)">
          <ContactSelect contacts={contacts.data?.items ?? []} value={form.contactId} onChange={(v) => set("contactId", v)} emptyLabel="— ลูกค้าทั่วไป / พิมพ์ชื่อเอง —" />
        </Field>
        {!form.contactId && <Field label="ชื่อลูกค้า (ถ้าไม่เลือกจากรายชื่อ)"><input className="input" value={form.customerName} placeholder="ลูกค้าทั่วไป" onChange={(e) => set("customerName", e.target.value)} /></Field>}
      </div>
      {docType === "credit_note" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="อ้างอิงเอกสารเดิม">
            <select className="input" value={form.refDocId} onChange={(e) => set("refDocId", e.target.value)}>
              <option value="">— เลือก —</option>
              {(refDocs.data?.items ?? []).filter((d) => d.docType === "invoice" || d.docType === "receipt").map((d) => (
                <option key={d._id} value={d._id}>{d.docNo} · {d.customer.name} · {(d.total / 100).toFixed(2)}</option>
              ))}
            </select>
          </Field>
          <Field label="เหตุผลที่ลดหนี้"><input className="input" value={form.reason} onChange={(e) => set("reason", e.target.value)} placeholder="เช่น ลูกค้าคืนสินค้า" /></Field>
        </div>
      )}
      {(docType === "receipt" || docType === "credit_note") && (
        <Field label={docType === "receipt" ? "รับเงินเข้าบัญชี" : "คืนเงินจากบัญชี (เว้นว่าง = ลดยอดลูกหนี้)"}>
          <select className="input sm:w-96" value={form.paymentAccountId} onChange={(e) => set("paymentAccountId", e.target.value)}>
            <option value="">{docType === "receipt" ? "— เลือก —" : "— ลดยอดลูกหนี้ —"}</option>
            {payAccounts.map((a) => <option key={a._id} value={a._id}>{a.code} {a.name}</option>)}
          </select>
        </Field>
      )}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th className="min-w-56">รายการ</th>
              <th>รหัส</th>
              <th className="w-24 text-right">จำนวน</th>
              <th className="w-20">หน่วย</th>
              <th className="w-32 text-right">ราคา/หน่วย</th>
              <th className="w-28 text-right">ส่วนลด</th>
              <th className="w-20">VAT</th>
              <th className="text-right">จำนวนเงิน</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {form.lines.map((l, i) => (
              <tr key={i}>
                <td><input className="input" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} /></td>
                <td><input className="input w-24" value={l.code ?? ""} onChange={(e) => setLine(i, { code: e.target.value })} /></td>
                <td><input type="number" min="0" step="any" className="input text-right" value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) })} /></td>
                <td><input className="input" value={l.unit ?? ""} onChange={(e) => setLine(i, { unit: e.target.value })} /></td>
                <td><MoneyInput value={l.unitPrice} onChange={(v) => setLine(i, { unitPrice: v })} /></td>
                <td><MoneyInput value={l.discount} onChange={(v) => setLine(i, { discount: v })} /></td>
                <td>
                  <select className="input w-20" value={l.vatRate} onChange={(e) => setLine(i, { vatRate: Number(e.target.value) })} disabled={form.priceType === "none"}>
                    <option value={7}>7%</option>
                    <option value={0}>0%</option>
                  </select>
                </td>
                <td className="text-right"><Money value={Math.round(l.qty * l.unitPrice) - (l.discount || 0)} /></td>
                <td><button className="link-danger" onClick={() => set("lines", form.lines.filter((_, j) => j !== i))} disabled={form.lines.length === 1}>ลบ</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn-secondary btn-sm self-start" onClick={() => set("lines", [...form.lines, blankLine()])}>+ เพิ่มรายการ</button>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <Field label="หมายเหตุ" className="min-w-64 flex-1"><textarea className="input min-h-20" value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
        <dl className="grid w-72 grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          <dt className="text-zinc-500">มูลค่าก่อนภาษี</dt><dd className="text-right"><Money value={totals.base} /></dd>
          <dt className="text-zinc-500">ภาษีมูลค่าเพิ่ม</dt><dd className="text-right"><Money value={totals.vat} /></dd>
          <dt className="border-t pt-1 font-semibold">รวมทั้งสิ้น</dt><dd className="border-t pt-1 text-right font-semibold"><Money value={totals.total} /></dd>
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
