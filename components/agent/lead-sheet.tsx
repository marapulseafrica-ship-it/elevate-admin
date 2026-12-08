"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { DemoSlotPicker } from "@/components/demo-slot-picker";
import { format, addDays, formatDistanceToNow } from "date-fns";
import { Phone, MessageCircle, X, Loader2, CheckCircle2, Clock, XCircle, Lock, Video, CalendarClock } from "lucide-react";

export const STAGES = [
  { key: "pending",    label: "Prospect",       color: "bg-slate-100 text-slate-600",     dot: "bg-slate-400" },
  { key: "contacted",  label: "Contacted",      color: "bg-blue-100 text-blue-700",       dot: "bg-blue-500" },
  { key: "interested", label: "Interested",     color: "bg-yellow-100 text-yellow-800",   dot: "bg-yellow-500" },
  { key: "follow_up",  label: "Follow up",      color: "bg-orange-100 text-orange-700",   dot: "bg-orange-500" },
  { key: "demo",       label: "Demo",           color: "bg-indigo-100 text-indigo-700",   dot: "bg-indigo-500" },
  { key: "free_trial", label: "Trial",          color: "bg-purple-100 text-purple-700",   dot: "bg-purple-500" },
  { key: "activated",  label: "Activated",      color: "bg-emerald-100 text-emerald-700", dot: "bg-emerald-500" },
  { key: "lost",       label: "Not interested", color: "bg-red-100 text-red-600",         dot: "bg-red-400" },
];

export const OUTCOMES = [
  { value: "interested",        label: "Interested" },
  { value: "not_interested",    label: "Not interested" },
  { value: "callback",          label: "Call back later" },
  { value: "meeting_scheduled", label: "Meeting scheduled", needsDate: true },
  { value: "demo_scheduled",    label: "Demo scheduled",    needsDate: true },
  { value: "spoke_to_dm",       label: "Spoke to decision maker" },
  { value: "free_trial",        label: "Started free trial" },
  { value: "no_answer",         label: "No answer" },
  { value: "voicemail",         label: "Voicemail" },
  { value: "other",             label: "Other" },
];
const MEETING_RESULTS = [
  { value: "interested",        label: "Interested" },
  { value: "demo_scheduled",    label: "Book a demo",          needsDate: true },
  { value: "meeting_scheduled", label: "Another meeting",      needsDate: true },
  { value: "free_trial",        label: "Started free trial" },
  { value: "not_interested",    label: "Not interested" },
  { value: "no_show",           label: "They didn't show up" },
];
export const OUTCOME_LABEL: Record<string, string> = {
  ...Object.fromEntries(OUTCOMES.map((o) => [o.value, o.label])),
  no_show: "Didn't show up",
};
const DEMO_RESULT_LABEL: Record<string, string> = {
  signing_up: "Signing up", free_trial: "Started free trial", follow_up: "Needs follow-up",
  not_interested: "Not interested", no_show: "Didn't show up", rescheduled: "Rescheduled",
};

const ERRORS: Record<string, string> = {
  NOTES_REQUIRED: "Write a short summary of the conversation (at least a sentence).",
  DATE_REQUIRED: "Pick the date and time it's booked for.",
  LEAD_LOCKED: "This restaurant has a meeting or demo booked — record what happened first.",
  TOO_EARLY: "You can record what happened from 30 minutes before the meeting.",
  SLOT_TAKEN: "That demo time was just taken or isn't free any more — pick another time.",
  STAGE_IS_AUTOMATIC: "Demo and Activated stages are set automatically.",
};
export function friendlyAgentError(msg?: string) {
  const key = Object.keys(ERRORS).find((k) => msg?.includes(k));
  return key ? ERRORS[key] : msg ?? "Something went wrong";
}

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

export function openAppointment(lead: any) {
  return (lead.agent_appointments ?? []).find((a: any) => a.status === "scheduled") ?? null;
}

export function whenLabel(iso: string) {
  return new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Note the time the agent tapped Call/WhatsApp, then open the phone or WhatsApp
export async function startContact(lead: any, agentId: string, channel: "phone" | "whatsapp") {
  const num = intlPhone(lead.phone, lead.country ?? lead.location);
  if (!num) { alert("Add a phone number for this restaurant first."); return; }
  await createSupabaseBrowser().from("agent_call_attempts").insert({ agent_id: agentId, lead_id: lead.id, channel });
  try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ leadId: lead.id, channel, at: Date.now() })); } catch {}
  if (channel === "phone") window.location.href = `tel:+${num}`;
  else window.open(`https://wa.me/${num}`, "_blank");
}

