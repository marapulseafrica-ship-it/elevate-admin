import { unstable_noStore as noStore } from "next/cache";
import { supabaseAdmin } from "../supabase";

export async function getAllAgents() {
  noStore();
  const { data } = await supabaseAdmin
    .from("sales_agents")
    .select("*")
    .order("created_at", { ascending: false });
  return data ?? [];
}

// One row per agent. Calls = verified conversations this month (max 1 per restaurant per day).
export async function getAgentsOverview() {
  noStore();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [agentsRes, leadsRes, callsRes, convRes, payRes] = await Promise.all([
    supabaseAdmin.from("sales_agents").select("id, full_name, phone, is_active").order("full_name"),
    supabaseAdmin.from("agent_leads").select("agent_id, month, updated_at"),
    supabaseAdmin.from("agent_calls").select("agent_id, lead_id, call_date, outcome, verify_status"),
    supabaseAdmin.from("agent_conversions").select("agent_id, activated_at"),
    supabaseAdmin.from("agent_payouts").select("agent_id, total, status"),
  ]);
  const leads = leadsRes.data ?? [], calls = callsRes.data ?? [], convs = convRes.data ?? [], pays = payRes.data ?? [];
  const real = (c: any) => !["no_answer", "voicemail"].includes(c.outcome);
  return (agentsRes.data ?? []).map((a: any) => {
    const myCalls = calls.filter((c: any) => c.agent_id === a.id);
    const counted = new Set(myCalls
      .filter((c: any) => real(c) && ["auto", "verified"].includes(c.verify_status) && new Date(c.call_date) >= monthStart)
      .map((c: any) => `${c.lead_id}|${String(c.call_date).slice(0, 10)}`));
    const myPays = pays.filter((p: any) => p.agent_id === a.id);
    return {
      agent_id: a.id, full_name: a.full_name, phone: a.phone, is_active: a.is_active,
      month_leads: leads.filter((l: any) => l.agent_id === a.id && new Date(l.month) >= monthStart).length,
      month_calls: counted.size,
      pending_calls: myCalls.filter((c: any) => real(c) && c.verify_status === "pending").length,
      total_conversions: convs.filter((c: any) => c.agent_id === a.id && c.activated_at).length,
      unpaid_total: myPays.filter((p: any) => ["pending", "approved"].includes(p.status)).reduce((t: number, p: any) => t + Number(p.total), 0),
      lifetime_earned: myPays.filter((p: any) => p.status === "paid").reduce((t: number, p: any) => t + Number(p.total), 0),
    };
  });
}

export async function getAllAgentLeads() {
  noStore();
  const { data } = await supabaseAdmin
    .from("agent_leads")
    .select("*, sales_agents(full_name)")
    .order("claimed_at", { ascending: false })
    .limit(500);
  return (data ?? []).map((l: any) => ({
    ...l,
    agent_name: l.sales_agents?.full_name ?? "Unknown",
  }));
}

export async function getAllAgentConversions() {
  noStore();
  const { data } = await supabaseAdmin
    .from("agent_conversions")
    .select("*, sales_agents(full_name), restaurants(name)")
    .order("created_at", { ascending: false });
  return (data ?? []).map((c: any) => ({
    ...c,
    agent_name: c.sales_agents?.full_name ?? "Unknown",
    restaurant_name: c.restaurants?.name ?? null,
  }));
}

export async function getAllAgentPayouts() {
  noStore();
  const { data } = await supabaseAdmin
    .from("agent_payouts")
    .select("*, sales_agents(full_name)")
    .order("month", { ascending: false });
  return (data ?? []).map((p: any) => ({
    ...p,
    agent_name: p.sales_agents?.full_name ?? "Unknown",
  }));
}

export async function getAgentStats() {
  noStore();
  const [agentsRes, leadsRes, conversionsRes, payoutsRes] = await Promise.all([
    supabaseAdmin.from("sales_agents").select("id, is_active"),
    supabaseAdmin
      .from("agent_leads")
      .select("id, qualified_calls")
      .gte("month", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)),
    supabaseAdmin.from("agent_conversions").select("id, activated_at"),
    supabaseAdmin.from("agent_payouts").select("total, status"),
  ]);

  const agents = agentsRes.data ?? [];
  const leads = leadsRes.data ?? [];
  const conversions = conversionsRes.data ?? [];
  const payouts = payoutsRes.data ?? [];

  return {
    total_agents: agents.length,
    active_agents: agents.filter((a: any) => a.is_active).length,
    month_calls: leads.reduce((s: number, l: any) => s + (l.qualified_calls ?? 0), 0),
    month_leads: leads.length,
    total_conversions: conversions.filter((c: any) => c.activated_at).length,
    unpaid_total: payouts
      .filter((p: any) => p.status !== "paid")
      .reduce((s: number, p: any) => s + Number(p.total ?? 0), 0),
  };
}
