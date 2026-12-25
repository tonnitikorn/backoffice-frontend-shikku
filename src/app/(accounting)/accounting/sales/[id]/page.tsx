"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { DOC_STATUS, bahtText, bangkokToday, branchTaxLabel, moneyAccounts, thaiDate, useAccounts } from "@/lib/acct";
import { ActionError, DateText, Money, MoneyInput, PrintDoc, Signatures } from "@/components/acct";
import { ConfirmDialog, Field, Modal, errorMessage } from "@/components/ui";
import { SalesEditor } from "../SalesEditor";
import type { SalesDoc } from "../types";

const PRINT_TITLE: Record<SalesDoc["docType"], string> = {
  quotation: "ใบเสนอราคา",
  invoice: "ใบแจ้งหนี้/ใบกำกับภาษี",
  receipt: "ใบเสร็จรับเงิน/ใบกำกับภาษี",
  credit_note: "ใบลดหนี้/ใบกำกับภาษี",
};

export default function SalesDocPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [copy, setCopy] = useState<"ต้นฉบับ" | "สำเนา">("ต้นฉบับ");
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  const key = ["acct-sales-doc", id];
  const doc = useQuery({ queryKey: key, queryFn: () => apiFetch<{ item: SalesDoc; credits: { _id: string; docNo: string; status: string; total: number }[] }>(`/accounting/sales-docs/${id}`) });
  const d = doc.data?.item;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["acct-sales"] });
  };
  const issue = useMutation({ mutationFn: () => apiFetch(`/accounting/sales-docs/${id}/issue`, { method: "POST" }), onSuccess: refresh });
  const convert = useMutation({
    mutationFn: (docType: "invoice" | "receipt") => apiFetch<{ item: SalesDoc }>(`/accounting/sales-docs/${id}/convert`, { method: "POST", body: { docType } }),
    onSuccess: (data) => router.push(`/accounting/sales/${data.item._id}`),
  });

  if (doc.isLoading) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  if (!d) return <p className="text-sm text-red-600">{errorMessage(doc.error)}</p>;

  if (d.status === "draft" && !d.source) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/accounting/sales" className="link">← เอกสารขาย</Link>
          <div className="flex gap-2">
            <button className="btn-secondary btn-sm" onClick={() => setVoiding(true)}>ทิ้งร่าง</button>
            <button className="btn-primary" disabled={issue.isPending} aria-busy={issue.isPending} onClick={() => issue.mutate()}>{issue.isPending ? "กำลังออกเอกสาร..." : "ออกเอกสาร (ให้เลขที่และลงบัญชี)"}</button>
          </div>
        </div>
        <ActionError error={issue.error} />
        <SalesEditor key={d._id + d.dateKey} docType={d.docType} initial={d} />
        {voiding && <VoidDialog id={id} onDone={refresh} onClose={() => setVoiding(false)} reason={voidReason} setReason={setVoidReason} />}
      </>
    );
  }

  const branchId = typeof d.branchId === "object" ? d.branchId._id : d.branchId;
  const outstanding = d.total - d.paidTotal - (doc.data?.credits ?? []).filter((c) => c.status === "issued").reduce((s, c) => s + c.total, 0);
  const ref = typeof d.refDocId === "object" ? d.refDocId : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/accounting/sales" className="link">← เอกสารขาย</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className={DOC_STATUS[d.status].className}>{DOC_STATUS[d.status].text}</span>
          <select className="input input-sm w-auto" value={copy} onChange={(e) => setCopy(e.target.value as "ต้นฉบับ" | "สำเนา")}>
            <option>ต้นฉบับ</option>
            <option>สำเนา</option>
          </select>
          <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์ / PDF</button>
          {d.docType === "quotation" && d.status === "issued" && (
            <>
              <button className="btn-secondary btn-sm" onClick={() => convert.mutate("invoice")}>สร้างใบแจ้งหนี้</button>
              <button className="btn-secondary btn-sm" onClick={() => convert.mutate("receipt")}>สร้างใบเสร็จ</button>
            </>
          )}
          {d.docType === "invoice" && d.status === "issued" && outstanding > 0 && <button className="btn-primary btn-sm" onClick={() => setPaying(true)}>รับชำระ</button>}
          {(d.docType === "invoice" || d.docType === "receipt") && d.status === "issued" && <Link className="btn-secondary btn-sm" href="/accounting/sales/new/credit_note">ออกใบลดหนี้</Link>}
          {d.status === "issued" && <button className="btn-ghost btn-sm text-red-600" onClick={() => setVoiding(true)}>ยกเลิกเอกสาร</button>}
        </div>
      </div>
      <ActionError error={convert.error} />
      {d.status === "voided" && <p className="text-sm text-red-600 print:hidden">เอกสารนี้ถูกยกเลิก: {d.voidReason}</p>}

      <PrintDoc
        title={PRINT_TITLE[d.docType]}
        subtitle={d.status === "voided" ? "** ยกเลิก **" : undefined}
        branchId={branchId}
        copyLabel={copy}
        meta={[
          ["เลขที่", d.docNo ?? "-"],
          ["วันที่", thaiDate(d.dateKey)],
          ...(d.dueDateKey ? ([[d.docType === "quotation" ? "ยืนราคาถึง" : "ครบกำหนด", thaiDate(d.dueDateKey)]] as [string, string][]) : []),
          ...(ref ? ([["อ้างอิง", ref.docNo]] as [string, string][]) : []),
        ]}
      >
        <div className="mb-4 rounded border border-zinc-300 p-3">
          <div className="text-zinc-500">ลูกค้า</div>
          <div className="font-semibold">{d.customer.name}</div>
          {d.customer.address && <div>{d.customer.address}</div>}
          {d.customer.taxId && (
            <div>
              เลขประจำตัวผู้เสียภาษี {d.customer.taxId} {d.customer.branchCode && `· ${branchTaxLabel(d.customer.branchCode)}`}
            </div>
          )}
        </div>
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-y border-zinc-400 bg-zinc-50">
              <th className="p-1.5 text-left">#</th>
              <th className="p-1.5 text-left">รายการ</th>
              <th className="p-1.5 text-right">จำนวน</th>
              <th className="p-1.5 text-right">ราคา/หน่วย</th>
              <th className="p-1.5 text-right">ส่วนลด</th>
              <th className="p-1.5 text-right">จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => (
              <tr key={i} className="border-b border-zinc-200">
                <td className="p-1.5">{i + 1}</td>
                <td className="p-1.5">{l.code && <span className="mr-1 text-zinc-500">{l.code}</span>}{l.description}{l.unitPrice === 0 && <span className="ml-1 text-zinc-500">(ของแถม)</span>}</td>
                <td className="p-1.5 text-right tabular-nums">{l.qty} {l.unit}</td>
                <td className="p-1.5 text-right"><Money value={l.unitPrice} /></td>
                <td className="p-1.5 text-right">{l.discount ? <Money value={l.discount} /> : "-"}</td>
                <td className="p-1.5 text-right"><Money value={l.amount ?? 0} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex items-start justify-between gap-6">
          <div className="flex-1">
            <div className="rounded bg-zinc-100 px-3 py-1.5 font-medium">({bahtText(d.total)})</div>
            {d.reason && <p className="mt-2">เหตุผลที่ลดหนี้: {d.reason}</p>}
            {d.notes && <p className="mt-2 whitespace-pre-line text-zinc-600">{d.notes}</p>}
          </div>
          <dl className="grid w-64 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            <dt>มูลค่าก่อนภาษี</dt><dd className="text-right"><Money value={d.base} /></dd>
            <dt>ภาษีมูลค่าเพิ่ม 7%</dt><dd className="text-right"><Money value={d.vat} /></dd>
            <dt className="border-t border-zinc-400 pt-1 font-bold">จำนวนเงินทั้งสิ้น</dt><dd className="border-t border-zinc-400 pt-1 text-right font-bold"><Money value={d.total} /></dd>
          </dl>
        </div>
        <Signatures labels={d.docType === "quotation" ? ["ผู้เสนอราคา", "ผู้อนุมัติซื้อ"] : ["ผู้รับเงิน / ผู้มีอำนาจลงนาม", "ผู้รับสินค้า / ลูกค้า"]} />
      </PrintDoc>

      {(d.paymentSplit?.length || d.payments.length > 0) && (
        <div className="card p-5 print:hidden">
          <h2 className="mb-2 font-semibold">การรับเงิน</h2>
          <table className="data-table">
            <tbody>
              {d.paymentSplit?.map((p, i) => (
                <tr key={`s${i}`}><td>{p.label}</td><td>{typeof p.accountId === "object" ? `${p.accountId.code} ${p.accountId.name}` : ""}</td><td className="text-right"><Money value={p.amount} /></td></tr>
              ))}
              {d.payments.map((p) => (
                <tr key={p.receiptNo} className={p.voided ? "text-zinc-400 line-through" : ""}>
                  <td>{p.receiptNo} · <DateText dateKey={p.dateKey} /></td>
                  <td>{typeof p.accountId === "object" ? `${p.accountId.code} ${p.accountId.name}` : ""}{p.whtAmount > 0 && ` · ถูกหัก ณ ที่จ่าย ${(p.whtAmount / 100).toFixed(2)}`}</td>
                  <td className="text-right"><Money value={p.amount + p.whtAmount} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.docType === "invoice" && <p className="mt-2 text-sm text-zinc-600">ค้างรับ <Money value={outstanding} /> บาท</p>}
        </div>
      )}

      {paying && <PaymentDialog id={id} outstanding={outstanding} onDone={refresh} onClose={() => setPaying(false)} />}
      {voiding && <VoidDialog id={id} onDone={refresh} onClose={() => setVoiding(false)} reason={voidReason} setReason={setVoidReason} />}
    </>
  );
}

function PaymentDialog({ id, outstanding, onDone, onClose }: { id: string; outstanding: number; onDone: () => void; onClose: () => void }) {
  const accounts = useAccounts();
  const [dateKey, setDateKey] = useState(bangkokToday());
  const [accountId, setAccountId] = useState("");
  const [amount, setAmount] = useState(outstanding);
  const [wht, setWht] = useState(0);
  const pay = useMutation({
    mutationFn: () => apiFetch(`/accounting/sales-docs/${id}/payments`, { method: "POST", body: { dateKey, accountId, amount: amount - wht, whtAmount: wht } }),
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal
      title="รับชำระใบแจ้งหนี้"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>ยกเลิก</button>
          <button className="btn-primary" disabled={!accountId || pay.isPending} aria-busy={pay.isPending} onClick={() => pay.mutate()}>บันทึกรับชำระ</button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="วันที่รับเงิน"><input type="date" className="input" value={dateKey} onChange={(e) => setDateKey(e.target.value)} /></Field>
        <Field label="เข้าบัญชี">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">— เลือก —</option>
            {moneyAccounts(accounts.data?.items).map((a) => <option key={a._id} value={a._id}>{a.code} {a.name}</option>)}
          </select>
        </Field>
        <Field label="ยอดที่ชำระ (รวมภาษีที่ลูกค้าหักไว้)"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="ลูกค้าหักภาษี ณ ที่จ่ายไว้ (ถ้ามี)"><MoneyInput value={wht} onChange={setWht} /></Field>
        <p className="text-sm text-zinc-500">เงินเข้าบัญชีจริง <Money value={amount - wht} /> บาท</p>
        <ActionError error={pay.error} />
      </div>
    </Modal>
  );
}

function VoidDialog({ id, onDone, onClose, reason, setReason }: { id: string; onDone: () => void; onClose: () => void; reason: string; setReason: (v: string) => void }) {
  return (
    <ConfirmDialog
      title="ยกเลิกเอกสาร"
      confirmLabel="ยกเลิกเอกสาร"
      message={
        <div className="flex flex-col gap-2">
          <p>เลขที่เอกสารจะถูกเก็บไว้และแสดงว่า &quot;ยกเลิก&quot; รายการบัญชีจะถูกกลับรายการ</p>
          <input className="input" placeholder="เหตุผล" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      }
      onConfirm={async () => {
        await apiFetch(`/accounting/sales-docs/${id}/void`, { method: "POST", body: { reason: reason || "-" } });
        onDone();
      }}
      onClose={onClose}
    />
  );
}
