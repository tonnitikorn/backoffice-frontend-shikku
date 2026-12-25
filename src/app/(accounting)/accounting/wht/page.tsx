"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bangkokToday, monthBounds } from "@/lib/acct";
import { DateText, FilterBar, FilterField, Money } from "@/components/acct";
import { EmptyRow, PageHeader } from "@/components/ui";
import type { WhtCert } from "../expenses/types";

const FORM_LABEL = { pnd1: "ภ.ง.ด.1", pnd3: "ภ.ง.ด.3", pnd53: "ภ.ง.ด.53" };

export default function WhtListPage() {
  const [period, setPeriod] = useState(bangkokToday().slice(0, 7));
  const [form, setForm] = useState("");
  const list = useQuery({ queryKey: ["acct-wht", period, form], queryFn: () => apiFetch<{ items: WhtCert[] }>("/accounting/wht-certificates", { query: { ...monthBounds(period), form } }) });
  const items = list.data?.items ?? [];
  return (
    <>
      <PageHeader title="หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ)" description="ออกอัตโนมัติเมื่อจ่ายค่าใช้จ่ายที่มีหัก ณ ที่จ่าย และเมื่อสรุปเงินเดือนประจำปี" />
      <FilterBar>
        <FilterField label="เดือน"><input type="month" className="input w-auto" value={period} onChange={(e) => setPeriod(e.target.value)} /></FilterField>
        <FilterField label="แบบ">
          <select className="input w-auto" value={form} onChange={(e) => setForm(e.target.value)}>
            <option value="">ทั้งหมด</option>
            {Object.entries(FORM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </FilterField>
      </FilterBar>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>วันที่</th><th>เลขที่</th><th>แบบ</th><th>ผู้ถูกหัก</th><th>เลขผู้เสียภาษี</th><th className="text-right">เงินได้</th><th className="text-right">ภาษี</th><th /></tr></thead>
          <tbody>
            {!list.isLoading && items.length === 0 && <EmptyRow colSpan={8} />}
            {items.map((c) => (
              <tr key={c._id} className={c.status === "voided" ? "text-zinc-400 line-through" : ""}>
                <td><DateText dateKey={c.dateKey} /></td>
                <td><Link className="link" href={`/accounting/wht/${c._id}`}>{c.docNo}</Link></td>
                <td>{FORM_LABEL[c.form]}</td>
                <td>{c.payee.name}</td>
                <td className="text-zinc-500">{c.payee.taxId}</td>
                <td className="text-right"><Money value={c.totalAmount} /></td>
                <td className="text-right"><Money value={c.totalTax} /></td>
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
