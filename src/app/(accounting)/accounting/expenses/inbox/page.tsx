"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { ActionError, DateText, Money } from "@/components/acct";
import { EmptyRow, PageHeader } from "@/components/ui";
import type { ExpenseDoc } from "../types";

interface Inbox {
  shopExpenses: { id: string; dateKey: string; branch?: { name: string }; category: string; description?: string; amount: number; vat: number; fromCashDrawer: boolean }[];
  purchases: { id: string; dateKey: string; branch?: { name: string }; supplier?: { name: string }; invoiceNo?: string; base: number; vat: number; total: number }[];
}

export default function ExpenseInboxPage() {
  const router = useRouter();
  const inbox = useQuery({ queryKey: ["acct-expense-inbox"], queryFn: () => apiFetch<Inbox>("/accounting/expenses/inbox") });
  const take = useMutation({
    mutationFn: (body: { type: "shop_expense" | "purchase"; id: string }) => apiFetch<{ item: ExpenseDoc }>("/accounting/expenses/from-source", { method: "POST", body }),
    onSuccess: (data) => router.push(`/accounting/expenses/${data.item._id}`),
  });
  const d = inbox.data;
  return (
    <>
      <Link href="/accounting/expenses" className="link">← ค่าใช้จ่าย</Link>
      <PageHeader title="รายการจากระบบร้าน" description="ค่าใช้จ่ายที่พนักงานบันทึกหน้าร้าน และใบรับสินค้าจากผู้ขายที่ยืนยันแล้ว — กด “ดึงเข้าบัญชี” เพื่อสร้างร่าง แล้วตรวจ/เติมเลขใบกำกับภาษีก่อนอนุมัติ" />
      <ActionError error={take.error} />
      <h2 className="font-semibold text-zinc-900">ค่าใช้จ่ายหน้าร้าน</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>วันที่</th><th>สาขา</th><th>หมวด</th><th>รายละเอียด</th><th className="text-right">จำนวนเงิน</th><th /></tr></thead>
          <tbody>
            {inbox.isLoading && <EmptyRow colSpan={6} text="กำลังโหลด..." />}
            {d && d.shopExpenses.length === 0 && <EmptyRow colSpan={6} text="ไม่มีรายการรอ" />}
            {d?.shopExpenses.map((e) => (
              <tr key={e.id}>
                <td><DateText dateKey={e.dateKey} /></td>
                <td>{e.branch?.name}</td>
                <td>{e.category}{e.fromCashDrawer && <span className="badge-muted ml-1">จ่ายจากลิ้นชัก</span>}</td>
                <td className="text-zinc-600">{e.description}</td>
                <td className="text-right"><Money value={e.amount} /></td>
                <td className="text-right"><button className="btn-secondary btn-sm" disabled={take.isPending} aria-busy={take.isPending} onClick={() => take.mutate({ type: "shop_expense", id: e.id })}>ดึงเข้าบัญชี</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="font-semibold text-zinc-900">ซื้อสินค้าเข้าสต็อก</h2>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>วันที่</th><th>สาขา</th><th>ผู้ขาย</th><th>เลขที่ใบส่งของ</th><th className="text-right">ก่อน VAT</th><th className="text-right">VAT</th><th className="text-right">รวม</th><th /></tr></thead>
          <tbody>
            {d && d.purchases.length === 0 && <EmptyRow colSpan={8} text="ไม่มีรายการรอ" />}
            {d?.purchases.map((p) => (
              <tr key={p.id}>
                <td><DateText dateKey={p.dateKey} /></td>
                <td>{p.branch?.name}</td>
                <td>{p.supplier?.name}</td>
                <td className="text-zinc-600">{p.invoiceNo}</td>
                <td className="text-right"><Money value={p.base} /></td>
                <td className="text-right"><Money value={p.vat} /></td>
                <td className="text-right"><Money value={p.total} /></td>
                <td className="text-right"><button className="btn-secondary btn-sm" disabled={take.isPending} aria-busy={take.isPending} onClick={() => take.mutate({ type: "purchase", id: p.id })}>ดึงเข้าบัญชี</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
