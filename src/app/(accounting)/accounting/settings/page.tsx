"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { thaiDate, useAcctSettings, type Company, type TaxRules } from "@/lib/acct";
import { ActionError, MoneyInput } from "@/components/acct";
import { Field, PageHeader } from "@/components/ui";

export default function AccountingSettingsPage() {
  const s = useAcctSettings();
  if (!s.data) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  return (
    <>
      <PageHeader title="ตั้งค่าบัญชี" description="ข้อมูลกิจการที่พิมพ์บนเอกสาร รหัสสาขาตามทะเบียน ภ.พ.20 อัตราภาษี/ประกันสังคม และการปิดงวด" />
      <CompanyCard initial={s.data.company} />
      <BranchCodes initial={s.data.branchCodes} branches={s.data.branches} />
      <LockDate key={s.data.lockDate} initial={s.data.lockDate} />
      <TaxRulesCard initial={s.data.taxRules} />
    </>
  );
}

function useSave<T>(path: string) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: T) => apiFetch<unknown>(path, { method: "PUT", body }), onSuccess: () => qc.invalidateQueries({ queryKey: ["acct-settings"] }) });
}

function CompanyCard({ initial }: { initial: Company }) {
  const [f, setF] = useState(initial);
  const save = useSave<Company>("/accounting/settings/company");
  const t = (k: keyof Company, label: string, cls = "") => (
    <Field label={label} className={cls}><input className="input" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
  );
  return (
    <div className="card flex flex-col gap-3 p-5">
      <h2 className="font-semibold">ข้อมูลกิจการ</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {t("name", "ชื่อกิจการ")}
        {t("nameEn", "ชื่อภาษาอังกฤษ")}
        {t("taxId", "เลขประจำตัวผู้เสียภาษี")}
        {t("phone", "โทร")}
        {t("address", "ที่อยู่ (สำนักงานใหญ่)", "sm:col-span-2")}
        {t("email", "อีเมล")}
        {t("ssoEmployerNo", "เลขที่บัญชีนายจ้าง (ประกันสังคม)")}
      </div>
      <ActionError error={save.error} />
      <button className="btn-primary self-start" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate(f)}>{save.isSuccess ? "บันทึกแล้ว" : "บันทึก"}</button>
    </div>
  );
}

function BranchCodes({ initial, branches }: { initial: Record<string, string>; branches: { _id: string; name: string }[] }) {
  const [codes, setCodes] = useState(initial);
  const save = useSave<{ codes: Record<string, string> }>("/accounting/settings/branch-codes");
  return (
    <div className="card flex flex-col gap-3 p-5">
      <h2 className="font-semibold">รหัสสาขาบนใบกำกับภาษี</h2>
      <p className="text-sm text-zinc-500">00000 = สำนักงานใหญ่ ตามที่จดทะเบียน ภ.พ.20</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {branches.map((b) => (
          <Field key={b._id} label={b.name}><input className="input" maxLength={5} value={codes[b._id] ?? ""} onChange={(e) => setCodes({ ...codes, [b._id]: e.target.value })} /></Field>
        ))}
      </div>
      <ActionError error={save.error} />
      <button className="btn-primary self-start" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate({ codes: Object.fromEntries(Object.entries(codes).filter(([, v]) => v)) })}>{save.isSuccess ? "บันทึกแล้ว" : "บันทึก"}</button>
    </div>
  );
}

function LockDate({ initial }: { initial: string }) {
  const isAdmin = useAuthStore((s) => s.user?.role === "admin");
  const [lockDate, setLockDate] = useState(initial);
  const save = useSave<{ lockDate: string }>("/accounting/settings/lock-date");
  return (
    <div className="card flex flex-col gap-3 p-5">
      <h2 className="font-semibold">ปิดงวดบัญชี</h2>
      <p className="text-sm text-zinc-500">
        {initial ? `ปิดถึง ${thaiDate(initial)} — รายการที่ลงวันที่ก่อนหรือเท่ากับวันนี้แก้ไข/ยกเลิกไม่ได้` : "ยังไม่ได้ปิดงวด"} · เลื่อนวันปิดถอยหลังได้เฉพาะเจ้าของร้าน
      </p>
      <div className="flex items-end gap-2">
        <Field label="ปิดงวดถึงวันที่"><input type="date" className="input w-auto" value={lockDate} onChange={(e) => setLockDate(e.target.value)} /></Field>
        <button className="btn-primary" disabled={save.isPending || (!isAdmin && lockDate < initial)} aria-busy={save.isPending} onClick={() => save.mutate({ lockDate })}>บันทึก</button>
      </div>
      <ActionError error={save.error} />
    </div>
  );
}

