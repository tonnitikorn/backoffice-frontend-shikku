"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bangkokToday, downloadCsv, thaiDate, thaiPeriod, useAcctSettings } from "@/lib/acct";
import { ActionError, DateText, FilterBar, FilterField, Money } from "@/components/acct";
import { EmptyRow, PageHeader, Tabs, errorMessage } from "@/components/ui";

type Tab = "pp30" | "pnd3" | "pnd53" | "pnd1" | "sso";
const prevMonth = () => {
  const [y, m] = bangkokToday().split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

export default function TaxPage() {
  const [tab, setTab] = useState<Tab>("pp30");
  const [period, setPeriod] = useState(prevMonth());
  const settings = useAcctSettings();
  return (
    <>
      <PageHeader title="ภาษีและนำส่งรายเดือน" description="ยื่นภายในวันที่ 7 (ภ.ง.ด.) / 15 (ภ.พ.30, สปส.) ของเดือนถัดไป — ยื่นออนไลน์ขยายได้ถึงวันที่ 15/23 · ตัวเลขทั้งหมดควรให้ผู้ทำบัญชีตรวจก่อนยื่น" />
      <Tabs value={tab} onChange={setTab} items={[{ key: "pp30", label: "ภ.พ.30 (VAT)" }, { key: "pnd3", label: "ภ.ง.ด.3" }, { key: "pnd53", label: "ภ.ง.ด.53" }, { key: "pnd1", label: "ภ.ง.ด.1" }, { key: "sso", label: "สปส.1-10" }]} />
      <FilterBar>
        <FilterField label="เดือนภาษี"><input type="month" className="input w-auto" value={period} onChange={(e) => setPeriod(e.target.value)} /></FilterField>
        <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์</button>
      </FilterBar>
      <div className="hidden print:block">
        <b>{settings.data?.company.name}</b> เลขประจำตัวผู้เสียภาษี {settings.data?.company.taxId} · เดือนภาษี {thaiPeriod(period)}
      </div>
      {tab === "pp30" && <Pp30 period={period} />}
      {(tab === "pnd3" || tab === "pnd53") && <WhtReturn form={tab} period={period} />}
      {tab === "pnd1" && <Pnd1 period={period} />}
      {tab === "sso" && <Sso period={period} />}
    </>
  );
}

interface VatRow { no: number; dateKey: string; docNo: string; taxInvoiceNo?: string; customer?: string; vendor?: string; taxId: string; branchCode: string; base: number; vat: number; voided?: boolean }

function Pp30({ period }: { period: string }) {
  const sum = useQuery({ queryKey: ["acct-pp30", period], queryFn: () => apiFetch<{ salesBase: number; outputVat: number; purchaseBase: number; inputVat: number; net: number; payable: number; credit: number }>("/accounting/reports/pp30", { query: { period } }) });
  const out = useQuery({ queryKey: ["acct-output-vat", period], queryFn: () => apiFetch<{ rows: VatRow[]; totals: { base: number; vat: number } }>("/accounting/reports/output-vat", { query: { period } }) });
  const inp = useQuery({ queryKey: ["acct-input-vat", period], queryFn: () => apiFetch<{ rows: VatRow[]; totals: { base: number; vat: number } }>("/accounting/reports/input-vat", { query: { period } }) });
  const s = sum.data;
  const csv = (name: string, rows: VatRow[], who: "customer" | "vendor") =>
    downloadCsv(`${name}-${period}.csv`, [["ลำดับ", "วันที่", "เลขที่ใบกำกับ", who === "customer" ? "ชื่อผู้ซื้อ" : "ชื่อผู้ขาย", "เลขผู้เสียภาษี", "สาขา", "มูลค่าสินค้า/บริการ", "ภาษี"], ...rows.map((r) => [r.no, r.dateKey, r.taxInvoiceNo ?? r.docNo, r[who] ?? "", r.taxId, r.branchCode, (r.base / 100).toFixed(2), (r.vat / 100).toFixed(2)])]);
  return (
    <>
      {sum.isError && <p className="text-sm text-red-600">{errorMessage(sum.error)}</p>}
      {s && (
        <div className="card grid gap-x-8 gap-y-2 p-5 sm:grid-cols-2">
          <div>ยอดขายที่ต้องเสียภาษี <b className="float-right"><Money value={s.salesBase} /></b></div>
          <div>ภาษีขาย <b className="float-right"><Money value={s.outputVat} /></b></div>
          <div>ยอดซื้อที่มีสิทธิ์นำภาษีซื้อมาหัก <b className="float-right"><Money value={s.purchaseBase} /></b></div>
          <div>ภาษีซื้อ <b className="float-right"><Money value={s.inputVat} /></b></div>
          <div className="border-t pt-2 text-base sm:col-span-2">{s.net >= 0 ? "ภาษีที่ต้องชำระ" : "ภาษีที่ชำระเกิน (ยกไป/ขอคืน)"} <b className="float-right"><Money value={Math.abs(s.net)} /></b></div>
        </div>
      )}
      <div className="flex items-center justify-between"><h2 className="font-semibold">รายงานภาษีขาย</h2><button className="btn-secondary btn-sm print:hidden" onClick={() => csv("output-vat", out.data?.rows ?? [], "customer")}>CSV</button></div>
      <VatTable rows={out.data?.rows} who="customer" totals={out.data?.totals} />
      <div className="flex items-center justify-between"><h2 className="font-semibold">รายงานภาษีซื้อ</h2><button className="btn-secondary btn-sm print:hidden" onClick={() => csv("input-vat", inp.data?.rows ?? [], "vendor")}>CSV</button></div>
      <VatTable rows={inp.data?.rows} who="vendor" totals={inp.data?.totals} />
    </>
  );
}

function VatTable({ rows, who, totals }: { rows?: VatRow[]; who: "customer" | "vendor"; totals?: { base: number; vat: number } }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr><th>#</th><th>วันที่</th><th>เลขที่</th><th>{who === "customer" ? "ผู้ซื้อ" : "ผู้ขาย"}</th><th>เลขผู้เสียภาษี</th><th>สาขา</th><th className="text-right">มูลค่า</th><th className="text-right">VAT</th></tr></thead>
        <tbody>
          {rows?.length === 0 && <EmptyRow colSpan={8} />}
          {rows?.map((r) => (
            <tr key={r.no} className={r.voided ? "text-zinc-400" : ""}>
              <td>{r.no}</td>
              <td><DateText dateKey={r.dateKey} /></td>
              <td>{r.taxInvoiceNo ?? r.docNo}{r.voided && " (ยกเลิก)"}</td>
              <td>{r[who]}</td>
              <td>{r.taxId}</td>
              <td>{r.branchCode}</td>
              <td className="text-right"><Money value={r.base} /></td>
              <td className="text-right"><Money value={r.vat} /></td>
            </tr>
          ))}
        </tbody>
        {totals && <tfoot><tr className="font-semibold"><td colSpan={6}>รวม</td><td className="text-right"><Money value={totals.base} /></td><td className="text-right"><Money value={totals.vat} /></td></tr></tfoot>}
      </table>
    </div>
  );
}

