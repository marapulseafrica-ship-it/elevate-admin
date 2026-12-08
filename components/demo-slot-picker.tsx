"use client";

import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { Loader2 } from "lucide-react";

// Shows only the times ElevateAI is free for a demo (from the admin calendar)
export function DemoSlotPicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    createSupabaseBrowser().rpc("get_demo_slots", { p_days: 21 }).then(({ data, error }) => {
      if (error) { setErr(error.message); setSlots([]); return; }
      setSlots(((data ?? []) as any[]).map((r) => r.slot ?? r));
    });
  }, []);

  const byDay = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const s of slots ?? []) {
      const k = new Date(s).toLocaleDateString("en-CA");
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return m;
  }, [slots]);

  useEffect(() => { if (!day && byDay.size) setDay(Array.from(byDay.keys())[0]); }, [byDay, day]);

  if (slots === null) return <div className="text-xs text-slate-500 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Checking free times…</div>;
  if (err) return <p className="text-xs text-red-600">{err}</p>;
  if (slots.length === 0) return <p className="text-xs text-amber-700 bg-amber-50 rounded-md px-3 py-2">No free demo times in the next 3 weeks. Contact ElevateAI.</p>;

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-600">Pick a free time for the demo *</p>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {Array.from(byDay.keys()).map((k) => {
          const d = new Date(byDay.get(k)![0]);
          return (
            <button key={k} type="button" onClick={() => setDay(k)}
              className={`shrink-0 text-xs px-3 py-1.5 rounded-lg border text-center leading-tight ${day === k ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600"}`}>
              <div className="font-semibold">{d.toLocaleDateString("en-GB", { weekday: "short" })}</div>
              <div>{d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</div>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(byDay.get(day ?? "") ?? []).map((s) => (
          <button key={s} type="button" onClick={() => onChange(s)}
            className={`text-xs px-2.5 py-1.5 rounded-full border font-medium ${value === s ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-700 hover:border-indigo-300"}`}>
            {new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
          </button>
        ))}
      </div>
      {value && <p className="text-[11px] text-indigo-700">Demo: {new Date(value).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} (your time)</p>}
    </div>
  );
}
