"use server";
import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { generateInvoiceNumber } from "@/lib/invoice-number";
import { recordAgentEarningsForInvoice } from "@/lib/agent-earnings";

function db() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );
}

export async function markInvoicePaid(invoiceId: string) {
  const { data, error } = await db()
    .from("elevate_invoices")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", invoiceId)
    .select("id");

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error(`No invoice found with id ${invoiceId}`);
  await recordAgentEarningsForInvoice(invoiceId);
  revalidatePath("/invoices");
}

export async function sendInvoice(invoiceId: string) {
  // Just mark as sent — email is handled separately in the API route
  const { error } = await db()
    .from("elevate_invoices")
    .update({ status: "sent", sent_at: new Date().toISOString() })
    .eq("id", invoiceId);

  if (error) throw new Error(error.message);
  revalidatePath("/invoices");
}

export async function createInvoice(payload: {
  restaurantId?: string;
  clientName?: string;
  clientEmail?: string;
  plan: string;
  amount_usd: number;
  amount_zmw?: number;
  amount_local?: number;
  currency?: string;
  exchange_rate?: number;
  notes?: string;
  due_at?: string;
}) {
  if (!payload.restaurantId && !payload.clientName) {
    throw new Error("Either select a restaurant or enter a client name.");
  }

  const invoice_number = await generateInvoiceNumber();

  const { error } = await db()
    .from("elevate_invoices")
    .insert({
      restaurant_id: payload.restaurantId ?? null,
      client_name: payload.clientName ?? null,
      client_email: payload.clientEmail ?? null,
      invoice_number,
      plan: payload.plan,
      amount_usd: payload.amount_usd,
      amount_zmw: payload.amount_zmw ?? (payload.currency === "ZMW" ? payload.amount_local ?? null : null),
      amount_local: payload.amount_local ?? null,
      currency: payload.currency ?? null,
      exchange_rate: payload.exchange_rate ?? null,
      notes: payload.notes ?? null,
      due_at: payload.due_at ?? null,
      status: "draft",
    });

  if (error) throw new Error(error.message);
  revalidatePath("/invoices");
  return invoice_number;
}
