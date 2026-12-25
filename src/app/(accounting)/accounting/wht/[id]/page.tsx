"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bahtText, thaiDate, useAcctSettings } from "@/lib/acct";
import { Money } from "@/components/acct";
import { errorMessage } from "@/components/ui";
import type { WhtCert } from "../../expenses/types";

const ROWS: [number, string][] = [
  [1, "1. เงินเดือน ค่าจ้าง เบี้ยเลี้ยง โบนัส ฯลฯ ตามมาตรา 40 (1)"],
  [2, "2. ค่าธรรมเนียม ค่านายหน้า ฯลฯ ตามมาตรา 40 (2)"],
  [3, "3. ค่าแห่งลิขสิทธิ์ ฯลฯ ตามมาตรา 40 (3)"],
  [4, "4. ดอกเบี้ย เงินปันผล ฯลฯ ตามมาตรา 40 (4)"],
  [5, "5. การจ่ายเงินได้ที่ต้องหักภาษี ณ ที่จ่าย ตามคำสั่งกรมสรรพากรที่ออกตามมาตรา 3 เตรส (ค่าเช่า ค่าบริการ ค่าจ้างทำของ ค่าโฆษณา ค่าขนส่ง ฯลฯ)"],
  [6, "6. อื่น ๆ (ระบุ)"],
];
const FORMS: [string, string][] = [
  ["pnd1a", "(1) ภ.ง.ด.1ก"],
  ["pnd1", "(2) ภ.ง.ด.1ก พิเศษ"],
  ["pnd2", "(3) ภ.ง.ด.2"],
  ["pnd3", "(4) ภ.ง.ด.3"],
  ["pnd2a", "(5) ภ.ง.ด.2ก"],
  ["pnd3a", "(6) ภ.ง.ด.3ก"],
  ["pnd53", "(7) ภ.ง.ด.53"],
];

function Box({ on }: { on: boolean }) {
  return <span className="mr-1 inline-flex h-3.5 w-3.5 items-center justify-center border border-zinc-700 align-middle text-[10px] leading-none">{on ? "✓" : ""}</span>;
}

