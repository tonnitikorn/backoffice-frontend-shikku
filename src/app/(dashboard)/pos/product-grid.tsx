"use client";

/* eslint-disable @next/next/no-img-element -- product photos come from the API origin, sized client-side on upload */
import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError, assetUrl } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { formatMoney } from "@/lib/format";
import { Modal } from "@/components/ui";
import type { ProductSku } from "@/lib/types";

export interface CatalogItem {
  _id: string;
  name: string;
  type: "contact_lens" | "other";
  category: { _id: string; name: string } | null;
  image: string | null;
  priceMin: number;
  priceMax: number;
  skuCount: number;
  singleSkuId: string | null;
  qtyOnHand: number;
}

interface PosOptions {
  product: { _id: string; name: string; images: string[] };
  variants: { _id: string; colorName?: string; images: string[] }[];
  skus: (ProductSku & { qtyOnHand: number })[];
}

/** What the cart shows instead of a SKU code, e.g. "Ava · Brown · -1.00". */
export function skuLabel(productName: string, colorName: string | undefined, power: number | undefined) {
  return [productName, colorName, power === undefined || power === null ? undefined : power === 0 ? "0.00 (ปกติ)" : power.toFixed(2)].filter(Boolean).join(" · ");
}

export type AddToCart = (sku: ProductSku, label: string, stock?: number) => void;

/** Adds a model that has exactly one SKU without opening the picker. */
async function addSingle(item: CatalogItem, branchId: string, onAdd: AddToCart) {
  const opts = await apiFetch<PosOptions>(`/products/${item._id}/pos-options`, { query: { branchId } });
  const sku = opts.skus[0];
  if (sku) onAdd(sku, skuLabel(item.name, opts.variants.find((v) => v._id === sku.variantId)?.colorName, sku.power), sku.qtyOnHand);
}

/** One gift choice of a promotion: a tap adds it, or opens the color/power picker when the model has several. */
export function GiftAdder({ productId, name, branchId, onAdd }: { productId: string; name: string; branchId: string; onAdd: AddToCart }) {
  const [picking, setPicking] = useState(false);
  const catalog = useQuery({
    queryKey: ["pos-catalog", branchId],
    queryFn: () => apiFetch<{ items: CatalogItem[] }>("/products/pos/catalog", { query: { branchId } }),
    staleTime: 30_000,
  });
  const item = catalog.data?.items.find((i) => i._id === productId);
  return (
    <>
      <button
        type="button"
        className="btn-secondary"
        disabled={!item}
        onClick={() => item && (item.skuCount === 1 && item.qtyOnHand > 0 ? addSingle(item, branchId, onAdd) : setPicking(true))}
      >
        + {name}
        {item && item.qtyOnHand <= 0 && <span className="text-xs text-red-500">(หมด)</span>}
      </button>
      {picking && item && <PowerPicker item={item} branchId={branchId} onClose={() => setPicking(false)} onAdd={onAdd} />}
    </>
  );
}

