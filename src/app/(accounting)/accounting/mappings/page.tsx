"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useAuthStore } from "@/lib/authStore";
import { ActiveBadge, EmptyRow, Field, Modal, PageHeader, TextField, errorMessage } from "@/components/ui";
import type { AccountingBranch, PeakMapping } from "@/lib/accounting";

const POWER_LABEL: Record<string, string> = { zero: "ไม่มีค่าสายตา (ปกติ)", nonzero: "มีค่าสายตา" };

export default function PeakMappingsPage() {
  const isAdmin = useAuthStore((s) => s.user?.role === "admin");
  const qc = useQueryClient();
  const [editing, setEditing] = useState<PeakMapping | "new" | null>(null);

  const mappings = useQuery({ queryKey: ["peak-mappings"], queryFn: () => apiFetch<{ items: PeakMapping[] }>("/accounting/peak-mappings") });
  const seed = useMutation({
    mutationFn: () => apiFetch<{ added: number; items: PeakMapping[] }>("/accounting/peak-mappings/seed-defaults", { method: "POST" }),
    onSuccess: (data) => qc.setQueryData(["peak-mappings"], { items: data.items }),
  });

  const items = mappings.data?.items ?? [];

  return (
    <>
      <PageHeader
        title="รหัสสินค้า"
        description="สินค้าใน ShikkuLens จะถูกรวมเป็นบรรทัดตามรหัสนี้ในใบสรุปรายวัน (เช่น คอนแทคเลนส์ปกติทุกรุ่นราคา 99 = P00008 บรรทัดเดียว)"
        actions={
          isAdmin && (
            <>
              <button className="btn-secondary" disabled={seed.isPending} aria-busy={seed.isPending} onClick={() => seed.mutate()}>
                เพิ่มรหัสเริ่มต้น
              </button>
              <button className="btn-primary" onClick={() => setEditing("new")}>
                เพิ่มรหัส
              </button>
            </>
          )
        }
      />
      {seed.data && <p className="text-sm text-zinc-600">เพิ่มรหัสใหม่ {seed.data.added} รายการ</p>}
      {!isAdmin && <p className="text-sm text-zinc-500">ดูได้อย่างเดียว — ถ้าต้องเพิ่มหรือแก้รหัส แจ้งเจ้าของร้าน</p>}

      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>รหัส</th>
              <th>ชื่อในเอกสาร</th>
              <th>หน่วย</th>
              <th>สินค้าที่นับเข้ารหัสนี้</th>
              <th>เงื่อนไขค่าสายตา</th>
              <th className="text-right">ลำดับ</th>
              <th>สถานะ</th>
              {isAdmin && <th />}
            </tr>
          </thead>
          <tbody>
            {mappings.isLoading && <EmptyRow colSpan={8} text="กำลังโหลด..." />}
            {!mappings.isLoading && items.length === 0 && <EmptyRow colSpan={8} text={isAdmin ? 'ยังไม่มีรหัส — กด "เพิ่มรหัสเริ่มต้น"' : "ยังไม่มีรหัส"} />}
            {items.map((m) => {
              const matches = [...m.categories.map((c) => `หมวด: ${c.name}`), ...m.products.map((p) => p.name)];
              return (
                <tr key={m._id}>
                  <td className="font-medium tabular-nums">{m.peakCode}</td>
                  <td>{m.peakName}</td>
                  <td>{m.unit}</td>
                  <td className="max-w-md text-sm">
                    {matches.length > 0 ? matches.join(", ") : <span className="badge-warn">ยังไม่ได้เลือกสินค้า</span>}
                  </td>
                  <td className="text-sm text-zinc-600">{m.power ? POWER_LABEL[m.power] : "-"}</td>
                  <td className="text-right tabular-nums">{m.priority}</td>
                  <td>
                    <ActiveBadge active={m.active} />
                  </td>
                  {isAdmin && (
                    <td className="text-right">
                      <button className="btn-secondary btn-sm" onClick={() => setEditing(m)}>
                        แก้ไข
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <BranchLabels isAdmin={isAdmin} />

      {editing && isAdmin && (
        <MappingForm
          mapping={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["peak-mappings"] });
            qc.invalidateQueries({ queryKey: ["accounting-days"] });
            qc.invalidateQueries({ queryKey: ["accounting-receipt"] });
          }}
        />
      )}
    </>
  );
}

function MappingForm({ mapping, onClose, onSaved }: { mapping: PeakMapping | null; onClose: () => void; onSaved: () => void }) {
  const [peakCode, setPeakCode] = useState(mapping?.peakCode ?? "");
  const [peakName, setPeakName] = useState(mapping?.peakName ?? "");
  const [unit, setUnit] = useState(mapping?.unit ?? "ชิ้น");
  const [power, setPower] = useState<string>(mapping?.power ?? "");
  const [priority, setPriority] = useState(String(mapping?.priority ?? 0));
  const [active, setActive] = useState(mapping?.active ?? true);
  const [productIds, setProductIds] = useState<string[]>(mapping?.productIds.map(String) ?? []);
  const [categoryIds, setCategoryIds] = useState<string[]>(mapping?.categoryIds.map(String) ?? []);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const options = useQuery({
    queryKey: ["peak-mapping-options"],
    queryFn: () => apiFetch<{ products: { _id: string; name: string; categoryId?: string }[]; categories: { _id: string; name: string }[] }>("/accounting/peak-mappings/options"),
  });
  const term = search.trim().toLowerCase();
  const products = useMemo(
    () => (options.data?.products ?? []).filter((p) => productIds.includes(p._id) || !term || p.name.toLowerCase().includes(term)),
    [options.data, productIds, term],
  );

  const save = useMutation({
    mutationFn: () => {
      const body = { peakCode, peakName, unit, power: power || null, priority: Number(priority) || 0, active, productIds, categoryIds };
      return mapping ? apiFetch(`/accounting/peak-mappings/${mapping._id}`, { method: "PATCH", body }) : apiFetch("/accounting/peak-mappings", { method: "POST", body });
    },
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return (
    <Modal
      title={mapping ? `แก้ไข ${mapping.peakCode}` : "เพิ่มรหัสสินค้า"}
      size="xl"
      onClose={onClose}
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="btn-primary" disabled={!peakCode || !peakName || !unit || save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>
            บันทึก
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <TextField label="รหัส" value={peakCode} onChange={setPeakCode} />
        <TextField label="ชื่อในเอกสาร" value={peakName} onChange={setPeakName} />
        <TextField label="หน่วย" value={unit} onChange={setUnit} />
        <Field label="เงื่อนไขค่าสายตา">
          <select className="input" value={power} onChange={(e) => setPower(e.target.value)}>
            <option value="">ไม่สนใจค่าสายตา</option>
            <option value="zero">เฉพาะไม่มีค่าสายตา (ปกติ / 0.00)</option>
            <option value="nonzero">เฉพาะมีค่าสายตา</option>
          </select>
        </Field>
        <Field label="ลำดับ (ตรงหลายรหัส เลือกเลขมากกว่า)">
          <input className="input" inputMode="numeric" value={priority} onChange={(e) => setPriority(e.target.value.replace(/[^\d-]/g, ""))} />
        </Field>
        <label className="flex items-center gap-2 pt-6 text-sm text-zinc-700">
          <input type="checkbox" className="h-4 w-4 accent-primary-600" checked={active} onChange={(e) => setActive(e.target.checked)} />
          เปิดใช้งาน
        </label>
      </div>

      <div className="mt-5">
        <p className="label">ทั้งหมวด</p>
        <div className="flex flex-wrap gap-2">
          {(options.data?.categories ?? []).map((c) => (
            <Check key={c._id} checked={categoryIds.includes(c._id)} onChange={() => toggle(categoryIds, setCategoryIds, c._id)}>
              {c.name}
            </Check>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="label mb-0">หรือเลือกรุ่นสินค้า ({productIds.length} รุ่น)</p>
          <input className="input w-56 py-1.5" type="search" placeholder="ค้นหารุ่น" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="flex max-h-64 flex-wrap gap-2 overflow-y-auto rounded-lg border border-zinc-100 p-2">
          {options.isLoading && <p className="text-sm text-zinc-400">กำลังโหลด...</p>}
          {products.map((p) => (
            <Check key={p._id} checked={productIds.includes(p._id)} onChange={() => toggle(productIds, setProductIds, p._id)}>
              {p.name}
            </Check>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">ถ้าสินค้าตรงทั้งรุ่นและหมวดของคนละรหัส ระบบเลือกรหัสที่ลำดับสูงกว่า ถ้าลำดับเท่ากันจะเลือกรหัสที่ระบุรุ่น</p>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </Modal>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm ${checked ? "border-primary-300 bg-primary-50 text-primary-800" : "border-zinc-200 text-zinc-600"}`}
    >
      <input type="checkbox" className="accent-primary-500" checked={checked} onChange={onChange} />
      {children}
    </label>
  );
}

function BranchLabels({ isAdmin }: { isAdmin: boolean }) {
  const qc = useQueryClient();
  const branches = useQuery({ queryKey: ["accounting-branches"], queryFn: () => apiFetch<{ items: AccountingBranch[] }>("/accounting/branches") });
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const labels = draft ?? Object.fromEntries((branches.data?.items ?? []).map((b) => [b._id, b.peakLabel]));

  const save = useMutation({
    mutationFn: () => apiFetch<{ items: AccountingBranch[] }>("/accounting/branch-labels", { method: "PUT", body: { labels } }),
    onSuccess: (data) => {
      qc.setQueryData(["accounting-branches"], data);
      setDraft(null);
    },
  });

  return (
    <div className="card flex flex-col gap-3 p-5">
      <div>
        <h2 className="font-semibold text-zinc-900">ชื่อสาขาในเอกสาร</h2>
        <p className="text-sm text-zinc-500">ชื่อที่แสดงบนใบเสร็จของแต่ละสาขา เช่น &quot;สำนักงานใหญ่&quot; หรือ &quot;สาขา&quot;</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(branches.data?.items ?? []).map((b) => (
          <label key={b._id} className="flex flex-col gap-1 text-sm text-zinc-600">
            {b.name}
            <input
              className="input"
              list="peak-branch-labels"
              disabled={!isAdmin}
              placeholder="เช่น สำนักงานใหญ่"
              value={labels[b._id] ?? ""}
              onChange={(e) => setDraft({ ...labels, [b._id]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <datalist id="peak-branch-labels">
        <option value="สำนักงานใหญ่" />
        <option value="สาขา" />
      </datalist>
      {isAdmin && (
        <button className="btn-primary self-start" disabled={!draft || save.isPending} aria-busy={save.isPending} onClick={() => save.mutate()}>
          บันทึกชื่อสาขา
        </button>
      )}
      {save.isError && <p className="text-sm text-red-600">{errorMessage(save.error)}</p>}
    </div>
  );
}
