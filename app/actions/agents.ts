"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { createSupabaseServer } from "@/lib/supabase-server";
import { isAdminEmail } from "@/lib/admin-emails";

// Approve, deactivate or reactivate a sales agent. Admins only.
export async function setAgentActive(agentId: string, active: boolean) {
  const { data: { user } } = await createSupabaseServer().auth.getUser();
  if (!user || !isAdminEmail(user.email)) throw new Error("Admins only");

  const update: Record<string, any> = { is_active: active };
  if (active) {
    const { data: agent } = await supabaseAdmin.from("sales_agents").select("approved_at").eq("id", agentId).single();
    if (!agent?.approved_at) update.approved_at = new Date().toISOString();
  }
  const { error } = await supabaseAdmin.from("sales_agents").update(update).eq("id", agentId);
  if (error) throw new Error(error.message);
  revalidatePath("/agents");
}

async function requireAdmin(): Promise<string> {
  const { data: { user } } = await createSupabaseServer().auth.getUser();
  if (!user || !isAdminEmail(user.email)) throw new Error("Admins only");
  return user.email!;
}

// ── Call verification ─────────────────────────────────────────
export async function setCallVerification(callId: string, status: "verified" | "rejected" | "pending", reason?: string) {
  const email = await requireAdmin();
  const { data, error } = await supabaseAdmin
    .from("agent_calls")
    .update({
      verify_status: status,
      verified_by: status === "pending" ? null : email,
      verified_at: status === "pending" ? null : new Date().toISOString(),
      reject_reason: status === "rejected" ? (reason?.trim() || null) : null,
    })
    .eq("id", callId)
    .select("agent_id")
    .single();
  if (error) throw new Error(error.message);
  revalidatePath(`/agents/${data.agent_id}`);
  revalidatePath("/agents");
}

export async function approveAllPendingCalls(agentId: string) {
  const email = await requireAdmin();
  const { error } = await supabaseAdmin
    .from("agent_calls")
    .update({ verify_status: "verified", verified_by: email, verified_at: new Date().toISOString() })
    .eq("agent_id", agentId)
    .eq("verify_status", "pending");
  if (error) throw new Error(error.message);
  revalidatePath(`/agents/${agentId}`);
}

export async function setAgentCountry(agentId: string, country: "ZM" | "UG") {
  await requireAdmin();
  const { error } = await supabaseAdmin.from("sales_agents").update({ country }).eq("id", agentId);
  if (error) throw new Error(error.message);
  revalidatePath(`/agents/${agentId}`);
  revalidatePath("/agents/payouts");
}

// ── Monthly payouts ───────────────────────────────────────────
// Creates (or refreshes) each agent's statement for a month from verified activity.
export async function generatePayouts(month: string) {
  await requireAdmin();
  const { zmwToAgentRate, agentAmount, agentCurrency } = await import("@/lib/agent-money");
  const { data: agents } = await supabaseAdmin.from("sales_agents").select("id, country, approved_at").not("approved_at", "is", null);
  const { data: existing } = await supabaseAdmin.from("agent_payouts").select("agent_id, status").eq("month", month);
  const paid = new Set((existing ?? []).filter((p) => p.status === "paid").map((p) => p.agent_id));

  for (const a of agents ?? []) {
    if (paid.has(a.id)) continue;
    const { data: s } = await supabaseAdmin.rpc("get_agent_month_summary", { p_agent_id: a.id, p_month: month });
    const sum = (s ?? {}) as any;
    const total = Number(sum.total_earnings_this_month ?? 0);
    if (total <= 0) continue;
    const rate = await zmwToAgentRate(a.country);
    const { error } = await supabaseAdmin.from("agent_payouts").upsert({
      agent_id: a.id,
      month,
      qualified_calls: sum.qualified_calls ?? 0,
      verified_calls: sum.qualified_calls ?? 0,
      activity_fee: sum.activity_fee ?? 0,
      conversion_bonuses: sum.bonuses_this_month ?? 0,
      commission: sum.commission_this_month ?? 0,
      // "total" is calculated by the database (activity + bonuses + commission)
      currency: agentCurrency(a.country),
      total_local: agentAmount(total, a.country, rate),
      exchange_rate: rate,
      status: "pending",
    }, { onConflict: "agent_id,month" });
    if (error) throw new Error(error.message);
    await supabaseAdmin.from("agent_commission_records").update({ status: "included" })
      .eq("agent_id", a.id).eq("paid_month", month).eq("status", "pending");
  }
  revalidatePath("/agents/payouts");
}

