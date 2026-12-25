"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { formatDateTime, formatMoney } from "@/lib/format";
import type { ProductSku } from "@/lib/types";
import { Modal, Notice, errorMessage } from "@/components/ui";
import { CHANNEL_LABEL, PAYMENT_LABEL } from "@/components/ShiftStock";
import { PAY_METHODS, channelOf, keepForChannel, type PayMethod as PaymentMethod } from "./pay-method";
import { ProductGrid, skuLabel } from "./product-grid";
import { PromotionPicker, quotedFor, type PromotionOption } from "./promotion-picker";


/** A POS sale or an online (chat) order — both are edited by voiding/cancelling and issuing a replacement. */
export type BillKind = "sale" | "order";
const CHANNELS_BY_KIND: Record<BillKind, string[]> = { sale: ["store", "grab", "online"], order: ["online", "grab"] };

type DetailItem = {
  _id: string;
  skuId: Omit<ProductSku, "productId" | "variantId"> & { productId: { name: string } | string; variantId?: { colorName?: string } | string };
  qty: number;
  unitPriceAtSale: number;
  promotionId?: string;
  priceOverrideReason?: string;
};
type Header = {
  _id: string;
  branchId: { _id: string } | string;
  channel: string;
  netTotal: number;
  createdAt: string;
  cartPromotionId?: string;
  shippingMethod?: string;
  shippingAddress?: string;
};
type ApiDetail = { sale?: Header; order?: Header; items: DetailItem[]; payments: { method: PaymentMethod; amount: number }[] };
interface BillDetail {
  header: Header;
  items: DetailItem[];
  payments: { method: PaymentMethod; amount: number }[];
}

interface EditLine {
  sku: ProductSku;
  label: string;
  qty: number;
  price?: string; // baht typed by hand; undefined = system price
  reason?: string;
}

interface QuoteResult {
  lines: { skuId: string; qty: number; unitPriceFinal: number; lineTotal: number; isGift?: boolean }[];
  subtotal: number;
  discountTotal: number;
  netTotal: number;
  promotionOptions: PromotionOption[];
}

const basePath = (kind: BillKind) => (kind === "sale" ? "/sales" : "/orders");

/** Refresh everything a voided/edited bill touches: shift lists and summaries, POS stock, orders, shift reports. */
function useInvalidateAfterBillChange() {
  const qc = useQueryClient();
  return () => {
    for (const key of ["shift-sold-items", "shift-summary", "pos-catalog", "report-sales-by-shift", "current-shift", "orders", "sale", "order"]) {
      qc.invalidateQueries({ queryKey: [key] });
    }
  };
}

function labelOf(item: DetailItem) {
  const sku = item.skuId;
  const productName = typeof sku.productId === "object" ? sku.productId.name : sku.skuCode;
  const colorName = sku.variantId && typeof sku.variantId === "object" ? sku.variantId.colorName : undefined;
  return skuLabel(productName, colorName, sku.power);
}

/** A SKU that was partly free is saved as a paid and a gift line; edit it as one and let the promotion split it again. */
function mergeGiftLines(items: DetailItem[]): DetailItem[] {
  const bySku = new Map<string, DetailItem>();
  for (const i of items) {
    const seen = bySku.get(i.skuId._id);
    if (!seen) bySku.set(i.skuId._id, i);
    else bySku.set(i.skuId._id, { ...(seen.priceOverrideReason ? seen : i), qty: seen.qty + i.qty });
  }
  return [...bySku.values()];
}

const toSatang = (baht: string) => Math.round((Number(baht) || 0) * 100);

