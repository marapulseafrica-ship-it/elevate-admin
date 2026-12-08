export const dynamic = "force-dynamic";

import { supabaseAdmin } from "@/lib/supabase";
import { Card } from "@/components/ui/card";
import { DemoOutcomeForm, CancelBookingButton } from "@/components/agents/demo-actions";
import { Phone, MessageCircle } from "lucide-react";

const RESULT: Record<string, string> = {
  signing_up: "Signing up", free_trial: "Started free trial", follow_up: "Needs follow-up",
  not_interested: "Not interested", no_show: "Didn't show up", rescheduled: "Rescheduled", cancelled: "Cancelled",
};

function when(iso: string, tz: string) {
  return new Date(iso).toLocaleString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}
function intl(phone?: string | null, country?: string | null) {
  if (!phone) return null;
  let d = phone.replace(/\D/g, "");
  const cc = (country ?? "").toLowerCase().startsWith("ug") ? "256" : "260";
  if (d.startsWith("0")) d = cc + d.slice(1); else if (d.length <= 9) d = cc + d;
  return d;
}

export default async function DemosPage() {
  const { data } = await supabaseAdmin
    .from("agent_appointments")
    .select("*, agent_leads(restaurant_name, contact_person, contact_position, phone, location, country), sales_agents(full_name, phone)")
    .eq("kind", "demo")
    .order("scheduled_at", { ascending: true });
  const all = data ?? [];
  const open = all.filter((a) => a.status === "scheduled");
  const done = all.filter((a) => a.status !== "scheduled").sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at))).slice(0, 30);
  const now = Date.now();

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Demos</h1>
        <p className="text-sm text-slate-500 mt-0.5">Demos your agents booked for you. Record the result after each one — the agent sees it straight away. Agents can only book times that are free on your <a href="/calendar" className="text-purple-700 underline">calendar</a>.</p>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">Booked ({open.length})</h2>
        {open.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No demos booked.</Card>}
        {open.map((a: any) => {
          const l = a.agent_leads ?? {};
          const num = intl(l.phone, l.country ?? l.location);
          const past = new Date(a.scheduled_at).getTime() < now;
          const isZm = !(l.country ?? l.location ?? "").toLowerCase().startsWith("ug");
          return (
            <Card key={a.id} className={`p-5 bg-white space-y-3 ${past ? "border-amber-300" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-lg font-semibold text-slate-800">{l.restaurant_name}</div>
                  <div className="text-sm text-slate-500">
                    {[l.contact_person && `${l.contact_person}${l.contact_position ? ` (${l.contact_position})` : ""}`, l.phone, l.location].filter(Boolean).join(" · ")}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">Booked by {a.sales_agents?.full_name}{a.sales_agents?.phone ? ` · ${a.sales_agents.phone}` : ""}</div>
                </div>
                <div className="text-right">
                  <div className={`text-sm font-bold ${past ? "text-amber-600" : "text-indigo-700"}`}>{when(a.scheduled_at, "Africa/Kampala")}</div>
                  {isZm && <div className="text-xs text-slate-400">{when(a.scheduled_at, "Africa/Lusaka")} Lusaka time</div>}
                  {past && <div className="text-xs text-amber-600 font-semibold mt-0.5">Record the result</div>}
                </div>
              </div>
              {a.booking_notes && <p className="text-sm text-slate-600 bg-slate-50 rounded-lg px-3 py-2">Agent&apos;s notes: “{a.booking_notes}”</p>}
              {num && (
                <div className="flex gap-2">
                  <a href={`tel:+${num}`} className="text-xs font-semibold px-3 py-1.5 rounded-md bg-blue-50 text-blue-700 inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> Call</a>
                  <a href={`https://wa.me/${num}`} target="_blank" rel="noreferrer" className="text-xs font-semibold px-3 py-1.5 rounded-md bg-emerald-50 text-emerald-700 inline-flex items-center gap-1"><MessageCircle className="w-3.5 h-3.5" /> WhatsApp</a>
                  <CancelBookingButton appointmentId={a.id} />
                </div>
              )}
              <DemoOutcomeForm appointmentId={a.id} />
            </Card>
          );
        })}
      </div>

      {done.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-700">Recent results</h2>
          <Card className="p-0 bg-white divide-y">
            {done.map((a: any) => (
              <div key={a.id} className="px-5 py-3 text-sm flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-medium text-slate-800">{a.agent_leads?.restaurant_name}</span>
                  <span className="text-slate-400"> · {a.sales_agents?.full_name} · {when(a.scheduled_at, "Africa/Kampala")}</span>
                  {a.outcome_notes && <div className="text-xs text-slate-500 mt-0.5">{a.outcome_notes}</div>}
                </div>
                <span className="text-xs font-semibold">{RESULT[a.outcome] ?? a.outcome}</span>
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
