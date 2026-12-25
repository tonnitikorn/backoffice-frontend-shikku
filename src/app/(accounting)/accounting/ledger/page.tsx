"use client";

import { Fragment, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { ACCOUNT_TYPE_LABEL, bangkokToday, thaiDate, useAccounts, useAcctSettings, type Account, type AccountType } from "@/lib/acct";
import { AccountSelect, ActionError, BranchSelect, DateText, FilterBar, FilterField, Money, MoneyInput } from "@/components/acct";
import { EmptyRow, Field, Modal, PageHeader, Tabs, errorMessage } from "@/components/ui";

type Tab = "pl" | "bs" | "tb" | "gl" | "journal" | "aging" | "coa";
interface TotalRow { accountId: string; code: string; name: string; type: AccountType; debit: number; credit: number; balance: number }

export default function LedgerPage() {
  const today = bangkokToday();
  const [tab, setTab] = useState<Tab>("pl");
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const [branchId, setBranchId] = useState("");
  const settings = useAcctSettings();
  return (
    <>
      <PageHeader title="บัญชีและงบการเงิน" description="ทุกรายการจากเอกสารขาย ค่าใช้จ่าย และเงินเดือน ลงบัญชีคู่อัตโนมัติ" />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "pl", label: "กำไรขาดทุน" },
          { key: "bs", label: "งบดุล" },
          { key: "tb", label: "งบทดลอง" },
          { key: "gl", label: "แยกประเภท" },
          { key: "journal", label: "สมุดรายวัน" },
          { key: "aging", label: "ลูกหนี้/เจ้าหนี้ค้าง" },
          { key: "coa", label: "ผังบัญชี" },
        ]}
      />
      {tab !== "coa" && (
        <FilterBar>
          {tab !== "bs" && tab !== "aging" && <FilterField label="ตั้งแต่"><input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /></FilterField>}
          <FilterField label={tab === "bs" || tab === "aging" ? "ณ วันที่" : "ถึง"}><input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></FilterField>
          {(tab === "pl" || tab === "bs" || tab === "tb") && <FilterField label="สาขา"><BranchSelect value={branchId} onChange={setBranchId} allowAll /></FilterField>}
          <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์</button>
        </FilterBar>
      )}
      <div className="hidden print:block">
        <b>{settings.data?.company.name}</b> · {tab === "bs" || tab === "aging" ? `ณ วันที่ ${thaiDate(to)}` : `${thaiDate(from)} – ${thaiDate(to)}`}
      </div>
      {tab === "pl" && <ProfitLoss from={from} to={to} branchId={branchId} />}
      {tab === "bs" && <BalanceSheet asOf={to} branchId={branchId} />}
      {tab === "tb" && <TrialBalance from={from} to={to} branchId={branchId} />}
      {tab === "gl" && <GeneralLedger from={from} to={to} />}
      {tab === "journal" && <Journal from={from} to={to} />}
      {tab === "aging" && <Aging asOf={to} />}
      {tab === "coa" && <ChartOfAccounts />}
    </>
  );
}

function Section({ title, rows, total }: { title: string; rows: TotalRow[]; total: number }) {
  return (
    <>
      <tr className="bg-zinc-50 font-semibold"><td colSpan={2}>{title}</td></tr>
      {rows.map((r) => <tr key={r.accountId}><td className="pl-6">{r.code} {r.name}</td><td className="text-right"><Money value={r.balance} /></td></tr>)}
      <tr className="font-semibold"><td>รวม{title}</td><td className="text-right"><Money value={total} /></td></tr>
    </>
  );
}

function ProfitLoss({ from, to, branchId }: { from: string; to: string; branchId: string }) {
  const q = useQuery({ queryKey: ["acct-pl", from, to, branchId], queryFn: () => apiFetch<{ income: TotalRow[]; expense: TotalRow[]; totalIncome: number; totalExpense: number; netProfit: number }>("/accounting/reports/profit-loss", { query: { from, to, branchId } }) });
  const d = q.data;
  if (!d) return <p className="text-sm text-zinc-500">{q.isError ? errorMessage(q.error) : "กำลังโหลด..."}</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <tbody>
          <Section title="รายได้" rows={d.income} total={d.totalIncome} />
          <Section title="ค่าใช้จ่าย" rows={d.expense} total={d.totalExpense} />
          <tr className="border-t-2 text-base font-bold"><td>{d.netProfit >= 0 ? "กำไรสุทธิ" : "ขาดทุนสุทธิ"}</td><td className="text-right"><Money value={Math.abs(d.netProfit)} /></td></tr>
        </tbody>
      </table>
    </div>
  );
}