function TaxRulesCard({ initial }: { initial: TaxRules }) {
  const [r, setR] = useState(initial);
  const save = useSave<TaxRules>("/accounting/settings/tax-rules");
  const num = (v: number, on: (n: number) => void, step = "0.01") => <input type="number" step={step} className="input" value={v} onChange={(e) => on(Number(e.target.value))} />;
  return (
    <div className="card flex flex-col gap-3 p-5">
      <h2 className="font-semibold">อัตราภาษีและประกันสังคม</h2>
      <p className="text-sm text-zinc-500">ค่าตั้งต้นเป็นอัตราปี 2569 (ประกันสังคม 5% ฐาน 1,650–17,500) — แก้เมื่อกฎหมายเปลี่ยน และควรให้ผู้ทำบัญชียืนยัน</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="VAT %">{num(r.vatRate, (n) => setR({ ...r, vatRate: n }))}</Field>
        <Field label="ประกันสังคม %">{num(r.sso.rate, (n) => setR({ ...r, sso: { ...r.sso, rate: n } }))}</Field>
        <Field label="ฐานค่าจ้างต่ำสุด"><MoneyInput value={r.sso.minWage} onChange={(n) => setR({ ...r, sso: { ...r.sso, minWage: n } })} /></Field>
        <Field label="ฐานค่าจ้างสูงสุด"><MoneyInput value={r.sso.maxWage} onChange={(n) => setR({ ...r, sso: { ...r.sso, maxWage: n } })} /></Field>
        <Field label="หักค่าใช้จ่าย %">{num(r.pit.expenseRate, (n) => setR({ ...r, pit: { ...r.pit, expenseRate: n } }))}</Field>
        <Field label="หักค่าใช้จ่ายไม่เกิน"><MoneyInput value={r.pit.expenseCap} onChange={(n) => setR({ ...r, pit: { ...r.pit, expenseCap: n } })} /></Field>
        <Field label="ลดหย่อนส่วนตัว"><MoneyInput value={r.pit.personalAllowance} onChange={(n) => setR({ ...r, pit: { ...r.pit, personalAllowance: n } })} /></Field>
        <Field label="OT (เท่า)">{num(r.otMultiplier, (n) => setR({ ...r, otMultiplier: n }), "0.5")}</Field>
        <Field label="สายได้ไม่เกิน (นาที)">{num(r.lateGraceMinutes, (n) => setR({ ...r, lateGraceMinutes: n }), "1")}</Field>
      </div>
      <div>
        <div className="mb-1 text-sm text-zinc-600">ขั้นบันไดภาษีเงินได้ (เงินได้สุทธิไม่เกิน → อัตรา %)</div>
        <div className="grid gap-2 sm:grid-cols-4">
          {r.pit.brackets.map(([upTo, rate], i) => (
            <div key={i} className="flex items-center gap-1 text-sm">
              {upTo === null ? <span className="input flex items-center text-zinc-500">ส่วนที่เกิน</span> : <MoneyInput value={upTo} onChange={(n) => setR({ ...r, pit: { ...r.pit, brackets: r.pit.brackets.map((b, j) => (j === i ? [n, b[1]] : b)) } })} />}
              <input type="number" className="input w-16" value={rate} onChange={(e) => setR({ ...r, pit: { ...r.pit, brackets: r.pit.brackets.map((b, j) => (j === i ? [b[0], Number(e.target.value)] : b)) } })} />%
            </div>
          ))}
        </div>
      </div>
      <ActionError error={save.error} />
      <button className="btn-primary self-start" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate(r)}>{save.isSuccess ? "บันทึกแล้ว" : "บันทึก"}</button>
    </div>
  );
}
