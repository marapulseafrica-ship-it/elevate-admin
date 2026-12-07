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
