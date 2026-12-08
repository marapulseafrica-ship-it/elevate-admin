"use client";

import { useState, useTransition } from "react";
import { saveAvailability, saveDemoSettings, addBlock, deleteBlock } from "@/app/actions/calendar";
import { Plus, Trash2 } from "lucide-react";

const DAYS = [
  { n: 1, label: "Monday" }, { n: 2, label: "Tuesday" }, { n: 3, label: "Wednesday" }, { n: 4, label: "Thursday" },
  { n: 5, label: "Friday" }, { n: 6, label: "Saturday" }, { n: 0, label: "Sunday" },
];
type Row = { weekday: number; start_time: string; end_time: string };

function useSave() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<void>, ok = "Saved ✓") => start(async () => {
    setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
  });
  return { pending, msg, run };
}

export function AvailabilityEditor({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState<Row[]>(initial);
  const { pending, msg, run } = useSave();
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="space-y-2">
      {DAYS.map((d) => {
        const mine = rows.map((r, i) => ({ r, i })).filter((x) => x.r.weekday === d.n);
        return (
          <div key={d.n} className="flex items-start gap-3 py-1.5 border-b last:border-0">
            <div className="w-24 text-sm font-medium text-slate-700 pt-1.5">{d.label}</div>
            <div className="flex-1 space-y-1.5">
              {mine.length === 0 && <div className="text-xs text-slate-400 pt-2">Not available</div>}
              {mine.map(({ r, i }) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input type="time" value={r.start_time} onChange={(e) => update(i, { start_time: e.target.value })} className="border rounded-md px-2 py-1 text-sm" />
                  <span className="text-slate-400">–</span>
                  <input type="time" value={r.end_time} onChange={(e) => update(i, { end_time: e.target.value })} className="border rounded-md px-2 py-1 text-sm" />
                  <button onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="p-1.5 text-slate-400 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
            </div>
            <button onClick={() => setRows((rs) => [...rs, { weekday: d.n, start_time: "17:00", end_time: "19:00" }])}
              className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-md" title="Add hours"><Plus className="w-4 h-4" /></button>
          </div>
        );
      })}
      <div className="flex items-center gap-3 pt-1">
        <button disabled={pending} onClick={() => run(() => saveAvailability(rows))}
          className="bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
          {pending ? "Saving…" : "Save hours"}
        </button>
        {msg && <span className={`text-xs ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

export function BlockForm({ defaultDate }: { defaultDate: string }) {
  const [date, setDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState("08:00");
  const [end, setEnd] = useState("17:00");
  const [title, setTitle] = useState("");
  const { pending, msg, run } = useSave();
  return (
    <div className="space-y-2 bg-slate-50 rounded-lg p-3">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What is it? e.g. Lectures, Exam, Travel"
        className="w-full border rounded-md px-3 py-1.5 text-sm bg-white" />
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="border rounded-md px-2 py-1.5 text-sm bg-white" />
        {allDay ? (
          <>
            <span className="text-xs text-slate-500">to</span>
            <input type="date" value={endDate || date} min={date} onChange={(e) => setEndDate(e.target.value)} className="border rounded-md px-2 py-1.5 text-sm bg-white" />
          </>
        ) : (
          <>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="border rounded-md px-2 py-1.5 text-sm bg-white" />
            <span className="text-slate-400">–</span>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="border rounded-md px-2 py-1.5 text-sm bg-white" />
          </>
        )}
        <label className="text-xs text-slate-600 flex items-center gap-1">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> All day / several days
        </label>
      </div>
      <div className="flex items-center gap-3">
        <button disabled={pending}
          onClick={() => run(() => allDay ? addBlock(date, "00:00", "23:59", title, endDate || date) : addBlock(date, start, end, title), "Blocked ✓")}
          className="bg-slate-900 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
          {pending ? "Saving…" : "Block this time"}
        </button>
        {msg && <span className={`text-xs ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

export function DeleteBlockButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => start(() => deleteBlock(id))} className="p-1.5 text-slate-400 hover:text-red-600" title="Remove">
      <Trash2 className="w-4 h-4" />
    </button>
  );
}

export function DemoSettingsForm({ initial }: { initial: { minutes: number; buffer: number; notice: number; timezone: string } }) {
  const [s, setS] = useState(initial);
  const { pending, msg, run } = useSave();
  const num = (k: keyof typeof s) => (e: React.ChangeEvent<HTMLInputElement>) => setS({ ...s, [k]: Number(e.target.value) });
  return (
    <div className="flex flex-wrap items-end gap-4">
      <label className="text-xs text-slate-600">Demo length (min)
        <input type="number" min={15} max={180} step={5} value={s.minutes} onChange={num("minutes")} className="block mt-1 border rounded-md px-2 py-1.5 text-sm w-28" />
      </label>
      <label className="text-xs text-slate-600">Gap between demos (min)
        <input type="number" min={0} max={120} step={5} value={s.buffer} onChange={num("buffer")} className="block mt-1 border rounded-md px-2 py-1.5 text-sm w-28" />
      </label>
      <label className="text-xs text-slate-600">Minimum notice (hours)
        <input type="number" min={0} max={72} value={s.notice} onChange={num("notice")} className="block mt-1 border rounded-md px-2 py-1.5 text-sm w-28" />
      </label>
      <label className="text-xs text-slate-600">Your time zone
        <select value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} className="block mt-1 border rounded-md px-2 py-1.5 text-sm bg-white">
          <option value="Africa/Kampala">Kampala (EAT, UTC+3)</option>
          <option value="Africa/Lusaka">Lusaka (CAT, UTC+2)</option>
        </select>
      </label>
      <button disabled={pending} onClick={() => run(() => saveDemoSettings(s))}
        className="bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        {pending ? "Saving…" : "Save"}
      </button>
      {msg && <span className={`text-xs ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</span>}
    </div>
  );
}
