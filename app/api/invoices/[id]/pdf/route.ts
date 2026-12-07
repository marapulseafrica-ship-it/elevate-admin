import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { renderToBuffer } from "@react-pdf/renderer";
import { InvoicePDF } from "@/components/invoices/invoice-pdf";
import { resolveLocalAmount } from "@/lib/fx";
import { currencyForCountry } from "@/lib/money";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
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

  const linked = (invoice as any).restaurants;
  const restaurant = linked ?? { name: invoice.client_name ?? "Client", email: invoice.client_email ?? "" };
  const local = await resolveLocalAmount(invoice, currencyForCountry(linked?.country));
  const pdfInvoice = { ...invoice, currency: local.currency, amount_local: local.amount };

  const pdfBuffer = await renderToBuffer(InvoicePDF({ invoice: pdfInvoice, restaurant }) as any);

  return new NextResponse(pdfBuffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.invoice_number}.pdf"`,
    },
  });
}
