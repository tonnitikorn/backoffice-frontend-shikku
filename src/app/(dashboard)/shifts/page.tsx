"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { useEffectiveBranchId, useReleaseWorkBranch } from "@/lib/useEffectiveBranch";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { EmptyRow, Modal, Notice, PageHeader, Tabs, TextField, errorMessage } from "@/components/ui";
import type { Branch } from "@/lib/types";
import { ApprovedShiftsPanel } from "./approved-report";
import { CloseShiftPanel } from "@/components/CloseShift";
import { SchedulePanel, type ScheduleEntry } from "@/components/ShiftSchedule";
import { BranchChangeRequests, useBranchChangeRequests } from "@/components/ShiftBranchChange";
import { SaveShiftImagesButton } from "@/components/SaveShiftImages";
import { ShiftSummaryModal } from "@/components/ShiftStock";

interface ShiftSessionRow {
  _id: string;
  branchId: Branch;
  userId: { name: string };
  openedAt: string;
  openingFloat: number;
  status: string;
  cashVariance?: number;
}

type TabKey = "my" | "close" | "pending" | "approved" | "schedule";

export default function ShiftsPage() {
  const role = useAuthStore((s) => s.user?.role);
  const [tab, setTab] = useState<TabKey>("my");
  const waiting = useBranchChangeRequests().data?.items.length ?? 0;

  const items: { key: TabKey; label: string }[] = [
    { key: "my", label: "กะของฉัน" },
    { key: "close", label: "กะปัจจุบัน / ปิดกะ" },
  ];
  if (role === "admin" || role === "branch_manager") items.push({ key: "pending", label: waiting > 0 ? `รออนุมัติ (${waiting})` : "รออนุมัติ" });
  // The owner's report; the backend refuses other roles too.
  if (role === "admin") items.push({ key: "approved", label: "รายงานกะที่อนุมัติแล้ว" }, { key: "schedule", label: "จัดตารางกะ" });

  return (
    <>
      <PageHeader title="กะและปิดยอด" description="ตารางกะ การปิดกะ และการอนุมัติยอด" />
      <Tabs value={tab} onChange={setTab} items={items} />
      {tab === "my" && <MySchedulePanel />}
      {tab === "close" && <CloseShiftTab />}
      {tab === "pending" && <PendingPanel />}
      {tab === "approved" && role === "admin" && <ApprovedShiftsPanel />}
      {tab === "schedule" && <SchedulePanel />}
    </>
  );
}

function MySchedulePanel() {
  const query = useQuery({
    queryKey: ["my-schedule"],
    queryFn: () => {
      const now = new Date();
      return apiFetch<{ items: ScheduleEntry[] }>("/shifts/schedule/mine", { query: { year: now.getFullYear(), month: now.getMonth() + 1 } });
    },
  });

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>วันที่</th>
            <th>กะ</th>
            <th>สาขา</th>
          </tr>
        </thead>
        <tbody>
          {query.data?.items.length === 0 && <EmptyRow colSpan={3} text="เดือนนี้ยังไม่มีตารางกะที่เผยแพร่" />}
          {query.data?.items.map((e) => (
            <tr key={e._id}>
              <td>{formatDate(e.date)}</td>
              <td>
                {e.shiftDefinitionId ? `${e.shiftDefinitionId.name} (${e.shiftDefinitionId.startTime}–${e.shiftDefinitionId.endTime})` : "-"}
              </td>
              <td>{e.branchId?.name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CloseShiftTab() {
  const branchId = useEffectiveBranchId();
  const { canRelease, release } = useReleaseWorkBranch();
  const [closedShiftId, setClosedShiftId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["current-shift", branchId],
    queryFn: () => apiFetch<{ item: ShiftSessionRow | null }>("/shifts/sessions/current", { query: { branchId } }),
    enabled: Boolean(branchId),
  });
  if (!branchId) return <Notice>กรุณาเลือกสาขาจากแถบด้านบน</Notice>;
  if (query.isLoading) return <Notice>กำลังโหลด...</Notice>;
  const shift = query.data?.item;
  if (closedShiftId && (!shift || shift._id === closedShiftId)) {
    return (
      <>
        <Notice>ปิดกะเรียบร้อย รอผู้จัดการอนุมัติ</Notice>
        <div className="flex justify-center">
          <SaveShiftImagesButton shiftId={closedShiftId} />
        </div>
        {canRelease && (
          <button className="btn-secondary self-center" onClick={release}>
            เลือกสาขาสำหรับกะถัดไป
          </button>
        )}
      </>
    );
  }
  if (!shift) return <Notice>ยังไม่มีกะที่เปิดอยู่ในสาขานี้ (เปิดกะได้ที่หน้า POS)</Notice>;
  return <CloseShiftPanel key={shift._id} branchId={branchId} shift={shift} onClosed={() => setClosedShiftId(shift._id)} />;
}

function PendingPanel() {
  const branchId = useEffectiveBranchId();
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState<ShiftSessionRow | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["pending-shifts", branchId],
    queryFn: () => apiFetch<{ items: ShiftSessionRow[] }>("/shifts/sessions", { query: { branchId, status: "pending_review" } }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/shifts/sessions/${id}/approve`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-shifts"] });
      qc.invalidateQueries({ queryKey: ["approved-shifts"] });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <>
      <BranchChangeRequests />
      {error && <p className="error-text">{error}</p>}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>สาขา</th>
              <th>พนักงาน</th>
              <th>เปิดกะเมื่อ</th>
              <th className="text-right">ส่วนต่างเงินสด</th>
              <th className="text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {query.data?.items.length === 0 && <EmptyRow colSpan={5} text="ไม่มีกะที่รออนุมัติ" />}
            {query.data?.items.map((s) => (
              <tr key={s._id}>
                <td>{s.branchId?.name}</td>
                <td className="font-medium text-zinc-800">{s.userId?.name}</td>
                <td>{formatDateTime(s.openedAt)}</td>
                <td className={`text-right tabular-nums ${s.cashVariance ? "text-red-500" : ""}`}>฿{formatMoney(s.cashVariance)}</td>
                <td>
                  <div className="flex justify-end gap-3">
                    <button className="link" onClick={() => setViewing(s._id)}>
                      สรุป
                    </button>
                    <button className="link" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate(s._id)}>
                      อนุมัติ
                    </button>
                    <button className="link-danger" onClick={() => setRejecting(s)}>
                      ตีกลับ
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {viewing && <ShiftSummaryModal shiftId={viewing} onClose={() => setViewing(null)} />}
      {rejecting && (
        <ReasonModal
          title="ตีกลับการปิดกะ"
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await apiFetch(`/shifts/sessions/${rejecting._id}/reject`, { method: "POST", body: { reason } });
            qc.invalidateQueries({ queryKey: ["pending-shifts"] });
          }}
        />
      )}
    </>
  );
}

function ReasonModal({ title, onClose, onSubmit }: { title: string; onClose: () => void; onSubmit: (reason: string) => Promise<unknown> }) {
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button
            className="btn-danger"
            disabled={!reason || pending}
            onClick={async () => {
              setPending(true);
              try {
                await onSubmit(reason);
                onClose();
              } catch (err) {
                setError(errorMessage(err));
              } finally {
                setPending(false);
              }
            }}
          >
            ยืนยัน
          </button>
        </>
      }
    >
      <TextField label="เหตุผล" value={reason} onChange={setReason} />
      {error && <p className="error-text mt-3">{error}</p>}
    </Modal>
  );
}
