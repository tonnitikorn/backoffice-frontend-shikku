"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import type { Branch } from "@/lib/types";

/** Active branches the signed-in user may work at. */
export function useMyBranches(): Branch[] | undefined {
  const user = useAuthStore((s) => s.user);
  const { data } = useQuery({ queryKey: ["branches"], queryFn: () => apiFetch<{ items: Branch[] }>("/branches") });
  return data?.items.filter((b) => b.active && (user?.role === "admin" || user?.branchIds.includes(b._id)));
}

/** Big one-tap branch buttons, for moments when working at the wrong branch would be costly. */
export function BranchButtons({ branches, value, onPick }: { branches: Branch[]; value: string | null; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {branches.map((b) => {
        const active = value === b._id;
        return (
          <button
            key={b._id}
            type="button"
            aria-pressed={active}
            onClick={() => onPick(b._id)}
            className={`flex items-center justify-between rounded-xl border-2 px-4 py-3.5 text-left text-base font-semibold transition ${
              active ? "border-primary-600 bg-primary-600 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:border-primary-400"
            }`}
          >
            {b.name}
            {active && <span aria-hidden>✓</span>}
          </button>
        );
      })}
    </div>
  );
}
