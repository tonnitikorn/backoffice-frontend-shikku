"use client";

import { formatMoney } from "@/lib/format";
import { GiftAdder, type AddToCart } from "./product-grid";

export interface PromotionOption {
  _id: string;
  name: string;
  type: "percent" | "amount" | "buy_x_get_y" | "spend_x_get_y" | string;
  config: { percentOff?: number; amountOff?: number; buyQty?: number; getQty?: number; spendThreshold?: number; spendDiscountAmount?: number };
  endAt: string | null; // null = no end date
  scopeChannels?: string[]; // empty = every channel
  saving: number; // what this promotion alone would take off the current cart
  giftRemaining?: number; // gifts earned by this cart that have not been added yet
  giftProducts?: { _id: string; name: string }[];
}

interface QuotedLine {
  skuId: string;
  qty: number;
  unitPriceFinal: number;
  lineTotal: number;
  isGift?: boolean;
}

/** A SKU with free units comes back as a paid line plus a gift line; the cart shows them as one. */
export function quotedFor(lines: QuotedLine[] | undefined, skuId: string) {
  const rows = (lines ?? []).filter((l) => l.skuId === skuId);
  if (rows.length === 0) return undefined;
  return {
    unitPriceFinal: (rows.find((l) => !l.isGift) ?? rows[0]).unitPriceFinal,
    lineTotal: rows.reduce((s, l) => s + l.lineTotal, 0),
    giftQty: rows.filter((l) => l.isGift).reduce((s, l) => s + l.qty, 0),
  };
}

/** "ลด 10%", "ลด ฿50/ชิ้น", "ซื้อ 2 แถม 1", "ครบ ฿1,000 ลด ฿100". */
function describe(p: PromotionOption) {
  const c = p.config;
  if (p.type === "percent") return `ลด ${c.percentOff ?? 0}%`;
  if (p.type === "amount") return `ลด ฿${formatMoney(c.amountOff ?? 0)}/ชิ้น`;
  if (p.type === "buy_x_get_y") return `ซื้อ ${c.buyQty ?? 0} แถม ${c.getQty ?? 0}`;
  if (p.type === "buy_x_get_gift") return `ซื้อครบ ${c.buyQty ?? 0} แถม ${c.getQty ?? 0} ชิ้น: ${(p.giftProducts ?? []).map((g) => g.name).join(" / ")}`;
  if (p.type === "spend_x_get_y") return `ครบ ฿${formatMoney(c.spendThreshold ?? 0)} ลด ฿${formatMoney(c.spendDiscountAmount ?? 0)}`;
  return "";
}

/**
 * Promotions only apply when picked here. Each chip shows what it would save on this cart;
 * ones that don't fit the items yet can still be picked and kick in once they do.
 */
export function PromotionPicker({
  options,
  selected,
  onChange,
  branchId,
  onAddGift,
}: {
  options: PromotionOption[] | undefined;
  selected: string[];
  onChange: (ids: string[]) => void;
  branchId: string;
  onAddGift: AddToCart;
}) {
  if (!options) return null;
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div>
      <p className="label">โปรโมชัน</p>
      {options.length === 0 ? (
        <p className="text-xs text-zinc-400">ไม่มีโปรโมชันที่ใช้ได้กับช่องทางนี้</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {options.map((p) => {
            const on = selected.includes(p._id);
            return (
              <button
                key={p._id}
                type="button"
                onClick={() => toggle(p._id)}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-sm ${
                  on ? "border-primary-300 bg-primary-50 text-primary-900" : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                <span className="min-w-0">
                  <span className="mr-1.5">{on ? "✓" : "+"}</span>
                  {p.name}
                  <span className="ml-1.5 text-xs text-zinc-500">{describe(p)}</span>
                </span>
                <span className={`shrink-0 text-xs tabular-nums ${p.saving > 0 || p.giftRemaining ? "text-primary-700" : "text-zinc-400"}`}>
                  {p.saving > 0 ? `-฿${formatMoney(p.saving)}` : p.giftRemaining ? `แถมได้ ${p.giftRemaining} ชิ้น` : "ยังไม่เข้าเงื่อนไข"}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {options
        .filter((p) => selected.includes(p._id) && (p.giftRemaining ?? 0) > 0)
        .map((p) => (
          <div key={p._id} className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="mb-2 text-sm font-medium text-amber-900">เลือกของแถมได้อีก {p.giftRemaining} ชิ้น</p>
            <div className="flex flex-wrap gap-2">
              {(p.giftProducts ?? []).map((g) => (
                <GiftAdder key={g._id} productId={g._id} name={g.name} branchId={branchId} onAdd={onAddGift} />
              ))}
            </div>
          </div>
        ))}
      {selected.length > 1 && <p className="mt-1 text-xs text-zinc-400">เลือกหลายโปรได้ แต่สินค้าแต่ละชิ้นจะได้โปรที่ลดมากสุดเพียงโปรเดียว</p>}
    </div>
  );
}
