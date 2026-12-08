"use client";

import { useTransition } from "react";
import { format } from "date-fns";
import Link from "next/link";
import { setAgentActive } from "@/app/actions/agents";

function AgentStatus({ agentId, active, approved }: { agentId: string; active: boolean; approved: boolean }) {
  const [pending, start] = useTransition();
  const label = active ? "Active" : approved ? "Deactivated" : "Pending approval";
  const badge = active
    ? "bg-emerald-100 text-emerald-700"
    : approved ? "bg-slate-100 text-slate-600" : "bg-amber-100 text-amber-700";
  const action = active ? "Deactivate" : approved ? "Reactivate" : "Approve";
  const btn = active
    ? "border border-slate-300 text-slate-700 hover:bg-slate-100"
    : "bg-emerald-600 text-white hover:bg-emerald-700";
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${badge}`}>{label}</span>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (active && !confirm("Deactivate this agent? They will lose access to the agent portal.")) return;
          start(() => setAgentActive(agentId, !active));
        }}
        className={`text-xs font-semibold px-2.5 py-1 rounded-md disabled:opacity-50 ${btn}`}
      >
        {pending ? "Saving…" : action}
      </button>
    </div>
  );
}

export function AgentsTable({ overview, agents }: { overview: any[]; agents: any[] }) {
  if (overview.length === 0) {
    return (
      <div className="px-6 py-12 text-center text-sm text-slate-400">
        No agents yet. Share the signup link to onboard your first agent.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[700px]">
        <thead>
          <tr className="border-b text-xs text-slate-500 uppercase bg-slate-50">
            <th className="text-left font-medium px-6 py-3">Agent</th>
            <th className="text-left font-medium px-6 py-3">This Month</th>
            <th className="text-left font-medium px-6 py-3">Conversions</th>
            <th className="text-left font-medium px-6 py-3">Owed</th>
            <th className="text-left font-medium px-6 py-3">Lifetime</th>
            <th className="text-left font-medium px-6 py-3">Joined</th>
            <th className="text-left font-medium px-6 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {overview.map((row: any) => {
            const agent = agents.find((a) => a.id === row.agent_id);
            return (
              <tr key={row.agent_id} className="border-b last:border-0 hover:bg-slate-50">
                <td className="px-6 py-4">
                  <Link href={`/agents/${row.agent_id}`} className="text-sm font-medium text-purple-700 hover:underline">{row.full_name} →</Link>
                  <div className="text-xs text-slate-400">{row.phone ?? agent?.email ?? "—"}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="text-sm font-semibold">{row.month_calls} verified calls</div>
                  {Number(row.pending_calls) > 0 && <div className="text-xs text-amber-600 font-medium">{row.pending_calls} to check</div>}
                  <div className="text-xs text-slate-400">{row.month_leads} restaurants</div>
                </td>
                <td className="px-6 py-4 text-sm font-medium text-amber-600">{row.total_conversions}</td>
                <td className="px-6 py-4 text-sm font-bold text-red-600">K{Number(row.unpaid_total).toFixed(0)}</td>
                <td className="px-6 py-4 text-sm text-slate-700">K{Number(row.lifetime_earned).toFixed(0)}</td>
                <td className="px-6 py-4 text-xs text-slate-400">
                  {agent?.contract_signed_at
                    ? format(new Date(agent.contract_signed_at), "MMM d, yyyy")
                    : "—"}
                </td>
                <td className="px-6 py-4">
                  <AgentStatus
                    agentId={row.agent_id}
                    active={agent?.is_active ?? row.is_active}
                    approved={!!agent?.approved_at}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
