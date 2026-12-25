"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { Money } from "@/components/acct";
import { EmptyRow, PageHeader } from "@/components/ui";
import { PAY_TYPE_LABEL, fullName, type Employee } from "./types";

export default function EmployeesPage() {
  const [showInactive, setShowInactive] = useState(false);
  const list = useQuery({ queryKey: ["acct-employees", showInactive], queryFn: () => apiFetch<{ items: Employee[] }>("/accounting/employees", { query: { active: showInactive ? undefined : "true" } }) });
  const items = list.data?.items ?? [];
  return (
    <>
      <PageHeader
        title="พนักงาน"
        description="ข้อมูลสำหรับคำนวณเงินเดือน ประกันสังคม ภาษี และออกเอกสาร HR"
        actions={
          <div className="flex gap-2">
            <Link className="btn-secondary btn-sm" href="/accounting/employees/letters">เอกสาร HR</Link>
            <Link className="btn-primary btn-sm" href="/accounting/employees/new">+ เพิ่มพนักงาน</Link>
          </div>
        }
      />
      <label className="flex items-center gap-2 text-sm text-zinc-600">
        <input type="checkbox" className="h-4 w-4" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> แสดงพนักงานที่ลาออกแล้ว
      </label>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>รหัส</th><th>ชื่อ</th><th>ตำแหน่ง</th><th>สาขา</th><th>ประเภท</th><th className="text-right">อัตรา</th><th>ประกันสังคม</th><th>บัญชีผู้ใช้ POS</th><th /></tr></thead>
          <tbody>
            {list.isLoading && <EmptyRow colSpan={9} text="กำลังโหลด..." />}
            {!list.isLoading && items.length === 0 && <EmptyRow colSpan={9} />}
            {items.map((e) => (
              <tr key={e._id} className={e.active ? "" : "text-zinc-400"}>
                <td>{e.code}</td>
                <td>{fullName(e)}{e.nickname && <span className="text-zinc-500"> ({e.nickname})</span>}</td>
                <td>{e.position}</td>
                <td>{typeof e.branchId === "object" ? e.branchId.name : ""}</td>
                <td>{PAY_TYPE_LABEL[e.payType]}</td>
                <td className="text-right"><Money value={e.rate} /></td>
                <td>{e.sso?.enrolled ? "✓" : "-"}</td>
                <td className="text-zinc-500">{typeof e.userId === "object" ? e.userId.name : ""}</td>
                <td className="text-right"><Link className="btn-secondary btn-sm" href={`/accounting/employees/${e._id}`}>แก้ไข</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
