"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { DOC_STATUS, bahtText, bangkokToday, branchTaxLabel, moneyAccounts, thaiDate, useAccounts } from "@/lib/acct";
import { ActionError, Money, PrintDoc, Signatures } from "@/components/acct";
import { ConfirmDialog, Field, Modal, errorMessage } from "@/components/ui";
import { ExpenseEditor } from "../ExpenseEditor";
import { PAY_LABEL, type ExpenseDoc, type WhtCert } from "../types";

export default function ExpenseDocPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const key = ["acct-expense", id];
  const doc = useQuery({ queryKey: key, queryFn: () => apiFetch<{ item: ExpenseDoc; wht: WhtCert | null }>(`/accounting/expenses/${id}`) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["acct-expenses"] });
  };
  const approve = useMutation({ mutationFn: () => apiFetch(`/accounting/expenses/${id}/approve`, { method: "POST" }), onSuccess: refresh });
  const d = doc.data?.item;
  if (doc.isLoading) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  if (!d) return <p className="text-sm text-red-600">{errorMessage(doc.error)}</p>;
  const acctName = (aid?: string) => {
    const a = accounts.data?.items.find((x) => x._id === aid);
    return a ? `${a.code} ${a.name}` : "";
  };
  const voidDialog = voiding && (
    <ConfirmDialog
      title={d.status === "draft" ? "ทิ้งร่าง" : "ยกเลิกรายการ"}
      confirmLabel="ยืนยัน"
      message={
        <div className="flex flex-col gap-2">
          <p>{d.status === "draft" ? "ร่างนี้จะถูกยกเลิก" : "รายการบัญชีจะถูกกลับรายการ และ 50 ทวิ (ถ้ามี) จะถูกยกเลิก"}</p>
          <input className="input" placeholder="เหตุผล" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      }
      onConfirm={async () => {
        await apiFetch(`/accounting/expenses/${id}/void`, { method: "POST", body: { reason: reason || "-" } });
        refresh();
      }}
      onClose={() => setVoiding(false)}
    />
  );

  if (d.status === "draft") {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/accounting/expenses" className="link">← ค่าใช้จ่าย</Link>
          <div className="flex gap-2">
            <button className="btn-secondary btn-sm" onClick={() => setVoiding(true)}>ทิ้งร่าง</button>
            <button className="btn-primary" disabled={approve.isPending} aria-busy={approve.isPending} onClick={() => approve.mutate()}>{approve.isPending ? "กำลังอนุมัติ..." : "อนุมัติและลงบัญชี"}</button>
          </div>
        </div>
        {d.source && <p className="text-sm text-zinc-500">ดึงมาจากระบบร้าน — ตรวจบัญชี เลขใบกำกับภาษี และหัก ณ ที่จ่าย ก่อนอนุมัติ</p>}
        <ActionError error={approve.error} />
        <ExpenseEditor key={d._id} initial={d} />
        {voidDialog}
      </>
    );
  }

  const branchId = typeof d.branchId === "object" ? d.branchId._id : d.branchId;
  const wht = doc.data?.wht;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/accounting/expenses" className="link">← ค่าใช้จ่าย</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className={DOC_STATUS[d.status].className}>{DOC_STATUS[d.status].text}</span>
          {d.status === "approved" && <span className={d.paid ? "badge-muted" : "badge-warn"}>{d.paid ? "จ่ายแล้ว" : "ค้างจ่าย"}</span>}
          <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์ใบสำคัญจ่าย</button>
          {wht && <Link className="btn-secondary btn-sm" href={`/accounting/wht/${wht._id}`}>50 ทวิ {wht.docNo}</Link>}
          {d.status === "approved" && !d.paid && <button className="btn-primary btn-sm" onClick={() => setPaying(true)}>จ่ายเงิน</button>}
          {d.status === "approved" && <button className="btn-ghost btn-sm text-red-600" onClick={() => setVoiding(true)}>ยกเลิก</button>}
        </div>
      </div>
      {d.status === "voided" && <p className="text-sm text-red-600 print:hidden">ยกเลิกแล้ว: {d.voidReason}</p>}

      <PrintDoc
        title="ใบสำคัญจ่าย"
        subtitle="Payment Voucher"
        branchId={branchId}
        meta={[
          ["เลขที่", d.pvNo ?? d.docNo ?? "-"],
          ["อ้างอิง", d.docNo ?? "-"],
          ["วันที่", thaiDate(d.payment.dateKey ?? d.dateKey)],
        ]}
      >
        <div className="mb-4 grid grid-cols-2 gap-4">
          <div className="rounded border border-zinc-300 p-3">
            <div className="text-zinc-500">จ่ายให้</div>
            <div className="font-semibold">{d.vendor.name}</div>
            {d.vendor.address && <div>{d.vendor.address}</div>}
            {d.vendor.taxId && <div>เลขประจำตัวผู้เสียภาษี {d.vendor.taxId} {d.vendor.branchCode && `· ${branchTaxLabel(d.vendor.branchCode)}`}</div>}
          </div>
          <div className="rounded border border-zinc-300 p-3">
            <div>ใบกำกับภาษี/ใบเสร็จผู้ขาย: <b>{d.taxInvoiceNo || "-"}</b> {d.taxInvoiceDateKey && `ลงวันที่ ${thaiDate(d.taxInvoiceDateKey)}`}</div>
            <div>การจ่าย: {d.paid ? `${PAY_LABEL[d.payment.method]} · ${acctName(d.payment.accountId)}` : "ยังไม่จ่าย"}</div>
          </div>
        </div>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-y border-zinc-400 bg-zinc-50">
              <th className="p-1.5 text-left">#</th>
              <th className="p-1.5 text-left">บัญชี</th>
              <th className="p-1.5 text-left">รายการ</th>
              <th className="p-1.5 text-right">จำนวน</th>
              <th className="p-1.5 text-right">ราคา/หน่วย</th>
              <th className="p-1.5 text-right">จำนวนเงิน</th>
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l, i) => (
              <tr key={i} className="border-b border-zinc-200">
                <td className="p-1.5">{i + 1}</td>
                <td className="p-1.5 text-zinc-600">{acctName(l.accountId)}</td>
                <td className="p-1.5">{l.description}</td>
                <td className="p-1.5 text-right">{l.qty}</td>
                <td className="p-1.5 text-right"><Money value={l.unitPrice} /></td>
                <td className="p-1.5 text-right"><Money value={l.amount ?? 0} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex items-start justify-between gap-6">
          <div className="flex-1">
            <div className="rounded bg-zinc-100 px-3 py-1.5 font-medium">ยอดจ่ายจริง ({bahtText(d.netPay)})</div>
            {d.notes && <p className="mt-2 whitespace-pre-line text-zinc-600">{d.notes}</p>}
          </div>
          <dl className="grid w-64 grid-cols-[1fr_auto] gap-x-4 gap-y-1">
            <dt>มูลค่าก่อนภาษี</dt><dd className="text-right"><Money value={d.base} /></dd>
            <dt>ภาษีซื้อ</dt><dd className="text-right"><Money value={d.vat} /></dd>
            <dt>รวม</dt><dd className="text-right"><Money value={d.total} /></dd>
            <dt>หัก ณ ที่จ่าย</dt><dd className="text-right"><Money value={d.wht} /></dd>
            <dt className="border-t border-zinc-400 pt-1 font-bold">ยอดจ่ายจริง</dt><dd className="border-t border-zinc-400 pt-1 text-right font-bold"><Money value={d.netPay} /></dd>
          </dl>
        </div>
        <Signatures labels={["ผู้จัดทำ", "ผู้อนุมัติ", "ผู้รับเงิน"]} />
      </PrintDoc>

      {paying && (
        <PayDialog
          accounts={moneyAccounts(accounts.data?.items)}
          onClose={() => setPaying(false)}
          onPay={async (body) => {
            await apiFetch(`/accounting/expenses/${id}/pay`, { method: "POST", body });
            refresh();
          }}
        />
      )}
      {voidDialog}
    </>
  );
}

