// Records an agent's commission (and marks the restaurant activated) when ElevateAI receives money
// from a restaurant the agent referred. Safe to call more than once per payment.
import { supabaseAdmin } from "@/lib/supabase";
import { getUsdRate } from "@/lib/fx";

export async function recordAgentEarnings(opts: {
  sourceRef: string;            // "payment:<id>" or "invoice:<id>"
  restaurantId: string | null | undefined;
  plan: string;
  amountUsd?: number | string | null;
  amountZmw?: number | string | null;
  amountLocal?: number | string | null;
  currency?: string | null;
}) {
  if (!opts.restaurantId) return;
  try {
    let zmw: number | null = null;
    if (opts.currency === "ZMW" && opts.amountLocal != null) zmw = Number(opts.amountLocal);
    else if (opts.amountZmw != null && Number(opts.amountZmw) > 0) zmw = Number(opts.amountZmw);
    else if (opts.amountUsd != null) zmw = Number(opts.amountUsd) * (await getUsdRate("ZMW")).rate;

    const { error } = await supabaseAdmin.rpc("record_agent_earnings", {
      p_source_ref: opts.sourceRef,
      p_restaurant_id: opts.restaurantId,
      p_plan: opts.plan,
      p_amount_zmw: zmw != null ? Math.round(zmw * 100) / 100 : null,
    });
    if (error) console.error("record_agent_earnings failed:", error.message);
  } catch (e) {
    console.error("recordAgentEarnings error:", e);
  }
}

// Same, starting from an invoice that was just marked paid
export async function recordAgentEarningsForInvoice(invoiceId: string) {
  const { data: inv } = await supabaseAdmin.from("elevate_invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!inv?.restaurant_id) return;
  await recordAgentEarnings({
    sourceRef: inv.payment_id ? `payment:${inv.payment_id}` : `invoice:${inv.id}`,
    restaurantId: inv.restaurant_id,
    plan: inv.plan,
    amountUsd: inv.amount_usd,
    amountZmw: inv.amount_zmw,
    amountLocal: inv.amount_local,
    currency: inv.currency,
  });
}
