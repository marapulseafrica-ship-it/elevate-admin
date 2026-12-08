"use client";

import { useState, useTransition } from "react";
import { generatePayouts, markPayoutPaid } from "@/app/actions/agents";

export function GeneratePayoutsButton({ month }: { month: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="text-right">
      <button type="button" disabled={pending}
        onClick={() => start(async () => { setErr(null); try { await generatePayouts(month); } catch (e: any) { setErr(e.message); } })}
        className="bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold px-4 py-2 rounded-lg disabled:opacity-50">
        {pending ? "Preparing…" : "Create statements"}
      </button>
      {err && <p className="text-xs text-red-600 mt-1">{err}</p>}
    </div>
  );
}

export function MarkPaidForm({ payoutId, defaultMethod, amountLabel }: { payoutId: string; defaultMethod: string; amountLabel: string }) {
  const [method, setMethod] = useState(defaultMethod);
  const [ref, setRef] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="bg-slate-50 rounded-lg p-3 space-y-2">
      <p className="text-xs text-slate-500">Send <b className="text-slate-800">{amountLabel}</b>, then record it here:</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="border rounded-md px-2 py-1.5 text-sm bg-white">
          <option>Airtel Money</option><option>MTN Mobile Money</option><option>Bank transfer</option><option>Cash</option>
        </select>
        <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transaction reference"
          className="flex-1 border rounded-md px-2 py-1.5 text-sm" />
        <button type="button" disabled={pending || !ref.trim()}
          onClick={() => start(async () => { setErr(null); try { await markPayoutPaid(payoutId, method, ref); } catch (e: any) { setErr(e.message); } })}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-3 py-1.5 rounded-md disabled:opacity-50">
          {pending ? "Saving…" : "Mark paid"}
        </button>
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}
