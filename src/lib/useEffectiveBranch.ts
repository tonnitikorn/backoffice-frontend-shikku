"use client";

import { useAuthStore } from "./authStore";
import type { AuthUser } from "./types";

/** Shop staff who belong to several branches pick one when they start work, then stay there (see StaffBranchGate). */
export function picksWorkBranch(user: AuthUser | null): boolean {
  return user?.role === "staff" && user.branchIds.length > 1;
}

/** The branch the current screen should operate against: the picked branch selector value, or the user's own (first) branch for non-admins. */
export function useEffectiveBranchId(): string | undefined {
  const user = useAuthStore((s) => s.user);
  const selectedBranchId = useAuthStore((s) => s.selectedBranchId);
  // A branch picked by a previous user of this device must not stick to someone who does not belong to it.
  if (user && user.role !== "admin") {
    if (selectedBranchId && user.branchIds.includes(selectedBranchId)) return selectedBranchId;
    return picksWorkBranch(user) ? undefined : user.branchIds[0];
  }
  if (selectedBranchId) return selectedBranchId;
  return undefined;
}

/** After a shift is closed: lets staff choose the branch of their next shift. Does nothing for everyone else. */
export function useReleaseWorkBranch() {
  const user = useAuthStore((s) => s.user);
  const setSelectedBranchId = useAuthStore((s) => s.setSelectedBranchId);
  const canRelease = picksWorkBranch(user);
  return { canRelease, release: () => canRelease && setSelectedBranchId(null) };
}
