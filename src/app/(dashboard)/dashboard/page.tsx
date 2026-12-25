"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { formatMoney } from "@/lib/format";
import { PageHeader, errorMessage } from "@/components/ui";
import { KpiCard, ShareBars } from "@/components/report";
import type { Branch } from "@/lib/types";

interface BranchDashboard {
  branch: Branch;
  summary: {
    saleCount: number;
    orderCount: number;
    storeSales: number;
    onlineSales: number;
    grossSales: number;
    discountTotal: number;
    refundTotal: number;
    netTotal: number;
    cash: number;
    transfer: number;
  };
  shiftStatus: "selling" | "pending_review" | "not_opened";
  dailySaleClosed: boolean;
  pendingOnlineOrders: number;
  pendingTransfers: number;
  lowStockCount: number;
}

const SHIFT: Record<BranchDashboard["shiftStatus"], { label: string; className: string }> = {
  selling: { label: "กำลังขาย", className: "badge-primary" },
  pending_review: { label: "ปิดกะ รออนุมัติ", className: "badge-warn" },
  not_opened: { label: "ยังไม่เปิดกะ", className: "badge-muted" },
};

export default function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiFetch<{ branches: BranchDashboard[] }>("/dashboard"),
    refetchInterval: 30_000,
  });

  const branches = data?.branches ?? [];
  const sum = (pick: (b: BranchDashboard) => number) => branches.reduce((s, b) => s + pick(b), 0);
  const today = new Date().toLocaleDateString("th-TH", { dateStyle: "full" });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="แดชบอร์ดวันนี้" description={today} />
      {isLoading && <p className="text-sm text-zinc-500">กำลังโหลด...</p>}
      {error && <p className="error-text">{errorMessage(error)}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <KpiCard label="ยอดขายสุทธิ" value={formatMoney(sum((b) => b.summary.netTotal))} unit="บาท" icon="reports" />
            <KpiCard label="บิลหน้าร้าน" value={sum((b) => b.summary.saleCount).toLocaleString()} unit="บิล" icon="expense" tone="blue" />
            <KpiCard label="ออนไลน์รอดำเนินการ" value={sum((b) => b.pendingOnlineOrders).toLocaleString()} unit="รายการ" icon="online" tone="amber" />
            <KpiCard label="สินค้าใกล้หมด/หมด" value={sum((b) => b.lowStockCount).toLocaleString()} unit="รายการ" icon="stock" tone="red" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {branches.map((b) => (
              <BranchCard key={b.branch._id} data={b} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function BranchCard({ data: { branch, summary, shiftStatus, dailySaleClosed, pendingOnlineOrders, pendingTransfers, lowStockCount } }: { data: BranchDashboard }) {
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-zinc-900">{branch.name}</h2>
        <div className="flex items-center gap-2">
          <span className={SHIFT[shiftStatus].className}>{SHIFT[shiftStatus].label}</span>
          {dailySaleClosed && <span className="badge-muted">ปิดยอดประจำวันแล้ว</span>}
        </div>
      </div>

      <p className="mt-3 text-3xl font-bold text-zinc-900">
        {formatMoney(summary.netTotal)} <span className="text-sm font-normal text-zinc-500">บาท จาก {summary.saleCount} บิล</span>
      </p>

      <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        <div>
          <p className="mb-3 text-xs font-semibold text-zinc-500">รับเงินหน้าร้าน</p>
          <ShareBars
            items={[
              { label: "เงินสด", value: summary.cash },
              { label: "โอน / อื่นๆ", value: summary.transfer },
            ]}
            format={formatMoney}
          />
        </div>
        <dl className="text-sm">
          <Line label="หน้าร้าน" value={formatMoney(summary.storeSales)} />
          <Line label="ออนไลน์" value={formatMoney(summary.onlineSales)} />
          <Line label="ส่วนลด (หักแล้ว)" value={formatMoney(summary.discountTotal)} />
          <Line label="คืนเงิน" value={formatMoney(summary.refundTotal)} />
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-zinc-100 pt-3 text-sm">
        <Todo href="/online-orders" label="ออนไลน์รอ" count={pendingOnlineOrders} />
        <Todo href="/transfers" label="โอนสต๊อกค้างรับ" count={pendingTransfers} />
        <Todo href="/stock" label="ใกล้หมด/หมด" count={lowStockCount} />
      </div>
    </section>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-zinc-600">{label}</dt>
      <dd className="font-medium text-zinc-900 tabular-nums">{value}</dd>
    </div>
  );
}

function Todo({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <Link href={href} className="text-zinc-600 hover:text-primary-700">
      {label} <span className={`font-semibold tabular-nums ${count > 0 ? "text-amber-700" : "text-zinc-400"}`}>{count.toLocaleString()}</span>
    </Link>
  );
}
