"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { DOC_STATUS, bangkokToday } from "@/lib/acct";
import { BranchSelect, DateText, FilterBar, FilterField, Money } from "@/components/acct";
import { EmptyRow, PageHeader, errorMessage } from "@/components/ui";
import type { ExpenseDoc } from "./types";

export default function ExpensesPage() {
  const today = bangkokToday();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState("");
  const [paid, setPaid] = useState("");
  const [branchId, setBranchId] = useState("");
  const [q, setQ] = useState("");
  const list = useQuery({
    queryKey: ["acct-expenses", from, to, status, paid, branchId, q],
    queryFn: () => apiFetch<{ items: ExpenseDoc[] }>("/accounting/expenses", { query: { from, to, status, paid, branchId, q } }),
  });
  const inbox = useQuery({ queryKey: ["acct-expense-inbox"], queryFn: () => apiFetch<{ shopExpenses: unknown[]; purchases: unknown[] }>("/accounting/expenses/inbox") });
  const waiting = (inbox.data?.shopExpenses.length ?? 0) + (inbox.data?.purchases.length ?? 0);
  const items = list.data?.items ?? [];
  const live = items.filter((d) => d.status !== "voided");

  return (
    <>
      <PageHeader
        title="ค่าใช้จ่าย / ซื้อ"
        description="บันทึกค่าใช้จ่าย ภาษีซื้อ หัก ณ ที่จ่าย ออกใบสำคัญจ่ายและหนังสือรับรอง 50 ทวิ"
        actions={
          <div className="flex gap-2">
            <Link className="btn-secondary btn-sm" href="/accounting/expenses/inbox">
              รายการจากร้าน{waiting > 0 && <span className="badge-warn ml-1">{waiting}</span>}
            </Link>
            <Link className="btn-secondary btn-sm" href="/accounting/wht">50 ทวิ</Link>
            <Link className="btn-primary btn-sm" href="/accounting/expenses/new">+ บันทึกค่าใช้จ่าย</Link>
          </div>
        }
      />
      <FilterBar>
        <FilterField label="ตั้งแต่"><input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /></FilterField>
        <FilterField label="ถึง"><input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></FilterField>
        <FilterField label="สถานะ">
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">ทั้งหมด</option>
            <option value="draft">ร่าง</option>
            <option value="approved">อนุมัติแล้ว</option>
            <option value="voided">ยกเลิก</option>
          </select>
        </FilterField>
        <FilterField label="การจ่าย">
          <select className="input w-auto" value={paid} onChange={(e) => setPaid(e.target.value)}>
            <option value="">ทั้งหมด</option>
            <option value="false">ค้างจ่าย</option>
            <option value="true">จ่ายแล้ว</option>
          </select>
        </FilterField>
        <FilterField label="สาขา"><BranchSelect value={branchId} onChange={setBranchId} allowAll /></FilterField>
        <FilterField label="ค้นหา"><input className="input w-48" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ผู้ขาย / เลขที่ / รายการ" /></FilterField>
      </FilterBar>
      {list.isError && <p className="text-sm text-red-600">{errorMessage(list.error)}</p>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>เลขที่</th>
              <th>ผู้ขาย</th>
              <th>ใบกำกับภาษี</th>
              <th>สาขา</th>
              <th className="text-right">ยอดรวม</th>
              <th className="text-right">VAT</th>
              <th className="text-right">หัก ณ ที่จ่าย</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {list.isLoading && <EmptyRow colSpan={9} text="กำลังโหลด..." />}
            {!list.isLoading && items.length === 0 && <EmptyRow colSpan={9} />}
            {items.map((d) => (
              <tr key={d._id}>
                <td><DateText dateKey={d.dateKey} /></td>
                <td><Link className="link" href={`/accounting/expenses/${d._id}`}>{d.docNo ?? "(ร่าง)"}</Link></td>
                <td>{d.vendor.name}</td>
                <td className="text-zinc-500">{d.taxInvoiceNo}</td>
                <td className="text-zinc-500">{typeof d.branchId === "object" ? d.branchId.name : ""}</td>
                <td className="text-right"><Money value={d.total} /></td>
                <td className="text-right text-zinc-500"><Money value={d.vat} /></td>
                <td className="text-right text-zinc-500">{d.wht ? <Money value={d.wht} /> : ""}</td>
                <td>
                  <span className={DOC_STATUS[d.status].className}>{DOC_STATUS[d.status].text}</span>
                  {d.status === "approved" && !d.paid && <span className="badge-warn ml-1">ค้างจ่าย</span>}
                </td>
              </tr>
            ))}
          </tbody>
          {live.length > 0 && (
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={5}>รวม (ไม่รวมที่ยกเลิก)</td>
                <td className="text-right"><Money value={live.reduce((s, d) => s + d.total, 0)} /></td>
                <td className="text-right"><Money value={live.reduce((s, d) => s + d.vat, 0)} /></td>
                <td className="text-right"><Money value={live.reduce((s, d) => s + d.wht, 0)} /></td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}
