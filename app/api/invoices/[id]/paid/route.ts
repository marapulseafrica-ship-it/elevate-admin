import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { recordAgentEarningsForInvoice } from "@/lib/agent-earnings";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { error } = await client
    .from("elevate_invoices")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", params.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await recordAgentEarningsForInvoice(params.id);
  return NextResponse.json({ success: true });
}
