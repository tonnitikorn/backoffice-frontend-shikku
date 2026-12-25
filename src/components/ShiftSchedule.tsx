"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/apiClient";
import { useEffectiveBranchId } from "@/lib/useEffectiveBranch";
import { formatDate } from "@/lib/format";
import { ActiveBadge, ConfirmDialog, EmptyRow, Field, Modal, Notice, TextField, errorMessage } from "@/components/ui";
import type { Branch } from "@/lib/types";

export interface ScheduleEntry {
  _id: string;
  date: string;
  status: "draft" | "published";
  userId?: { _id: string; name: string };
  shiftDefinitionId: { _id: string; name: string; startTime: string; endTime: string } | null;
  branchId: Branch;
}
export interface ShiftDefinition {
  _id: string;
  branchId: string;
  name: string;
  startTime: string;
  endTime: string;
  active: boolean;
}

/** Shift patterns and the monthly calendar of one branch. Shown at /schedule and as a tab of /shifts. */
export function SchedulePanel() {
  const branchesQuery = useQuery({ queryKey: ["branches"], queryFn: () => apiFetch<{ items: Branch[] }>("/branches") });
  const effectiveBranchId = useEffectiveBranchId();
  const [picked, setPicked] = useState("");
  // Open on a branch straight away: an empty page looks like the schedule is gone.
  const branchId = picked || effectiveBranchId || (branchesQuery.data?.items.find((b) => b.active)?._id ?? "");

  return (
    <>
      <Field label="สาขา" className="max-w-xs">
        <select className="input" value={branchId} onChange={(e) => setPicked(e.target.value)}>
          {branchesQuery.data?.items
            .filter((b) => b.active)
            .map((b) => (
              <option key={b._id} value={b._id}>
                {b.name}
              </option>
            ))}
        </select>
      </Field>
      {branchId ? (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <ShiftDefinitionsPanel branchId={branchId} />
          </div>
          <div className="lg:col-span-3">
            <CalendarPanel branchId={branchId} />
          </div>
        </div>
      ) : (
        <Notice>กำลังโหลด...</Notice>
      )}
    </>
  );
}

