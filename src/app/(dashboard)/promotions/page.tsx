"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { bahtToSatang, formatDate, formatMoney } from "@/lib/format";
import { ActiveBadge, ConfirmDialog, EmptyRow, Field, Modal, PageHeader, Tabs, TextField, errorMessage } from "@/components/ui";
import type { Branch } from "@/lib/types";

type PromotionType = "percent" | "amount" | "buy_x_get_y" | "buy_x_get_gift" | "spend_x_get_y" | "coupon";

type BuyScope = "lens" | "all" | "products";
const BUY_SCOPE_LABEL: Record<BuyScope, string> = { lens: "คอนแทคเลนส์ทั้งหมด (คละรุ่นได้)", all: "สินค้าทุกอย่าง", products: "เฉพาะบางรุ่น (เลือกเอง)" };

interface ProductOption {
  _id: string;
  name: string;
}

function useProductOptions(enabled = true) {
  return useQuery({ queryKey: ["products", "all-active"], queryFn: () => apiFetch<{ items: ProductOption[] }>("/products", { query: { active: "true" } }), enabled });
}

interface Promotion {
  _id: string;
  name: string;
  type: PromotionType;
  scopeBranchIds: string[];
  scopeChannels: string[];
  startAt: string;
  endAt: string | null; // null = no end date
  stackable: boolean;
  config: {
    percentOff?: number;
    amountOff?: number;
    buyQty?: number;
    getQty?: number;
    buyScope?: BuyScope;
    buyProductIds?: string[];
    giftProductIds?: string[];
    spendThreshold?: number;
    spendDiscountAmount?: number;
  };
  active: boolean;
}
interface Coupon {
  _id: string;
  code: string;
  promotionId: { _id: string; name: string } | null;
  usageLimit?: number;
  perCustomerLimit?: number;
  usedCount: number;
  active: boolean;
}

const TYPE_LABEL: Record<PromotionType, string> = {
  percent: "ลดเปอร์เซ็นต์",
  amount: "ลดจำนวนเงิน",
  buy_x_get_y: "ซื้อ X ฟรีชิ้นถูกสุด",
  buy_x_get_gift: "ซื้อครบ แถมสินค้า",
  spend_x_get_y: "ซื้อครบ X ลด Y",
  coupon: "คูปอง",
};

const CHANNELS = [
  { value: "store", label: "หน้าร้าน" },
  { value: "online", label: "Online" },
  { value: "grab", label: "Grab" },
  { value: "line", label: "LINE" },
  { value: "facebook", label: "Facebook" },
  { value: "ig", label: "Instagram" },
  { value: "other", label: "อื่นๆ" },
];

function describeConfig(p: Promotion, productName: (id: string) => string): string {
  const c = p.config ?? {};
  switch (p.type) {
    case "percent":
      return `ลด ${c.percentOff ?? 0}%`;
    case "amount":
      return `ลด ฿${formatMoney(c.amountOff)}`;
    case "buy_x_get_y":
      return `ซื้อ ${c.buyQty ?? "-"} ฟรี ${c.getQty ?? "-"} ชิ้นที่ถูกสุด`;
    case "buy_x_get_gift": {
      const names = (ids: string[] = []) => ids.slice(0, 2).map(productName).join(" / ") + (ids.length > 2 ? ` และอีก ${ids.length - 2} รายการ` : "");
      const buying = c.buyScope === "products" ? names(c.buyProductIds) : BUY_SCOPE_LABEL[c.buyScope ?? "lens"];
      return `ซื้อ ${buying} ครบ ${c.buyQty ?? "-"} แถม ${names(c.giftProductIds)} ${c.getQty ?? "-"} ชิ้น`;
    }
    case "spend_x_get_y":
      return `ครบ ฿${formatMoney(c.spendThreshold)} ลด ฿${formatMoney(c.spendDiscountAmount)}`;
    default:
      return "-";
  }
}

