"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { DOC_STATUS, bahtText, bangkokToday, downloadCsv, moneyAccounts, thaiDate, thaiPeriod, useAccounts } from "@/lib/acct";
import { ActionError, Money, MoneyInput, PrintDoc } from "@/components/acct";
import { ConfirmDialog, Field, Modal, errorMessage } from "@/components/ui";
import type { PayItem, Payslip, PayrollRun } from "../types";

export default function PayrollRunPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const accounts = useAccounts();
  const key = ["acct-payroll-run", id];
  const q = useQuery({ queryKey: key, queryFn: () => apiFetch<{ item: PayrollRun; slips: Payslip[] }>(`/accounting/payroll/${id}`) });
  const [editing, setEditing] = useState<Payslip | null>(null);
  const [printing, setPrinting] = useState<Payslip[] | null>(null);
  const [paying, setPaying] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["acct-payroll"] });
  };
  const recalc = useMutation({ mutationFn: () => apiFetch(`/accounting/payroll/${id}/recalculate`, { method: "POST" }), onSuccess: refresh });
  const approve = useMutation({ mutationFn: () => apiFetch(`/accounting/payroll/${id}/approve`, { method: "POST" }), onSuccess: refresh });
  const transfer = useMutation({
    mutationFn: () => apiFetch<{ items: { code: string; name: string; bankName: string; accountNo: string; accountName: string; amount: number }[] }>(`/accounting/payroll/${id}/transfer-list`),
    onSuccess: (d) => downloadCsv(`payroll-transfer-${run?.period}.csv`, [["รหัส", "ชื่อ", "ธนาคาร", "เลขบัญชี", "ชื่อบัญชี", "จำนวนเงิน"], ...d.items.map((r) => [r.code, r.name, r.bankName, r.accountNo, r.accountName, (r.amount / 100).toFixed(2)])]),
  });

  const run = q.data?.item;
  const slips = q.data?.slips ?? [];
  if (q.isLoading) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  if (!run) return <p className="text-sm text-red-600">{errorMessage(q.error)}</p>;

  if (printing) {
    return (
      <>
        <div className="flex items-center justify-between print:hidden">
          <button className="link" onClick={() => setPrinting(null)}>← กลับ</button>
          <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์ / PDF ({printing.length} ใบ)</button>
        </div>
        {printing.map((s) => <PayslipPrint key={s._id} slip={s} run={run} />)}
      </>
    );
  }

  const draft = run.status === "draft";
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/accounting/payroll" className="link">← เงินเดือน</Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className={DOC_STATUS[run.status].className}>{DOC_STATUS[run.status].text}</span>
          {draft && <button className="btn-secondary btn-sm" disabled={recalc.isPending} aria-busy={recalc.isPending} onClick={() => recalc.mutate()}>{recalc.isPending ? "กำลังคำนวณ..." : "ดึงข้อมูลกะ/ยอดขายใหม่"}</button>}
          {draft && <button className="btn-primary btn-sm" disabled={approve.isPending || slips.length === 0} aria-busy={approve.isPending} onClick={() => approve.mutate()}>อนุมัติและตั้งค้างจ่าย</button>}
          {run.status === "approved" && <button className="btn-primary btn-sm" onClick={() => setPaying(true)}>บันทึกจ่ายเงินเดือน</button>}
          {run.status !== "voided" && <button className="btn-secondary btn-sm" onClick={() => setPrinting(slips)}>พิมพ์สลิปทั้งหมด</button>}
          {run.status !== "draft" && run.status !== "voided" && <button className="btn-secondary btn-sm" onClick={() => transfer.mutate()}>ไฟล์โอนเงิน (CSV)</button>}
          {run.status !== "voided" && <button className="btn-ghost btn-sm text-red-600" onClick={() => setVoiding(true)}>ยกเลิกรอบ</button>}
        </div>
      </div>
      <h1 className="text-2xl font-bold">เงินเดือน {thaiPeriod(run.period)} {run.docNo && <span className="text-base text-zinc-500">{run.docNo}</span>}</h1>
      <p className="text-sm text-zinc-500">วันที่จ่าย {thaiDate(run.payDateKey)}{run.voidReason && ` · ยกเลิก: ${run.voidReason}`}</p>
      <ActionError error={recalc.error ?? approve.error ?? transfer.error} />
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>พนักงาน</th>
              <th className="text-right">วัน/ชม.</th>
              <th className="text-right">OT ชม.</th>
              <th className="text-right">สาย นาที</th>
              <th className="text-right">ขาด วัน</th>
              <th className="text-right">ยอดขาย</th>
              <th className="text-right">รวมเงินได้</th>
              <th className="text-right">ประกันสังคม</th>
              <th className="text-right">ภาษี</th>
              <th className="text-right">หักอื่น</th>
              <th className="text-right">สุทธิ</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {slips.map((s) => (
              <tr key={s._id}>
                <td>{s.employee.code} {s.employee.name}<div className="text-xs text-zinc-500">{s.employee.position} {s.employee.branchName && `· ${s.employee.branchName}`}</div></td>
                <td className="text-right tabular-nums">{s.work.workedDays} / {s.work.workedHours.toFixed(1)}</td>
                <td className="text-right tabular-nums">{s.work.otHours.toFixed(1)}</td>
                <td className="text-right tabular-nums">{s.work.lateMinutes}</td>
                <td className="text-right tabular-nums">{s.work.absentDays}</td>
                <td className="text-right"><Money value={s.work.salesTotal} /></td>
                <td className="text-right"><Money value={s.gross} /></td>
                <td className="text-right"><Money value={s.ssoEmployee} /></td>
                <td className="text-right"><Money value={s.wht} />{s.whtOverrideNote && <span className="badge-warn ml-1" title={s.whtOverrideNote}>แก้</span>}</td>
                <td className="text-right"><Money value={s.totalDeductions - s.ssoEmployee - s.wht} /></td>
                <td className="text-right font-semibold"><Money value={s.netPay} /></td>
                <td className="whitespace-nowrap text-right">
                  {draft && <button className="btn-secondary btn-sm mr-1" onClick={() => setEditing(s)}>แก้ไข</button>}
                  <button className="btn-ghost btn-sm" onClick={() => setPrinting([s])}>สลิป</button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td colSpan={6}>รวม {run.totals?.headcount ?? slips.length} คน · นายจ้างสมทบประกันสังคม <Money value={run.totals?.ssoEmployer ?? 0} /></td>
              <td className="text-right"><Money value={run.totals?.gross ?? 0} /></td>
              <td className="text-right"><Money value={run.totals?.ssoEmployee ?? 0} /></td>
              <td className="text-right"><Money value={run.totals?.wht ?? 0} /></td>
              <td className="text-right"><Money value={(run.totals?.deductions ?? 0) - (run.totals?.ssoEmployee ?? 0) - (run.totals?.wht ?? 0)} /></td>
              <td className="text-right"><Money value={run.totals?.netPay ?? 0} /></td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {editing && <SlipEditor slip={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
      {paying && (
        <PayDialog
          accounts={moneyAccounts(accounts.data?.items)}
          defaultDate={run.payDateKey}
          onClose={() => setPaying(false)}
          onPay={async (body) => {
            await apiFetch(`/accounting/payroll/${id}/pay`, { method: "POST", body });
            refresh();
          }}
        />
      )}
      {voiding && (
        <ConfirmDialog
          title="ยกเลิกรอบเงินเดือน"
          confirmLabel="ยกเลิกรอบ"
          message={<div className="flex flex-col gap-2"><p>รายการบัญชีของรอบนี้จะถูกกลับรายการ</p><input className="input" placeholder="เหตุผล" value={reason} onChange={(e) => setReason(e.target.value)} /></div>}
          onConfirm={async () => {
            await apiFetch(`/accounting/payroll/${id}/void`, { method: "POST", body: { reason: reason || "-" } });
            refresh();
          }}
          onClose={() => setVoiding(false)}
        />
      )}
    </>
  );
}

function PayDialog({ accounts, defaultDate, onClose, onPay }: { accounts: { _id: string; code: string; name: string }[]; defaultDate: string; onClose: () => void; onPay: (b: { accountId: string; dateKey: string }) => Promise<void> }) {
  const [accountId, setAccountId] = useState("");
  const [dateKey, setDateKey] = useState(defaultDate || bangkokToday());
  const pay = useMutation({ mutationFn: () => onPay({ accountId, dateKey }), onSuccess: onClose });
  return (
    <Modal title="บันทึกจ่ายเงินเดือน" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={!accountId || pay.isPending} aria-busy={pay.isPending} onClick={() => pay.mutate()}>บันทึก</button></>}>
      <div className="flex flex-col gap-3">
        <Field label="วันที่จ่าย"><input type="date" className="input" value={dateKey} onChange={(e) => setDateKey(e.target.value)} /></Field>
        <Field label="จ่ายจากบัญชี">
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">— เลือก —</option>
            {accounts.map((a) => <option key={a._id} value={a._id}>{a.code} {a.name}</option>)}
          </select>
        </Field>
        <ActionError error={pay.error} />
      </div>
    </Modal>
  );
}

function ItemsEditor({ title, items, onChange }: { title: string; items: PayItem[]; onChange: (v: PayItem[]) => void }) {
  const upd = (i: number, patch: Partial<PayItem>) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold">{title}</h3>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_8rem_1fr_auto] items-center gap-2">
          {it.system ? <span className="text-sm">{it.label}</span> : <input className="input" value={it.label} onChange={(e) => upd(i, { label: e.target.value })} />}
          <MoneyInput value={it.amount} onChange={(v) => upd(i, { amount: v })} />
          {it.system && it.systemAmount !== undefined && it.amount !== it.systemAmount ? (
            <input className="input" placeholder="เหตุผลที่แก้ (จำเป็น)" value={it.note ?? ""} onChange={(e) => upd(i, { note: e.target.value })} />
          ) : (
            <span className="text-xs text-zinc-400">{it.system ? `ระบบคำนวณ ${((it.systemAmount ?? it.amount) / 100).toFixed(2)}` : ""}</span>
          )}
          {!it.system ? <button className="link-danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>ลบ</button> : <span />}
        </div>
      ))}
      <button className="btn-secondary btn-sm self-start" onClick={() => onChange([...items, { key: `manual_${Date.now()}`, label: "", amount: 0, system: false }])}>+ เพิ่มรายการ</button>
    </div>
  );
}

