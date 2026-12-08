"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { format, addDays, formatDistanceToNow } from "date-fns";
import { Phone, MessageCircle, MapPin, X, Loader2, CheckCircle2, Clock, XCircle, Lock } from "lucide-react";

export const STAGES = [
  { key: "pending",    label: "Prospect",       color: "bg-slate-100 text-slate-600",     dot: "bg-slate-400" },
  { key: "contacted",  label: "Contacted",      color: "bg-blue-100 text-blue-700",       dot: "bg-blue-500" },
  { key: "interested", label: "Interested",     color: "bg-yellow-100 text-yellow-800",   dot: "bg-yellow-500" },
  { key: "follow_up",  label: "Follow up",      color: "bg-orange-100 text-orange-700",   dot: "bg-orange-500" },
  { key: "free_trial", label: "Trial",          color: "bg-purple-100 text-purple-700",   dot: "bg-purple-500" },
  { key: "activated",  label: "Activated",      color: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-500" },
  { key: "lost",       label: "Not interested", color: "bg-red-100 text-red-600",         dot: "bg-red-400" },
];

const OUTCOMES = [
  { value: "spoke_to_dm",    label: "Spoke to decision maker", stage: "contacted" },
  { value: "interested",     label: "Interested",              stage: "interested" },
  { value: "demo_scheduled", label: "Demo booked",             stage: "follow_up" },
  { value: "callback",       label: "Call back later",         stage: "follow_up" },
  { value: "free_trial",     label: "Started free trial",      stage: "free_trial" },
  { value: "not_interested", label: "Not interested",          stage: "lost" },
  { value: "no_answer",      label: "No answer",               stage: null },
  { value: "voicemail",      label: "Voicemail",               stage: null },
  { value: "other",          label: "Other",                   stage: null },
];
const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.value, o.label]));

const PENDING_KEY = "elevate_pending_contact";

// Phone digits with country code, for tel: and wa.me links
export function intlPhone(phone?: string | null, country?: string | null): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d]/g, "");
  if (!d) return null;
  const cc = (country ?? "").toLowerCase().startsWith("ug") ? "256" : "260";
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = cc + d.slice(1);
  else if (d.length <= 9) d = cc + d;
  return d;
}

// Record a contact attempt (server-timestamped proof), then open the phone or WhatsApp
export async function startContact(lead: any, agentId: string, channel: "phone" | "whatsapp") {
  const num = intlPhone(lead.phone, lead.country ?? lead.location);
  if (!num) { alert("Add a phone number for this restaurant first."); return; }
  await createSupabaseBrowser().from("agent_call_attempts").insert({ agent_id: agentId, lead_id: lead.id, channel });
  try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ leadId: lead.id, channel, at: Date.now() })); } catch {}
  if (channel === "phone") window.location.href = `tel:+${num}`;
  else window.open(`https://wa.me/${num}`, "_blank");
}

// After the agent comes back from a call, tell the page which lead to open
export function useReturnFromCall(onReturn: (leadId: string, channel: "phone" | "whatsapp") => void) {
  useEffect(() => {
    function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const raw = sessionStorage.getItem(PENDING_KEY);
        if (!raw) return;
        const p = JSON.parse(raw);
        if (Date.now() - p.at < 4000) return;          // just tapped, not back yet
        sessionStorage.removeItem(PENDING_KEY);
        if (Date.now() - p.at < 3 * 3600 * 1000) onReturn(p.leadId, p.channel);
      } catch {}
    }
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    check();
    return () => { document.removeEventListener("visibilitychange", check); window.removeEventListener("focus", check); };
  }, [onReturn]);
}

function getPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  });
}

export function VerifyBadge({ call }: { call: any }) {
  if (["no_answer", "voicemail"].includes(call.outcome)) return <span className="text-[10px] text-slate-400">doesn&apos;t count</span>;
  if (call.verify_status === "auto" || call.verify_status === "verified")
    return <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700"><CheckCircle2 className="w-3 h-3" /> Verified</span>;
  if (call.verify_status === "rejected")
    return <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-red-600" title={call.reject_reason ?? ""}><XCircle className="w-3 h-3" /> Rejected</span>;
  return <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600"><Clock className="w-3 h-3" /> Waiting for check</span>;
}