/** Void a POS sale, or cancel an online order. Stock goes back; the record stays with the reason. */
export function VoidBillDialog({ kind = "sale", id, billLabel, onClose, onDone }: { kind?: BillKind; id: string; billLabel: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const invalidate = useInvalidateAfterBillChange();
  const mutation = useMutation({
    mutationFn: () =>
      kind === "sale"
        ? apiFetch(`/sales/${id}/void`, { method: "POST", body: { reason: reason.trim() } })
        : apiFetch(`/orders/${id}/status`, { method: "PATCH", body: { status: "cancelled", note: reason.trim() } }),
    onSuccess: () => {
      invalidate();
      onDone();
    },
  });

  return (
    <Modal
      title={`ยกเลิก${billLabel}`}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ไม่ยกเลิก
          </button>
          <button className="btn-danger" disabled={!reason.trim() || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
            {kind === "sale" ? "ยกเลิกบิล" : "ยกเลิกออเดอร์"}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-zinc-600">ระบบจะคืนสินค้าเข้าสต้อกและไม่นับยอดนี้อีก รายการยังอยู่ในประวัติพร้อมเหตุผล</p>
      <label className="label">เหตุผล</label>
      <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น กดบิลซ้ำ / ลูกค้ายกเลิก" autoFocus />
      {mutation.error && <p className="mt-2 error-text">{errorMessage(mutation.error)}</p>}
    </Modal>
  );
}

/**
 * Edit a bill or order: the server voids/cancels it and issues a replacement
 * in the same shift with the original seller and time. Products,
 * quantities, prices, promotions, payments and channel can all change.
 */
export function EditBillModal({ kind = "sale", id, billLabel, onClose, onDone }: { kind?: BillKind; id: string; billLabel: string; onClose: () => void; onDone: () => void }) {
  const query = useQuery({
    queryKey: [kind, id],
    queryFn: async (): Promise<BillDetail> => {
      const d = await apiFetch<ApiDetail>(`${basePath(kind)}/${id}`);
      return { header: (d.sale ?? d.order)!, items: d.items, payments: d.payments };
    },
  });

  return query.isLoading ? (
    <Modal title={`แก้ไข${billLabel}`} onClose={onClose}>
      <Notice>กำลังโหลด...</Notice>
    </Modal>
  ) : query.error || !query.data ? (
    <Modal title={`แก้ไข${billLabel}`} onClose={onClose}>
      <p className="error-text">{errorMessage(query.error)}</p>
    </Modal>
  ) : (
    <EditBillForm kind={kind} detail={query.data} billLabel={billLabel} onClose={onClose} onDone={onDone} />
  );
}

function EditBillForm({ kind, detail, billLabel, onClose, onDone }: { kind: BillKind; detail: BillDetail; billLabel: string; onClose: () => void; onDone: () => void }) {
  const { header } = detail;
  const branchId = typeof header.branchId === "object" ? header.branchId._id : header.branchId;
  const invalidate = useInvalidateAfterBillChange();
  // A sale must be paid in full; an order may be unpaid or partly paid.
  const mustPayInFull = kind === "sale";

  const [lines, setLines] = useState<EditLine[]>(() =>
    mergeGiftLines(detail.items).map((i) => ({
      sku: { ...i.skuId, productId: typeof i.skuId.productId === "object" ? "" : i.skuId.productId, variantId: undefined } as ProductSku,
      label: labelOf(i),
      qty: i.qty,
      ...(i.priceOverrideReason ? { price: String(i.unitPriceAtSale / 100), reason: i.priceOverrideReason } : {}),
    })),
  );
  const [channel, setChannel] = useState(header.channel);
  const [promotionIds, setPromotionIds] = useState<string[]>(() => [
    ...new Set([...detail.items.map((i) => i.promotionId), header.cartPromotionId].filter((id): id is string => Boolean(id))),
  ]);
  const [payments, setPayments] = useState<{ method: PaymentMethod; amount: string }[]>(() =>
    detail.payments.length > 0
      ? detail.payments.map((p) => ({ method: p.method, amount: String(p.amount / 100) }))
      : [{ method: kind === "sale" ? "cash" : "transfer", amount: "" }],
  );
  // One payment line that covered the whole bill keeps following the new net total until the amount is typed.
  const [amountTouched, setAmountTouched] = useState(() => !(detail.payments.length === 1 && detail.payments[0].amount === header.netTotal) && !(mustPayInFull && detail.payments.length === 0));
  const [shippingMethod, setShippingMethod] = useState(header.shippingMethod ?? "");
  const [shippingAddress, setShippingAddress] = useState(header.shippingAddress ?? "");
  const [reason, setReason] = useState("");
  const [showProducts, setShowProducts] = useState(false);

  const items = lines.map((l) => ({
    skuId: l.sku._id,
    qty: l.qty,
    ...(l.price !== undefined && l.price !== "" ? { unitPriceOverride: toSatang(l.price), overrideReason: l.reason ?? "" } : {}),
  }));
  const quoteQuery = useQuery({
    queryKey: ["quote", branchId, channel, JSON.stringify(items), promotionIds.join(",")],
    queryFn: () => apiFetch<QuoteResult>("/sales/quote", { method: "POST", body: { branchId, channel, items, promotionIds } }),
    enabled: lines.length > 0,
  });
  const netTotal = quoteQuery.data?.netTotal ?? 0;

  const effectivePayments =
    payments.length === 1 && !amountTouched ? [{ ...payments[0], amount: (netTotal / 100).toFixed(2) }] : payments;
  const paidSatang = effectivePayments.reduce((s, p) => s + toSatang(p.amount), 0);
  const paymentOk = mustPayInFull ? paidSatang === netTotal : paidSatang <= netTotal;
  const missingOverrideReason = lines.some((l) => l.price !== undefined && l.price !== "" && !l.reason?.trim());

  const canSave = lines.length > 0 && Boolean(quoteQuery.data) && !quoteQuery.isFetching && paymentOk && !missingOverrideReason && reason.trim() !== "";

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch(`${basePath(kind)}/${header._id}/edit`, {
        method: "POST",
        body: {
          reason: reason.trim(),
          channel,
          items,
          promotionIds,
          payments: effectivePayments.filter((p) => toSatang(p.amount) > 0).map((p) => ({ method: p.method, amount: toSatang(p.amount) })),
          ...(kind === "order" && { shippingMethod: shippingMethod.trim() || undefined, shippingAddress: shippingAddress.trim() || undefined }),
        },
      }),
    onSuccess: () => {
      invalidate();
      onDone();
    },
  });

  function addSku(sku: ProductSku, label: string) {
    setLines((prev) => {
      const existing = prev.find((l) => l.sku._id === sku._id);
      if (existing) return prev.map((l) => (l.sku._id === sku._id ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { sku, label, qty: 1 }];
    });
  }
  const updateLine = (skuId: string, patch: Partial<EditLine>) => setLines((prev) => prev.map((l) => (l.sku._id === skuId ? { ...l, ...patch } : l)));
  const setQty = (skuId: string, qty: number) => setLines((prev) => (qty <= 0 ? prev.filter((l) => l.sku._id !== skuId) : prev.map((l) => (l.sku._id === skuId ? { ...l, qty } : l))));
  function setMethod(idx: number, method: PaymentMethod) {
    const next = payments.map((x, i) => (i === idx ? { ...x, method } : x));
    setPayments(next);
    if (kind !== "sale") return;
    const nextChannel = channelOf(next.map((x) => x.method));
    setChannel(nextChannel);
    setPromotionIds((ids) => keepForChannel(ids, quoteQuery.data?.promotionOptions, nextChannel));
  }
  const baseChannels = CHANNELS_BY_KIND[kind];
  const channels = baseChannels.includes(header.channel) ? baseChannels : [...baseChannels, header.channel];

  return (
    <Modal
      title={`แก้ไข${billLabel}`}
      size="2xl"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="btn-primary" disabled={!canSave || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
            บันทึกการแก้ไข
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {kind === "sale" ? "บิล" : "ออเดอร์"}เดิม ({formatDateTime(header.createdAt)} · ฿{formatMoney(header.netTotal)}) จะถูกยกเลิก แล้วออก{kind === "sale" ? "บิล" : "ออเดอร์"}ใหม่แทนในกะเดิม เวลาเดิม และคน{kind === "sale" ? "ขาย" : "บันทึก"}คนเดิม สต้อกจะปรับตามรายการใหม่
        </p>

        {/* A POS bill's channel follows how it was paid (below); only online orders pick it directly. */}
        {kind === "order" && (
          <div>
            <p className="label">ช่องทาง</p>
            <div className="tabs">
              {channels.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`tab ${channel === c ? "tab-active" : ""}`}
                  onClick={() => {
                    setChannel(c);
                    setPromotionIds((ids) => keepForChannel(ids, quoteQuery.data?.promotionOptions, c));
                  }}
                >
                  {CHANNEL_LABEL[c] ?? c}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="label mb-0">สินค้า</p>
            <button type="button" className="link" onClick={() => setShowProducts((v) => !v)}>
              {showProducts ? "ซ่อนรายการสินค้า" : "+ เพิ่มสินค้า"}
            </button>
          </div>
          {showProducts && (
            <div className="mb-3 rounded-lg border border-zinc-200 p-3">
              <ProductGrid branchId={branchId} onAdd={addSku} />
            </div>
          )}
          {lines.length === 0 && <p className="rounded-lg bg-zinc-50 py-4 text-center text-zinc-400">ต้องมีสินค้าอย่างน้อย 1 รายการ — ถ้าจะลบทั้งหมดให้ใช้ &quot;ยกเลิก&quot; แทน</p>}
          <div className="flex flex-col divide-y divide-zinc-100">
            {lines.map((line) => {
              const quoted = quotedFor(quoteQuery.data?.lines, line.sku._id);
              const overriding = line.price !== undefined;
              return (
                <div key={line.sku._id} className="flex flex-col gap-1.5 py-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="leading-snug text-zinc-800">{line.label}</p>
                      <button type="button" className="text-xs text-zinc-500 underline-offset-2 hover:underline" onClick={() => updateLine(line.sku._id, overriding ? { price: undefined, reason: undefined } : { price: String((quoted?.unitPriceFinal ?? line.sku.priceRegular) / 100), reason: "" })}>
                        ฿{formatMoney(quoted?.unitPriceFinal ?? line.sku.priceRegular)} · {overriding ? "ใช้ราคาระบบ" : "แก้ราคา"}
                      </button>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" className="h-7 w-7 rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50" onClick={() => setQty(line.sku._id, line.qty - 1)} aria-label="ลด">
                        −
                      </button>
                      <span className="w-6 text-center tabular-nums">{line.qty}</span>
                      <button type="button" className="h-7 w-7 rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-50" onClick={() => setQty(line.sku._id, line.qty + 1)} aria-label="เพิ่ม">
                        +
                      </button>
                    </div>
                    <span className="w-20 text-right tabular-nums">฿{formatMoney(quoted?.lineTotal ?? line.sku.priceRegular * line.qty)}</span>
                  </div>
                  {overriding && (
                    <div className="grid grid-cols-[7rem_1fr] gap-2">
                      <input type="number" min={0} className="input input-sm" value={line.price} onChange={(e) => updateLine(line.sku._id, { price: e.target.value })} placeholder="ราคา/ชิ้น" aria-label="ราคาต่อชิ้น (บาท)" />
                      <input className="input input-sm" value={line.reason ?? ""} onChange={(e) => updateLine(line.sku._id, { reason: e.target.value })} placeholder="เหตุผลที่แก้ราคา (0 = แถม)" aria-label="เหตุผลที่แก้ราคา" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {lines.length > 0 && <PromotionPicker branchId={branchId} onAddGift={addSku} options={quoteQuery.data?.promotionOptions} selected={promotionIds} onChange={setPromotionIds} />}

        <div className="space-y-1 border-t border-zinc-100 pt-3">
          <div className="flex justify-between text-zinc-500">
            <span>ส่วนลด</span>
            <span className="tabular-nums">฿{formatMoney(quoteQuery.data?.discountTotal ?? 0)}</span>
          </div>
          <div className="flex justify-between text-lg font-semibold text-zinc-900">
            <span>ยอดสุทธิใหม่</span>
            <span className="tabular-nums">฿{formatMoney(netTotal)}</span>
          </div>
          {quoteQuery.error && <p className="error-text">{errorMessage(quoteQuery.error, "คำนวณราคาไม่สำเร็จ")}</p>}
        </div>

        <div>
          <p className="label">{mustPayInFull ? "การชำระเงิน" : "รับชำระแล้ว (เว้นว่าง = ยังไม่ได้รับ)"}</p>
          <div className="flex flex-col gap-2">
            {effectivePayments.map((p, idx) => (
              <div key={idx} className="flex gap-2">
                <select
                  className="input input-sm w-auto"
                  value={p.method}
                  onChange={(e) => setMethod(idx, e.target.value as PaymentMethod)}
                >
                  {[...PAY_METHODS.filter((m) => m !== "online" || kind === "sale"), ...(PAY_METHODS.includes(p.method) && (p.method !== "online" || kind === "sale") ? [] : [p.method])].map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_LABEL[m] ?? m}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  className="input input-sm flex-1"
                  value={p.amount}
                  onChange={(e) => {
                    setAmountTouched(true);
                    setPayments(effectivePayments.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)));
                  }}
                />
                {effectivePayments.length > 1 && (
                  <button type="button" className="link-danger" onClick={() => setPayments(effectivePayments.filter((_, i) => i !== idx))}>
                    ลบ
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            type="button"
            className="link mt-1 text-xs"
            onClick={() => {
              setAmountTouched(true);
              setPayments([...effectivePayments, { method: "transfer", amount: "" }]);
            }}
          >
            + แบ่งจ่ายหลายวิธี
          </button>
          {!paymentOk && quoteQuery.data && (
            <p className="mt-1 text-xs text-amber-600">
              ยอดชำระ ฿{formatMoney(paidSatang)} {mustPayInFull ? "ต้องเท่ากับ" : "เกิน"}ยอดสุทธิ ฿{formatMoney(netTotal)}
            </p>
          )}
        </div>

        {kind === "order" && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">วิธีจัดส่ง</label>
              <input className="input input-sm" value={shippingMethod} onChange={(e) => setShippingMethod(e.target.value)} />
            </div>
            <div>
              <label className="label">ที่อยู่จัดส่ง</label>
              <input className="input input-sm" value={shippingAddress} onChange={(e) => setShippingAddress(e.target.value)} />
            </div>
          </div>
        )}

        <div>
          <label className="label">เหตุผลที่แก้ไข</label>
          <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ลูกค้าเปลี่ยนสี / กดราคาผิด" />
          {missingOverrideReason && <p className="mt-1 text-xs text-amber-600">กรอกเหตุผลของรายการที่แก้ราคาด้วย</p>}
        </div>

        {mutation.error && <p className="error-text">{errorMessage(mutation.error)}</p>}
      </div>
    </Modal>
  );
}
