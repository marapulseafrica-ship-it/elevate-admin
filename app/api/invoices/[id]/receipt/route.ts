import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { renderToBuffer } from "@react-pdf/renderer";
import { InvoicePDF } from "@/components/invoices/invoice-pdf";
import { resolveLocalAmount } from "@/lib/fx";
import { currencyForCountry } from "@/lib/money";
import { unstable_noStore } from "next/cache";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  unstable_noStore();

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: invoice, error } = await client
    .from("elevate_invoices")
    .select("*, restaurants(name, email, country)")
    .eq("id", params.id)
    .single();

  if (error || !invoice) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (invoice.status !== "paid") return NextResponse.json({ error: "Invoice not paid yet" }, { status: 400 });

  const linked = (invoice as any).restaurants;
  const restaurant = linked ?? { name: invoice.client_name ?? "Client", email: invoice.client_email ?? "" };
  const local = await resolveLocalAmount(invoice, currencyForCountry(linked?.country));
  const pdfInvoice = { ...invoice, currency: local.currency, amount_local: local.amount };

  const pdfBuffer = await renderToBuffer(
    InvoicePDF({ invoice: pdfInvoice, restaurant, type: "receipt" }) as any
  );

  const receiptNumber = invoice.invoice_number.replace("INV-", "REC-");

  return new NextResponse(pdfBuffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receiptNumber}.pdf"`,
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    },
  });
}