export function LeadSheet({
  lead, agentId, onClose, onStageChange, returnedFrom,
}: {
  lead: any;
  agentId: string;
  onClose: () => void;
  onStageChange?: (leadId: string, stage: string) => void;
  returnedFrom?: "phone" | "whatsapp" | null;
}) {
  const router = useRouter();
  const supabase = createSupabaseBrowser();
  const [callType, setCallType] = useState<"phone" | "whatsapp" | "in_person">(returnedFrom ?? "phone");
  const [outcome, setOutcome] = useState<string>("");
  const [person, setPerson] = useState(lead.contact_person ?? "");
  const [notes, setNotes] = useState("");
  const [followup, setFollowup] = useState<string>(lead.next_followup_date ?? "");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [stage, setStage] = useState<string>(lead.status);

  const calls = [...(lead.agent_calls ?? [])].sort((a, b) => String(b.call_date).localeCompare(String(a.call_date)));
  const locked = stage === "activated";

  async function changeStage(next: string) {
    if (locked || next === "activated" || next === stage) return;
    setStage(next);
    onStageChange?.(lead.id, next);
    const { error } = await supabase.from("agent_leads").update({ status: next }).eq("id", lead.id);
    if (error) { setStage(lead.status); onStageChange?.(lead.id, lead.status); alert(error.message); }
    router.refresh();
  }

  async function setFollowupDate(d: string) {
    setFollowup(d);
    await supabase.from("agent_leads").update({ next_followup_date: d || null }).eq("id", lead.id);
    router.refresh();
  }

  async function save() {
    if (!outcome) { setResult({ ok: false, text: "Pick how it went first." }); return; }
    setSaving(true); setResult(null);

    let gps: GeolocationPosition | null = null;
    if (callType === "in_person") gps = await getPosition();

    const { data, error } = await supabase.from("agent_calls").insert({
      agent_id: agentId,
      lead_id: lead.id,
      call_type: callType,
      outcome,
      person_spoken_to: person.trim() || null,
      notes: notes.trim() || null,
      next_followup_date: followup || null,
      latitude: gps?.coords.latitude ?? null,
      longitude: gps?.coords.longitude ?? null,
      gps_accuracy_m: gps?.coords.accuracy ?? null,
    }).select("verify_status, evidence").single();

    if (error) { setSaving(false); setResult({ ok: false, text: error.message }); return; }

    const nextStage = OUTCOMES.find((o) => o.value === outcome)?.stage;
    if (nextStage && !locked && nextStage !== stage) {
      // Don't move a lead backwards (e.g. Interested → Contacted)
      const order = STAGES.map((s) => s.key);
      if (nextStage === "lost" || order.indexOf(nextStage) > order.indexOf(stage)) await changeStage(nextStage);
    }
    if (followup !== (lead.next_followup_date ?? "")) await setFollowupDate(followup);

    setSaving(false);
    const counts = !["no_answer", "voicemail"].includes(outcome);
    setResult({
      ok: true,
      text: !counts ? "Saved. No-answer calls don't count toward your target."
        : data?.verify_status === "auto" ? "✓ Saved and verified automatically — it counts."
        : `Saved. ${data?.evidence ?? ""} — ElevateAI will check it before it counts.`,
    });
    setOutcome(""); setNotes("");
    router.refresh();
  }

  const today = format(new Date(), "yyyy-MM-dd");
  const quick = [
    { label: "Today", d: today },
    { label: "Tomorrow", d: format(addDays(new Date(), 1), "yyyy-MM-dd") },
    { label: "In 3 days", d: format(addDays(new Date(), 3), "yyyy-MM-dd") },
    { label: "Next week", d: format(addDays(new Date(), 7), "yyyy-MM-dd") },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-xl" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="sticky top-0 bg-white border-b px-5 py-4 flex items-start justify-between gap-3 z-10">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-800 truncate">{lead.restaurant_name}</h2>
            <p className="text-xs text-slate-500 truncate">
              {[lead.contact_person && `${lead.contact_person}${lead.contact_position ? ` (${lead.contact_position})` : ""}`, lead.phone, lead.location].filter(Boolean).join(" · ") || "No contact details"}
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {/* Contact buttons */}
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => { setCallType("phone"); startContact(lead, agentId, "phone"); }}
              className="flex flex-col items-center gap-1 py-3 rounded-xl bg-blue-50 text-blue-700 font-semibold text-xs active:scale-95">
              <Phone className="w-5 h-5" /> Call
            </button>
            <button onClick={() => { setCallType("whatsapp"); startContact(lead, agentId, "whatsapp"); }}
              className="flex flex-col items-center gap-1 py-3 rounded-xl bg-emerald-50 text-emerald-700 font-semibold text-xs active:scale-95">
              <MessageCircle className="w-5 h-5" /> WhatsApp
            </button>
            <button onClick={() => setCallType("in_person")}
              className={`flex flex-col items-center gap-1 py-3 rounded-xl font-semibold text-xs active:scale-95 ${callType === "in_person" ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-700"}`}>
              <MapPin className="w-5 h-5" /> I&apos;m visiting
            </button>
          </div>
          <p className="text-[11px] text-slate-400 -mt-3">
            Calls started with these buttons (and visits with GPS on) are verified automatically. Calls typed in by hand wait for ElevateAI to check them.
          </p>

          {/* Log what happened */}
          <div className={`rounded-xl border p-4 space-y-3 ${returnedFrom ? "border-purple-300 bg-purple-50/50" : ""}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">{returnedFrom ? "How did it go?" : "Log a call or visit"}</h3>
              <select value={callType} onChange={(e) => setCallType(e.target.value as any)} className="text-xs border rounded-md px-2 py-1 bg-white">
                <option value="phone">📞 Phone call</option>
                <option value="whatsapp">💬 WhatsApp</option>
                <option value="in_person">📍 In person</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {OUTCOMES.map((o) => (
                <button key={o.value} type="button" onClick={() => setOutcome(o.value)}
                  className={`text-xs px-2.5 py-1.5 rounded-full border font-medium ${outcome === o.value ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 hover:border-purple-300"}`}>
                  {o.label}
                </button>
              ))}
            </div>
            <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Who did you speak to?"
              className="w-full border rounded-lg px-3 py-2 text-sm" />
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (what they said, objections…)" rows={2}
              className="w-full border rounded-lg px-3 py-2 text-sm" />
            {callType === "in_person" && <p className="text-[11px] text-orange-700">📍 Your location will be checked when you save — allow location access.</p>}
            <button onClick={save} disabled={saving}
              className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save
            </button>
            {result && <p className={`text-xs ${result.ok ? "text-emerald-700" : "text-red-600"}`}>{result.text}</p>}
          </div>

          {/* Stage */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Stage</h3>
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((s) => (
                <button key={s.key} type="button" disabled={locked || s.key === "activated"} onClick={() => changeStage(s.key)}
                  className={`text-xs px-2.5 py-1.5 rounded-full font-medium inline-flex items-center gap-1 ${stage === s.key ? `${s.color} ring-2 ring-offset-1 ring-purple-400` : "bg-slate-50 text-slate-500"} disabled:cursor-not-allowed`}>
                  {s.key === "activated" && <Lock className="w-3 h-3" />}{s.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">“Activated” is set automatically when the restaurant pays after signing up with your code.</p>
          </div>

          {/* Follow-up */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Next follow-up</h3>
            <div className="flex flex-wrap gap-1.5 items-center">
              {quick.map((q) => (
                <button key={q.label} type="button" onClick={() => setFollowupDate(q.d)}
                  className={`text-xs px-2.5 py-1.5 rounded-full border ${followup === q.d ? "bg-orange-500 text-white border-orange-500" : "bg-white text-slate-600"}`}>{q.label}</button>
              ))}
              <input type="date" value={followup} onChange={(e) => setFollowupDate(e.target.value)} className="text-xs border rounded-md px-2 py-1" />
              {followup && <button onClick={() => setFollowupDate("")} className="text-xs text-slate-400 underline">clear</button>}
            </div>
          </div>

          {/* History */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">History ({calls.length})</h3>
            {calls.length === 0 ? <p className="text-xs text-slate-400">No calls yet.</p> : (
              <div className="space-y-2">
                {calls.map((c: any) => (
                  <div key={c.id} className="text-xs border rounded-lg px-3 py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-slate-700">
                        {c.call_type === "phone" ? "📞" : c.call_type === "whatsapp" ? "💬" : "📍"} {OUTCOME_LABEL[c.outcome] ?? c.outcome}
                      </span>
                      <VerifyBadge call={c} />
                    </div>
                    <div className="text-slate-400 mt-0.5">
                      {c.call_date ? formatDistanceToNow(new Date(c.call_date), { addSuffix: true }) : ""}
                      {c.person_spoken_to ? ` · ${c.person_spoken_to}` : ""}
                    </div>
                    {c.notes && <div className="text-slate-600 mt-0.5">{c.notes}</div>}
                    {c.verify_status === "rejected" && c.reject_reason && <div className="text-red-600 mt-0.5">Reason: {c.reject_reason}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
