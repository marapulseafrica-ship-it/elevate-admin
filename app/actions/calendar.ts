"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { createSupabaseServer } from "@/lib/supabase-server";
import { isAdminEmail } from "@/lib/admin-emails";
import { zonedToUtc } from "@/lib/tz";

async function requireAdmin() {
  const { data: { user } } = await createSupabaseServer().auth.getUser();
  if (!user || !isAdminEmail(user.email)) throw new Error("Admins only");
}

async function tz() {
  const { data } = await supabaseAdmin.from("elevate_settings").select("value").eq("key", "demo_timezone").maybeSingle();
  return data?.value || "Africa/Kampala";
}

export async function saveAvailability(rows: { weekday: number; start_time: string; end_time: string }[]) {
  await requireAdmin();
  for (const r of rows) {
    if (!(r.start_time < r.end_time)) throw new Error("Each time range must end after it starts");
  }
  await supabaseAdmin.from("demo_availability").delete().gte("weekday", 0);
  if (rows.length) {
    const { error } = await supabaseAdmin.from("demo_availability").insert(rows);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/calendar");
}

export async function saveDemoSettings(s: { minutes: number; buffer: number; notice: number; timezone: string }) {
  await requireAdmin();
  if (s.minutes < 15 || s.minutes > 180) throw new Error("Demo length must be 15–180 minutes");
  const rows = [
    { key: "demo_minutes", value: String(Math.round(s.minutes)) },
    { key: "demo_buffer_minutes", value: String(Math.max(0, Math.round(s.buffer))) },
    { key: "demo_notice_hours", value: String(Math.max(0, Math.round(s.notice))) },
    { key: "demo_timezone", value: s.timezone === "Africa/Lusaka" ? "Africa/Lusaka" : "Africa/Kampala" },
  ].map((r) => ({ ...r, updated_at: new Date().toISOString() }));
  const { error } = await supabaseAdmin.from("elevate_settings").upsert(rows);
  if (error) throw new Error(error.message);
  revalidatePath("/calendar");
}

// Block time off (lectures, exams, travel…). All-day if no times given.
export async function addBlock(date: string, start: string, end: string, title: string, endDate?: string) {
  await requireAdmin();
  const zone = await tz();
  const startAt = zonedToUtc(date, start || "00:00", zone);
  const endAt = zonedToUtc(endDate || date, end || "23:59", zone);
  if (endAt <= startAt) throw new Error("End must be after start");
  const { error } = await supabaseAdmin.from("demo_blocks").insert({
    title: title.trim() || "Busy", start_at: startAt.toISOString(), end_at: endAt.toISOString(),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/calendar");
}

export async function deleteBlock(id: string) {
  await requireAdmin();
  await supabaseAdmin.from("demo_blocks").delete().eq("id", id);
  revalidatePath("/calendar");
}