export async function markPayoutPaid(payoutId: string, method: string, reference: string) {
  await requireAdmin();
  if (!reference.trim()) throw new Error("Enter the transaction reference");
  const { data: p, error } = await supabaseAdmin
    .from("agent_payouts")
    .update({ status: "paid", paid_at: new Date().toISOString(), payment_method: method, payment_reference: reference.trim() })
    .eq("id", payoutId)
    .select("agent_id, month")
    .single();
  if (error) throw new Error(error.message);

  const start = p.month;
  const d = new Date(p.month); d.setMonth(d.getMonth() + 1);
  const end = d.toISOString().slice(0, 10);
  await supabaseAdmin.from("agent_commission_records").update({ status: "paid" }).eq("agent_id", p.agent_id).eq("paid_month", p.month);
  await supabaseAdmin.from("agent_conversions").update({ activation_bonus_paid: true })
    .eq("agent_id", p.agent_id).gte("activated_at", start).lt("activated_at", end);
  revalidatePath("/agents/payouts");
  revalidatePath(`/agents/${p.agent_id}`);
}

// ── Demos (done by ElevateAI) ─────────────────────────────────
const DEMO_STAGE: Record<string, string> = {
  signing_up: "interested", free_trial: "free_trial", follow_up: "follow_up", not_interested: "lost", no_show: "follow_up",
};

export async function recordDemoOutcome(appointmentId: string, result: string, notes: string, newTime?: string | null) {
  const email = await requireAdmin();
  const { data: ap } = await supabaseAdmin.from("agent_appointments").select("*").eq("id", appointmentId).single();
  if (!ap || ap.kind !== "demo" || ap.status !== "scheduled") throw new Error("This demo is already closed");
  if (result === "rescheduled" && !newTime) throw new Error("Pick the new date and time");

  const { error } = await supabaseAdmin.from("agent_appointments").update({
    status: result === "rescheduled" ? "rescheduled" : result === "no_show" ? "no_show" : "done",
    outcome: result,
    outcome_notes: notes.trim() || null,
    completed_at: new Date().toISOString(),
    completed_by: email,
  }).eq("id", appointmentId);
  if (error) throw new Error(error.message);

  if (result === "rescheduled") {
    await supabaseAdmin.from("agent_appointments").insert({
      lead_id: ap.lead_id, agent_id: ap.agent_id, kind: "demo", scheduled_at: new Date(newTime!).toISOString(),
      booking_notes: ap.booking_notes,
    });
  } else {
    await supabaseAdmin.from("agent_leads").update({ status: DEMO_STAGE[result] ?? "follow_up" }).eq("id", ap.lead_id).neq("status", "activated");
  }
  revalidatePath("/demos");
  revalidatePath("/");
  revalidatePath(`/agents/${ap.agent_id}`);
}

// Admin can cancel a booking that won't happen (unlocks the restaurant for the agent)
export async function cancelAppointment(appointmentId: string, reason: string) {
  const email = await requireAdmin();
  const { data, error } = await supabaseAdmin.from("agent_appointments").update({
    status: "cancelled", outcome: "cancelled", outcome_notes: reason.trim() || "Cancelled by ElevateAI",
    completed_at: new Date().toISOString(), completed_by: email,
  }).eq("id", appointmentId).eq("status", "scheduled").select("agent_id, lead_id, kind").single();
  if (error) throw new Error(error.message);
  if (data.kind === "demo") await supabaseAdmin.from("agent_leads").update({ status: "follow_up" }).eq("id", data.lead_id).eq("status", "demo");
  revalidatePath("/demos");
  revalidatePath(`/agents/${data.agent_id}`);
}

export async function setProofWhatsApp(number: string) {
  await requireAdmin();
  const digits = number.replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 9) throw new Error("Enter a full WhatsApp number with country code");
  const { error } = await supabaseAdmin.from("elevate_settings").upsert({ key: "proof_whatsapp", value: digits, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  revalidatePath("/agents");
}
