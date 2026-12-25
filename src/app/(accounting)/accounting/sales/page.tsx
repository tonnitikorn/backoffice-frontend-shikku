"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { DOC_STATUS, SALES_DOC_LABEL, bangkokToday } from "@/lib/acct";
import { ActionError, BranchSelect, DateText, FilterBar, FilterField, Money } from "@/components/acct";
import { EmptyRow, PageHeader, errorMessage } from "@/components/ui";
import type { SalesDoc } from "./types";

export default function SalesDocsPage() {
  const today = bangkokToday();
  const [docType, setDocType] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [branchId, setBranchId] = useState("");
  const [daily, setDaily] = useState(false);
  const [q, setQ] = useState("");

  const list = useQuery({
    queryKey: ["acct-sales", docType, status, from, to, branchId, daily, q],
    queryFn: () => apiFetch<{ items: SalesDoc[] }>("/accounting/sales-docs", { query: { docType, status, from, to, branchId, q, daily: daily ? undefined : "false" } }),
  });
  const items = list.data?.items ?? [];
  const qc = useQueryClient();
  const postDaily = useMutation({
    mutationFn: () => apiFetch<{ posted: string[]; skipped: { dateKey: string; reason: string }[] }>("/accounting/daily-summary/post-range", { method: "POST", body: { from, to, branchId: branchId || undefined } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["acct-sales"] });
      setDaily(true);
    },
  });
  const total = items.filter((d) => d.status === "issued").reduce((s, d) => s + (d.docType === "credit_note" ? -d.total : d.docType === "quotation" ? 0 : d.total), 0);

  return (
    <>
      <PageHeader
        title="เอกสารขาย"
        description="ใบเสนอราคา · ใบแจ้งหนี้/ใบกำกับภาษี · ใบเสร็จรับเงิน/ใบกำกับภาษีเต็มรูป · ใบลดหนี้"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link className="btn-secondary btn-sm" href="/accounting/sales/new/quotation">+ ใบเสนอราคา</Link>
            <Link className="btn-secondary btn-sm" href="/accounting/sales/new/invoice">+ ใบแจ้งหนี้</Link>
            <Link className="btn-primary btn-sm" href="/accounting/sales/new/receipt">+ ใบเสร็จ/ใบกำกับภาษี</Link>
          </div>
        }
      />
      <FilterBar>
        <FilterField label="ประเภท">
          <select className="input w-auto" value={docType} onChange={(e) => setDocType(e.target.value)}>
            <option value="">ทั้งหมด</option>
            {Object.entries(SALES_DOC_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </FilterField>
        <FilterField label="สถานะ">
          <select className="input w-auto" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">ทั้งหมด</option>
            <option value="draft">ร่าง</option>
            <option value="issued">ออกแล้ว</option>
            <option value="voided">ยกเลิก</option>
          </select>
        </FilterField>
        <FilterField label="ตั้งแต่"><input type="date" className="input w-auto" value={from} onChange={(e) => setFrom(e.target.value)} /></FilterField>
        <FilterField label="ถึง"><input type="date" className="input w-auto" value={to} onChange={(e) => setTo(e.target.value)} /></FilterField>
        <FilterField label="สาขา"><BranchSelect value={branchId} onChange={setBranchId} allowAll /></FilterField>
        <FilterField label="ค้นหา"><input className="input w-48" placeholder="เลขที่ / ลูกค้า" value={q} onChange={(e) => setQ(e.target.value)} /></FilterField>
        <label className="flex min-h-10 items-center gap-2 text-sm text-zinc-600">
          <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={daily} onChange={(e) => setDaily(e.target.checked)} />
          รวมใบเสร็จรายวันจากหน้าร้าน
        </label>
        <button className="btn-secondary btn-sm" disabled={postDaily.isPending} aria-busy={postDaily.isPending} onClick={() => postDaily.mutate()} title="ออกใบเสร็จ/ใบกำกับภาษีวันละ 1 ใบต่อสาขา จากยอดหน้าร้านที่ปิดกะครบแล้ว ในช่วงวันที่ที่เลือก">
          {postDaily.isPending ? "กำลังลงบัญชี..." : "ลงบัญชียอดขายหน้าร้านช่วงนี้"}
        </button>
      </FilterBar>
      <ActionError error={postDaily.error} />
      {postDaily.data && (
        <p className="text-sm text-zinc-600">
          ออกใบเสร็จรายวัน {postDaily.data.posted.length} ใบ
          {postDaily.data.skipped.filter((x) => x.reason !== "empty" && x.reason !== "exported").length > 0 &&
            ` · ข้าม ${postDaily.data.skipped.filter((x) => x.reason !== "empty" && x.reason !== "exported").map((x) => `${x.dateKey} (${x.reason})`).join(", ")}`}
        </p>
      )}
      {list.isError && <p className="text-sm text-red-600">{errorMessage(list.error)}</p>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>วันที่</th>
              <th>เลขที่</th>
              <th>ประเภท</th>
              <th>ลูกค้า</th>
              <th>สาขา</th>
              <th className="text-right">ยอดรวม</th>
              <th className="text-right">ค้างรับ</th>
              <th>สถานะ</th>
            </tr>
          </thead>
          <tbody>
            {list.isLoading && <EmptyRow colSpan={8} text="กำลังโหลด..." />}
            {!list.isLoading && items.length === 0 && <EmptyRow colSpan={8} />}
            {items.map((d) => (
              <tr key={d._id}>
                <td><DateText dateKey={d.dateKey} /></td>
                <td>
                  <Link className="link" href={`/accounting/sales/${d._id}`}>{d.docNo ?? "(ร่าง)"}</Link>
                </td>
                <td className="text-zinc-600">{SALES_DOC_LABEL[d.docType]}{d.source && <span className="badge-muted ml-1">หน้าร้าน</span>}</td>
                <td>{d.customer.name}</td>
                <td className="text-zinc-500">{typeof d.branchId === "object" ? d.branchId.name : ""}</td>
                <td className="text-right"><Money value={d.docType === "credit_note" ? -d.total : d.total} /></td>
                <td className="text-right">{d.docType === "invoice" && d.status === "issued" ? <Money value={d.total - d.paidTotal} /> : ""}</td>
                <td><span className={DOC_STATUS[d.status].className}>{DOC_STATUS[d.status].text}</span></td>
              </tr>
            ))}
          </tbody>
          {items.length > 0 && (
            <tfoot>
              <tr className="font-semibold">
                <td colSpan={5}>รวมเอกสารที่ออกแล้ว (ไม่รวมใบเสนอราคา)</td>
                <td className="text-right"><Money value={total} /></td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}
