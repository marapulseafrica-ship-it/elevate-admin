export const dynamic = "force-dynamic";

import Link from "next/link";
import { format, subMonths, startOfMonth } from "date-fns";
import { supabaseAdmin } from "@/lib/supabase";
import { Card } from "@/components/ui/card";
import { agentMoney, zmwToAgentRate } from "@/lib/agent-money";
import { GeneratePayoutsButton, MarkPaidForm } from "@/components/agents/payout-actions";
import { ArrowLeft } from "lucide-react";

export default async function AgentPayoutsPage({ searchParams }: { searchParams: { m?: string } }) {
  // Default: last month (agents are paid for the previous month by the 10th)
  const month = searchParams.m ?? format(startOfMonth(subMonths(new Date(), 1)), "yyyy-MM-dd");
  const months = [0, 1, 2, 3, 4, 5].map((i) => format(startOfMonth(subMonths(new Date(), i)), "yyyy-MM-dd"));

  const { data: agents } = await supabaseAdmin
    .from("sales_agents").select("id, full_name, phone, country, payment_method, payment_details")
    .not("approved_at", "is", null).order("full_name");
  const { data: payouts } = await supabaseAdmin.from("agent_payouts").select("*").eq("month", month);
  const ugRate = await zmwToAgentRate("UG");

  const rows = await Promise.all((agents ?? []).map(async (a) => {
    const { data } = await supabaseAdmin.rpc("get_agent_month_summary", { p_agent_id: a.id, p_month: month });
    return { agent: a, sum: (data ?? {}) as any, payout: (payouts ?? []).find((p) => p.agent_id === a.id) };
  }));
  const rate = (c: string) => (c === "UG" ? ugRate : 1);
  const owed = rows.filter((r) => r.payout?.status !== "paid").reduce((s, r) => s + Number(r.sum.total_earnings_this_month ?? 0), 0);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <Link href="/agents" className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Agents
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Pay Agents</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Only verified calls count. Unpaid for {format(new Date(month), "MMMM yyyy")}: <b>K{Math.round(owed).toLocaleString()}</b>
          </p>
        </div>
        <GeneratePayoutsButton month={month} />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {months.map((m) => (
          <Link key={m} href={`/agents/payouts?m=${m}`}
            className={`text-xs font-medium px-3 py-1.5 rounded-full whitespace-nowrap border ${m === month ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 hover:bg-slate-50"}`}>
            {format(new Date(m), "MMM yyyy")}
          </Link>
        ))}
      </div>

      {rows.length === 0 && <Card className="p-10 text-center text-sm text-slate-400">No approved agents yet.</Card>}

      <div className="grid gap-4 md:grid-cols-2">
        {rows.map(({ agent, sum, payout }) => {
          const r = rate(agent.country);
          const total = Number(sum.total_earnings_this_month ?? 0);
          return (
            <Card key={agent.id} className="p-5 bg-white space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link href={`/agents/${agent.id}`} className="font-semibold text-slate-800 hover:text-purple-700">{agent.full_name}</Link>
                  <div className="text-xs text-slate-400">
                    {agent.country === "UG" ? "🇺🇬 Uganda · paid in UGX" : "🇿🇲 Zambia · paid in ZMW"}
                    {agent.payment_method ? ` · ${agent.payment_method}${agent.payment_details ? `: ${agent.payment_details}` : ""}` : ""}
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  payout?.status === "paid" ? "bg-emerald-100 text-emerald-700" : payout ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-500"}`}>
                  {payout?.status === "paid" ? "Paid" : payout ? "Statement ready" : "No statement"}
                </span>
              </div>

              <div className="text-sm divide-y">
                <Row label={`Activity fee · ${sum.qualified_calls ?? 0} verified calls`} value={agentMoney(sum.activity_fee, agent.country, r)} />
                <Row label="Activation bonuses" value={agentMoney(sum.bonuses_this_month, agent.country, r)} />
                <Row label="Commission (10%)" value={agentMoney(sum.commission_this_month, agent.country, r)} />
                <Row label="Total" value={agentMoney(total, agent.country, r)} bold />
              </div>

              {Number(sum.pending_calls ?? 0) > 0 && (
                <Link href={`/agents/${agent.id}#calls`} className="block text-xs bg-amber-50 text-amber-800 rounded-md px-3 py-2">
                  ⚠ {sum.pending_calls} call{sum.pending_calls > 1 ? "s" : ""} waiting for your check — they don&apos;t count until verified →
                </Link>
              )}

              {payout?.status === "paid" ? (
                <p className="text-xs text-slate-500">
                  Paid {payout.paid_at ? format(new Date(payout.paid_at), "d MMM yyyy") : ""} via {payout.payment_method} · Ref {payout.payment_reference}
                  {payout.currency === "UGX" && payout.total_local ? ` · UGX ${Number(payout.total_local).toLocaleString()}` : ""}
                </p>
              ) : payout && total > 0 ? (
                <MarkPaidForm payoutId={payout.id} defaultMethod={agent.country === "UG" ? "MTN Mobile Money" : "Airtel Money"}
                  amountLabel={agentMoney(total, agent.country, r)} />
              ) : total > 0 ? (
                <p className="text-xs text-slate-400">Tap “Create statements” to prepare this payout.</p>
              ) : null}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between py-1.5 ${bold ? "font-bold text-slate-900" : "text-slate-600"}`}>
      <span>{label}</span><span>{value}</span>
    </div>
  );
}