function PayDialog({ accounts, onClose, onPay }: { accounts: { _id: string; code: string; name: string }[]; onClose: () => void; onPay: (b: { dateKey: string; accountId: string }) => Promise<void> }) {
  const [dateKey, setDateKey] = useState(bangkokToday());
  const [accountId, setAccountId] = useState("");
  const pay = useMutation({ mutationFn: () => onPay({ dateKey, accountId }), onSuccess: onClose });
  return (
    <Modal
      title="จ่ายเงินให้เจ้าหนี้"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>ยกเลิก</button>
          <button className="btn-primary" disabled={!accountId || pay.isPending} aria-busy={pay.isPending} onClick={() => pay.mutate()}>บันทึกการจ่าย</button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="วันที่จ่าย"><input type="date" className="input" value={dateKey} onChange={(e) => setDateKey(e.target.value)} /></Field>
        <Field label="จ่ายจากบัญชี">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">— เลือก —</option>
            {accounts.map((a) => <option key={a._id} value={a._id}>{a.code} {a.name}</option>)}
          </select>
        </Field>
        <p className="text-sm text-zinc-500">ถ้ามีหัก ณ ที่จ่าย ระบบจะออก 50 ทวิ ให้อัตโนมัติ</p>
        <ActionError error={pay.error} />
      </div>
    </Modal>
  );
}
