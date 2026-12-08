export const dynamic = "force-dynamic";

import Link from "next/link";
import { notFound } from "next/navigation";
import { format, formatDistanceToNow, subDays } from "date-fns";
import { supabaseAdmin } from "@/lib/supabase";
import { Card } from "@/components/ui/card";
import { agentMoney, zmwToAgentRate } from "@/lib/agent-money";
import { CallReview, ApproveAllButton, AgentCountrySelect } from "@/components/agents/agent-detail-actions";
import { CancelBookingButton } from "@/components/agents/demo-actions";
import { ArrowLeft, Phone, MessageCircle, MapPin } from "lucide-react";

const STAGES = [
  { key: "pending", label: "Prospects" }, { key: "contacted", label: "Contacted" },
  { key: "interested", label: "Interested" }, { key: "follow_up", label: "Follow up" }, { key: "demo", label: "Demo" },
  { key: "free_trial", label: "Trial" }, { key: "activated", label: "Activated" }, { key: "lost", label: "Lost" },
];
const OUTCOME: Record<string, string> = {
  no_answer: "No answer", voicemail: "Voicemail", spoke_to_dm: "Spoke to decision maker", interested: "Interested",
  not_interested: "Not interested", callback: "Callback", demo_scheduled: "Demo booked", free_trial: "Free trial", other: "Other",
  signing_up: "Signing up", follow_up: "Needs follow-up", rescheduled: "Rescheduled", cancelled: "Cancelled",
  meeting_scheduled: "Meeting booked", no_show: "Didn't show up",
};

