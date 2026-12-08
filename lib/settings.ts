import { supabaseAdmin } from "@/lib/supabase";

// The WhatsApp number agents send call proof to (set by admin on the Agents page)
export async function getProofWhatsApp(): Promise<string | null> {
  const { data } = await supabaseAdmin.from("elevate_settings").select("value").eq("key", "proof_whatsapp").maybeSingle();
  return data?.value || null;
}
