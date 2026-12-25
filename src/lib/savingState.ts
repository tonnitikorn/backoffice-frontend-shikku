/** Counts requests that change data and are still running, so SavingOverlay can lock the page. */
let running = 0;
const listeners = new Set<() => void>();

const update = (by: number) => {
  running += by;
  listeners.forEach((l) => l());
};

/** POSTs that only read or price something; locking the page for these would get in the way. */
const READ_ONLY = ["/sales/quote", "/auth/login"];

export const changesData = (method: string, path: string) => method !== "GET" && !READ_ONLY.includes(path);

export async function trackSaving<T>(work: () => Promise<T>): Promise<T> {
  update(1);
  try {
    return await work();
  } finally {
    update(-1);
  }
}

export const subscribeSaving = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const isSaving = () => running > 0;
