"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bahtText, thaiDate, bangkokToday, useAcctSettings } from "@/lib/acct";
import { ActionError, DateText, PrintDoc } from "@/components/acct";
import { EmptyRow, Field, Modal, PageHeader } from "@/components/ui";
import { PAY_TYPE_LABEL, fullName, type Employee } from "../types";

interface Template { _id: string; key: string; name: string; body: string; active: boolean }
interface Issued { _id: string; docNo: string; templateName: string; employeeName: string; dateKey: string; body?: string }

export default function HrLettersPage() {
  const qc = useQueryClient();
  const settings = useAcctSettings();
  const templates = useQuery({ queryKey: ["acct-hr-templates"], queryFn: () => apiFetch<{ items: Template[] }>("/accounting/hr-templates") });
  const employees = useQuery({ queryKey: ["acct-employees", true], queryFn: () => apiFetch<{ items: Employee[] }>("/accounting/employees") });
  const issued = useQuery({ queryKey: ["acct-hr-docs"], queryFn: () => apiFetch<{ items: Issued[] }>("/accounting/hr-documents") });
  const [templateId, setTemplateId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [purpose, setPurpose] = useState("ยื่นขอสินเชื่อ");
  const [body, setBody] = useState("");
  const [printed, setPrinted] = useState<Issued | null>(null);
  const [editing, setEditing] = useState<Template | null>(null);

  const template = templates.data?.items.find((t) => t._id === templateId);
  const employee = employees.data?.items.find((e) => e._id === employeeId);

  const filled = useMemo(() => {
    if (!template || !employee) return "";
    const c = settings.data?.company;
    const vars: Record<string, string> = {
      "company.name": c?.name ?? "",
      "company.address": c?.address ?? "",
      "company.taxId": c?.taxId ?? "",
      "employee.fullName": fullName(employee),
      "employee.code": employee.code,
      "employee.nationalId": employee.nationalId ?? "-",
      "employee.position": employee.position ?? "-",
      "employee.branch": typeof employee.branchId === "object" ? employee.branchId.name : "",
      "employee.address": employee.address ?? "-",
      "employee.startDate": thaiDate(employee.startDateKey),
      "employee.endDate": employee.endDateKey ? thaiDate(employee.endDateKey) : "ปัจจุบัน",
      "employee.rate": (employee.rate / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
      "employee.rateText": bahtText(employee.rate),
      "employee.payTypeText": PAY_TYPE_LABEL[employee.payType],
      today: thaiDate(bangkokToday()),
      purpose,
    };
    return template.body.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (m, k: string) => vars[k] ?? m);
  }, [template, employee, settings.data, purpose]);

  const issue = useMutation({
    mutationFn: () => apiFetch<{ item: Issued }>("/accounting/hr-documents", { method: "POST", body: { templateId, employeeId, body: body || filled } }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["acct-hr-docs"] });
      setPrinted(data.item);
      setBody("");
    },
  });
  const openIssued = async (id: string) => setPrinted((await apiFetch<{ item: Issued }>(`/accounting/hr-documents/${id}`)).item);

  if (printed) {
    const [first, ...rest] = (printed.body ?? "").split("\n");
    return (
      <>
        <div className="flex items-center justify-between print:hidden">
          <button className="link" onClick={() => setPrinted(null)}>← กลับ</button>
          <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์ / PDF</button>
        </div>
        <PrintDoc title="" meta={[["เลขที่", printed.docNo], ["วันที่", thaiDate(printed.dateKey)]]}>
          <h1 className="my-4 text-center text-lg font-bold">{first}</h1>
          <div className="whitespace-pre-line text-[14px] leading-loose">{rest.join("\n").trim()}</div>
          {!/ลงชื่อ/.test(printed.body ?? "") && (
            <div className="mt-16 ml-auto w-64 text-center">
              <div className="border-b border-dotted border-zinc-500 pt-8" />
              <div>ผู้มีอำนาจลงนาม</div>
              <div>{settings.data?.company.name}</div>
            </div>
          )}
        </PrintDoc>
      </>
    );
  }

  return (
    <>
      <Link href="/accounting/employees" className="link">← พนักงาน</Link>
      <PageHeader title="เอกสาร HR" description="หนังสือรับรองเงินเดือน · หนังสือรับรองการทำงาน · สัญญาจ้าง — เลือกแบบฟอร์มและพนักงาน ตรวจข้อความ แล้วออกเลขที่และพิมพ์" />
      <div className="card flex flex-col gap-4 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="แบบฟอร์ม">
            <div className="flex gap-2">
              <select className="input" value={templateId} onChange={(e) => { setTemplateId(e.target.value); setBody(""); }}>
                <option value="">— เลือก —</option>
                {templates.data?.items.filter((t) => t.active).map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
              </select>
              {template && <button className="btn-secondary btn-sm" onClick={() => setEditing(template)}>แก้แบบฟอร์ม</button>}
            </div>
          </Field>
          <Field label="พนักงาน">
            <select className="input" value={employeeId} onChange={(e) => { setEmployeeId(e.target.value); setBody(""); }}>
              <option value="">— เลือก —</option>
              {employees.data?.items.map((e) => <option key={e._id} value={e._id}>{e.code} {fullName(e)}</option>)}
            </select>
          </Field>
          {template?.body.includes("{{purpose}}") && <Field label="วัตถุประสงค์"><input className="input" value={purpose} onChange={(e) => { setPurpose(e.target.value); setBody(""); }} /></Field>}
        </div>
        {filled && (
          <>
            <Field label="ข้อความ (แก้ได้ก่อนออกเอกสาร)"><textarea className="input min-h-80 font-[inherit] leading-relaxed" value={body || filled} onChange={(e) => setBody(e.target.value)} /></Field>
            <ActionError error={issue.error} />
            <button className="btn-primary self-start" disabled={issue.isPending} aria-busy={issue.isPending} onClick={() => issue.mutate()}>ออกเลขที่และพิมพ์</button>
          </>
        )}
      </div>
      <h2 className="font-semibold">เอกสารที่ออกแล้ว</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>วันที่</th><th>เลขที่</th><th>เอกสาร</th><th>พนักงาน</th><th /></tr></thead>
          <tbody>
            {(issued.data?.items ?? []).length === 0 && <EmptyRow colSpan={5} />}
            {issued.data?.items.map((d) => (
              <tr key={d._id}>
                <td><DateText dateKey={d.dateKey} /></td>
                <td>{d.docNo}</td>
                <td>{d.templateName}</td>
                <td>{d.employeeName}</td>
                <td className="text-right"><button className="btn-secondary btn-sm" onClick={() => openIssued(d._id)}>เปิด/พิมพ์ซ้ำ</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <TemplateDialog template={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function TemplateDialog({ template, onClose }: { template: Template; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(template.name);
  const [body, setBody] = useState(template.body);
  const save = useMutation({
    mutationFn: () => apiFetch(`/accounting/hr-templates/${template._id}`, { method: "PUT", body: { name, body } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["acct-hr-templates"] });
      onClose();
    },
  });
  return (
    <Modal title="แก้แบบฟอร์ม" size="2xl" onClose={onClose} footer={<><button className="btn-secondary" onClick={onClose}>ยกเลิก</button><button className="btn-primary" disabled={save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>บันทึก</button></>}>
      <div className="flex flex-col gap-3">
        <Field label="ชื่อ"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="ข้อความ — บรรทัดแรกเป็นหัวเรื่อง ใช้ {{employee.fullName}} {{employee.position}} {{employee.rate}} {{employee.rateText}} {{employee.startDate}} {{employee.endDate}} {{employee.nationalId}} {{employee.address}} {{employee.branch}} {{company.name}} {{company.address}} {{today}} {{purpose}}">
          <textarea className="input min-h-96" value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <ActionError error={save.error} />
      </div>
    </Modal>
  );
}
