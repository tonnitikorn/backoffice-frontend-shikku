import type { PromotionOption } from "./promotion-picker";

/**
 * How a POS bill is paid also says where it was sold: Grab and Online are paid by the platform,
 * everything else is a store sale. "qr" is no longer offered; it only exists on old bills.
 */
export type PayMethod = "transfer" | "cash" | "platform" | "online" | "qr";

export const PAY_METHODS: PayMethod[] = ["transfer", "cash", "platform", "online"];
export const PAY_METHOD_LABEL: Record<PayMethod, string> = { transfer: "โอน", cash: "เงินสด", platform: "Grab", online: "Online", qr: "QR" };

export function channelOf(methods: PayMethod[]): "store" | "grab" | "online" {
  if (methods.includes("platform")) return "grab";
  if (methods.includes("online")) return "online";
  return "store";
}

/** Drops only the picked promotions that are limited to other channels. */
export function keepForChannel(ids: string[], options: PromotionOption[] | undefined, channel: string): string[] {
  return ids.filter((id) => {
    const scope = options?.find((o) => o._id === id)?.scopeChannels ?? [];
    return scope.length === 0 || scope.includes(channel);
  });
}
