"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bangkokToday } from "@/lib/acct";
import { ActionError, BranchSelect, MoneyInput } from "@/components/acct";
import { Field, PageHeader, errorMessage } from "@/components/ui";
import { PAY_TYPE_LABEL, fullName, type Employee } from "../types";

const idOf = (v: unknown) => (typeof v === "object" && v ? (v as { _id: string })._id : ((v as string) ?? ""));

export default function EmployeePage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === "new";
  const q = useQuery({ queryKey: ["acct-employee", id], queryFn: () => apiFetch<{ item: Employee }>(`/accounting/employees/${id}`), enabled: !isNew });
  if (!isNew && q.isLoading) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  if (!isNew && !q.data) return <p className="text-sm text-red-600">{errorMessage(q.error)}</p>;
  return <EmployeeForm key={id} initial={q.data?.item} />;
}

function EmployeeForm({ initial }: { initial?: Employee }) {
  const router = useRouter();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ["acct-linkable-users"], queryFn: () => apiFetch<{ items: { _id: string; name: string; email: string; role: string; linked: boolean }[] }>("/accounting/employees/linkable-users") });
  const [f, setF] = useState({
    title: initial?.title ?? "",
    firstName: initial?.firstName ?? "",
    lastName: initial?.lastName ?? "",
    nickname: initial?.nickname ?? "",
    nationalId: initial?.nationalId ?? "",
    birthDateKey: initial?.birthDateKey ?? "",
    address: initial?.address ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    branchId: idOf(initial?.branchId),
    position: initial?.position ?? "",
    startDateKey: initial?.startDateKey ?? bangkokToday(),
    endDateKey: initial?.endDateKey ?? "",
    payType: initial?.payType ?? ("monthly" as Employee["payType"]),
    rate: initial?.rate ?? 0,
    hoursPerDay: initial?.hoursPerDay ?? 8,
    bank: { bankName: initial?.bank?.bankName ?? "", accountNo: initial?.bank?.accountNo ?? "", accountName: initial?.bank?.accountName ?? "" },
    sso: { enrolled: initial?.sso?.enrolled ?? true, hospital: initial?.sso?.hospital ?? "" },
    taxDeductions: initial?.taxDeductions ?? 0,
    commission: initial?.commission ?? { type: "none" as const, rate: 0 },
    fixedAllowances: initial?.fixedAllowances ?? [],
    userId: idOf(initial?.userId),
    active: initial?.active ?? true,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = useMutation({
    mutationFn: () => (initial ? apiFetch(`/accounting/employees/${initial._id}`, { method: "PUT", body: f }) : apiFetch<{ item: Employee }>("/accounting/employees", { method: "POST", body: f })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["acct-employees"] });
      router.push("/accounting/employees");
    },
  });
  const txt = (k: "title" | "firstName" | "lastName" | "nickname" | "nationalId" | "address" | "phone" | "email" | "position", label: string, extra = "") => (
    <Field label={label} className={extra}><input className="input" value={f[k]} onChange={(e) => set(k, e.target.value)} /></Field>
  );

  return (
    <>
      <Link href="/accounting/employees" className="link">← พนักงาน</Link>
      <PageHeader title={initial ? `${initial.code} ${fullName(initial)}` : "เพิ่มพนักงาน"} />
      <div className="card flex flex-col gap-5 p-5">
        <h2 className="font-semibold">ข้อมูลส่วนตัว</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {txt("title", "คำนำหน้า")}
          {txt("firstName", "ชื่อ")}
          {txt("lastName", "นามสกุล")}
          {txt("nickname", "ชื่อเล่น")}
          {txt("nationalId", "เลขบัตรประชาชน (13 หลัก)")}
          <Field label="วันเกิด"><input type="date" className="input" value={f.birthDateKey} onChange={(e) => set("birthDateKey", e.target.value)} /></Field>
          {txt("phone", "โทรศัพท์")}
          {txt("email", "อีเมล")}
          {txt("address", "ที่อยู่", "sm:col-span-4")}
        </div>
        <h2 className="font-semibold">การจ้างงาน</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="สาขา"><BranchSelect className="w-full" value={f.branchId} onChange={(v) => set("branchId", v)} /></Field>
          {txt("position", "ตำแหน่ง")}
          <Field label="วันเริ่มงาน"><input type="date" className="input" value={f.startDateKey} onChange={(e) => set("startDateKey", e.target.value)} /></Field>
          <Field label="วันสิ้นสุด (ลาออก)"><input type="date" className="input" value={f.endDateKey} onChange={(e) => set("endDateKey", e.target.value)} /></Field>
          <Field label="ประเภทค่าจ้าง">
            <select className="input" value={f.payType} onChange={(e) => set("payType", e.target.value as Employee["payType"])}>
              {Object.entries(PAY_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label={`อัตรา (บาท/${f.payType === "monthly" ? "เดือน" : f.payType === "daily" ? "วัน" : "ชั่วโมง"})`}><MoneyInput value={f.rate} onChange={(v) => set("rate", v)} /></Field>
          <Field label="ชั่วโมงทำงาน/วัน (เกินนี้เป็น OT)"><input type="number" className="input" value={f.hoursPerDay} onChange={(e) => set("hoursPerDay", Number(e.target.value))} /></Field>
          <Field label="ผูกกับบัญชีผู้ใช้ POS (ดึงกะ/ยอดขาย)">
            <select className="input" value={f.userId} onChange={(e) => set("userId", e.target.value)}>
              <option value="">— ไม่ผูก —</option>
              {(users.data?.items ?? []).filter((u) => !u.linked || u._id === f.userId).map((u) => <option key={u._id} value={u._id}>{u.name} ({u.role})</option>)}
            </select>
          </Field>
        </div>
        <h2 className="font-semibold">เงินเพิ่ม / ค่าคอมมิชชั่น</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="ค่าคอมมิชชั่นจากยอดขาย">
            <select className="input" value={f.commission.type} onChange={(e) => set("commission", { ...f.commission, type: e.target.value as "none" | "percent" })}>
              <option value="none">ไม่มี</option>
              <option value="percent">% ของยอดขายที่ขายเอง</option>
            </select>
          </Field>
          {f.commission.type === "percent" && <Field label="อัตรา %"><input type="number" step="0.1" className="input" value={f.commission.rate} onChange={(e) => set("commission", { ...f.commission, rate: Number(e.target.value) })} /></Field>}
        </div>
        {f.fixedAllowances.map((a, i) => (
          <div key={i} className="flex items-end gap-2">
            <Field label="เงินเพิ่มประจำ"><input className="input" value={a.label} onChange={(e) => set("fixedAllowances", f.fixedAllowances.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} /></Field>
            <Field label="บาท/เดือน"><MoneyInput value={a.amount} onChange={(v) => set("fixedAllowances", f.fixedAllowances.map((x, j) => (j === i ? { ...x, amount: v } : x)))} /></Field>
            <button className="link-danger mb-2" onClick={() => set("fixedAllowances", f.fixedAllowances.filter((_, j) => j !== i))}>ลบ</button>
          </div>
        ))}
        <button className="btn-secondary btn-sm self-start" onClick={() => set("fixedAllowances", [...f.fixedAllowances, { label: "ค่าตำแหน่ง", amount: 0 }])}>+ เงินเพิ่มประจำ</button>
        <h2 className="font-semibold">ประกันสังคม / ภาษี / ธนาคาร</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.sso.enrolled} onChange={(e) => set("sso", { ...f.sso, enrolled: e.target.checked })} /> เข้าประกันสังคม</label>
          <Field label="โรงพยาบาล"><input className="input" value={f.sso.hospital} onChange={(e) => set("sso", { ...f.sso, hospital: e.target.value })} /></Field>
          <Field label="ค่าลดหย่อนเพิ่มเติม/ปี (นอกจากส่วนตัว+ประกันสังคม)"><MoneyInput value={f.taxDeductions} onChange={(v) => set("taxDeductions", v)} /></Field>
          <div />
          <Field label="ธนาคาร"><input className="input" value={f.bank.bankName} onChange={(e) => set("bank", { ...f.bank, bankName: e.target.value })} /></Field>
          <Field label="เลขบัญชี"><input className="input" value={f.bank.accountNo} onChange={(e) => set("bank", { ...f.bank, accountNo: e.target.value })} /></Field>
          <Field label="ชื่อบัญชี"><input className="input" value={f.bank.accountName} onChange={(e) => set("bank", { ...f.bank, accountName: e.target.value })} /></Field>
        </div>
        {initial && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> ยังทำงานอยู่ (เอาออก = ไม่คิดเงินเดือนรอบถัดไป)</label>}
        <ActionError error={save.error} />
        <div className="flex gap-2">
          <button className="btn-primary" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>บันทึก</button>
          <button className="btn-secondary" onClick={() => router.back()}>ยกเลิก</button>
        </div>
      </div>
    </>
  );
}