function SlipEditor({ slip, onClose, onSaved }: { slip: Payslip; onClose: () => void; onSaved: () => void }) {
  const [earnings, setEarnings] = useState(slip.earnings);
  const [deductions, setDeductions] = useState(slip.deductions);
  const [shortages, setShortages] = useState(() => Object.fromEntries(slip.work.cashShortages.map((c) => [c.shiftSessionId, c.include])));
  const [overrideWht, setOverrideWht] = useState(Boolean(slip.whtOverrideNote));
  const [wht, setWht] = useState(slip.wht);
  const [whtNote, setWhtNote] = useState(slip.whtOverrideNote ?? "");
  const save = useMutation({
    mutationFn: () =>
      apiFetch(`/accounting/payslips/${slip._id}`, {
        method: "PUT",
        body: { earnings, deductions, cashShortageInclude: shortages, whtOverride: overrideWht ? { amount: wht, note: whtNote } : null },
      }),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <Modal title={`แก้สลิป ${slip.employee.name}`} size="2xl" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>บันทึกและคำนวณใหม่</button></>}>
      <div className="flex flex-col gap-5">
        <ItemsEditor title="เงินได้" items={earnings} onChange={setEarnings} />
        <ItemsEditor title={`รายการหัก (ประกันสังคม ${(slip.ssoEmployee / 100).toFixed(2)} และภาษีคำนวณให้เอง)`} items={deductions} onChange={setDeductions} />
        {slip.work.cashShortages.length > 0 && (
          <div>
            <h3 className="font-semibold">เงินขาดลิ้นชัก (ติ๊ก = หักจากเงินเดือน)</h3>
            {slip.work.cashShortages.map((c) => (
              <label key={c.shiftSessionId} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={shortages[c.shiftSessionId] ?? false} onChange={(e) => setShortages({ ...shortages, [c.shiftSessionId]: e.target.checked })} />
                {thaiDate(c.dateKey, true)} · <Money value={c.amount} /> บาท
              </label>
            ))}
          </div>
        )}
        <div>
          <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={overrideWht} onChange={(e) => setOverrideWht(e.target.checked)} /> กำหนดภาษีหัก ณ ที่จ่ายเอง (ระบบคำนวณ <Money value={slip.whtSystem} />)</label>
          {overrideWht && (
            <div className="mt-2 grid grid-cols-[8rem_1fr] gap-2">
              <MoneyInput value={wht} onChange={setWht} />
              <input className="input" placeholder="เหตุผล (จำเป็น)" value={whtNote} onChange={(e) => setWhtNote(e.target.value)} />
            </div>
          )}
        </div>
        <ActionError error={save.error} />
      </div>
    </Modal>
  );
}

