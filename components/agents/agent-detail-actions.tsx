"use client";

import { useState, useTransition } from "react";
import { setCallVerification, approveAllPendingCalls, setAgentCountry } from "@/app/actions/agents";

const BADGE: Record<string, { label: string; cls: string }> = {
  auto: { label: "✓ Approved", cls: "bg-emerald-50 text-emerald-700" },
  verified: { label: "✓ Approved", cls: "bg-emerald-100 text-emerald-800" },
  pending: { label: "Waiting for proof", cls: "bg-amber-100 text-amber-800" },
  rejected: { label: "✕ Rejected", cls: "bg-red-100 text-red-700" },
};

export function CallReview({ callId, status, counts, reason }: { callId: string; status: string; counts: boolean; reason?: string | null }) {
  const [pending, start] = useTransition();
  const b = BADGE[status] ?? BADGE.pending;
  if (!counts) return <span className="text-xs text-slate-400 shrink-0">Doesn&apos;t count (no conversation)</span>;
  return (
    <div className="flex items-center gap-2 shrink-0 flex-wrap">
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${b.cls}`} title={reason ?? ""}>{b.label}</span>
      {status !== "verified" && status !== "auto" && (
        <button disabled={pending} onClick={() => start(() => setCallVerification(callId, "verified"))}
          className="text-xs font-semibold px-2 py-1 rounded-md bg-emerald-600 text-white disabled:opacity-50">Approve</button>
      )}
      {status !== "rejected" && (
        <button disabled={pending}
          onClick={() => { const r = prompt("Why are you rejecting this call? (the agent will see this)"); if (r !== null) start(() => setCallVerification(callId, "rejected", r)); }}
          className="text-xs font-semibold px-2 py-1 rounded-md border border-red-200 text-red-600 disabled:opacity-50">Reject</button>
      )}
      {status === "rejected" && (
        <button disabled={pending} onClick={() => start(() => setCallVerification(callId, "pending"))}
          className="text-xs px-2 py-1 rounded-md border text-slate-600">Undo</button>
      )}
    </div>
  );
}

export function ApproveAllButton({ agentId, count }: { agentId: string; count: number }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending}
      onClick={() => { if (confirm(`Approve all ${count} waiting calls? Only do this if you received proof for each.`)) start(() => approveAllPendingCalls(agentId)); }}
      className="text-xs font-semibold px-3 py-1.5 rounded-md bg-emerald-600 text-white disabled:opacity-50">
      {pending ? "Saving…" : `Approve all ${count}`}
    </button>
  );
}

export function AgentCountrySelect({ agentId, country }: { agentId: string; country: string }) {
  const [val, setVal] = useState(country);
  const [pending, start] = useTransition();
  return (
    <label className="text-xs text-slate-500 flex items-center gap-2 justify-end">
      Paid in
      <select value={val} disabled={pending}
        onChange={(e) => { const v = e.target.value as "ZM" | "UG"; setVal(v); start(() => setAgentCountry(agentId, v)); }}
        className="border rounded-md px-2 py-1 text-sm bg-white">
        <option value="ZM">🇿🇲 Zambia (ZMW)</option>
        <option value="UG">🇺🇬 Uganda (UGX)</option>
      </select>
    </label>
  );
}