function promoStatus(p: Promotion): { label: string; cls: string } {
  if (!p.active) return { label: "ปิดใช้งาน", cls: "badge-muted" };
  const now = Date.now();
  if (new Date(p.startAt).getTime() > now) return { label: "ยังไม่เริ่ม", cls: "badge-warn" };
  if (p.endAt && new Date(p.endAt).getTime() < now) return { label: "หมดอายุ", cls: "badge-muted" };
  return { label: "กำลังใช้งาน", cls: "badge-primary" };
}

type TabKey = "promotions" | "coupons";

export default function PromotionsPage() {
  const [tab, setTab] = useState<TabKey>("promotions");
  return (
    <>
      <PageHeader
        title="โปรโมชั่น"
        description="ส่วนลดและคูปองสำหรับหน้าร้านและออนไลน์"
      />
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { key: "promotions", label: "โปรโมชั่น" },
          { key: "coupons", label: "คูปอง" },
        ]}
      />
      {tab === "promotions" ? <PromotionsPanel /> : <CouponsPanel />}
    </>
  );
}

function PromotionsPanel() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["promotions"], queryFn: () => apiFetch<{ items: Promotion[] }>("/promotions") });
  const productsQuery = useProductOptions(Boolean(query.data?.items.some((p) => p.type === "buy_x_get_gift")));
  const productName = (id: string) => productsQuery.data?.items.find((p) => p._id === id)?.name ?? "สินค้า";
  const [editing, setEditing] = useState<Promotion | "new" | null>(null);
  const [deleting, setDeleting] = useState<Promotion | null>(null);

  const toggleMutation = useMutation({
    mutationFn: (p: Promotion) => apiFetch(`/promotions/${p._id}`, { method: "PATCH", body: { active: !p.active } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["promotions"] }),
  });

  return (
    <>
      <div className="flex justify-end">
        <button className="btn-primary" onClick={() => setEditing("new")}>
          + สร้างโปรโมชั่น
        </button>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>ชื่อ</th>
              <th>ประเภท</th>
              <th>เงื่อนไข</th>
              <th>ระยะเวลา</th>
              <th>ซ้อนได้</th>
              <th>สถานะ</th>
              <th className="text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {query.data?.items.length === 0 && <EmptyRow colSpan={7} text="ยังไม่มีโปรโมชั่น" />}
            {query.data?.items.map((p) => {
              const status = promoStatus(p);
              return (
                <tr key={p._id}>
                  <td className="font-medium text-zinc-800">{p.name}</td>
                  <td>{TYPE_LABEL[p.type] ?? p.type}</td>
                  <td className="text-zinc-500">{describeConfig(p, productName)}</td>
                  <td className="whitespace-nowrap text-xs">
                    {formatDate(p.startAt)} – {p.endAt ? formatDate(p.endAt) : "ไม่จำกัด"}
                  </td>
                  <td>{p.stackable ? "ได้" : "-"}</td>
                  <td>
                    <span className={status.cls}>{status.label}</span>
                  </td>
                  <td>
                    <div className="flex justify-end gap-3">
                      <button className="link" onClick={() => setEditing(p)}>
                        แก้ไข
                      </button>
                      <button className="link" disabled={toggleMutation.isPending} onClick={() => toggleMutation.mutate(p)}>
                        {p.active ? "ปิด" : "เปิด"}
                      </button>
                      <button className="link-danger" onClick={() => setDeleting(p)}>
                        ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <PromotionFormModal
          promotion={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["promotions"] });
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="ลบโปรโมชั่น"
          message={
            <>
              ต้องการลบ <b>{deleting.name}</b> ใช่หรือไม่? หากเคยถูกใช้ในบิลหรือมีคูปองผูกอยู่จะลบไม่ได้ ให้ปิดใช้งานแทน
            </>
          }
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await apiFetch(`/promotions/${deleting._id}`, { method: "DELETE" });
            qc.invalidateQueries({ queryKey: ["promotions"] });
          }}
        />
      )}
    </>
  );
}