function PayslipPrint({ slip, run }: { slip: Payslip; run: PayrollRun }) {
  const deductions = [
    ...slip.deductions.filter((d) => d.amount > 0),
    ...(slip.ssoEmployee > 0 ? [{ key: "sso", label: "ประกันสังคม", amount: slip.ssoEmployee }] : []),
    ...(slip.wht > 0 ? [{ key: "wht", label: "ภาษีหัก ณ ที่จ่าย", amount: slip.wht }] : []),
  ];
  const earnings = slip.earnings.filter((e) => e.amount > 0);
  const rows = Math.max(earnings.length, deductions.length);
  return (
    <PrintDoc title="สลิปเงินเดือน" subtitle={`งวด ${thaiPeriod(run.period)}`} meta={[["วันที่จ่าย", thaiDate(run.payDateKey)], ["เลขที่", run.docNo ?? "-"]]}>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div>รหัส/ชื่อ: <b>{slip.employee.code} {slip.employee.name}</b></div>
        <div>ตำแหน่ง: {slip.employee.position ?? "-"} {slip.employee.branchName && `· ${slip.employee.branchName}`}</div>
        <div>บัญชี: {slip.employee.bank?.bankName} {slip.employee.bank?.accountNo}</div>
        <div>วันทำงาน {slip.work.workedDays} วัน · {slip.work.workedHours.toFixed(1)} ชม. · OT {slip.work.otHours.toFixed(1)} ชม. · สาย {slip.work.lateMinutes} นาที · ขาด {slip.work.absentDays} วัน</div>
      </div>
      <table className="w-full border-collapse border border-zinc-400">
        <thead>
          <tr className="bg-zinc-50">
            <th className="border border-zinc-400 p-1.5 text-left">เงินได้</th>
            <th className="border border-zinc-400 p-1.5 text-right">จำนวนเงิน</th>
            <th className="border border-zinc-400 p-1.5 text-left">รายการหัก</th>
            <th className="border border-zinc-400 p-1.5 text-right">จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <tr key={i}>
              <td className="border-x border-zinc-400 px-1.5 py-1">{earnings[i]?.label}</td>
              <td className="border-x border-zinc-400 px-1.5 py-1 text-right">{earnings[i] && <Money value={earnings[i].amount} />}</td>
              <td className="border-x border-zinc-400 px-1.5 py-1">{deductions[i]?.label}</td>
              <td className="border-x border-zinc-400 px-1.5 py-1 text-right">{deductions[i] && <Money value={deductions[i].amount} />}</td>
            </tr>
          ))}
          <tr className="font-semibold">
            <td className="border border-zinc-400 p-1.5">รวมเงินได้</td>
            <td className="border border-zinc-400 p-1.5 text-right"><Money value={slip.earnings.reduce((s, e) => s + e.amount, 0)} /></td>
            <td className="border border-zinc-400 p-1.5">รวมรายการหัก</td>
            <td className="border border-zinc-400 p-1.5 text-right"><Money value={slip.totalDeductions} /></td>
          </tr>
        </tbody>
      </table>
      <div className="mt-3 flex items-center justify-between rounded bg-zinc-100 px-3 py-2">
        <span>({bahtText(slip.netPay)})</span>
        <span className="text-base font-bold">เงินได้สุทธิ <Money value={slip.netPay} /> บาท</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-zinc-600">
        <div>เงินได้สะสมทั้งปี <Money value={slip.ytd.income + slip.gross} /></div>
        <div>ภาษีสะสม <Money value={slip.ytd.wht + slip.wht} /></div>
        <div>ประกันสังคมสะสม <Money value={slip.ytd.sso + slip.ssoEmployee} /></div>
      </div>
      <div className="mt-10 grid grid-cols-2 gap-8 text-center">
        <div><div className="mx-auto w-4/5 border-b border-dotted border-zinc-500 pt-6" />ผู้จ่ายเงิน</div>
        <div><div className="mx-auto w-4/5 border-b border-dotted border-zinc-500 pt-6" />ผู้รับเงิน</div>
      </div>
    </PrintDoc>
  );
}
