"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { format, formatDistanceToNow } from "date-fns";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { Phone, MessageCircle, Search, Plus, CalendarClock, Lock } from "lucide-react";
import { STAGES, LeadSheet, startContact, useReturnFromCall, openAppointment, whenLabel, friendlyAgentError } from "@/components/agent/lead-sheet";

type Filter = "all" | "due" | "stale";

export function PipelineBoard({ leads: initial, agentId, proofNumber }: { leads: any[]; agentId: string; proofNumber: string | null }) {
  const router = useRouter();
  const [leads, setLeads] = useState(initial);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [mobileStage, setMobileStage] = useState<string>("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const [returned, setReturned] = useState<"phone" | "whatsapp" | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Keep local list in sync when the server sends fresh data
  useEffect(() => setLeads(initial), [initial]);

  const today = format(new Date(), "yyyy-MM-dd");
  const isDue = (l: any) => {
    const a = openAppointment(l);
    if (a) return a.kind === "meeting" && String(a.scheduled_at).slice(0, 10) <= today;
    return l.next_followup_date && l.next_followup_date <= today && !["activated", "lost"].includes(l.status);
  };
  const isStale = (l: any) => !["activated", "lost"].includes(l.status) &&
    (!l.last_call_at || Date.now() - new Date(l.last_call_at).getTime() > 7 * 86400000);

  const visible = leads.filter((l) => {
    if (q && !`${l.restaurant_name} ${l.contact_person ?? ""} ${l.location ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === "due") return isDue(l);
    if (filter === "stale") return isStale(l);
    return true;
  });
  const byStage = (k: string) => visible.filter((l) => l.status === k);

  const onReturn = useCallback((leadId: string, channel: "phone" | "whatsapp") => {
    setReturned(channel);
    setOpenId(leadId);
  }, []);
  useReturnFromCall(onReturn);

  function localStage(id: string, stage: string) {
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, status: stage } : l)));
  }

  async function moveTo(id: string, stage: string) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.status === stage) return;
    if (openAppointment(lead)) {
      setToast("This restaurant has a meeting or demo booked — record what happened first."); setTimeout(() => setToast(null), 3500); return;
    }
    if (["activated", "demo"].includes(stage) || lead.status === "activated") {
      setToast("Demo and Activated are set automatically."); setTimeout(() => setToast(null), 3500); return;
    }
    const prev = lead.status;
    localStage(id, stage);
    const { error } = await createSupabaseBrowser().from("agent_leads").update({ status: stage }).eq("id", id);
    if (error) { localStage(id, prev); setToast(friendlyAgentError(error.message)); setTimeout(() => setToast(null), 3500); }
    router.refresh();
  }

  const open = leads.find((l) => l.id === openId);
  const dueCount = leads.filter(isDue).length;
  const staleCount = leads.filter(isStale).length;

  const renderCard = (l: any) => {
    const due = l.next_followup_date && l.next_followup_date <= today;
    const appt = openAppointment(l);
    return (
      <div
        key={l.id}
        draggable={l.status !== "activated" && !appt}
        onDragStart={() => setDragId(l.id)}
        onDragEnd={() => setDragId(null)}
        onClick={() => { setReturned(null); setOpenId(l.id); }}
        className={`bg-white rounded-lg border p-3 cursor-pointer hover:shadow-md hover:border-purple-300 transition ${dragId === l.id ? "opacity-40" : ""}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-800 truncate">{l.restaurant_name}</div>
            <div className="text-[11px] text-slate-400 truncate">{l.contact_person || l.location || "—"}</div>
          </div>
          {l.converted_restaurant_id && <span className="text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded font-semibold shrink-0">signed up</span>}
        </div>
        {appt && (
          <div className={`mt-2 text-[11px] font-semibold rounded-md px-2 py-1 inline-flex items-center gap-1 ${appt.kind === "demo" ? "bg-indigo-50 text-indigo-700" : "bg-orange-50 text-orange-700"}`}>
            <Lock className="w-3 h-3" /> {appt.kind === "demo" ? "Demo" : "Meeting"} {whenLabel(appt.scheduled_at)}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2 text-[11px]">
          {!appt && l.next_followup_date && (
            <span className={`inline-flex items-center gap-0.5 font-medium ${l.next_followup_date < today ? "text-red-600" : due ? "text-orange-600" : "text-slate-500"}`}>
              <CalendarClock className="w-3 h-3" />
              {l.next_followup_date < today ? "Overdue " : l.next_followup_date === today ? "Today" : ""}
              {l.next_followup_date !== today ? format(new Date(l.next_followup_date), "d MMM") : ""}
            </span>
          )}
          <span className="text-slate-400">{l.last_call_at ? formatDistanceToNow(new Date(l.last_call_at), { addSuffix: true }) : "not contacted"}</span>
          {(l.qualified_calls ?? 0) > 0 && <span className="text-emerald-600 font-medium">✓ {l.qualified_calls}</span>}
        </div>
        {l.phone && l.status !== "activated" && !appt && (
          <div className="flex gap-1.5 mt-2">
            <button onClick={(e) => { e.stopPropagation(); startContact(l, agentId, "phone"); }}
              className="flex-1 flex items-center justify-center gap-1 text-[11px] font-semibold py-1.5 rounded-md bg-blue-50 text-blue-700 active:scale-95">
              <Phone className="w-3 h-3" /> Call
            </button>
            <button onClick={(e) => { e.stopPropagation(); startContact(l, agentId, "whatsapp"); }}
              className="flex-1 flex items-center justify-center gap-1 text-[11px] font-semibold py-1.5 rounded-md bg-emerald-50 text-emerald-700 active:scale-95">
              <MessageCircle className="w-3 h-3" /> WhatsApp
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search restaurants…"
            className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm bg-white" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto">
          {([["all", `All (${leads.length})`], ["due", `Due today (${dueCount})`], ["stale", `Not contacted 7d+ (${staleCount})`]] as [Filter, string][]).map(([k, label]) => (
            <button key={k} onClick={() => setFilter(k)}
              className={`text-xs font-medium px-3 py-2 rounded-lg whitespace-nowrap border ${filter === k ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600"}`}>
              {label}
            </button>
          ))}
          <Link href="/agent/restaurants?add=1" className="text-xs font-semibold px-3 py-2 rounded-lg bg-slate-900 text-white whitespace-nowrap inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add
          </Link>
        </div>
      </div>

      {/* Mobile: stage tabs + list */}
      <div className="md:hidden space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          {STAGES.map((s) => (
            <button key={s.key} onClick={() => setMobileStage(s.key)}
              className={`shrink-0 text-xs font-medium px-3 py-2 rounded-full inline-flex items-center gap-1.5 ${mobileStage === s.key ? "bg-slate-900 text-white" : "bg-white border text-slate-600"}`}>
              <span className={`w-2 h-2 rounded-full ${s.dot}`} />{s.label}
              <span className={mobileStage === s.key ? "text-slate-300" : "text-slate-400"}>{byStage(s.key).length}</span>
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {byStage(mobileStage).length === 0
            ? <p className="text-center text-sm text-slate-400 py-10">Nothing here.</p>
            : byStage(mobileStage).map(renderCard)}
        </div>
      </div>

      {/* Desktop: drag-and-drop columns */}
      <div className="hidden md:flex gap-3 overflow-x-auto pb-4">
        {STAGES.map((s) => (
          <div key={s.key}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { if (dragId) moveTo(dragId, s.key); setDragId(null); }}
            className={`flex-shrink-0 w-56 rounded-xl p-2.5 ${dragId ? "bg-purple-50/60 ring-1 ring-purple-200" : "bg-slate-100/70"}`}>
            <div className="flex items-center gap-2 px-1 pb-2">
              <span className={`w-2.5 h-2.5 rounded-full ${s.dot}`} />
              <span className="text-xs font-semibold text-slate-700">{s.label}</span>
              <span className="ml-auto text-xs text-slate-400">{byStage(s.key).length}</span>
            </div>
            <div className="space-y-2 min-h-[80px]">
              {byStage(s.key).map(renderCard)}
            </div>
          </div>
        ))}
      </div>
      <p className="hidden md:block text-xs text-slate-400">Drag a card to move it to another stage, or click it to call, log and set a follow-up.</p>

      {toast && <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-sm px-4 py-2 rounded-lg shadow-lg z-50">{toast}</div>}

      {open && (
        <LeadSheet lead={open} agentId={agentId} returnedFrom={returned} proofNumber={proofNumber}
          onClose={() => { setOpenId(null); setReturned(null); }}
          onStageChange={localStage} />
      )}
    </div>
  );
}