function BalanceSheet({ asOf, branchId }: { asOf: string; branchId: string }) {
  const q = useQuery({ queryKey: ["acct-bs", asOf, branchId], queryFn: () => apiFetch<{ assets: TotalRow[]; liabilities: TotalRow[]; equity: TotalRow[]; currentProfit: number; totalAssets: number; totalLiabilities: number; totalEquity: number; balanced: boolean }>("/accounting/reports/balance-sheet", { query: { asOf, branchId } }) });
  const d = q.data;
  if (!d) return <p className="text-sm text-zinc-500">{q.isError ? errorMessage(q.error) : "กำลังโหลด..."}</p>;
  return (
    <>
      {!d.balanced && <p className="text-sm text-red-600">งบไม่สมดุล — ตรวจยอดยกมา</p>}
      {branchId && <p className="text-sm text-zinc-500">งบดุลแยกสาขาแสดงเฉพาะรายการที่ระบุสาขา อาจไม่สมดุล</p>}
      <div className="table-wrap">
        <table className="data-table">
          <tbody>
            <Section title="สินทรัพย์" rows={d.assets} total={d.totalAssets} />
            <Section title="หนี้สิน" rows={d.liabilities} total={d.totalLiabilities} />
            <tr className="bg-zinc-50 font-semibold"><td colSpan={2}>ส่วนของเจ้าของ</td></tr>
            {d.equity.map((r) => <tr key={r.accountId}><td className="pl-6">{r.code} {r.name}</td><td className="text-right"><Money value={r.balance} /></td></tr>)}
            <tr><td className="pl-6">กำไร(ขาดทุน)สะสมที่ยังไม่ปิดบัญชี</td><td className="text-right"><Money value={d.currentProfit} /></td></tr>
            <tr className="font-semibold"><td>รวมส่วนของเจ้าของ</td><td className="text-right"><Money value={d.totalEquity} /></td></tr>
            <tr className="border-t-2 text-base font-bold"><td>รวมหนี้สินและส่วนของเจ้าของ</td><td className="text-right"><Money value={d.totalLiabilities + d.totalEquity} /></td></tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

function TrialBalance({ from, to, branchId }: { from: string; to: string; branchId: string }) {
  const q = useQuery({ queryKey: ["acct-tb", from, to, branchId], queryFn: () => apiFetch<{ items: TotalRow[]; totals: { debit: number; credit: number } }>("/accounting/reports/trial-balance", { query: { from, to, branchId } }) });
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr><th>รหัส</th><th>ชื่อบัญชี</th><th>หมวด</th><th className="text-right">เดบิต</th><th className="text-right">เครดิต</th><th className="text-right">ยอดคงเหลือ</th></tr></thead>
        <tbody>
          {q.data?.items.length === 0 && <EmptyRow colSpan={6} />}
          {q.data?.items.map((r) => <tr key={r.accountId}><td>{r.code}</td><td>{r.name}</td><td className="text-zinc-500">{ACCOUNT_TYPE_LABEL[r.type]}</td><td className="text-right"><Money value={r.debit} /></td><td className="text-right"><Money value={r.credit} /></td><td className="text-right"><Money value={r.balance} /></td></tr>)}
        </tbody>
        {q.data && <tfoot><tr className="font-semibold"><td colSpan={3}>รวม {q.data.totals.debit === q.data.totals.credit ? "(สมดุล)" : "(ไม่สมดุล!)"}</td><td className="text-right"><Money value={q.data.totals.debit} /></td><td className="text-right"><Money value={q.data.totals.credit} /></td><td /></tr></tfoot>}
      </table>
    </div>
  );
}

function GeneralLedger({ from, to }: { from: string; to: string }) {
  const accounts = useAccounts();
  const [accountId, setAccountId] = useState("");
  const q = useQuery({
    queryKey: ["acct-gl", accountId, from, to],
    queryFn: () => apiFetch<{ opening: number; closing: number; lines: { entryId: string; docNo: string; dateKey: string; memo?: string; sourceDocNo?: string; debit: number; credit: number; balance: number }[] }>("/accounting/reports/general-ledger", { query: { accountId, from, to } }),
    enabled: Boolean(accountId),
  });
  return (
    <>
      <div className="max-w-md print:hidden"><AccountSelect accounts={accounts.data?.items ?? []} value={accountId} onChange={setAccountId} /></div>
      {q.data && (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>วันที่</th><th>เลขที่</th><th>อ้างอิง</th><th>คำอธิบาย</th><th className="text-right">เดบิต</th><th className="text-right">เครดิต</th><th className="text-right">คงเหลือ</th></tr></thead>
            <tbody>
              <tr className="text-zinc-500"><td colSpan={6}>ยอดยกมา</td><td className="text-right"><Money value={q.data.opening} /></td></tr>
              {q.data.lines.map((l, i) => <tr key={i}><td><DateText dateKey={l.dateKey} /></td><td>{l.docNo}</td><td className="text-zinc-500">{l.sourceDocNo}</td><td>{l.memo}</td><td className="text-right">{l.debit ? <Money value={l.debit} /> : ""}</td><td className="text-right">{l.credit ? <Money value={l.credit} /> : ""}</td><td className="text-right"><Money value={l.balance} /></td></tr>)}
              <tr className="font-semibold"><td colSpan={6}>ยอดคงเหลือ</td><td className="text-right"><Money value={q.data.closing} /></td></tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

interface JournalEntry { _id: string; docNo: string; dateKey: string; memo?: string; sourceType: string; sourceDocNo?: string; total: number; status: "posted" | "reversed"; lines: { accountId: string | { code: string; name: string }; description?: string; debit: number; credit: number }[] }
const SOURCE_LABEL: Record<string, string> = { manual: "บันทึกเอง", opening: "ยอดยกมา", expense: "ค่าใช้จ่าย", expense_payment: "จ่ายเจ้าหนี้", sales_receipt: "ใบเสร็จ", sales_doc: "เอกสารขาย", payment_received: "รับชำระ", payroll: "เงินเดือน", payroll_payment: "จ่ายเงินเดือน", tax_payment: "นำส่งภาษี" };

function Journal({ from, to }: { from: string; to: string }) {
  const qc = useQueryClient();
  const accounts = useAccounts();
  const [sourceType, setSourceType] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ["acct-journal", from, to, sourceType], queryFn: () => apiFetch<{ items: JournalEntry[] }>("/accounting/journal", { query: { from, to, sourceType } }) });
  const acct = (id: JournalEntry["lines"][number]["accountId"]) => {
    if (typeof id === "object") return `${id.code} ${id.name}`;
    const a = accounts.data?.items.find((x) => x._id === id);
    return a ? `${a.code} ${a.name}` : id;
  };
  const reverse = useMutation({ mutationFn: (id: string) => apiFetch(`/accounting/journal/${id}/reverse`, { method: "POST", body: {} }), onSuccess: () => qc.invalidateQueries({ queryKey: ["acct-journal"] }) });
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <select className="input w-auto" value={sourceType} onChange={(e) => setSourceType(e.target.value)}>
          <option value="">ทุกประเภท</option>
          {Object.entries(SOURCE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn-primary btn-sm" onClick={() => setCreating(true)}>+ บันทึกรายการบัญชี / ยอดยกมา</button>
      </div>
      <ActionError error={reverse.error} />
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>วันที่</th><th>เลขที่</th><th>ประเภท</th><th>อ้างอิง</th><th>คำอธิบาย</th><th className="text-right">จำนวนเงิน</th><th /></tr></thead>
          <tbody>
            {q.data?.items.length === 0 && <EmptyRow colSpan={7} />}
            {q.data?.items.map((e) => (
              <Fragment key={e._id}>
                <tr className={e.status === "reversed" ? "text-zinc-400" : ""}>
                  <td><DateText dateKey={e.dateKey} /></td>
                  <td><button className="link" onClick={() => setOpen(open === e._id ? null : e._id)}>{e.docNo}</button></td>
                  <td>{SOURCE_LABEL[e.sourceType] ?? e.sourceType}</td>
                  <td className="text-zinc-500">{e.sourceDocNo}</td>
                  <td>{e.memo}{e.status === "reversed" && " (กลับรายการแล้ว)"}</td>
                  <td className="text-right"><Money value={e.total} /></td>
                  <td className="text-right">{(e.sourceType === "manual" || e.sourceType === "opening") && e.status === "posted" && <button className="btn-ghost btn-sm" onClick={() => reverse.mutate(e._id)}>กลับรายการ</button>}</td>
                </tr>
                {open === e._id && e.lines.map((l, i) => (
                  <tr key={`${e._id}-${i}`} className="bg-zinc-50 text-sm">
                    <td />
                    <td colSpan={3} className={l.credit ? "pl-10" : ""}>{acct(l.accountId)}</td>
                    <td className="text-zinc-500">{l.description}</td>
                    <td className="text-right">{l.debit ? <>Dr <Money value={l.debit} /></> : <>Cr <Money value={l.credit} /></>}</td>
                    <td />
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {creating && <ManualEntry accounts={accounts.data?.items ?? []} onClose={() => setCreating(false)} onSaved={() => qc.invalidateQueries({ queryKey: ["acct-journal"] })} />}
    </>
  );
}

function ManualEntry({ accounts, onClose, onSaved }: { accounts: Account[]; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(bangkokToday());
  const [memo, setMemo] = useState("");
  const [opening, setOpening] = useState(false);
  const [lines, setLines] = useState([{ accountId: "", description: "", debit: 0, credit: 0 }, { accountId: "", description: "", debit: 0, credit: 0 }]);
  const upd = (i: number, p: Partial<(typeof lines)[number]>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const dr = lines.reduce((s, l) => s + l.debit, 0);
  const cr = lines.reduce((s, l) => s + l.credit, 0);
  const save = useMutation({
    mutationFn: () => apiFetch("/accounting/journal", { method: "POST", body: { date, memo, opening, lines: lines.filter((l) => l.accountId && (l.debit || l.credit)).map((l) => ({ ...l, debit: l.debit || undefined, credit: l.credit || undefined })) } }),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <Modal title="บันทึกรายการบัญชี" size="2xl" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={dr !== cr || dr === 0 || save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>บันทึก</button></>}>
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="วันที่"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="คำอธิบาย" className="sm:col-span-2"><input className="input" value={memo} onChange={(e) => setMemo(e.target.value)} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={opening} onChange={(e) => setOpening(e.target.checked)} /> เป็นยอดยกมา (ตั้งต้นระบบ — ส่วนต่างลงบัญชียอดยกมาได้)</label>
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[2fr_1.5fr_7rem_7rem_auto] items-center gap-2">
            <AccountSelect accounts={accounts} value={l.accountId} onChange={(v) => upd(i, { accountId: v })} />
            <input className="input" placeholder="คำอธิบาย" value={l.description} onChange={(e) => upd(i, { description: e.target.value })} />
            <MoneyInput value={l.debit} placeholder="เดบิต" onChange={(v) => upd(i, { debit: v, credit: v ? 0 : l.credit })} />
            <MoneyInput value={l.credit} placeholder="เครดิต" onChange={(v) => upd(i, { credit: v, debit: v ? 0 : l.debit })} />
            <button className="link-danger" disabled={lines.length <= 2} onClick={() => setLines(lines.filter((_, j) => j !== i))}>ลบ</button>
          </div>
        ))}
        <button className="btn-secondary btn-sm self-start" onClick={() => setLines([...lines, { accountId: "", description: "", debit: 0, credit: 0 }])}>+ เพิ่มบรรทัด</button>
        <p className={`text-sm ${dr === cr ? "text-zinc-500" : "text-red-600"}`}>เดบิต <Money value={dr} /> · เครดิต <Money value={cr} /> {dr !== cr && `· ต่าง ${((dr - cr) / 100).toFixed(2)}`}</p>
        <ActionError error={save.error} />
      </div>
    </Modal>
  );
}

function Aging({ asOf }: { asOf: string }) {
  const [kind, setKind] = useState<"receivable" | "payable">("receivable");
  const q = useQuery({ queryKey: ["acct-aging", kind, asOf], queryFn: () => apiFetch<{ rows: { docNo: string; dateKey: string; dueDateKey?: string; name: string; total: number; outstanding: number; days: number; bucket: string }[]; buckets: { bucket: string; total: number }[]; total: number }>("/accounting/reports/aging", { query: { kind, asOf } }) });
  return (
    <>
      <div>
        <div className="tabs">
          {([["receivable", "ลูกหนี้ค้างรับ"], ["payable", "เจ้าหนี้ค้างจ่าย"]] as const).map(([key, label]) => (
            <button key={key} type="button" className={`tab ${kind === key ? "tab-active" : ""}`} onClick={() => setKind(key)}>{label}</button>
          ))}
        </div>
      </div>
      {q.data && (
        <div className="card grid grid-cols-5 gap-2 p-4 text-sm">
          {q.data.buckets.map((b) => <div key={b.bucket}>{b.bucket} วัน<div className="font-semibold"><Money value={b.total} /></div></div>)}
          <div>รวม<div className="font-semibold"><Money value={q.data.total} /></div></div>
        </div>
      )}
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>เลขที่</th><th>วันที่</th><th>ชื่อ</th><th className="text-right">ยอดเอกสาร</th><th className="text-right">ค้าง</th><th className="text-right">อายุ (วัน)</th></tr></thead>
          <tbody>
            {q.data?.rows.length === 0 && <EmptyRow colSpan={6} text="ไม่มียอดค้าง" />}
            {q.data?.rows.map((r) => <tr key={r.docNo}><td>{r.docNo}</td><td><DateText dateKey={r.dateKey} /></td><td>{r.name}</td><td className="text-right"><Money value={r.total} /></td><td className="text-right font-medium"><Money value={r.outstanding} /></td><td className="text-right">{r.days}</td></tr>)}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ChartOfAccounts() {
  const qc = useQueryClient();
  const accounts = useAccounts();
  const [editing, setEditing] = useState<Partial<Account> | null>(null);
  const seed = useMutation({ mutationFn: () => apiFetch("/accounting/accounts/seed-defaults", { method: "POST" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["acct-accounts"] }) });
  const items = accounts.data?.items ?? [];
  return (
    <>
      <div className="flex gap-2">
        <button className="btn-primary btn-sm" onClick={() => setEditing({ type: "expense", active: true })}>+ เพิ่มบัญชี</button>
        {items.length === 0 && <button className="btn-secondary btn-sm" onClick={() => seed.mutate()}>สร้างผังบัญชีมาตรฐาน</button>}
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>รหัส</th><th>ชื่อบัญชี</th><th>หมวด</th><th>ธนาคาร</th><th>สถานะ</th><th /></tr></thead>
          <tbody>
            {items.map((a) => (
              <tr key={a._id} className={a.isHeader ? "bg-zinc-50 font-semibold" : a.active ? "" : "text-zinc-400"}>
                <td>{a.code}</td>
                <td className={a.isHeader ? "" : "pl-6"}>{a.name}{a.systemKey && <span className="badge-muted ml-1">ระบบ</span>}</td>
                <td>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                <td className="text-zinc-500">{a.bank?.accountNo && `${a.bank.bankName ?? ""} ${a.bank.accountNo}`}</td>
                <td>{a.active ? "" : "ปิดใช้"}</td>
                <td className="text-right"><button className="btn-ghost btn-sm" onClick={() => setEditing(a)}>แก้ไข</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <AccountDialog account={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AccountDialog({ account, onClose }: { account: Partial<Account>; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ code: account.code ?? "", name: account.name ?? "", type: account.type ?? "expense", isHeader: account.isHeader ?? false, active: account.active ?? true, bank: { bankName: account.bank?.bankName ?? "", accountNo: account.bank?.accountNo ?? "", accountName: account.bank?.accountName ?? "" } });
  const save = useMutation({
    mutationFn: () => (account._id ? apiFetch(`/accounting/accounts/${account._id}`, { method: "PUT", body: f }) : apiFetch("/accounting/accounts", { method: "POST", body: f })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["acct-accounts"] });
      onClose();
    },
  });
  return (
    <Modal title={account._id ? "แก้ไขบัญชี" : "เพิ่มบัญชี"} onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>บันทึก</button></>}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="รหัส"><input className="input" value={f.code} disabled={Boolean(account.systemKey)} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <Field label="หมวด">
            <select className="input" value={f.type} disabled={Boolean(account.systemKey)} onChange={(e) => setF({ ...f, type: e.target.value as AccountType })}>
              {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>
        <Field label="ชื่อบัญชี"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        {f.type === "asset" && (
          <div className="grid grid-cols-3 gap-3">
            <Field label="ธนาคาร"><input className="input" value={f.bank.bankName} onChange={(e) => setF({ ...f, bank: { ...f.bank, bankName: e.target.value } })} /></Field>
            <Field label="เลขบัญชี"><input className="input" value={f.bank.accountNo} onChange={(e) => setF({ ...f, bank: { ...f.bank, accountNo: e.target.value } })} /></Field>
            <Field label="ชื่อบัญชีธนาคาร"><input className="input" value={f.bank.accountName} onChange={(e) => setF({ ...f, bank: { ...f.bank, accountName: e.target.value } })} /></Field>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.isHeader} disabled={Boolean(account.systemKey)} onChange={(e) => setF({ ...f, isHeader: e.target.checked })} /> เป็นบัญชีหมวด (ลงรายการไม่ได้)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> เปิดใช้งาน</label>
        <ActionError error={save.error} />
      </div>
    </Modal>
  );
}
