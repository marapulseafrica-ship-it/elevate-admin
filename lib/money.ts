// Shared money formatting for multi-country payments (Zambia ZMW, Uganda UGX).

export function formatMoney(amount: number | string | null | undefined, currency: string = "ZMW"): string {
  const n = Number(amount ?? 0);
  return `${currency} ${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

// What the customer actually sent, in their local currency (falls back to USD).
export function paidAmountLabel(p: { amount_local?: any; currency?: string | null; amount_zmw?: any; amount_usd?: any }): string {
  if (p.amount_local != null && p.currency && p.currency !== "USD") return formatMoney(p.amount_local, p.currency);
  if (p.amount_zmw) return formatMoney(p.amount_zmw, "ZMW");
  return `$${p.amount_usd}`;
}

export function currencyForCountry(country?: string | null): string {
  return (country ?? "ZM").toUpperCase() === "UG" ? "UGX" : "ZMW";
}

// Where restaurants in each country send payment.
export function paymentInfoForCountry(country?: string | null): { provider: string; number: string } {
  return (country ?? "ZM").toUpperCase() === "UG"
    ? {
        provider: "MTN Mobile Money",
        number: process.env.NEXT_PUBLIC_MTN_PAYMENT_NUMBER_UG ?? process.env.NEXT_PUBLIC_AIRTEL_PAYMENT_NUMBER_UG ?? "+256770496984",
      }
    : {
        provider: "Airtel Money",
        number: process.env.NEXT_PUBLIC_AIRTEL_PAYMENT_NUMBER ?? "+260 978 350 824",
      };
}

export function paymentMethodLabel(method?: string | null): string {
  if (method === "mobilemoney_mtn") return "MTN Mobile Money";
  if (method === "mobilemoney_airtel") return "Airtel Money";
  return method ? method.replace(/_/g, " ") : "Mobile money";
}