function ShiftDefinitionsPanel({ branchId }: { branchId: string }) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["shift-defs", branchId],
    queryFn: () => apiFetch<{ items: ShiftDefinition[] }>("/shifts/definitions", { query: { branchId } }),
  });
  const [editing, setEditing] = useState<ShiftDefinition | "new" | null>(null);
  const [deleting, setDeleting] = useState<ShiftDefinition | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["shift-defs", branchId] });

  const toggleMutation = useMutation({
    mutationFn: (d: ShiftDefinition) => apiFetch(`/shifts/definitions/${d._id}`, { method: "PATCH", body: { active: !d.active } }),
    onSuccess: refresh,
  });

  return (
    <div className="card">
      <div className="flex items-center justify-between px-5 pt-4 pb-2">
        <p className="text-sm font-medium text-zinc-700">รูปแบบกะ</p>
        <button className="btn-secondary btn-sm" onClick={() => setEditing("new")}>
          + เพิ่ม
        </button>
      </div>
      <table className="data-table">
        <tbody>
          {query.data?.items.length === 0 && <EmptyRow colSpan={3} text="ยังไม่มีรูปแบบกะ" />}
          {query.data?.items.map((d) => (
            <tr key={d._id}>
              <td>
                <p className={`font-medium ${d.active ? "text-zinc-800" : "text-zinc-400"}`}>{d.name}</p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {d.startTime}–{d.endTime}
                </p>
              </td>
              <td>
                <ActiveBadge active={d.active} />
              </td>
              <td>
                <div className="flex justify-end gap-3">
                  <button className="link" onClick={() => setEditing(d)}>
                    แก้ไข
                  </button>
                  <button className="link" onClick={() => toggleMutation.mutate(d)}>
                    {d.active ? "ปิด" : "เปิด"}
                  </button>
                  <button className="link-danger" onClick={() => setDeleting(d)}>
                    ลบ
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {editing && (
        <ShiftDefinitionModal
          branchId={branchId}
          def={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="ลบรูปแบบกะ"
          message={
            <>
              ต้องการลบกะ <b>{deleting.name}</b> ใช่หรือไม่? หากถูกใช้ในตารางกะแล้วจะลบไม่ได้ ให้ปิดใช้งานแทน
            </>
          }
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await apiFetch(`/shifts/definitions/${deleting._id}`, { method: "DELETE" });
            refresh();
          }}
        />
      )}
    </div>
  );
}

function ShiftDefinitionModal({ branchId, def, onClose, onSaved }: { branchId: string; def: ShiftDefinition | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(def?.name ?? "");
  const [startTime, setStartTime] = useState(def?.startTime ?? "10:00");
  const [endTime, setEndTime] = useState(def?.endTime ?? "18:00");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      def
        ? apiFetch(`/shifts/definitions/${def._id}`, { method: "PATCH", body: { name, startTime, endTime } })
        : apiFetch("/shifts/definitions", { method: "POST", body: { branchId, name, startTime, endTime } }),
    onSuccess: onSaved,
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Modal
      title={def ? "แก้ไขรูปแบบกะ" : "เพิ่มรูปแบบกะ"}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>
            ยกเลิก
          </button>
          <button className="btn-primary" disabled={!name || !startTime || !endTime || mutation.isPending} aria-busy={mutation.isPending} onClick={() => mutation.mutate()}>
            บันทึก
          </button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField label="ชื่อกะ" value={name} onChange={setName} placeholder="เช่น กะเช้า" className="sm:col-span-2" />
        <TextField label="เริ่ม" type="time" value={startTime} onChange={setStartTime} />
        <TextField label="สิ้นสุด" type="time" value={endTime} onChange={setEndTime} />
      </div>
      {error && <p className="error-text mt-3">{error}</p>}
    </Modal>
  );
}

function CalendarPanel({ branchId }: { branchId: string }) {
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [userId, setUserId] = useState("");
  const [shiftDefinitionId, setShiftDefinitionId] = useState("");
  const [date, setDate] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [deleting, setDeleting] = useState<ScheduleEntry | null>(null);

  const calendarQuery = useQuery({
    queryKey: ["schedule-calendar", branchId, year, month],
    queryFn: () => apiFetch<{ items: ScheduleEntry[] }>("/shifts/schedule/calendar", { query: { branchId, year, month } }),
  });
  const defsQuery = useQuery({
    queryKey: ["shift-defs", branchId],
    queryFn: () => apiFetch<{ items: ShiftDefinition[] }>("/shifts/definitions", { query: { branchId } }),
  });
  const usersQuery = useQuery({
    queryKey: ["users"],
    queryFn: () => apiFetch<{ items: { id: string; name: string; branchIds: string[]; active: boolean; role: string }[] }>("/users"),
  });
  const staff = (usersQuery.data?.items ?? []).filter((u) => u.active && (u.role === "admin" || u.branchIds.includes(branchId)));
  const refresh = () => qc.invalidateQueries({ queryKey: ["schedule-calendar", branchId] });

  const addMutation = useMutation({
    mutationFn: () => apiFetch("/shifts/schedule", { method: "POST", body: { branchId, entries: [{ userId, shiftDefinitionId, date }] } }),
    onSuccess: () => {
      setMessage({ ok: true, text: "เพิ่มเข้าตารางแล้ว (ร่าง)" });
      refresh();
    },
    onError: (err) => setMessage({ ok: false, text: errorMessage(err) }),
  });
  const publishMutation = useMutation({
    mutationFn: () => apiFetch("/shifts/schedule/publish", { method: "POST", body: { branchId, year, month } }),
    onSuccess: () => {
      setMessage({ ok: true, text: "เผยแพร่ตารางกะแล้ว" });
      refresh();
    },
    onError: (err) => setMessage({ ok: false, text: errorMessage(err) }),
  });

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("th-TH", { month: "long", year: "numeric" });
  const drafts = calendarQuery.data?.items.filter((e) => e.status === "draft").length ?? 0;

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-3">
        <div className="flex items-center gap-1">
          <button className="btn-ghost btn-sm" onClick={() => shiftMonth(-1)} aria-label="เดือนก่อน">
            ‹
          </button>
          <p className="min-w-32 text-center text-sm font-medium text-zinc-700">{monthLabel}</p>
          <button className="btn-ghost btn-sm" onClick={() => shiftMonth(1)} aria-label="เดือนถัดไป">
            ›
          </button>
        </div>
        <button className="btn-primary btn-sm" disabled={publishMutation.isPending || drafts === 0} aria-busy={publishMutation.isPending} onClick={() => publishMutation.mutate()}>
          เผยแพร่ ({drafts} ร่าง)
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 border-y border-zinc-100 bg-zinc-50/50 px-5 py-4 sm:grid-cols-4">
        <Field label="พนักงาน">
          <select className="input input-sm" value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">เลือก</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="กะ">
          <select className="input input-sm" value={shiftDefinitionId} onChange={(e) => setShiftDefinitionId(e.target.value)}>
            <option value="">เลือก</option>
            {defsQuery.data?.items
              .filter((d) => d.active)
              .map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name} ({d.startTime}–{d.endTime})
                </option>
              ))}
          </select>
        </Field>
        <Field label="วันที่">
          <input type="date" className="input input-sm" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <button className="btn-secondary btn-sm w-full py-1.5" disabled={!userId || !shiftDefinitionId || !date || addMutation.isPending} aria-busy={addMutation.isPending} onClick={() => addMutation.mutate()}>
            + เพิ่มเข้าตาราง
          </button>
        </div>
        {message && <p className={`col-span-full text-xs ${message.ok ? "text-primary-700" : "text-red-500"}`}>{message.text}</p>}
      </div>

      <table className="data-table">
        <thead>
          <tr>
            <th>วันที่</th>
            <th>พนักงาน</th>
            <th>กะ</th>
            <th>สถานะ</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {calendarQuery.data?.items.length === 0 && <EmptyRow colSpan={5} text="เดือนนี้ยังไม่มีตารางกะ" />}
          {calendarQuery.data?.items.map((e) => (
            <tr key={e._id}>
              <td className="whitespace-nowrap">{formatDate(e.date)}</td>
              <td>{e.userId?.name ?? "-"}</td>
              <td>{e.shiftDefinitionId ? `${e.shiftDefinitionId.name} (${e.shiftDefinitionId.startTime}–${e.shiftDefinitionId.endTime})` : "-"}</td>
              <td>{e.status === "published" ? <span className="badge-primary">เผยแพร่แล้ว</span> : <span className="badge-warn">ร่าง</span>}</td>
              <td className="text-right">
                <button className="link-danger" onClick={() => setDeleting(e)}>
                  ลบ
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {deleting && (
        <ConfirmDialog
          title="ลบรายการตารางกะ"
          message={
            <>
              ลบกะของ <b>{deleting.userId?.name}</b> วันที่ {formatDate(deleting.date)} ใช่หรือไม่?
            </>
          }
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await apiFetch(`/shifts/schedule/${deleting._id}`, { method: "DELETE" });
            refresh();
          }}
        />
      )}
    </div>
  );
}