export default function WhtCertificatePage() {
  const { id } = useParams<{ id: string }>();
  const settings = useAcctSettings();
  const q = useQuery({ queryKey: ["acct-wht-cert", id], queryFn: () => apiFetch<{ item: WhtCert }>(`/accounting/wht-certificates/${id}`) });
  const c = q.data?.item;
  if (q.isLoading) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  if (!c) return <p className="text-sm text-red-600">{errorMessage(q.error)}</p>;
  const company = settings.data?.company;
  // Annual payroll certificates go with ภ.ง.ด.1ก; monthly ones with ภ.ง.ด.1ก พิเศษ is not used here.
  const formKey = c.form === "pnd1" ? (c.sourceType === "payroll_annual" ? "pnd1a" : "pnd1") : c.form;
  const byRow = new Map<number, WhtCert["items"]>();
  c.items.forEach((it) => byRow.set(it.row, [...(byRow.get(it.row) ?? []), it]));

  return (
    <>
      <div className="flex items-center justify-between gap-3 print:hidden">
        <Link href="/accounting/wht" className="link">← 50 ทวิ</Link>
        <button className="btn-secondary btn-sm" onClick={() => window.print()}>พิมพ์ / PDF</button>
      </div>
      {c.status === "voided" && <p className="text-sm text-red-600">ใบนี้ถูกยกเลิก</p>}
      {["ฉบับที่ 1 (สำหรับผู้ถูกหักภาษี ณ ที่จ่าย ใช้แนบพร้อมกับแบบแสดงรายการภาษี)", "ฉบับที่ 2 (สำหรับผู้ถูกหักภาษี ณ ที่จ่าย เก็บไว้เป็นหลักฐาน)"].map((copy) => (
        <div key={copy} className="print-doc mx-auto w-full max-w-[210mm] bg-white p-8 text-[12px] leading-snug text-zinc-900 shadow-sm ring-1 ring-zinc-200 print:p-0 print:shadow-none print:ring-0">
          <div className="text-zinc-600">{copy}</div>
          <div className="mt-1 flex items-start justify-between">
            <div className="text-center text-base font-bold">หนังสือรับรองการหักภาษี ณ ที่จ่าย<div className="text-xs font-normal">ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร</div></div>
            <div>เลขที่ <b>{c.docNo}</b></div>
          </div>
          <div className="mt-3 rounded border border-zinc-500 p-2">
            <div className="flex justify-between"><b>ผู้มีหน้าที่หักภาษี ณ ที่จ่าย :</b><span>เลขประจำตัวผู้เสียภาษีอากร <b className="tracking-wider">{company?.taxId}</b></span></div>
            <div>ชื่อ {company?.name}</div>
            <div>ที่อยู่ {company?.address}</div>
          </div>
          <div className="mt-2 rounded border border-zinc-500 p-2">
            <div className="flex justify-between"><b>ผู้ถูกหักภาษี ณ ที่จ่าย :</b><span>เลขประจำตัวผู้เสียภาษีอากร <b className="tracking-wider">{c.payee.taxId || "-"}</b></span></div>
            <div>ชื่อ {c.payee.name}</div>
            <div>ที่อยู่ {c.payee.address || "-"}</div>
            <div className="mt-1 flex flex-wrap gap-x-4">
              {FORMS.map(([k, label]) => <span key={k}><Box on={formKey === k} />{label}</span>)}
            </div>
          </div>
          <table className="mt-2 w-full border-collapse border border-zinc-500">
            <thead>
              <tr className="bg-zinc-50">
                <th className="border border-zinc-500 p-1 text-left">ประเภทเงินได้พึงประเมินที่จ่าย</th>
                <th className="w-24 border border-zinc-500 p-1">วัน เดือน ปี ที่จ่าย</th>
                <th className="w-28 border border-zinc-500 p-1 text-right">จำนวนเงินที่จ่าย</th>
                <th className="w-28 border border-zinc-500 p-1 text-right">ภาษีที่หักและนำส่งไว้</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([row, label]) => {
                const items = byRow.get(row) ?? [];
                return (
                  <tr key={row} className="align-top">
                    <td className="border border-zinc-500 p-1">{label}{row === 6 && items.length > 0 && ` ${items.map((i) => i.description).join(", ")}`}{row === 5 && items.length > 0 && <div className="text-zinc-600">({items.map((i) => i.description).join(", ")})</div>}</td>
                    <td className="border border-zinc-500 p-1 text-center">{items.map((i) => <div key={i.dateKey + i.description}>{thaiDate(i.dateKey, true)}</div>)}</td>
                    <td className="border border-zinc-500 p-1 text-right">{items.map((i, k) => <div key={k}><Money value={i.amount} /></div>)}</td>
                    <td className="border border-zinc-500 p-1 text-right">{items.map((i, k) => <div key={k}><Money value={i.tax} /></div>)}</td>
                  </tr>
                );
              })}
              <tr className="font-bold">
                <td className="border border-zinc-500 p-1 text-right" colSpan={2}>รวมเงินที่จ่ายและภาษีที่หักนำส่ง</td>
                <td className="border border-zinc-500 p-1 text-right"><Money value={c.totalAmount} /></td>
                <td className="border border-zinc-500 p-1 text-right"><Money value={c.totalTax} /></td>
              </tr>
            </tbody>
          </table>
          <div className="mt-2 rounded bg-zinc-100 p-1.5">รวมเงินภาษีที่หักนำส่ง (ตัวอักษร) <b>{bahtText(c.totalTax)}</b></div>
          <div className="mt-2">
            ผู้จ่ายเงิน <Box on={c.payerCondition === 1} />(1) หัก ณ ที่จ่าย <Box on={c.payerCondition === 2} />(2) ออกให้ตลอดไป <Box on={c.payerCondition === 3} />(3) ออกให้ครั้งเดียว <Box on={false} />(4) อื่น ๆ
          </div>
          <div className="mt-6 grid grid-cols-2 gap-6">
            <div className="text-zinc-600">คำเตือน ผู้มีหน้าที่ออกหนังสือรับรองการหักภาษี ณ ที่จ่าย ฝ่าฝืนไม่ปฏิบัติตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร ต้องรับโทษทางอาญาตามมาตรา 35 แห่งประมวลรัษฎากร</div>
            <div className="text-center">
              ขอรับรองว่าข้อความและตัวเลขดังกล่าวข้างต้นถูกต้องตรงกับความจริงทุกประการ
              <div className="mx-auto mt-8 w-4/5 border-b border-dotted border-zinc-500" />
              <div>ผู้จ่ายเงิน</div>
              <div>{thaiDate(c.dateKey)}</div>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}
