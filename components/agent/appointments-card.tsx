import Link from "next/link";

const DEMO_RESULT: Record<string, string> = {
  signing_up: "✅ Signing up", free_trial: "✅ Started free trial", follow_up: "↻ Needs follow-up",
  not_interested: "✕ Not interested", no_show: "✕ Didn't show up", rescheduled: "↻ Rescheduled",
};

function when(iso: string, tz: string) {
  return new Date(iso).toLocaleString("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Server component: upcoming meetings/demos and recent demo results for an agent
export function AppointmentsCard({ upcoming, results, tz }: { upcoming: any[]; results: any[]; tz: string }) {
  if (upcoming.length === 0 && results.length === 0) return null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="bg-white rounded-xl border p-5">
        <h2 className="text-sm font-semibold text-slate-700 mb-3">📅 Booked meetings &amp; demos</h2>
        {upcoming.length === 0 ? <p className="text-xs text-slate-400">Nothing booked.</p> : (
          <div className="space-y-2">
            {upcoming.map((a) => {
              const overdue = a.kind === "meeting" && new Date(a.scheduled_at).getTime() < Date.now();
              return (
                <Link key={a.id} href="/agent/pipeline" className="flex items-center justify-between gap-2 text-sm border rounded-lg px-3 py-2 hover:bg-slate-50">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{a.agent_leads?.restaurant_name}</div>
                    <div className={`text-xs ${overdue ? "text-red-600 font-semibold" : "text-slate-500"}`}>
                      {a.kind === "demo" ? "🎥 Demo (ElevateAI)" : "📅 Your meeting"} · {when(a.scheduled_at, tz)}{overdue ? " · record what happened" : ""}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
      <div className="bg-white rounded-xl border p-5">
        <h2 className="text-sm font-semibold text-slate-700 mb-3">🎥 Demo results</h2>
        {results.length === 0 ? <p className="text-xs text-slate-400">No demo results yet.</p> : (
          <div className="space-y-2">
            {results.map((a) => (
              <div key={a.id} className="text-sm border rounded-lg px-3 py-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium text-slate-800 truncate">{a.agent_leads?.restaurant_name}</span>
                  <span className="text-xs font-semibold shrink-0">{DEMO_RESULT[a.outcome] ?? a.outcome}</span>
                </div>
                {a.outcome_notes && <p className="text-xs text-slate-600 mt-0.5">{a.outcome_notes}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
