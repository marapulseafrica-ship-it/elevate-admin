import { redirect } from "next/navigation";
import { createSupabaseServer } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase";
import { PipelineBoard } from "@/components/agent/pipeline-board";
import { getProofWhatsApp } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  const supabase = createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: agent } = await supabaseAdmin.from("sales_agents").select("id").eq("user_id", user.id).single();
  if (!agent) redirect("/login");

  const { data: leads } = await supabaseAdmin
    .from("agent_leads")
    .select("*, agent_calls(id, call_type, outcome, person_spoken_to, notes, call_date, next_followup_date, verify_status, evidence, reject_reason), agent_appointments(*)")
    .eq("agent_id", agent.id)
    .order("updated_at", { ascending: false });

  const proofNumber = await getProofWhatsApp();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Pipeline</h1>
        <p className="text-sm text-slate-500 mt-0.5">Tap a restaurant to call, WhatsApp, log a visit or set the next follow-up.</p>
      </div>
      <PipelineBoard leads={leads ?? []} agentId={agent.id} proofNumber={proofNumber} />
    </div>
  );
}