export function ProductGrid({ branchId, onAdd }: { branchId: string; onAdd: AddToCart }) {
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [categoryId, setCategoryId] = useState<string>("");
  const [inStockOnly, setInStockOnly] = useState(true);
  const [picking, setPicking] = useState<CatalogItem | null>(null);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  // Switching category starts a fresh browse: a leftover search would hide everything in the new category.
  function pickCategory(id: string) {
    setCategoryId(id);
    setSearch("");
    setScanMessage(null);
  }

  const catalog = useQuery({
    queryKey: ["pos-catalog", branchId],
    queryFn: () => apiFetch<{ items: CatalogItem[] }>("/products/pos/catalog", { query: { branchId } }),
    staleTime: 30_000,
  });

  const qc = useQueryClient();
  const [refresh, setRefresh] = useState<"idle" | "busy" | "done" | "failed">("idle");
  /** Products edited elsewhere (new color, price, stock) don't show up here by themselves. The cart stays as it is. */
  async function refreshProducts() {
    setRefresh("busy");
    const [res] = await Promise.all([
      catalog.refetch(),
      qc.invalidateQueries({ queryKey: ["pos-options"] }), // colors, powers and stock per model
      qc.invalidateQueries({ queryKey: ["quote"] }), // prices and promotions of what is already in the cart
    ]);
    setRefresh(res.isError ? "failed" : "done");
    setTimeout(() => setRefresh((now) => (now === "busy" ? now : "idle")), 2_500);
  }

  const items = useMemo(() => catalog.data?.items ?? [], [catalog.data]);
  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of items) if (i.category) map.set(i.category._id, i.category.name);
    return [...map].sort((a, b) => a[1].localeCompare(b[1], "th"));
  }, [items]);

  const term = search.trim().toLowerCase();
  const visible = items.filter(
    (i) =>
      (!term || i.name.toLowerCase().includes(term)) &&
      (!categoryId || (categoryId === "none" ? !i.category : i.category?._id === categoryId)) &&
      // Searching always shows sold-out models too, so a miscounted item can still be found and sold.
      (!inStockOnly || term !== "" || i.qtyOnHand > 0),
  );

  /** Barcode scanners type the code then press Enter: add that exact SKU without opening the picker. */
  async function onScan() {
    const code = search.trim();
    if (!code) return;
    const res = await apiFetch<{ items: (ProductSku & { qtyOnHand: number; productId: { name: string } | string })[] }>("/products/skus/search", { query: { branchId, q: code } });
    const exact = res.items.find((s) => s.barcode === code || s.skuCode.toLowerCase() === code.toLowerCase());
    if (!exact) {
      setScanMessage(visible.length === 0 ? `ไม่พบสินค้า “${code}”` : null);
      return;
    }
    const productName = typeof exact.productId === "object" ? exact.productId.name : exact.skuCode;
    // A scanned barcode means the item is in hand, so a short system count is sold through and flagged.
    onAdd(exact, skuLabel(productName, undefined, exact.power), exact.qtyOnHand);
    setSearch("");
    setScanMessage(null);
  }

  return (
    <div className="@container flex flex-col gap-3">
      <div className="sticky top-16 z-10 -mb-1 flex flex-col gap-3 rounded-xl bg-[#e3f0f1]/95 pt-1 pb-1 sm:top-0 sm:pt-0">
        <div className="flex gap-2">
          <input
            ref={searchRef}
            className="input min-w-0 flex-1 py-2.5 [&::-webkit-search-cancel-button]:hidden"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder="ค้นหารุ่น / สแกน Barcode แล้วกด Enter"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setScanMessage(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && onScan()}
          />
          <button
            type="button"
            className="btn-secondary shrink-0"
            disabled={search === ""}
            onClick={() => {
              setSearch("");
              setScanMessage(null);
              searchRef.current?.focus(); // ready for the next search or scan
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
            <span className="sr-only @xl:not-sr-only">ล้าง</span>
          </button>
          {/* Hidden at the shop's request, still on by default. To bring it back, change "hidden" to "flex". */}
          <label
            className={`hidden shrink-0 cursor-pointer items-center gap-2 rounded-lg border bg-white px-3.5 text-sm font-medium text-zinc-700 transition hover:border-primary-400 ${
              inStockOnly ? "border-primary-600" : "border-zinc-300"
            }`}
          >
            <input type="checkbox" className="h-5 w-5 accent-primary-600" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} />
            เฉพาะที่มีของ
          </label>
          <button type="button" className="btn-secondary shrink-0" title="โหลดสินค้า ราคา และสต๊อกล่าสุด" disabled={refresh === "busy"} onClick={refreshProducts}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={refresh === "busy" ? "animate-spin" : ""} aria-hidden>
              <path d={refresh === "done" ? "M5 13l4 4L19 7" : refresh === "failed" ? "M6 6l12 12M18 6L6 18" : "M21 12a9 9 0 1 1-9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5"} />
            </svg>
            {/* Narrow product column (phone, iPad portrait): icon only, so the search box keeps its room. */}
            <span aria-live="polite" className="sr-only @xl:not-sr-only">{{ idle: "รีเฟรช", busy: "กำลังโหลด", done: "ล่าสุดแล้ว", failed: "โหลดไม่ได้" }[refresh]}</span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 @lg:grid-cols-4 @2xl:grid-cols-6">
          <Chip active={categoryId === ""} onClick={() => pickCategory("")}>
            ทั้งหมด
          </Chip>
          {categories.map(([id, name]) => (
            <Chip key={id} active={categoryId === id} onClick={() => pickCategory(id)}>
              {name}
            </Chip>
          ))}
          {items.some((i) => !i.category) && (
            <Chip active={categoryId === "none"} onClick={() => pickCategory("none")}>
              ไม่ระบุหมวด
            </Chip>
          )}
        </div>
      </div>
      {scanMessage && <p className="text-sm text-amber-600">{scanMessage}</p>}

      {catalog.isLoading && <p className="py-10 text-center text-sm text-zinc-400">กำลังโหลดสินค้า...</p>}
      {!catalog.isLoading && visible.length === 0 && <p className="py-10 text-center text-sm text-zinc-400">ไม่พบสินค้า</p>}
      {/* Columns follow the space next to the cart, not the screen width. */}
      <div className="grid grid-cols-2 gap-2.5 @sm:grid-cols-3 @lg:grid-cols-4 @2xl:grid-cols-5 @5xl:grid-cols-6">
        {visible.map((item) => (
          <button
            key={item._id}
            type="button"
            onClick={() => (item.skuCount === 1 && item.qtyOnHand > 0 ? addSingle(item, branchId, onAdd) : setPicking(item))}
            className={`flex flex-col overflow-hidden rounded-xl border bg-white text-left transition select-none hover:border-primary-300 hover:shadow-sm active:scale-[0.98] active:border-primary-400 ${
              item.qtyOnHand > 0 ? "border-zinc-300" : "border-zinc-100 opacity-60"
            }`}
          >
            {/* No photo on purpose: the model name takes its place. */}
            <span className="flex aspect-[4/3] w-full items-center justify-center bg-primary-100/60 px-2 text-center">
              <span className="line-clamp-3 text-xl leading-tight font-semibold break-words text-primary-900">{item.name}</span>
            </span>
            <span className="flex w-full flex-1 flex-col gap-0.5 border-t border-primary-100 p-2">
              <span className="text-base font-semibold text-zinc-800">
                ฿{formatMoney(item.priceMin).replace(/\.00$/, "")}
                {item.priceMax !== item.priceMin && `–${formatMoney(item.priceMax).replace(/\.00$/, "")}`}
              </span>
              <span className={`mt-auto text-xs ${item.qtyOnHand > 0 ? "text-zinc-500" : "text-red-500"}`}>{item.qtyOnHand > 0 ? `คงเหลือ ${item.qtyOnHand}` : "หมด"}</span>
            </span>
          </button>
        ))}
      </div>

      {picking && <PowerPicker item={picking} branchId={branchId} onClose={() => setPicking(null)} onAdd={onAdd} />}
    </div>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-11 items-center justify-center rounded-lg border px-2 text-center text-[13px] leading-tight font-medium transition active:scale-[0.98] ${
        active ? "border-primary-600 bg-primary-600 text-white" : "border-zinc-300 bg-white text-zinc-700 hover:border-primary-400 hover:bg-primary-50"
      }`}
    >
      {children}
    </button>
  );
}

export function ProductImage({ src, name, className = "aspect-square" }: { src: string | null | undefined; name: string; className?: string }) {
  const url = assetUrl(src);
  if (url) return <img src={url} alt={name} loading="lazy" className={`${className} w-full bg-zinc-50 object-cover`} />;
  return (
    <div className={`${className} flex w-full items-center justify-center bg-gradient-to-br from-primary-50 to-zinc-100 text-2xl font-semibold text-primary-700/60`}>
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
}

/** Tap a model → pick color → tap a power. Stays open so several powers can go into one bill. */
function PowerPicker({ item, branchId, onClose, onAdd }: { item: CatalogItem; branchId: string; onClose: () => void; onAdd: AddToCart }) {
  const query = useQuery({
    queryKey: ["pos-options", item._id, branchId],
    queryFn: () => apiFetch<PosOptions>(`/products/${item._id}/pos-options`, { query: { branchId } }),
  });
  const [variantId, setVariantId] = useState<string | null>(null);
  const [added, setAdded] = useState<string[]>([]);

  const data = query.data;
  const variantsWithSkus = (data?.variants ?? []).filter((v) => data?.skus.some((s) => s.variantId === v._id));
  const hasNoVariantSkus = data?.skus.some((s) => !s.variantId);
  const selectedVariant = variantId ?? (variantsWithSkus.length === 1 && !hasNoVariantSkus ? variantsWithSkus[0]._id : null);
  const needsColor = variantsWithSkus.length > 1 || (variantsWithSkus.length > 0 && hasNoVariantSkus);
  const skus = (data?.skus ?? []).filter((s) => (needsColor ? (selectedVariant ? s.variantId === selectedVariant : false) : true));
  const variant = data?.variants.find((v) => v._id === selectedVariant);
  const heroImage = variant?.images[0] ?? data?.product.images[0] ?? item.image;
  const [addedCounts, setAddedCounts] = useState<Record<string, number>>({});
  const [confirming, setConfirming] = useState<(ProductSku & { qtyOnHand: number }) | null>(null);
  const role = useAuthStore((s) => s.user?.role);
  const canAdjust = role === "admin" || role === "branch_manager";
  const [adjustMode, setAdjustMode] = useState(false);
  const [adjusting, setAdjusting] = useState<(ProductSku & { qtyOnHand: number }) | null>(null);

  // One price for every power → show it once in the header instead of on each button.
  const prices = new Set(skus.map((s) => s.priceRegular));
  const uniformPrice = prices.size === 1 ? skus[0].priceRegular : null;
  // Plain (0.00) first: it's the most common pick. Prices sit on the group label, not on every button.
  const powerGroups = [
    { label: "ปกติ (ไม่มีค่าสายตา)", skus: skus.filter((s) => s.power === 0) },
    { label: "สายตาสั้น (−)", skus: skus.filter((s) => s.power != null && s.power < 0) },
    { label: "สายตายาว (+)", skus: skus.filter((s) => s.power != null && s.power > 0) },
    { label: "อื่น ๆ", skus: skus.filter((s) => s.power == null) },
  ]
    .filter((g) => g.skus.length > 0)
    .map((g) => ({ ...g, price: uniformPrice === null ? priceRange(g.skus.map((s) => s.priceRegular)) : null }));

  function add(sku: ProductSku & { qtyOnHand: number }, confirmed = false) {
    if (adjustMode) {
      setAdjusting(sku);
      return;
    }
    // System says none left (counting what was already added here): make the cashier confirm it's really on hand.
    if (!confirmed && (addedCounts[sku._id] ?? 0) >= sku.qtyOnHand) {
      setConfirming(sku);
      return;
    }
    setConfirming(null);
    const label = skuLabel(item.name, data?.variants.find((v) => v._id === sku.variantId)?.colorName, sku.power);
    onAdd(sku, label, sku.qtyOnHand);
    setAdded((prev) => [label, ...prev].slice(0, 4));
    setAddedCounts((prev) => ({ ...prev, [sku._id]: (prev[sku._id] ?? 0) + 1 }));
  }

  return (
    <Modal
      title={item.name}
      size="xl"
      onClose={onClose}
      footer={
        <button className="btn-primary" onClick={onClose}>
          เสร็จ
        </button>
      }
    >
      {query.isLoading && <p className="text-sm text-zinc-400">กำลังโหลด...</p>}
      {data && (
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="w-full shrink-0 overflow-hidden rounded-xl sm:w-44">
            <ProductImage src={heroImage} name={item.name} />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            {needsColor && (
              <div>
                <p className="label">เลือกสี</p>
                <div className="flex flex-wrap gap-2">
                  {variantsWithSkus.map((v) => {
                    const qty = data.skus.filter((s) => s.variantId === v._id).reduce((sum, s) => sum + s.qtyOnHand, 0);
                    return (
                      <button
                        key={v._id}
                        type="button"
                        onClick={() => setVariantId(v._id)}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-sm ${
                          selectedVariant === v._id ? "border-primary-500 bg-primary-50 text-primary-800" : "border-zinc-200 hover:bg-zinc-50"
                        } ${qty === 0 ? "opacity-50" : ""}`}
                      >
                        {v.images[0] && <img src={assetUrl(v.images[0])} alt="" className="h-7 w-7 rounded-md object-cover" />}
                        {v.colorName || "(ไม่ระบุ)"}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {(!needsColor || selectedVariant) && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <p className="label mb-0">{adjustMode ? "แตะค่าที่ต้องการปรับสต๊อก" : item.type === "contact_lens" ? "เลือกค่าสายตา" : "เลือกสินค้า"}</p>
                  <div className="flex items-center gap-3">
                    {uniformPrice !== null && (
                      <p className="text-sm text-zinc-500">
                        ราคา <span className="text-base font-semibold text-zinc-900">฿{formatPrice(uniformPrice)}</span> / ชิ้น
                      </p>
                    )}
                    {canAdjust && (
                      <button
                        type="button"
                        className={adjustMode ? "btn-primary btn-sm" : "btn-secondary btn-sm"}
                        onClick={() => {
                          setAdjustMode((v) => !v);
                          setAdjusting(null);
                          setConfirming(null);
                        }}
                      >
                        {adjustMode ? "เสร็จการปรับสต๊อก" : "ปรับสต๊อก"}
                      </button>
                    )}
                  </div>
                </div>
                {adjustMode && !adjusting && (
                  <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-800">โหมดปรับสต๊อก: แตะค่าสายตาเพื่อแก้จำนวนให้ตรงกับของจริง (ระหว่างนี้แตะแล้วจะไม่ลงตะกร้า)</p>
                )}
                {adjusting && (
                  <StockAdjustPanel
                    key={adjusting._id}
                    sku={adjusting}
                    branchId={branchId}
                    label={adjusting.power == null ? adjusting.skuCode : formatPower(adjusting.power)}
                    onDone={() => setAdjusting(null)}
                  />
                )}
                {confirming && (
                  <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p>
                      ระบบแสดงว่า <b>{confirming.power == null ? confirming.skuCode : formatPower(confirming.power)}</b> เหลือ{" "}
                      {Math.max(confirming.qtyOnHand - (addedCounts[confirming._id] ?? 0), 0)} — มีของอยู่จริงใช่ไหม?
                      <br />
                      <span className="text-xs text-amber-700">ขายได้เลย ระบบจะบันทึกเป็น “ขายเกินสต๊อก” ไว้ในสรุปกะให้ผู้จัดการตรวจนับและปรับสต๊อก</span>
                    </p>
                    <div className="flex gap-2">
                      <button type="button" className="btn-primary btn-sm" onClick={() => add(confirming, true)}>
                        มีของจริง ขายได้
                      </button>
                      {canAdjust && (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => {
                            setAdjusting(confirming);
                            setConfirming(null);
                          }}
                        >
                          ปรับสต๊อกให้ตรงก่อน
                        </button>
                      )}
                      <button type="button" className="btn-secondary btn-sm" onClick={() => setConfirming(null)}>
                        ยกเลิก
                      </button>
                    </div>
                  </div>
                )}
                {powerGroups.map((group) => (
                  <div key={group.label}>
                    {(powerGroups.length > 1 || group.price) && (
                      <p className="mb-1.5 text-xs font-medium text-zinc-500">
                        {group.label}
                        {group.price && <span className="ml-1.5 font-semibold text-zinc-800">{group.price}</span>}
                      </p>
                    )}
                    <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5 lg:grid-cols-6">
                      {group.skus.map((s) => (
                        <PowerButton
                          key={s._id}
                          sku={s}
                          addedCount={adjustMode ? 0 : (addedCounts[s._id] ?? 0)}
                          selected={adjusting?._id === s._id}
                          onClick={() => add(s)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {added.length > 0 && <p className="text-xs text-primary-700">เพิ่มลงตะกร้าแล้ว: {added.join(", ")}</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function formatPrice(satang: number) {
  return formatMoney(satang).replace(/\.00$/, "");
}

function priceRange(prices: number[]) {
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return lo === hi ? `฿${formatPrice(lo)}` : `฿${formatPrice(lo)}–${formatPrice(hi)}`;
}

function formatPower(power: number) {
  return power === 0 ? "ปกติ" : power > 0 ? `+${power.toFixed(2)}` : power.toFixed(2);
}

/** Power on top, price (only when it varies) in the middle, stock as a separate badge at the bottom. Sold-out stays tappable (asks to confirm). */
function PowerButton({
  sku,
  addedCount,
  selected,
  onClick,
}: {
  sku: ProductSku & { qtyOnHand: number };
  addedCount: number;
  selected: boolean;
  onClick: () => void;
}) {
  const qty = sku.qtyOnHand;
  const out = qty <= 0;
  const stockClass = out ? "text-red-600 font-medium" : qty <= 2 ? "text-amber-600 font-medium" : "text-zinc-400";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex flex-col items-center gap-0.5 rounded-lg border px-1 py-2 tabular-nums transition hover:border-primary-400 hover:bg-primary-50 active:scale-[0.97] ${
        selected
          ? "border-sky-500 bg-sky-50 ring-2 ring-sky-200"
          : addedCount > 0
            ? "border-primary-400 bg-primary-50/50"
            : out
              ? "border-dashed border-zinc-300 bg-zinc-50"
              : "border-zinc-200 bg-white"
      }`}
    >
      {addedCount > 0 && (
        <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-[11px] font-semibold text-white">
          {addedCount}
        </span>
      )}
      <span className={`text-base leading-tight font-semibold ${out ? "text-zinc-400" : "text-zinc-900"}`}>{sku.power == null ? sku.skuCode : formatPower(sku.power)}</span>
      <span className={`text-[11px] leading-none ${stockClass}`}>{out ? "หมด" : `เหลือ ${qty}`}</span>
    </button>
  );
}

const ADJUST_REASONS = ["นับจริงไม่ตรงระบบ", "พบของเพิ่ม", "ของหาย/ชำรุด"];

/** Manager-only: set the system count to what is physically on the shelf, without leaving the POS. */
function StockAdjustPanel({ sku, branchId, label, onDone }: { sku: ProductSku & { qtyOnHand: number }; branchId: string; label: string; onDone: () => void }) {
  const qc = useQueryClient();
  const [qty, setQty] = useState(String(Math.max(sku.qtyOnHand, 0)));
  const [reason, setReason] = useState(ADJUST_REASONS[0]);
  const newQty = Number(qty);
  const valid = qty !== "" && Number.isInteger(newQty) && newQty >= 0 && newQty !== sku.qtyOnHand && reason.trim() !== "";

  const mutation = useMutation({
    mutationFn: () => apiFetch("/stock/adjust", { method: "POST", body: { branchId, skuId: sku._id, newQty, reason: `${reason.trim()} (POS)` } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pos-options"] });
      qc.invalidateQueries({ queryKey: ["pos-catalog", branchId] });
      onDone();
    },
  });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-sky-300 bg-sky-50 p-3 text-sm">
      <p className="font-medium text-sky-900">
        ปรับสต๊อก <span className="tabular-nums">{label}</span>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <p className="text-xs text-zinc-500">ในระบบ</p>
          <p className="text-lg font-semibold tabular-nums text-zinc-500">{sku.qtyOnHand}</p>
        </div>
        <span className="pb-1 text-zinc-400">→</span>
        <div>
          <p className="text-xs text-zinc-500">นับได้จริง</p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="h-9 w-9 rounded-md border border-zinc-300 bg-white"
              onClick={() => setQty(String(Math.max((Number(qty) || 0) - 1, 0)))}
              aria-label="ลด"
            >
              −
            </button>
            <input
              className="input h-9 w-16 text-center text-lg font-semibold tabular-nums"
              inputMode="numeric"
              value={qty}
              onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
            <button type="button" className="h-9 w-9 rounded-md border border-zinc-300 bg-white" onClick={() => setQty(String((Number(qty) || 0) + 1))} aria-label="เพิ่ม">
              +
            </button>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ADJUST_REASONS.map((r) => (
          <Chip key={r} active={reason === r} onClick={() => setReason(r)}>
            {r}
          </Chip>
        ))}
      </div>
      {mutation.isError && <p className="text-xs text-red-600">{mutation.error instanceof ApiClientError ? mutation.error.message : "เกิดข้อผิดพลาด"}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-primary btn-sm" disabled={!valid || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
          บันทึกจำนวนใหม่
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={onDone}>
          ยกเลิก
        </button>
      </div>
    </div>
  );
}