// When the agent comes back from the call, open "How did it go?" for that restaurant
export function useReturnFromCall(onReturn: (leadId: string, channel: "phone" | "whatsapp") => void) {
  useEffect(() => {
    function check() {
      if (document.visibilityState !== "visible") return;
      try {
        const raw = sessionStorage.getItem(PENDING_KEY);
        if (!raw) return;
        const p = JSON.parse(raw);
        if (Date.now() - p.at < 4000) return;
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

export function VerifyBadge({ call }: { call: any }) {
  if (["no_answer", "voicemail", "no_show"].includes(call.outcome)) return <span className="text-[10px] text-slate-400">doesn&apos;t count</span>;
  if (call.verify_status === "auto" || call.verify_status === "verified")
    return <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700"><CheckCircle2 className="w-3 h-3" /> Approved</span>;
  if (call.verify_status === "rejected")
    return <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-red-600" title={call.reject_reason ?? ""}><XCircle className="w-3 h-3" /> Rejected</span>;
  return <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600"><Clock className="w-3 h-3" /> Waiting for approval</span>;
}

export function proofLink(proofNumber: string | null | undefined, lead: any, call: { id: string; outcome: string; call_date?: string }) {
  if (!proofNumber) return null;
  const ref = call.id.slice(0, 6).toUpperCase();
  const text = `Call proof #${ref}\nRestaurant: ${lead.restaurant_name}\nOutcome: ${OUTCOME_LABEL[call.outcome] ?? call.outcome}\nTime: ${whenLabel(call.call_date ?? new Date().toISOString())}\n(screenshot of my call log attached)`;
  return `https://wa.me/${proofNumber.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}`;
}

function DateTimeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">Date &amp; time *</label>
      <input type="datetime-local" value={value} min={new Date(Date.now() + 5 * 60000).toISOString().slice(0, 16)}
        onChange={(e) => onChange(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white" />
    </div>
  );
}

export function LeadSheet({
  lead, agentId, onClose, onStageChange, returnedFrom, proofNumber,
}: {
  lead: any;
  agentId: string;
  onClose: () => void;
  onStageChange?: (leadId: string, stage: string) => void;
  returnedFrom?: "phone" | "whatsapp" | null;
  proofNumber?: string | null;
}) {
  const router = useRouter();
  const supabase = createSupabaseBrowser();
  const appt = openAppointment(lead);
  const [callType, setCallType] = useState<"phone" | "whatsapp" | "in_person">(returnedFrom ?? (appt?.kind === "meeting" ? "in_person" : "phone"));
  const [outcome, setOutcome] = useState<string>("");
  const [person, setPerson] = useState(lead.contact_person ?? "");
  const [notes, setNotes] = useState("");
  const [nextAt, setNextAt] = useState("");
  const [followup, setFollowup] = useState<string>(lead.next_followup_date ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ id: string; outcome: string } | null>(null);
  const [stage, setStage] = useState<string>(lead.status);

  const calls = [...(lead.agent_calls ?? [])].sort((a, b) => String(b.call_date).localeCompare(String(a.call_date)));
  const appts = [...(lead.agent_appointments ?? [])].sort((a, b) => String(b.scheduled_at).localeCompare(String(a.scheduled_at)));
  const locked = !!appt || stage === "activated";
  const meetingOpenForResult = appt?.kind === "meeting" && Date.now() >= new Date(appt.scheduled_at).getTime() - 30 * 60000;
  const options = appt ? MEETING_RESULTS : OUTCOMES;
  const needsDate = options.find((o) => o.value === outcome)?.needsDate;
  const noTalk = ["no_answer", "voicemail"].includes(outcome);

  async function changeStage(next: string) {
    if (locked || next === "activated" || next === "demo" || next === stage) return;
    setStage(next);
    onStageChange?.(lead.id, next);
    const { error } = await supabase.from("agent_leads").update({ status: next }).eq("id", lead.id);
    if (error) { setStage(lead.status); onStageChange?.(lead.id, lead.status); alert(friendlyAgentError(error.message)); }
    router.refresh();
  }

  async function setFollowupDate(d: string) {
    setFollowup(d);
    await supabase.from("agent_leads").update({ next_followup_date: d || null }).eq("id", lead.id);
    router.refresh();
  }

  async function save() {
    setError(null);
    if (!outcome) { setError("Pick how it went."); return; }
    if (!noTalk && notes.trim().length < 10) { setError(ERRORS.NOTES_REQUIRED); return; }
    if (needsDate && !nextAt) { setError(ERRORS.DATE_REQUIRED); return; }
    setSaving(true);
    const next = nextAt ? new Date(nextAt).toISOString() : null;
    const { data, error } = appt
      ? await supabase.rpc("complete_agent_meeting", { p_appointment_id: appt.id, p_call_type: callType, p_outcome: outcome, p_notes: notes, p_next_at: next })
      : await supabase.rpc("log_agent_contact", { p_lead_id: lead.id, p_call_type: callType, p_outcome: outcome, p_notes: notes, p_person: person, p_next_at: next });
    setSaving(false);
    if (error) { setError(friendlyAgentError(error.message)); return; }
    setSaved({ id: (data as any).call_id, outcome });
    setOutcome(""); setNotes(""); setNextAt("");
    router.refresh();
  }

  const today = format(new Date(), "yyyy-MM-dd");
  const quick = [
    { label: "Tomorrow", d: format(addDays(new Date(), 1), "yyyy-MM-dd") },
    { label: "In 3 days", d: format(addDays(new Date(), 3), "yyyy-MM-dd") },
    { label: "Next week", d: format(addDays(new Date(), 7), "yyyy-MM-dd") },
  ];
  const savedProof = saved ? proofLink(proofNumber, lead, { id: saved.id, outcome: saved.outcome }) : null;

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
          {/* Saved → send proof */}
          {saved && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
              <p className="text-sm font-semibold text-emerald-800">✓ Saved (ref #{saved.id.slice(0, 6).toUpperCase()})</p>
              {["no_answer", "voicemail"].includes(saved.outcome) ? (
                <p className="text-xs text-emerald-700">No-answer calls don&apos;t count, so no proof is needed.</p>
              ) : savedProof ? (
                <>
                  <p className="text-xs text-emerald-700">Now send ElevateAI a screenshot of this call from your phone&apos;s call log. It counts once it&apos;s approved.</p>
                  <a href={savedProof} target="_blank" rel="noreferrer"
                    className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold">
                    <MessageCircle className="w-4 h-4" /> Send proof on WhatsApp
                  </a>
                </>
              ) : (
                <p className="text-xs text-emerald-700">Send a screenshot of this call to ElevateAI on WhatsApp with ref #{saved.id.slice(0, 6).toUpperCase()}.</p>
              )}
            </div>
          )}

          {/* Booked meeting / demo */}
          {appt && (
            <div className={`rounded-xl p-4 border ${appt.kind === "demo" ? "bg-indigo-50 border-indigo-200" : "bg-orange-50 border-orange-200"}`}>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                {appt.kind === "demo" ? <Video className="w-4 h-4 text-indigo-600" /> : <CalendarClock className="w-4 h-4 text-orange-600" />}
                {appt.kind === "demo" ? "Demo with ElevateAI" : "Your meeting"} · {whenLabel(appt.scheduled_at)}
              </div>
              {appt.booking_notes && <p className="text-xs text-slate-600 mt-1">“{appt.booking_notes}”</p>}
              <p className="text-xs text-slate-500 mt-2 flex items-start gap-1">
                <Lock className="w-3 h-3 mt-0.5 shrink-0" />
                {appt.kind === "demo"
                  ? "ElevateAI is doing this demo. You'll see the result here once it's recorded."
                  : meetingOpenForResult
                    ? "Record what happened below to unlock this restaurant."
                    : "Locked until the meeting — you can record what happened from 30 minutes before."}
              </p>
            </div>
          )}

          {/* Contact buttons */}
          {!appt && (
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => { setCallType("phone"); startContact(lead, agentId, "phone"); }}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-blue-50 text-blue-700 font-semibold text-sm active:scale-95">
                <Phone className="w-4 h-4" /> Call
              </button>
              <button onClick={() => { setCallType("whatsapp"); startContact(lead, agentId, "whatsapp"); }}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-emerald-50 text-emerald-700 font-semibold text-sm active:scale-95">
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </button>
            </div>
          )}

          {/* How did it go? */}
          {(!appt || meetingOpenForResult) && (
            <div className={`rounded-xl border p-4 space-y-3 ${returnedFrom || meetingOpenForResult ? "border-purple-300 bg-purple-50/50" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">{appt ? "What happened at the meeting?" : "How did it go?"}</h3>
                <select value={callType} onChange={(e) => setCallType(e.target.value as any)} className="text-xs border rounded-md px-2 py-1 bg-white">
                  <option value="phone">📞 Phone call</option>
                  <option value="whatsapp">💬 WhatsApp</option>
                  <option value="in_person">📍 In person</option>
                </select>
              </div>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3}
                placeholder="Summary of the conversation — who you spoke to, what they said, any objections…"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white" />
              {!appt && (
                <input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Who did you speak to? (name / position)"
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white" />
              )}
              <div className="flex flex-wrap gap-1.5">
                {options.map((o) => (
                  <button key={o.value} type="button" onClick={() => setOutcome(o.value)}
                    className={`text-xs px-2.5 py-1.5 rounded-full border font-medium ${outcome === o.value ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 hover:border-purple-300"}`}>
                    {o.label}
                  </button>
                ))}
              </div>
              {(needsDate || (outcome === "no_show" && appt)) && (
                <>
                  {outcome === "demo_scheduled"
                    ? <DemoSlotPicker value={nextAt} onChange={setNextAt} />
                    : <DateTimeField value={nextAt} onChange={setNextAt} />}
                  {outcome === "no_show" && <p className="text-[11px] text-slate-500">Optional: pick a new time to rebook the meeting.</p>}
                  {outcome === "demo_scheduled" && <p className="text-[11px] text-indigo-700">ElevateAI will do the demo. The restaurant stays locked until the result is recorded.</p>}
                  {outcome === "meeting_scheduled" && <p className="text-[11px] text-orange-700">The restaurant is locked until the meeting, then you record what happened.</p>}
                </>
              )}
              <button onClick={save} disabled={saving}
                className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save
              </button>
              {error && <p className="text-xs text-red-600">{error}</p>}
            </div>
          )}

          {/* Stage */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Stage</h3>
            <div className="flex flex-wrap gap-1.5">
              {STAGES.map((s) => (
                <button key={s.key} type="button" disabled={locked || s.key === "activated" || s.key === "demo"} onClick={() => changeStage(s.key)}
                  className={`text-xs px-2.5 py-1.5 rounded-full font-medium inline-flex items-center gap-1 ${stage === s.key ? `${s.color} ring-2 ring-offset-1 ring-purple-400` : "bg-slate-50 text-slate-500"} disabled:cursor-not-allowed`}>
                  {(s.key === "activated" || s.key === "demo") && <Lock className="w-3 h-3" />}{s.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">Demo and Activated are set automatically.{appt ? " Stage is locked while something is booked." : ""}</p>
          </div>

          {/* Follow-up reminder */}
          {!appt && (
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Remind me to follow up</h3>
              <div className="flex flex-wrap gap-1.5 items-center">
                {quick.map((q) => (
                  <button key={q.label} type="button" onClick={() => setFollowupDate(q.d)}
                    className={`text-xs px-2.5 py-1.5 rounded-full border ${followup === q.d ? "bg-orange-500 text-white border-orange-500" : "bg-white text-slate-600"}`}>{q.label}</button>
                ))}
                <input type="date" value={followup} min={today} onChange={(e) => setFollowupDate(e.target.value)} className="text-xs border rounded-md px-2 py-1" />
                {followup && <button onClick={() => setFollowupDate("")} className="text-xs text-slate-400 underline">clear</button>}
              </div>
            </div>
          )}

          {/* Meetings & demos */}
          {appts.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Meetings &amp; demos</h3>
              <div className="space-y-2">
                {appts.map((a: any) => (
                  <div key={a.id} className="text-xs border rounded-lg px-3 py-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-slate-700">{a.kind === "demo" ? "🎥 Demo" : "📅 Meeting"} · {whenLabel(a.scheduled_at)}</span>
                      <span className={a.status === "scheduled" ? "text-amber-600 font-semibold" : "text-slate-500"}>
                        {a.status === "scheduled" ? "Booked" : a.kind === "demo" ? (DEMO_RESULT_LABEL[a.outcome] ?? a.status) : (OUTCOME_LABEL[a.outcome] ?? a.status)}
                      </span>
                    </div>
                    {a.outcome_notes && <div className="text-slate-600 mt-1">{a.kind === "demo" ? "ElevateAI: " : ""}{a.outcome_notes}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* History */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Calls ({calls.length})</h3>
            {calls.length === 0 ? <p className="text-xs text-slate-400">No calls yet.</p> : (
              <div className="space-y-2">
                {calls.map((c: any) => {
                  const pl = c.verify_status === "pending" && !["no_answer", "voicemail", "no_show"].includes(c.outcome) ? proofLink(proofNumber, lead, c) : null;
                  return (
                    <div key={c.id} className="text-xs border rounded-lg px-3 py-2">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium text-slate-700">
                          {c.call_type === "phone" ? "📞" : c.call_type === "whatsapp" ? "💬" : "📍"} {OUTCOME_LABEL[c.outcome] ?? c.outcome}
                          <span className="text-slate-400 font-normal"> · #{String(c.id).slice(0, 6).toUpperCase()}</span>
                        </span>
                        <VerifyBadge call={c} />
                      </div>
                      <div className="text-slate-400 mt-0.5">
                        {c.call_date ? formatDistanceToNow(new Date(c.call_date), { addSuffix: true }) : ""}
                        {c.person_spoken_to ? ` · ${c.person_spoken_to}` : ""}
                      </div>
                      {c.notes && <div className="text-slate-600 mt-0.5">{c.notes}</div>}
                      {c.verify_status === "rejected" && c.reject_reason && <div className="text-red-600 mt-0.5">Reason: {c.reject_reason}</div>}
                      {pl && <a href={pl} target="_blank" rel="noreferrer" className="text-emerald-700 font-semibold mt-1 inline-block">Send proof on WhatsApp →</a>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
