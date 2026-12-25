"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { branchTaxLabel, type Contact } from "@/lib/acct";
import { ActionError, FilterBar, FilterField } from "@/components/acct";
import { EmptyRow, Field, Modal, PageHeader } from "@/components/ui";

const ROLE_LABEL = { customer: "ลูกค้า", vendor: "ผู้ขาย", both: "ลูกค้า/ผู้ขาย" };

export default function ContactsPage() {
  const qc = useQueryClient();
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Partial<Contact> | null>(null);
  const list = useQuery({ queryKey: ["acct-contacts-page", role, q], queryFn: () => apiFetch<{ items: Contact[] }>("/accounting/contacts", { query: { role, q } }) });
  const importSuppliers = useMutation({
    mutationFn: () => apiFetch<{ added: number }>("/accounting/contacts/import-suppliers", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["acct-contacts-page"] }),
  });
  return (
    <>
      <PageHeader
        title="ผู้ติดต่อ"
        description="ลูกค้าที่ต้องการใบกำกับภาษีเต็มรูป และผู้ขาย/ผู้รับเงินที่ต้องหัก ณ ที่จ่าย"
        actions={
          <div className="flex gap-2">
            <button className="btn-secondary btn-sm" disabled={importSuppliers.isPending} aria-busy={importSuppliers.isPending} onClick={() => importSuppliers.mutate()}>ดึงผู้ขายจากระบบสต็อก</button>
            <button className="btn-primary btn-sm" onClick={() => setEditing({ role: "customer", entityType: "juristic", active: true })}>+ เพิ่ม</button>
          </div>
        }
      />
      {importSuppliers.data && <p className="text-sm text-zinc-600">เพิ่มผู้ขายใหม่ {importSuppliers.data.added} ราย</p>}
      <FilterBar>
        <FilterField label="ประเภท">
          <select className="input w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">ทั้งหมด</option>
            <option value="customer">ลูกค้า</option>
            <option value="vendor">ผู้ขาย</option>
          </select>
        </FilterField>
        <FilterField label="ค้นหา"><input className="input w-56" value={q} onChange={(e) => setQ(e.target.value)} /></FilterField>
      </FilterBar>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>รหัส</th><th>ชื่อ</th><th>ประเภท</th><th>เลขผู้เสียภาษี</th><th>สาขา</th><th>โทร</th><th /></tr></thead>
          <tbody>
            {list.data?.items.length === 0 && <EmptyRow colSpan={7} />}
            {list.data?.items.map((c) => (
              <tr key={c._id} className={c.active ? "" : "text-zinc-400"}>
                <td>{c.code}</td>
                <td>{c.name}</td>
                <td>{ROLE_LABEL[c.role]} · {c.entityType === "juristic" ? "นิติบุคคล" : "บุคคลธรรมดา"}</td>
                <td>{c.taxId}</td>
                <td>{branchTaxLabel(c.branchCode)}</td>
                <td>{c.phone}</td>
                <td className="text-right"><button className="btn-ghost btn-sm" onClick={() => setEditing(c)}>แก้ไข</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <ContactDialog contact={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function ContactDialog({ contact, onClose }: { contact: Partial<Contact>; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    name: contact.name ?? "",
    role: contact.role ?? "customer",
    entityType: contact.entityType ?? "juristic",
    taxId: contact.taxId ?? "",
    branchCode: contact.branchCode ?? "00000",
    address: contact.address ?? "",
    phone: contact.phone ?? "",
    email: contact.email ?? "",
    contactPerson: contact.contactPerson ?? "",
    notes: contact.notes ?? "",
    active: contact.active ?? true,
  });
  const save = useMutation({
    mutationFn: () => (contact._id ? apiFetch(`/accounting/contacts/${contact._id}`, { method: "PUT", body: f }) : apiFetch("/accounting/contacts", { method: "POST", body: f })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["acct-contacts-page"] });
      qc.invalidateQueries({ queryKey: ["acct-contacts"] });
      onClose();
    },
  });
  const t = (k: "name" | "taxId" | "branchCode" | "address" | "phone" | "email" | "contactPerson" | "notes", label: string, cls = "") => (
    <Field label={label} className={cls}><input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
  );
  return (
    <Modal title={contact._id ? "แก้ไขผู้ติดต่อ" : "เพิ่มผู้ติดต่อ"} size="lg" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>บันทึก</button></>}>
      <div className="grid grid-cols-2 gap-3">
        {t("name", "ชื่อ (ตามใบทะเบียน)", "col-span-2")}
        <Field label="ประเภท">
          <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Contact["role"] })}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="บุคคล / นิติบุคคล (กำหนดแบบ ภ.ง.ด.3 / 53)">
          <select className="input" value={f.entityType} onChange={(e) => setF({ ...f, entityType: e.target.value as Contact["entityType"] })}>
            <option value="juristic">นิติบุคคล</option>
            <option value="individual">บุคคลธรรมดา</option>
          </select>
        </Field>
        {t("taxId", "เลขประจำตัวผู้เสียภาษี 13 หลัก")}
        {t("branchCode", "สาขา (00000 = สำนักงานใหญ่)")}
        {t("address", "ที่อยู่", "col-span-2")}
        {t("phone", "โทร")}
        {t("email", "อีเมล")}
        {t("contactPerson", "ผู้ติดต่อ")}
        {t("notes", "หมายเหตุ")}
        {contact._id && <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> ใช้งาน</label>}
        <div className="col-span-2"><ActionError error={save.error} /></div>
      </div>
    </Modal>
  );
}
