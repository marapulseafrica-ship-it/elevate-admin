export const dynamic = "force-dynamic";

import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase";
import { Card } from "@/components/ui/card";
import { zonedParts, zonedToUtc, fmtIn } from "@/lib/tz";
import { AvailabilityEditor, BlockForm, DeleteBlockButton, DemoSettingsForm } from "@/components/calendar/calendar-forms";
import { ChevronLeft, ChevronRight } from "lucide-react";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default async function CalendarPage({ searchParams }: { searchParams: { w?: string } }) {
  const { data: settingsRows } = await supabaseAdmin.from("elevate_settings").select("key, value");
  const st = Object.fromEntries((settingsRows ?? []).map((r) => [r.key, r.value]));
  const tz = st.demo_timezone || "Africa/Kampala";
  const demoMin = Number(st.demo_minutes || 45);

  // Week starts Monday (in your time zone)
  const today = zonedParts(new Date(), tz);
  const dow = new Date(`${today.date}T12:00:00Z`).getUTCDay();
  const thisMonday = addDays(today.date, -((dow + 6) % 7));
  const monday = searchParams.w ?? thisMonday;
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const from = zonedToUtc(days[0], "00:00", tz);
  const to = zonedToUtc(addDays(days[6], 1), "00:00", tz);

  const [{ data: avail }, { data: blocks }, { data: appts }, { data: upcomingBlocks }] = await Promise.all([
    supabaseAdmin.from("demo_availability").select("*").order("weekday").order("start_time"),
    supabaseAdmin.from("demo_blocks").select("*").lt("start_at", to.toISOString()).gt("end_at", from.toISOString()),
    supabaseAdmin.from("agent_appointments").select("id, scheduled_at, status, outcome, agent_leads(restaurant_name), sales_agents(full_name)")
      .eq("kind", "demo").in("status", ["scheduled", "done", "no_show"])
      .gte("scheduled_at", from.toISOString()).lt("scheduled_at", to.toISOString()),
    supabaseAdmin.from("demo_blocks").select("*").gte("end_at", new Date().toISOString()).order("start_at").limit(20),
  ]);

  // Visible hours: 7:00–22:00, widened to fit your hours
  let startH = 7, endH = 22;
  for (const a of avail ?? []) {
    startH = Math.min(startH, Number(a.start_time.slice(0, 2)));
    endH = Math.max(endH, Math.ceil(Number(a.end_time.slice(0, 2)) + Number(a.end_time.slice(3, 5)) / 60));
  }
  const PX = 44; // pixels per hour
  const top = (min: number) => ((min - startH * 60) / 60) * PX;
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const nowP = zonedParts(new Date(), tz);

  return (
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Calendar</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Agents can only book demos in your <span className="text-emerald-700 font-medium">free hours</span>, never over a
            <span className="text-slate-700 font-medium"> busy block</span> or another demo. Times in {tz === "Africa/Lusaka" ? "Lusaka" : "Kampala"} time.
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Link href={`/calendar?w=${addDays(monday, -7)}`} className="p-2 rounded-lg border bg-white hover:bg-slate-50"><ChevronLeft className="w-4 h-4" /></Link>
          <Link href="/calendar" className="px-3 py-2 rounded-lg border bg-white text-sm hover:bg-slate-50">This week</Link>
          <Link href={`/calendar?w=${addDays(monday, 7)}`} className="p-2 rounded-lg border bg-white hover:bg-slate-50"><ChevronRight className="w-4 h-4" /></Link>
        </div>
      </div>

      {/* Week grid */}
      <Card className="p-0 bg-white overflow-x-auto">
        <div className="min-w-[760px]">
          <div className="grid border-b" style={{ gridTemplateColumns: `52px repeat(7, 1fr)` }}>
            <div />
            {days.map((d) => {
              const dt = new Date(`${d}T12:00:00Z`);
              const isToday = d === today.date;
              return (
                <div key={d} className={`px-2 py-2 text-center text-xs border-l ${isToday ? "bg-purple-50" : ""}`}>
                  <div className="font-semibold text-slate-700">{DAY_NAMES[dt.getUTCDay()]}</div>
                  <div className={isToday ? "text-purple-700 font-bold" : "text-slate-400"}>{dt.getUTCDate()} {dt.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}</div>
                </div>
              );
            })}
          </div>
          <div className="grid" style={{ gridTemplateColumns: `52px repeat(7, 1fr)` }}>
            <div className="relative" style={{ height: hours.length * PX }}>
              {hours.map((h, i) => (
                <div key={h} className="absolute right-1 text-[10px] text-slate-400" style={{ top: i * PX - 6 }}>{String(h).padStart(2, "0")}:00</div>
              ))}
            </div>
            {days.map((d) => {
              const wd = new Date(`${d}T12:00:00Z`).getUTCDay();
              const dayAvail = (avail ?? []).filter((a) => a.weekday === wd);
              const dayBlocks = (blocks ?? []).map((b) => {
                const s = zonedParts(new Date(b.start_at), tz), e = zonedParts(new Date(b.end_at), tz);
                if (s.date > d || e.date < d) return null;
                return { ...b, s: s.date < d ? 0 : s.minutes, e: e.date > d ? 24 * 60 : e.minutes };
              }).filter(Boolean) as any[];
              const dayDemos = (appts ?? []).filter((a) => zonedParts(new Date(a.scheduled_at), tz).date === d);
              return (
                <div key={d} className={`relative border-l ${d === today.date ? "bg-purple-50/30" : ""}`} style={{ height: hours.length * PX }}>
                  {hours.map((h, i) => <div key={h} className="absolute inset-x-0 border-t border-slate-100" style={{ top: i * PX }} />)}
                  {dayAvail.map((a) => {
                    const s = Number(a.start_time.slice(0, 2)) * 60 + Number(a.start_time.slice(3, 5));
                    const e = Number(a.end_time.slice(0, 2)) * 60 + Number(a.end_time.slice(3, 5));
                    return <div key={a.id} className="absolute inset-x-0 bg-emerald-50 border-l-2 border-emerald-300" style={{ top: top(s), height: top(e) - top(s) }} />;
                  })}
                  {dayBlocks.map((b) => (
                    <div key={b.id} className="absolute inset-x-1 rounded-md bg-slate-200/90 border border-slate-300 px-1.5 py-0.5 text-[10px] text-slate-700 overflow-hidden"
                      style={{ top: Math.max(0, top(b.s)), height: Math.max(16, top(b.e) - Math.max(0, top(b.s))), backgroundImage: "repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(255,255,255,.5) 4px, rgba(255,255,255,.5) 8px)" }}>
                      <b>Busy</b> · {b.title}
                    </div>
                  ))}
                  {dayDemos.map((a: any) => {
                    const p = zonedParts(new Date(a.scheduled_at), tz);
                    return (
                      <Link key={a.id} href="/demos"
                        className={`absolute inset-x-1 rounded-md px-1.5 py-0.5 text-[10px] leading-tight overflow-hidden shadow-sm ${a.status === "scheduled" ? "bg-indigo-600 text-white" : "bg-indigo-100 text-indigo-800"}`}
                        style={{ top: top(p.minutes), height: Math.max(18, (demoMin / 60) * PX) }}>
                        <b>{fmtIn(a.scheduled_at, tz, { hour: "2-digit", minute: "2-digit" })} Demo</b><br />{a.agent_leads?.restaurant_name}
                      </Link>
                    );
                  })}
                  {d === nowP.date && nowP.minutes >= startH * 60 && nowP.minutes <= endH * 60 && (
                    <div className="absolute inset-x-0 border-t-2 border-red-400" style={{ top: top(nowP.minutes) }} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>
      <div className="flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300" /> Free for demos</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-200 border border-slate-300" /> Busy (blocked)</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-indigo-600" /> Booked demo</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 bg-white space-y-3">
          <div>
            <h2 className="font-semibold text-slate-800">Block time off</h2>
            <p className="text-xs text-slate-500">Lectures, exams, travel — agents won&apos;t be able to book demos then.</p>
          </div>
          <BlockForm defaultDate={today.date} />
          {(upcomingBlocks ?? []).length > 0 && (
            <div className="divide-y border rounded-lg">
              {(upcomingBlocks ?? []).map((b) => (
                <div key={b.id} className="px-3 py-2 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-medium text-slate-700">{b.title}</div>
                    <div className="text-xs text-slate-400">
                      {fmtIn(b.start_at, tz, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} – {fmtIn(b.end_at, tz, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                  <DeleteBlockButton id={b.id} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5 bg-white space-y-3">
          <div>
            <h2 className="font-semibold text-slate-800">Your weekly free hours</h2>
            <p className="text-xs text-slate-500">When you&apos;re usually available to do demos.</p>
          </div>
          <AvailabilityEditor initial={(avail ?? []).map((a) => ({ weekday: a.weekday, start_time: a.start_time.slice(0, 5), end_time: a.end_time.slice(0, 5) }))} />
        </Card>

        <Card className="p-5 bg-white space-y-3 lg:col-span-2">
          <h2 className="font-semibold text-slate-800">Demo settings</h2>
          <DemoSettingsForm initial={{
            minutes: Number(st.demo_minutes || 45), buffer: Number(st.demo_buffer_minutes || 15),
            notice: Number(st.demo_notice_hours || 3), timezone: tz,
          }} />
        </Card>
      </div>
    </div>
  );
}
