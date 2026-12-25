"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { picksWorkBranch, useEffectiveBranchId } from "@/lib/useEffectiveBranch";
import type { Branch } from "@/lib/types";
import { errorMessage } from "@/components/ui";

/**
 * Staff who belong to several branches choose where they work today before anything else.
 * The choice is fixed until their shift is closed or they log out; someone who logs back in
 * while their own shift is still open goes straight back to that branch.
 */
export function StaffBranchGate({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const branchId = useEffectiveBranchId();
  return picksWorkBranch(user) && !branchId ? <BranchChooser /> : <>{children}</>;
}

function BranchChooser() {
  const user = useAuthStore((s) => s.user);
  const setSelectedBranchId = useAuthStore((s) => s.setSelectedBranchId);
  const [picked, setPicked] = useState<string | null>(null);

  const branchesQuery = useQuery({ queryKey: ["branches"], queryFn: () => apiFetch<{ items: Branch[] }>("/branches") });
  // Never reuse a cached answer: the shift may have been closed a moment ago.
  const mineQuery = useQuery({
    queryKey: ["my-open-shift", user?.id],
    queryFn: () => apiFetch<{ item: { _id: string; branchId: string } | null }>("/shifts/sessions/mine"),
    gcTime: 0,
    staleTime: 0,
  });
  const openBranchId = mineQuery.data?.item?.branchId;
  const resume = Boolean(openBranchId && user?.branchIds.includes(openBranchId));

  useEffect(() => {
    if (resume && openBranchId) setSelectedBranchId(openBranchId);
  }, [resume, openBranchId, setSelectedBranchId]);

  const error = branchesQuery.error ?? mineQuery.error;
  if (error) return <p className="error-text">{errorMessage(error)}</p>;
  if (branchesQuery.isLoading || mineQuery.isLoading || resume) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;

  const branches = (branchesQuery.data?.items ?? []).filter((b) => b.active && user?.branchIds.includes(b._id));
  const pickedName = branches.find((b) => b._id === picked)?.name;

  return (
    <div className="card mx-auto mt-8 w-full max-w-sm p-6">
      <h2 className="text-base font-semibold text-zinc-900">วันนี้ทำงานที่สาขาไหน</h2>
      <p className="mt-1 mb-5 text-sm text-zinc-500">เลือกแล้วจะเปลี่ยนสาขาไม่ได้จนกว่าจะปิดกะ</p>
      <div className="mb-5 flex flex-col gap-2">
        {branches.map((b) => (
          <button
            key={b._id}
            type="button"
            aria-pressed={picked === b._id}
            onClick={() => setPicked(b._id)}
            className={`rounded-xl border px-4 py-3.5 text-left text-base font-medium transition ${
              picked === b._id ? "border-primary-600 bg-primary-50 text-primary-900" : "border-zinc-300 bg-white text-zinc-700 hover:border-primary-400"
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>
      <button className="btn-primary w-full" disabled={!pickedName} onClick={() => setSelectedBranchId(picked)}>
        {pickedName ? `ยืนยัน ${pickedName}` : "เลือกสาขาก่อน"}
      </button>
    </div>
  );
}
