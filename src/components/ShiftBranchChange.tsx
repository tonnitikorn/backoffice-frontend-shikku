"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { formatDateTime } from "@/lib/format";
import type { ShiftSession } from "@/lib/types";
import { BranchButtons, useMyBranches } from "@/components/BranchChoice";
import { Modal, TextField, errorMessage } from "@/components/ui";

interface BranchChangeRow {
  _id: string;
  userId: { name: string } | null;
  branchId: { name: string } | null;
  branchChange: { toBranchId: { name: string } | null; reason?: string; requestedAt: string };
}

/** Requests waiting for the owner or a manager, refreshed every half minute so a waiting shop is noticed. */
export function useBranchChangeRequests() {
  const role = useAuthStore((s) => s.user?.role);
  return useQuery({
    queryKey: ["branch-changes"],
    queryFn: () => apiFetch<{ items: BranchChangeRow[] }>("/shifts/sessions/branch-changes"),
    enabled: role === "admin" || role === "branch_manager",
    refetchInterval: 30_000,
  });
}

/** "เปิดผิดสาขา?" on the POS. Only for the person who opened the shift, or a manager/owner. */
export function WrongBranchButton({ shift, onMoved }: { shift: ShiftSession; onMoved: (branchId: string) => void }) {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const others = (useMyBranches() ?? []).filter((b) => b._id !== shift.branchId);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const isStaff = user?.role === "staff";

  const mutation = useMutation({
    mutationFn: () => apiFetch<{ applied: boolean }>(`/shifts/sessions/${shift._id}/branch-change`, { method: "POST", body: { toBranchId: to, reason: reason.trim() || undefined } }),
    onSuccess: (res) => {
      setOpen(false);
      if (res.applied && to) onMoved(to);
      else qc.invalidateQueries({ queryKey: ["current-shift", shift.branchId] });
    },
  });

  if (others.length === 0 || (isStaff && shift.userId !== user?.id)) return null;
  const toName = others.find((b) => b._id === to)?.name;
  return (
    <>
      <button className="btn-secondary" onClick={() => setOpen(true)}>
        เปิดผิดสาขา?
      </button>
      {open && (
        <Modal
          title="เปลี่ยนสาขาของกะนี้"
          size="sm"
          onClose={() => setOpen(false)}
          footer={
            <>
              <button className="btn-secondary" onClick={() => setOpen(false)}>
                ยกเลิก
              </button>
              <button className="btn-primary" disabled={!toName || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
                {isStaff ? "ส่งขออนุมัติ" : "เปลี่ยนสาขา"}
              </button>
            </>
          }
        >
          <p className="label">สาขาที่ถูกต้อง</p>
          <BranchButtons branches={others} value={to} onPick={setTo} />
          <TextField label="เหตุผล (ไม่บังคับ)" value={reason} onChange={setReason} className="mt-4" />
          {isStaff && <p className="mt-3 text-xs text-amber-700">ระหว่างรอเจ้าของร้านหรือผู้จัดการอนุมัติ จะยังขายไม่ได้</p>}
          {mutation.isError && <p className="error-text mt-3">{errorMessage(mutation.error)}</p>}
        </Modal>
      )}
    </>
  );
}

/** Replaces the POS while a move waits for approval, and follows the shift once it is decided. */
export function BranchChangeWaiting({ shift, onMoved, onRefused }: { shift: ShiftSession; onMoved: (branchId: string) => void; onRefused: () => void }) {
  const branches = useMyBranches();
  const name = (id: string | undefined) => branches?.find((b) => b._id === id)?.name ?? "สาขาอื่น";
  const status = useQuery({
    queryKey: ["branch-change", shift._id],
    queryFn: () => apiFetch<{ branchId: string; pending: boolean }>(`/shifts/sessions/${shift._id}/branch-change`),
    refetchInterval: 8_000,
    staleTime: 0,
    gcTime: 0,
  });
  const cancel = useMutation({
    mutationFn: () => apiFetch(`/shifts/sessions/${shift._id}/branch-change`, { method: "DELETE" }),
    onSuccess: () => status.refetch(),
  });

  const decided = status.data && !status.data.pending ? status.data.branchId : null;
  useEffect(() => {
    if (!decided) return;
    if (decided !== shift.branchId) onMoved(decided);
    else onRefused();
    // The callbacks are recreated on every render of the page; the decision itself fires once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decided]);

  return (
    <div className="card mx-auto mt-8 w-full max-w-sm p-6 text-center">
      <h2 className="text-base font-semibold text-zinc-900">รออนุมัติเปลี่ยนสาขา</h2>
      <p className="mt-3 text-lg font-semibold text-primary-800">
        {name(shift.branchId)} → {name(shift.branchChange?.toBranchId)}
      </p>
      <p className="mt-3 mb-5 text-sm text-zinc-500">แจ้งเจ้าของร้านหรือผู้จัดการให้กดอนุมัติที่ กะและปิดยอด &gt; รออนุมัติ หน้านี้จะไปต่อเองเมื่ออนุมัติแล้ว</p>
      <button className="btn-secondary w-full" disabled={cancel.isPending} aria-busy={cancel.isPending} onClick={() => cancel.mutate()}>
        ยกเลิกคำขอ อยู่{name(shift.branchId)}ต่อ
      </button>
      {cancel.isError && <p className="error-text mt-3">{errorMessage(cancel.error)}</p>}
    </div>
  );
}

/** Top of the "รออนุมัติ" tab. */
export function BranchChangeRequests() {
  const qc = useQueryClient();
  const query = useBranchChangeRequests();
  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      approve ? apiFetch(`/shifts/sessions/${id}/branch-change/approve`, { method: "POST" }) : apiFetch(`/shifts/sessions/${id}/branch-change`, { method: "DELETE" }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["branch-changes"] });
      qc.invalidateQueries({ queryKey: ["current-shift"] });
    },
  });
  const items = query.data?.items ?? [];
  if (items.length === 0 && !decide.isError) return null;
  return (
    <div className="flex flex-col gap-3">
      {items.map((s) => (
        <div key={s._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="text-sm text-amber-900">
            <p className="font-semibold">
              ขอเปลี่ยนสาขา: {s.branchId?.name} → {s.branchChange.toBranchId?.name}
            </p>
            <p className="mt-0.5 text-xs">
              {s.userId?.name} · {formatDateTime(s.branchChange.requestedAt)}
              {s.branchChange.reason ? ` · ${s.branchChange.reason}` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <button className="btn-secondary" disabled={decide.isPending} onClick={() => decide.mutate({ id: s._id, approve: false })}>
              ไม่อนุมัติ
            </button>
            <button className="btn-primary" disabled={decide.isPending} aria-busy={decide.isPending} onClick={() => decide.mutate({ id: s._id, approve: true })}>
              อนุมัติ
            </button>
          </div>
        </div>
      ))}
      {decide.isError && <p className="error-text">{errorMessage(decide.error)}</p>}
    </div>
  );
}
