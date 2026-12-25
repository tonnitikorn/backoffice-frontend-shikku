"use client";

import { useAuthStore } from "./authStore";

/** The branch the current screen should operate against: the picked branch selector value, or the user's own (first) branch for non-admins. */
export function useEffectiveBranchId(): string | undefined {
  const user = useAuthStore((s) => s.user);
  const selectedBranchId = useAuthStore((s) => s.selectedBranchId);
  // A branch picked by a previous user of this device must not stick to someone who does not belong to it.
  if (user && user.role !== "admin") return selectedBranchId && user.branchIds.includes(selectedBranchId) ? selectedBranchId : user.branchIds[0];
  if (selectedBranchId) return selectedBranchId;
  return undefined;
}