function WhtReturn({ form, period }: { form: "pnd3" | "pnd53"; period: string }) {
  const q = useQuery({ queryKey: ["acct-wht-return", form, period], queryFn: () => apiFetch<{ rows: { no: number; certNo: string; dateKey: string; payee: string; taxId: string; address: string; incomeType: string; rate: number; amount: number; tax: number }[]; totals: { count: number; amount: number; tax: number } }>("/accounting/reports/wht", { query: { form, period } }) });
  const d = q.data;
  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-600">ใบแนบ {form === "pnd3" ? "ภ.ง.ด.3 (บุคคลธรรมดา)" : "ภ.ง.ด.53 (นิติบุคคล)"} · {d?.totals.count ?? 0} ราย · เงินได้ <Money value={d?.totals.amount ?? 0} /> · ภาษี <b><Money value={d?.totals.tax ?? 0} /></b></p>
        <button className="btn-secondary btn-sm print:hidden" onClick={() => d && downloadCsv(`${form}-${period}.csv`, [["ลำดับ", "เลขผู้เสียภาษี", "ชื่อ", "ที่อยู่", "วันที่จ่าย", "ประเภทเงินได้", "อัตรา%", "จำนวนเงิน", "ภาษี", "เงื่อนไข"], ...d.rows.map((r) => [r.no, r.taxId, r.payee, r.address, r.dateKey, r.incomeType, r.rate, (r.amount / 100).toFixed(2), (r.tax / 100).toFixed(2), 1])])}>CSV</button>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>#</th><th>เลขผู้เสียภาษี</th><th>ชื่อผู้มีเงินได้</th><th>วันที่จ่าย</th><th>ประเภทเงินได้</th><th className="text-right">อัตรา</th><th className="text-right">จำนวนเงิน</th><th className="text-right">ภาษี</th><th>50 ทวิ</th></tr></thead>
          <tbody>
            {d?.rows.length === 0 && <EmptyRow colSpan={9} />}
            {d?.rows.map((r) => (
              <tr key={r.no}><td>{r.no}</td><td>{r.taxId}</td><td>{r.payee}</td><td><DateText dateKey={r.dateKey} /></td><td>{r.incomeType}</td><td className="text-right">{r.rate}%</td><td className="text-right"><Money value={r.amount} /></td><td className="text-right"><Money value={r.tax} /></td><td className="text-zinc-500">{r.certNo}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Pnd1({ period }: { period: string }) {
  const q = useQuery({ queryKey: ["acct-pnd1", period], queryFn: () => apiFetch<{ run: { _id: string; docNo?: string } | null; rows: { no: number; nationalId: string; name: string; payDateKey: string; income: number; tax: number }[]; totals: { count: number; income: number; tax: number } }>("/accounting/reports/pnd1", { query: { period } }) });
  const [year, setYear] = useState(String(Number(bangkokToday().slice(0, 4)) - 1));
  const annual = useMutation({ mutationFn: () => apiFetch<{ items: unknown[] }>("/accounting/payroll/annual-certificates", { method: "POST", body: { year } }) });
  const d = q.data;
  return (
    <>
      {q.isError && <p className="text-sm text-red-600">{errorMessage(q.error)}</p>}
      {d && !d.run && <p className="text-sm text-zinc-500">ยังไม่มีรอบเงินเดือนที่อนุมัติในเดือนนี้</p>}
      <div className="flex items-center justify-between">
        <p className="text-sm text-zinc-600">{d?.totals.count ?? 0} ราย · เงินได้ <Money value={d?.totals.income ?? 0} /> · ภาษี <b><Money value={d?.totals.tax ?? 0} /></b> {d?.run && <Link className="link ml-2" href={`/accounting/payroll/${d.run._id}`}>{d.run.docNo ?? "รอบเงินเดือน"}</Link>}</p>
        <button className="btn-secondary btn-sm print:hidden" onClick={() => d && downloadCsv(`pnd1-${period}.csv`, [["ลำดับ", "เลขประจำตัวประชาชน", "ชื่อ", "วันที่จ่าย", "เงินได้", "ภาษี", "เงื่อนไข"], ...d.rows.map((r) => [r.no, r.nationalId, r.name, r.payDateKey, (r.income / 100).toFixed(2), (r.tax / 100).toFixed(2), 1])])}>CSV</button>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>#</th><th>เลขประจำตัวประชาชน</th><th>ชื่อ</th><th>วันที่จ่าย</th><th className="text-right">เงินได้</th><th className="text-right">ภาษี</th></tr></thead>
          <tbody>
            {d?.rows.length === 0 && <EmptyRow colSpan={6} />}
            {d?.rows.map((r) => <tr key={r.no}><td>{r.no}</td><td>{r.nationalId || <span className="text-red-600">ไม่มี</span>}</td><td>{r.name}</td><td>{thaiDate(r.payDateKey, true)}</td><td className="text-right"><Money value={r.income} /></td><td className="text-right"><Money value={r.tax} /></td></tr>)}
          </tbody>
        </table>
      </div>
      <div className="card flex flex-wrap items-end gap-3 p-4 print:hidden">
        <div className="flex-1 text-sm text-zinc-600">สิ้นปี: ออก 50 ทวิ ประจำปีให้พนักงานทุกคน (ใช้ยื่น ภ.ง.ด.91 และประกอบ ภ.ง.ด.1ก)</div>
        <input className="input w-24" value={year} onChange={(e) => setYear(e.target.value)} />
        <button className="btn-secondary btn-sm" disabled={annual.isPending} aria-busy={annual.isPending} onClick={() => annual.mutate()}>ออก 50 ทวิ ประจำปี</button>
        {annual.data && <span className="text-sm text-zinc-600">ออกแล้ว {annual.data.items.length} ใบ — ดูที่ <Link className="link" href="/accounting/wht">50 ทวิ</Link></span>}
        <ActionError error={annual.error} />
      </div>
    </>
  );
}

function Sso({ period }: { period: string }) {
  const q = useQuery({ queryKey: ["acct-sso", period], queryFn: () => apiFetch<{ rows: { no: number; nationalId: string; name: string; wage: number; contribution: number }[]; totals: { count: number; wage: number; employee: number; employer: number; total: number } }>("/accounting/reports/sso", { query: { period } }) });
  const d = q.data;
  return (
    <>
      {d && (
        <div className="card grid gap-2 p-5 sm:grid-cols-4">
          <div>ผู้ประกันตน <b className="float-right">{d.totals.count} คน</b></div>
          <div>ค่าจ้างรวม <b className="float-right"><Money value={d.totals.wage} /></b></div>
          <div>ลูกจ้าง + นายจ้าง <b className="float-right"><Money value={d.totals.employee} /> + <Money value={d.totals.employer} /></b></div>
          <div>รวมนำส่ง <b className="float-right"><Money value={d.totals.total} /></b></div>
        </div>
      )}
      <div className="flex justify-end"><button className="btn-secondary btn-sm print:hidden" onClick={() => d && downloadCsv(`sso-${period}.csv`, [["ลำดับ", "เลขประจำตัวประชาชน", "ชื่อ", "ค่าจ้าง", "เงินสมทบ"], ...d.rows.map((r) => [r.no, r.nationalId, r.name, (r.wage / 100).toFixed(2), (r.contribution / 100).toFixed(2)])])}>CSV</button></div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>#</th><th>เลขประจำตัวประชาชน</th><th>ชื่อ</th><th className="text-right">ค่าจ้าง</th><th className="text-right">เงินสมทบลูกจ้าง</th></tr></thead>
          <tbody>
            {d?.rows.length === 0 && <EmptyRow colSpan={5} />}
            {d?.rows.map((r) => <tr key={r.no}><td>{r.no}</td><td>{r.nationalId}</td><td>{r.name}</td><td className="text-right"><Money value={r.wage} /></td><td className="text-right"><Money value={r.contribution} /></td></tr>)}
          </tbody>
        </table>
      </div>
    </>
  );
}
