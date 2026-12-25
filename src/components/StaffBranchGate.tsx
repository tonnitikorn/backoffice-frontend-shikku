"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { picksWorkBranch, useEffectiveBranchId } from "@/lib/useEffectiveBranch";
import { BranchButtons, useMyBranches } from "@/components/BranchChoice";
import { errorMessage } from "@/components/ui";

/**
 * Keeps staff who belong to several branches at the branch of their own open shift, wherever they
 * log in and also after the shift was moved. With no branch yet, the POS asks for one as part of
 * opening the shift; every other page asks here first.
 */
export function StaffBranchGate({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  return picksWorkBranch(user) ? <Gate>{children}</Gate> : <>{children}</>;
}

function Gate({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const setSelectedBranchId = useAuthStore((s) => s.setSelectedBranchId);
  const branchId = useEffectiveBranchId();
  const pathname = usePathname();

  const mine = useQuery({
    queryKey: ["my-open-shift", user?.id],
    queryFn: () => apiFetch<{ item: { _id: string; branchId: string } | null }>("/shifts/sessions/mine"),
    staleTime: 0,
  });
  const own = mine.data?.item?.branchId;
  // Only act on a settled answer: a cached one may be about a shift that was closed a moment ago.
  const pullTo = !mine.isFetching && own && own !== branchId && user?.branchIds.includes(own) ? own : null;

  useEffect(() => {
    if (pullTo) setSelectedBranchId(pullTo);
  }, [pullTo, setSelectedBranchId]);

  if (branchId) return <>{children}</>;
  if (mine.isError) return <p className="error-text">{errorMessage(mine.error)}</p>;
  if (mine.isLoading || pullTo) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  return pathname === "/pos" ? <>{children}</> : <BranchChooser onPick={setSelectedBranchId} />;
}

function BranchChooser({ onPick }: { onPick: (branchId: string) => void }) {
  const branches = useMyBranches();
  const [picked, setPicked] = useState<string | null>(null);
  const pickedName = branches?.find((b) => b._id === picked)?.name;
  if (!branches) return <p className="text-sm text-zinc-500">กำลังโหลด...</p>;
  return (
    <div className="card mx-auto mt-8 w-full max-w-sm p-6">
      <h2 className="mb-4 text-base font-semibold text-zinc-900">วันนี้ทำงานที่สาขาไหน</h2>
      <BranchButtons branches={branches} value={picked} onPick={setPicked} />
      <button className="btn-primary mt-5 w-full" disabled={!pickedName} onClick={() => picked && onPick(picked)}>
        {pickedName ? `ยืนยัน ${pickedName}` : "เลือกสาขาก่อน"}
      </button>
    </div>
  );
}
