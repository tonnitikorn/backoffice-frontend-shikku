/**
 * The API's host puts the server to sleep after ~15 quiet minutes, and the first request then waits
 * (or fails) while it starts. This waits for it instead of showing a connection error.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api";
const MAY_SLEEP_AFTER = 10 * 60_000;
const GIVE_UP_AFTER = 90_000;
const PING_TIMEOUT = 30_000;
const SHOW_AFTER = 2_500; // a normal request is long done by then

let lastReply = 0;
const mayBeAsleep = () => Date.now() - lastReply > MAY_SLEEP_AFTER;

let waiting = 0;
const listeners = new Set<() => void>();
const change = (by: number) => {
  waiting += by;
  listeners.forEach((l) => l());
};
export const isWaking = () => waiting > 0;
export const subscribeWaking = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Shows the "waking the server" notice if the work takes longer than a normal request. */
async function withNotice<T>(work: () => Promise<T>): Promise<T> {
  let shown = false;
  const timer = setTimeout(() => {
    shown = true;
    change(1);
  }, SHOW_AFTER);
  try {
    return await work();
  } finally {
    clearTimeout(timer);
    if (shown) change(-1);
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Any answer from the app counts. Under /api, because the service worker may answer other paths from its cache. */
async function ping(): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PING_TIMEOUT);
  try {
    const res = await fetch(`${API_URL}/health`, { cache: "no-store", signal: abort.signal });
    return res.status < 502;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

let wakePromise: Promise<void> | null = null;

/** Resolves once the server answers; rejects when offline or after GIVE_UP_AFTER. */
function untilAwake(): Promise<void> {
  wakePromise ??= withNotice(async () => {
    const start = Date.now();
    while (navigator.onLine && Date.now() - start < GIVE_UP_AFTER) {
      if (await ping()) {
        lastReply = Date.now();
        return;
      }
      await pause(2_000);
    }
    throw new Error("server unreachable");
  }).finally(() => {
    wakePromise = null;
  });
  return wakePromise;
}

/**
 * fetch() that sits out a sleeping server. `repeatable` requests (reads) are sent again once it is awake.
 * Others are never sent twice, since the first one may have been saved before the connection dropped:
 * for those the server is woken up first.
 */
export async function fetchAwake(url: string, init: RequestInit, repeatable: boolean): Promise<Response> {
  if (!repeatable && mayBeAsleep()) await untilAwake();
  try {
    const res = await (mayBeAsleep() ? withNotice(() => fetch(url, init)) : fetch(url, init));
    lastReply = Date.now();
    return res;
  } catch (err) {
    lastReply = 0;
    if (!repeatable) throw err;
    await untilAwake();
    return fetch(url, init);
  }
}
