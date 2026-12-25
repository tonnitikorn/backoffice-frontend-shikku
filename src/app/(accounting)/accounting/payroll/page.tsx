"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { DOC_STATUS, bangkokToday, monthBounds, thaiPeriod } from "@/lib/acct";
import { ActionError, DateText, Money } from "@/components/acct";
import { EmptyRow, Field, Modal, PageHeader } from "@/components/ui";
import type { PayrollRun } from "./types";

export default function PayrollPage() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const runs = useQuery({ queryKey: ["acct-payroll"], queryFn: () => apiFetch<{ items: PayrollRun[] }>("/accounting/payroll") });
  const items = runs.data?.items ?? [];
  return (
    <>
      <PageHeader
        title="เงินเดือน"
        description="คำนวณจากข้อมูลพนักงาน กะทำงาน (ชั่วโมง/OT/สาย/ขาด) ยอดขาย (คอมมิชชั่น) และเงินขาดลิ้นชัก — แก้ไขได้ก่อนอนุมัติ"
        actions={<button className="btn-primary btn-sm" onClick={() => setCreating(true)}>+ สร้างรอบเงินเดือน</button>}
      />
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>งวด</th><th>เลขที่</th><th>วันจ่าย</th><th className="text-right">คน</th><th className="text-right">รวมเงินได้</th><th className="text-right">ประกันสังคม</th><th className="text-right">ภาษี</th><th className="text-right">จ่ายสุทธิ</th><th>สถานะ</th></tr></thead>
          <tbody>
            {runs.isLoading && <EmptyRow colSpan={9} text="กำลังโหลด..." />}
            {!runs.isLoading && items.length === 0 && <EmptyRow colSpan={9} />}
            {items.map((r) => (
              <tr key={r._id}>
                <td><Link className="link" href={`/accounting/payroll/${r._id}`}>{thaiPeriod(r.period)}</Link></td>
                <td>{r.docNo ?? "-"}</td>
                <td><DateText dateKey={r.payDateKey} /></td>
                <td className="text-right">{r.totals?.headcount ?? 0}</td>
                <td className="text-right"><Money value={r.totals?.gross ?? 0} /></td>
                <td className="text-right"><Money value={r.totals?.ssoEmployee ?? 0} /></td>
                <td className="text-right"><Money value={r.totals?.wht ?? 0} /></td>
                <td className="text-right font-medium"><Money value={r.totals?.netPay ?? 0} /></td>
                <td><span className={DOC_STATUS[r.status].className}>{DOC_STATUS[r.status].text}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {creating && <CreateRun onClose={() => setCreating(false)} onCreated={(id) => router.push(`/accounting/payroll/${id}`)} />}
    </>
  );
}

function CreateRun({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const today = bangkokToday();
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [payDateKey, setPayDateKey] = useState(monthBounds(today.slice(0, 7)).to);
  const create = useMutation({
    mutationFn: () => apiFetch<{ item: PayrollRun }>("/accounting/payroll", { method: "POST", body: { period, payDateKey } }),
    onSuccess: (d) => onCreated(d.item._id),
  });
  return (
    <Modal title="สร้างรอบเงินเดือน" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={create.isPending} aria-busy={create.isPending} onClick={() => create.mutate()}>{create.isPending ? "กำลังคำนวณ..." : "สร้างและคำนวณ"}</button></>}>
      <div className="flex flex-col gap-3">
        <Field label="งวดเดือน"><input type="month" className="input" value={period} onChange={(e) => { setPeriod(e.target.value); setPayDateKey(monthBounds(e.target.value).to); }} /></Field>
        <Field label="วันที่จ่าย"><input type="date" className="input" value={payDateKey} onChange={(e) => setPayDateKey(e.target.value)} /></Field>
        <ActionError error={create.error} />
      </div>
    </Modal>
  );
}