export default async function AgentDetailPage({ params }: { params: { id: string } }) {
  const { data: agent } = await supabaseAdmin.from("sales_agents").select("*").eq("id", params.id).maybeSingle();
  if (!agent) notFound();

  const since = subDays(new Date(), 60).toISOString();
  const { data: appts } = await supabaseAdmin.from("agent_appointments").select("*, agent_leads(restaurant_name)")
    .eq("agent_id", params.id).order("scheduled_at", { ascending: false }).limit(30);
  const [summaryRes, leadsRes, callsRes, convRes, payoutsRes, rate] = await Promise.all([
    supabaseAdmin.rpc("get_agent_month_summary", { p_agent_id: agent.id }),
    supabaseAdmin.from("agent_leads").select("*").eq("agent_id", agent.id).order("updated_at", { ascending: false }),
    supabaseAdmin.from("agent_calls").select("*, agent_leads(restaurant_name, phone)").eq("agent_id", agent.id)
      .gte("call_date", since).order("call_date", { ascending: false }),
    supabaseAdmin.from("agent_conversions").select("*, restaurants(name, subscription_tier, subscription_status), agent_commission_records(paid_month, commission_amount, status)")
      .eq("agent_id", agent.id).order("created_at", { ascending: false }),
    supabaseAdmin.from("agent_payouts").select("*").eq("agent_id", agent.id).order("month", { ascending: false }),
    zmwToAgentRate(agent.country),
  ]);
  const s = (summaryRes.data ?? {}) as any;
  const leads = leadsRes.data ?? [];
  const calls = callsRes.data ?? [];
  const conversions = convRes.data ?? [];
  const payouts = payoutsRes.data ?? [];
  const pending = calls.filter((c: any) => c.verify_status === "pending" && !["no_answer", "voicemail", "no_show"].includes(c.outcome));
  const lastActive = [calls[0]?.call_date, leads[0]?.updated_at].filter(Boolean).sort().pop();
  const money = (v: any) => agentMoney(v, agent.country, rate);
  const today = format(new Date(), "yyyy-MM-dd");
  const overdue = leads.filter((l: any) => l.next_followup_date && l.next_followup_date < today && !["activated", "lost"].includes(l.status));
  const signupLink = `https://elevate-crm-gamma.vercel.app/signup?ref=${agent.referral_code}`;

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-6xl">
      <Link href="/agents" className="text-sm text-slate-500 hover:text-slate-800 inline-flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Agents
      </Link>

      {/* Header */}
      <Card className="p-5 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{agent.full_name}</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {agent.phone ?? "—"} · {agent.email ?? "—"}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {agent.is_active ? "🟢 Active" : agent.approved_at ? "⚪ Deactivated" : "🟡 Waiting for approval"}
              {" · "}Last active {lastActive ? formatDistanceToNow(new Date(lastActive), { addSuffix: true }) : "never"}
              {agent.approved_at ? ` · Approved ${format(new Date(agent.approved_at), "d MMM yyyy")}` : ""}
            </p>
          </div>
          <div className="space-y-2 text-right">
            <AgentCountrySelect agentId={agent.id} country={agent.country} />
            <div className="text-xs text-slate-500">Referral code <b className="font-mono text-slate-800">{agent.referral_code}</b></div>
            <code className="block text-[11px] text-slate-400 select-all">{signupLink}</code>
          </div>
        </div>
      </Card>

      {/* This month */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat label="Restaurants this month" value={`${s.leads_submitted ?? 0}/25`} />
        <Stat label="Verified calls" value={`${s.qualified_calls ?? 0}/25`} sub={pending.length ? `${pending.length} waiting for approval` : "all checked"} warn={pending.length > 0} />
        <Stat label="Trials / Activated" value={`${leads.filter((l: any) => l.status === "free_trial").length} / ${conversions.filter((c: any) => c.activated_at).length}`} />
        <Stat label="Earned this month" value={money(s.total_earnings_this_month)} />
        <Stat label="Overdue follow-ups" value={String(overdue.length)} warn={overdue.length > 0} />
      </div>

      {/* Pipeline snapshot */}
      <Card className="p-5 bg-white">
        <h2 className="font-semibold text-slate-800 mb-3">Pipeline</h2>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {STAGES.map((st) => (
            <div key={st.key} className="bg-slate-50 rounded-lg p-2 text-center">
              <div className="text-xl font-bold text-slate-800">{leads.filter((l: any) => l.status === st.key).length}</div>
              <div className="text-[11px] text-slate-500">{st.label}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Meetings & demos */}
      <Card className="p-0 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">Meetings &amp; demos</h2>
          <Link href="/demos" className="text-sm text-purple-700 font-medium">Demos →</Link>
        </div>
        {(appts ?? []).length === 0 ? <p className="px-5 py-6 text-sm text-slate-400">None booked yet.</p> : (
          <div className="divide-y">
            {(appts ?? []).map((a: any) => (
              <div key={a.id} className="px-5 py-3 text-sm flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-medium text-slate-800">{a.kind === "demo" ? "🎥" : "📅"} {a.agent_leads?.restaurant_name}</span>
                  <span className="text-slate-400"> · {new Date(a.scheduled_at).toLocaleString("en-GB", { timeZone: "Africa/Kampala", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  {(a.outcome_notes || a.booking_notes) && <div className="text-xs text-slate-500 mt-0.5">{a.outcome_notes ?? a.booking_notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-semibold ${a.status === "scheduled" ? "text-amber-600" : "text-slate-600"}`}>
                    {a.status === "scheduled" ? (new Date(a.scheduled_at).getTime() < Date.now() ? "Overdue — no result yet" : "Booked") : (OUTCOME[a.outcome] ?? a.outcome ?? a.status)}
                  </span>
                  {a.status === "scheduled" && <CancelBookingButton appointmentId={a.id} />}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Calls with evidence */}
      <Card className="p-0 bg-white overflow-hidden" id="calls">
        <div className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-800">Calls & visits (last 60 days)</h2>
            <p className="text-xs text-slate-400">Match the ref # with the screenshot the agent sent on WhatsApp, then Approve. Only approved calls are paid.</p>
          </div>
          {pending.length > 0 && <ApproveAllButton agentId={agent.id} count={pending.length} />}
        </div>
        {calls.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-400">No calls logged yet.</p>
        ) : (
          <div className="divide-y">
            {calls.map((c: any) => (
              <div key={c.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 text-sm">
                    {c.call_type === "phone" ? <Phone className="w-3.5 h-3.5 text-blue-500" /> : c.call_type === "whatsapp" ? <MessageCircle className="w-3.5 h-3.5 text-emerald-500" /> : <MapPin className="w-3.5 h-3.5 text-orange-500" />}
                    <span className="font-medium text-slate-800 truncate">{c.agent_leads?.restaurant_name ?? "—"}</span>
                    <span className="text-slate-400">· {OUTCOME[c.outcome] ?? c.outcome}</span>
                    <span className="font-mono text-xs bg-slate-100 rounded px-1.5 py-0.5 text-slate-700">#{String(c.id).slice(0, 6).toUpperCase()}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {format(new Date(c.call_date), "d MMM, HH:mm")}
                    {c.person_spoken_to ? ` · spoke to ${c.person_spoken_to}` : ""}
                    {c.evidence ? ` · ${c.evidence}` : ""}
                    {c.latitude ? <> · <a className="text-purple-600 underline" target="_blank" href={`https://maps.google.com/?q=${c.latitude},${c.longitude}`}>map</a></> : null}
                  </div>
                  {c.notes && <div className="text-xs text-slate-400 mt-0.5 italic">“{c.notes}”</div>}
                  {c.agent_leads?.phone && (
                    <a href={`tel:${c.agent_leads.phone}`} className="text-[11px] text-purple-600">Spot-check: call {c.agent_leads.phone}</a>
                  )}
                </div>
                <CallReview callId={c.id} status={c.verify_status} counts={!["no_answer", "voicemail", "no_show"].includes(c.outcome)} reason={c.reject_reason} />
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Restaurants */}
      <Card className="p-0 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b"><h2 className="font-semibold text-slate-800">Restaurants ({leads.length})</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-xs text-slate-500 bg-slate-50 text-left">
              <th className="px-5 py-2 font-medium">Restaurant</th><th className="px-3 py-2 font-medium">Stage</th>
              <th className="px-3 py-2 font-medium">Verified calls</th><th className="px-3 py-2 font-medium">Last contact</th>
              <th className="px-3 py-2 font-medium">Follow-up</th></tr></thead>
            <tbody className="divide-y">
              {leads.map((l: any) => (
                <tr key={l.id}>
                  <td className="px-5 py-2.5"><div className="font-medium text-slate-800">{l.restaurant_name}</div>
                    <div className="text-xs text-slate-400">{[l.contact_person, l.contact_position].filter(Boolean).join(", ") || l.location || ""}</div></td>
                  <td className="px-3 py-2.5 text-xs">{STAGES.find((x) => x.key === l.status)?.label ?? l.status}{l.converted_restaurant_id ? " · signed up ✓" : ""}</td>
                  <td className="px-3 py-2.5">{l.qualified_calls ?? 0}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-500">{l.last_call_at ? formatDistanceToNow(new Date(l.last_call_at), { addSuffix: true }) : "—"}</td>
                  <td className={`px-3 py-2.5 text-xs ${l.next_followup_date && l.next_followup_date < today ? "text-red-600 font-semibold" : "text-slate-500"}`}>
                    {l.next_followup_date ? format(new Date(l.next_followup_date), "d MMM") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Conversions */}
      <Card className="p-0 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b">
          <h2 className="font-semibold text-slate-800">Signed-up restaurants (referral code)</h2>
          <p className="text-xs text-slate-400">Bonus is earned on the first payment; 10% commission on the first 5 paid months.</p>
        </div>
        {conversions.length === 0 ? <p className="px-5 py-8 text-center text-sm text-slate-400">None yet.</p> : (
          <div className="divide-y">
            {conversions.map((c: any) => {
              const recs = c.agent_commission_records ?? [];
              const comm = recs.reduce((t: number, r: any) => t + Number(r.commission_amount), 0);
              return (
                <div key={c.id} className="px-5 py-3 flex flex-wrap justify-between gap-2 text-sm">
                  <div>
                    <div className="font-medium text-slate-800">{c.restaurants?.name ?? "Restaurant"}</div>
                    <div className="text-xs text-slate-400">
                      Signed up {c.free_trial_started_at ? format(new Date(c.free_trial_started_at), "d MMM yyyy") : "—"} ·
                      {c.activated_at ? ` Paid ${format(new Date(c.activated_at), "d MMM yyyy")}` : " On trial"} ·
                      {` ${recs.length}/5 commission months`}
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div>Bonus: <b>{c.activated_at ? money(1000) : "—"}</b> {c.activated_at ? (c.activation_bonus_paid ? "· paid" : "· owed") : ""}</div>
                    <div>Commission: <b>{money(comm)}</b></div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Payouts */}
      <Card className="p-5 bg-white">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-slate-800">Payouts</h2>
          <Link href="/agents/payouts" className="text-sm text-purple-700 font-medium">Pay agents →</Link>
        </div>
        {payouts.length === 0 ? <p className="text-sm text-slate-400">No statements yet.</p> : (
          <div className="divide-y text-sm">
            {payouts.map((p: any) => (
              <div key={p.id} className="py-2 flex justify-between">
                <span>{format(new Date(p.month), "MMMM yyyy")}</span>
                <span className="font-semibold">{money(p.total)} <span className={`ml-2 text-xs ${p.status === "paid" ? "text-emerald-600" : "text-amber-600"}`}>{p.status}</span></span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <Card className="p-4 bg-white">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-xl font-bold mt-1 ${warn ? "text-amber-600" : "text-slate-800"}`}>{value}</div>
      {sub && <div className={`text-xs mt-0.5 ${warn ? "text-amber-600" : "text-slate-400"}`}>{sub}</div>}
    </Card>
  );
}
