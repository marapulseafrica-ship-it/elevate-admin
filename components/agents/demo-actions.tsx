"use client";

import { useState, useTransition } from "react";
import { recordDemoOutcome, cancelAppointment, setProofWhatsApp } from "@/app/actions/agents";

const RESULTS = [
  { value: "signing_up", label: "Signing up" },
  { value: "free_trial", label: "Started free trial" },
  { value: "follow_up", label: "Needs follow-up" },
  { value: "not_interested", label: "Not interested" },
  { value: "no_show", label: "Didn't show up" },
  { value: "rescheduled", label: "Rescheduled" },
];

export function DemoOutcomeForm({ appointmentId }: { appointmentId: string }) {
  const [result, setResult] = useState("");
  const [notes, setNotes] = useState("");
  const [newTime, setNewTime] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="border-t pt-3 space-y-2">
      <p className="text-xs font-semibold text-slate-600">Result of the demo</p>
      <div className="flex flex-wrap gap-1.5">
        {RESULTS.map((r) => (
          <button key={r.value} type="button" onClick={() => setResult(r.value)}
            className={`text-xs px-2.5 py-1.5 rounded-full border font-medium ${result === r.value ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-slate-600"}`}>
            {r.label}
          </button>
        ))}
      </div>
      {result === "rescheduled" && (
        <input type="datetime-local" value={newTime} onChange={(e) => setNewTime(e.target.value)} className="border rounded-md px-2 py-1.5 text-sm" />
      )}
      <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
        placeholder="What happened? Next steps for the agent… (the agent sees this)"
        className="w-full border rounded-lg px-3 py-2 text-sm" />
      <button type="button" disabled={pending || !result}
        onClick={() => start(async () => {
          setErr(null);
          try { await recordDemoOutcome(appointmentId, result, notes, newTime ? new Date(newTime).toISOString() : null); }
          catch (e: any) { setErr(e.message); }
        })}
        className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        {pending ? "Saving…" : "Save result"}
      </button>
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

export function CancelBookingButton({ appointmentId }: { appointmentId: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending}
      onClick={() => { const r = prompt("Cancel this booking? Reason (the agent sees this):"); if (r !== null) start(() => cancelAppointment(appointmentId, r)); }}
      className="text-xs font-semibold px-3 py-1.5 rounded-md border text-slate-500 hover:text-red-600">
      {pending ? "…" : "Cancel booking"}
    </button>
  );
}

export function ProofNumberForm({ initial }: { initial: string | null }) {
  const [val, setVal] = useState(initial ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
      <input value={val} onChange={(e) => setVal(e.target.value)} placeholder="+256 7XX XXX XXX"
        className="border rounded-md px-3 py-1.5 text-sm w-full sm:w-56" />
      <button type="button" disabled={pending}
        onClick={() => start(async () => { setMsg(null); try { await setProofWhatsApp(val); setMsg("Saved ✓"); } catch (e: any) { setMsg(e.message); } })}
        className="bg-slate-900 text-white text-sm font-semibold px-3 py-1.5 rounded-md disabled:opacity-50">
        {pending ? "Saving…" : "Save"}
      </button>
      {msg && <span className="text-xs text-slate-500">{msg}</span>}
    </div>
  );
}