function toDateInput(iso: string | undefined, fallback: Date): string {
  const d = iso ? new Date(iso) : fallback;
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function PromotionFormModal({ promotion, onClose, onSaved }: { promotion: Promotion | null; onClose: () => void; onSaved: () => void }) {
  const branchesQuery = useQuery({ queryKey: ["branches"], queryFn: () => apiFetch<{ items: Branch[] }>("/branches") });
  const c = promotion?.config ?? {};
  const baht = (v?: number) => (v === undefined ? "" : String(v / 100));

  const [name, setName] = useState(promotion?.name ?? "");
  const [type, setType] = useState<PromotionType>(promotion?.type ?? "percent");
  const [startAt, setStartAt] = useState(() => toDateInput(promotion?.startAt, new Date()));
  const [endAt, setEndAt] = useState(() => toDateInput(promotion?.endAt ?? undefined, new Date(Date.now() + 30 * 86400000)));
  const [noEnd, setNoEnd] = useState(promotion !== null && !promotion.endAt);
  const [stackable, setStackable] = useState(promotion?.stackable ?? false);
  const [percentOff, setPercentOff] = useState(c.percentOff !== undefined ? String(c.percentOff) : "10");
  const [amountOff, setAmountOff] = useState(baht(c.amountOff));
  const [buyQty, setBuyQty] = useState(c.buyQty !== undefined ? String(c.buyQty) : "2");
  const [getQty, setGetQty] = useState(c.getQty !== undefined ? String(c.getQty) : "1");
  const [buyScope, setBuyScope] = useState<BuyScope>(c.buyScope ?? "lens");
  const [buyProductIds, setBuyProductIds] = useState<string[]>(c.buyProductIds ?? []);
  const [giftProductIds, setGiftProductIds] = useState<string[]>(c.giftProductIds ?? []);
  const [spendThreshold, setSpendThreshold] = useState(baht(c.spendThreshold));
  const [spendDiscountAmount, setSpendDiscountAmount] = useState(baht(c.spendDiscountAmount));
  const [channels, setChannels] = useState<string[]>(promotion?.scopeChannels ?? []);
  const [branchIds, setBranchIds] = useState<string[]>(promotion?.scopeBranchIds ?? []);
  const [error, setError] = useState<string | null>(null);

  const config = (() => {
    switch (type) {
      case "percent":
        return { percentOff: Number(percentOff) };
      case "amount":
        return { amountOff: bahtToSatang(Number(amountOff) || 0) };
      case "buy_x_get_y":
        return { buyQty: Number(buyQty), getQty: Number(getQty) };
      case "buy_x_get_gift":
        return { buyQty: Number(buyQty), getQty: Number(getQty), buyScope, ...(buyScope === "products" ? { buyProductIds } : {}), giftProductIds };
      case "spend_x_get_y":
        return { spendThreshold: bahtToSatang(Number(spendThreshold) || 0), spendDiscountAmount: bahtToSatang(Number(spendDiscountAmount) || 0) };
      default:
        return {};
    }
  })();

  const isGift = type === "buy_x_get_gift";
  const wholeNumber = (v: string) => Number.isInteger(Number(v)) && Number(v) >= 1;
  const giftReady = !isGift || (wholeNumber(buyQty) && wholeNumber(getQty) && giftProductIds.length > 0 && (buyScope !== "products" || buyProductIds.length > 0));

  const mutation = useMutation({
    mutationFn: () => {
      const end = new Date(endAt || startAt);
      end.setHours(23, 59, 59, 999);
      const body = {
        name,
        type,
        startAt: new Date(startAt).toISOString(),
        endAt: noEnd ? null : end.toISOString(),
        stackable: isGift ? false : stackable, // a coupon cannot carry a gift
        config,
        scopeChannels: channels,
        scopeBranchIds: branchIds,
      };
      return promotion ? apiFetch(`/promotions/${promotion._id}`, { method: "PATCH", body }) : apiFetch("/promotions", { method: "POST", body });
    },
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  const toggle = (list: string[], setList: (v: string[]) => void, value: string) =>
    setList(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const chip = (checked: boolean) =>
    `cursor-pointer rounded-lg border px-2.5 py-1 text-xs ${checked ? "border-primary-300 bg-primary-50 text-primary-800" : "border-zinc-200 text-zinc-500 hover:border-zinc-300"}`;

  return (
    <Modal
      title={promotion ? "แก้ไขโปรโมชั่น" : "สร้างโปรโมชั่น"}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="btn-primary" disabled={!name || !startAt || (!noEnd && !endAt) || !giftReady || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
            บันทึก
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="ชื่อโปรโมชั่น" value={name} onChange={setName} className="sm:col-span-2" />
        <Field label="ประเภท" className="sm:col-span-2">
          <select className="input" value={type} onChange={(e) => setType(e.target.value as PromotionType)}>
            <option value="percent">ลดเปอร์เซ็นต์ (ต่อชิ้น)</option>
            <option value="amount">ลดจำนวนเงิน (ต่อชิ้น)</option>
            <option value="buy_x_get_gift">ซื้อครบกี่ชิ้น แถมสินค้าที่เลือก</option>
            <option value="buy_x_get_y">ซื้อ X ชิ้น ฟรี Y ชิ้นที่ถูกที่สุดในบิล</option>
            <option value="spend_x_get_y">ซื้อครบ X บาท ลด Y บาท</option>
          </select>
        </Field>
        {type === "percent" && <TextField label="ลด (%)" type="number" value={percentOff} onChange={setPercentOff} />}
        {type === "amount" && <TextField label="ลด (บาท)" type="number" value={amountOff} onChange={setAmountOff} />}
        {type === "buy_x_get_y" && (
          <>
            <TextField label="ซื้อ (ชิ้น)" type="number" value={buyQty} onChange={setBuyQty} />
            <TextField label="แถม (ชิ้น)" type="number" value={getQty} onChange={setGetQty} />
          </>
        )}
        {isGift && (
          <>
            <TextField label="ซื้อครบ (ชิ้น/คู่)" type="number" value={buyQty} onChange={setBuyQty} />
            <TextField label="แถม (ชิ้น)" type="number" value={getQty} onChange={setGetQty} />
            <Field label="นับจากสินค้า" className="sm:col-span-2">
              <select className="input" value={buyScope} onChange={(e) => setBuyScope(e.target.value as BuyScope)}>
                {(Object.keys(BUY_SCOPE_LABEL) as BuyScope[]).map((s) => (
                  <option key={s} value={s}>
                    {BUY_SCOPE_LABEL[s]}
                  </option>
                ))}
              </select>
            </Field>
            {buyScope === "products" && (
              <Field label="สินค้าที่ต้องซื้อ (คละกันได้)" className="sm:col-span-2">
                <ProductMultiSelect value={buyProductIds} onChange={setBuyProductIds} />
              </Field>
            )}
            <Field label="ของแถม (เลือกหลายอย่างได้ พนักงานจะเลือกให้ลูกค้าตอนขาย)" className="sm:col-span-2">
              <ProductMultiSelect value={giftProductIds} onChange={setGiftProductIds} />
            </Field>
            <p className="text-xs text-zinc-500 sm:col-span-2">
              ซื้อครบหลายรอบได้ของแถมเพิ่มตามรอบ เช่น ซื้อ {Number(buyQty) * 2 || "-"} แถม {Number(getQty) * 2 || "-"}
            </p>
          </>
        )}
        {type === "spend_x_get_y" && (
          <>
            <TextField label="ยอดซื้อขั้นต่ำ (บาท)" type="number" value={spendThreshold} onChange={setSpendThreshold} />
            <TextField label="ลด (บาท)" type="number" value={spendDiscountAmount} onChange={setSpendDiscountAmount} />
          </>
        )}
        <TextField label="วันเริ่ม" type="date" value={startAt} onChange={setStartAt} className="col-start-1" />
        {noEnd ? (
          <Field label="วันสิ้นสุด">
            <div className="input flex items-center text-zinc-500">ไม่จำกัด</div>
          </Field>
        ) : (
          <TextField label="วันสิ้นสุด" type="date" value={endAt} onChange={setEndAt} />
        )}
        <label className="flex items-center gap-2 text-sm text-zinc-700 sm:col-span-2">
          <input type="checkbox" className="accent-primary-500" checked={noEnd} onChange={(e) => setNoEnd(e.target.checked)} />
          ไม่จำกัดระยะเวลา (ใช้ได้จนกว่าจะกดปิดโปร)
        </label>

        <Field label="ช่องทาง (ไม่เลือก = ทุกช่องทาง)" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((ch) => (
              <button key={ch.value} type="button" className={chip(channels.includes(ch.value))} onClick={() => toggle(channels, setChannels, ch.value)}>
                {ch.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="สาขา (ไม่เลือก = ทุกสาขา)" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            {branchesQuery.data?.items.map((b) => (
              <button key={b._id} type="button" className={chip(branchIds.includes(b._id))} onClick={() => toggle(branchIds, setBranchIds, b._id)}>
                {b.name}
              </button>
            ))}
          </div>
        </Field>

        {!isGift && (
          <label className="flex sm:col-span-2 items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" className="accent-primary-500" checked={stackable} onChange={(e) => setStackable(e.target.checked)} />
            ให้ซ้อนกับโปรโมชั่น/คูปองอื่นได้ (จำเป็นสำหรับผูกคูปอง)
          </label>
        )}
      </div>
      {error && <p className="error-text mt-3">{error}</p>}
    </Modal>
  );
}

/** Search and tick products; the ticked ones stay visible as removable chips. */
function ProductMultiSelect({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const query = useProductOptions();
  const [search, setSearch] = useState("");
  const products = query.data?.items ?? [];
  const term = search.trim().toLowerCase();
  // "[ชีท]" products only hold sales history imported from the old sheet; they are never sold or given away.
  const shown = products.filter((p) => !p.name.startsWith("[ชีท]") && (!term || p.name.toLowerCase().includes(term))).sort((a, b) => a.name.localeCompare(b.name, "th"));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  return (
    <div>
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((id) => (
            <button key={id} type="button" className="rounded-lg bg-primary-100 px-2.5 py-1 text-xs font-medium text-primary-900" onClick={() => toggle(id)} title="เอาออก">
              {products.find((p) => p._id === id)?.name ?? "สินค้าที่ปิดการขาย"} ×
            </button>
          ))}
        </div>
      )}
      <input className="input" type="search" placeholder="ค้นหาสินค้า" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-zinc-200">
        {query.isLoading && <p className="p-3 text-sm text-zinc-500">กำลังโหลด...</p>}
        {!query.isLoading && shown.length === 0 && <p className="p-3 text-sm text-zinc-500">ไม่พบสินค้า</p>}
        {shown.map((p) => (
          <label key={p._id} className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-zinc-800 hover:bg-primary-50">
            <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={value.includes(p._id)} onChange={() => toggle(p._id)} />
            {p.name}
          </label>
        ))}
      </div>
    </div>
  );
}

function CouponsPanel() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["coupons"], queryFn: () => apiFetch<{ items: Coupon[] }>("/coupons") });
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  const [deleting, setDeleting] = useState<Coupon | null>(null);

  const toggleMutation = useMutation({
    mutationFn: (c: Coupon) => apiFetch(`/coupons/${c._id}`, { method: "PATCH", body: { active: !c.active } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["coupons"] }),
  });

  return (
    <>
      <div className="flex justify-end">
        <button className="btn-primary" onClick={() => setEditing("new")}>
          + สร้างคูปอง
        </button>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>โค้ด</th>
              <th>โปรโมชั่น</th>
              <th className="text-right">ใช้ไปแล้ว</th>
              <th className="text-right">จำกัดต่อลูกค้า</th>
              <th>สถานะ</th>
              <th className="text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            {query.data?.items.length === 0 && <EmptyRow colSpan={6} text="ยังไม่มีคูปอง" />}
            {query.data?.items.map((c) => (
              <tr key={c._id}>
                <td className="font-mono text-xs font-medium text-zinc-800">{c.code}</td>
                <td>{c.promotionId?.name ?? "-"}</td>
                <td className="text-right tabular-nums">
                  {c.usedCount}
                  {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                </td>
                <td className="text-right tabular-nums">{c.perCustomerLimit ?? "-"}</td>
                <td>
                  <ActiveBadge active={c.active} />
                </td>
                <td>
                  <div className="flex justify-end gap-3">
                    <button className="link" onClick={() => setEditing(c)}>
                      แก้ไข
                    </button>
                    <button className="link" disabled={toggleMutation.isPending} onClick={() => toggleMutation.mutate(c)}>
                      {c.active ? "ปิด" : "เปิด"}
                    </button>
                    <button className="link-danger" onClick={() => setDeleting(c)}>
                      ลบ
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <CouponFormModal
          coupon={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["coupons"] });
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="ลบคูปอง"
          message={
            <>
              ต้องการลบคูปอง <b>{deleting.code}</b> ใช่หรือไม่? คูปองที่ถูกใช้แล้วจะลบไม่ได้
            </>
          }
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await apiFetch(`/coupons/${deleting._id}`, { method: "DELETE" });
            qc.invalidateQueries({ queryKey: ["coupons"] });
          }}
        />
      )}
    </>
  );
}

function CouponFormModal({ coupon, onClose, onSaved }: { coupon: Coupon | null; onClose: () => void; onSaved: () => void }) {
  const promoQuery = useQuery({ queryKey: ["promotions"], queryFn: () => apiFetch<{ items: Promotion[] }>("/promotions") });
  const [code, setCode] = useState(coupon?.code ?? "");
  const [promotionId, setPromotionId] = useState(coupon?.promotionId?._id ?? "");
  const [usageLimit, setUsageLimit] = useState(coupon?.usageLimit !== undefined ? String(coupon.usageLimit) : "");
  const [perCustomerLimit, setPerCustomerLimit] = useState(coupon?.perCustomerLimit !== undefined ? String(coupon.perCustomerLimit) : "");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        code,
        promotionId,
        usageLimit: usageLimit ? Number(usageLimit) : undefined,
        perCustomerLimit: perCustomerLimit ? Number(perCustomerLimit) : undefined,
      };
      return coupon ? apiFetch(`/coupons/${coupon._id}`, { method: "PATCH", body }) : apiFetch("/coupons", { method: "POST", body });
    },
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      title={coupon ? "แก้ไขคูปอง" : "สร้างคูปอง"}
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="btn-primary" disabled={!code || !promotionId || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
            บันทึก
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="โค้ดคูปอง" value={code} onChange={(v) => setCode(v.toUpperCase())} className="sm:col-span-2" />
        <Field label="ผูกกับโปรโมชั่น (ต้องตั้งให้ซ้อนได้)" className="sm:col-span-2">
          <select className="input" value={promotionId} onChange={(e) => setPromotionId(e.target.value)}>
            <option value="">เลือกโปรโมชั่น</option>
            {promoQuery.data?.items
              .filter((p) => p.stackable || p._id === promotionId)
              .map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
          </select>
        </Field>
        <TextField label="จำกัดจำนวนครั้งทั้งหมด" type="number" value={usageLimit} onChange={setUsageLimit} placeholder="ไม่จำกัด" />
        <TextField label="จำกัดต่อลูกค้า" type="number" value={perCustomerLimit} onChange={setPerCustomerLimit} placeholder="ไม่จำกัด" />
      </div>
      {error && <p className="error-text mt-3">{error}</p>}
    </Modal>
  );
}
