// Live USD exchange rates (provider updates daily; cached for 1 hour).
const FX_URL = "https://open.er-api.com/v6/latest/USD";
const FALLBACK: Record<string, number> = { ZMW: 21.2, UGX: 4170 };

export async function getUsdRate(currency: string): Promise<{ currency: string; rate: number; live: boolean }> {
  try {
    const res = await fetch(FX_URL, { next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`FX ${res.status}`);
    const data = await res.json();
    const rate = Number(data?.rates?.[currency]);
    if (data?.result !== "success" || !rate || !isFinite(rate)) throw new Error("FX bad payload");
    return { currency, rate, live: true };
  } catch (e) {
    console.error("Exchange rate fetch failed, using fallback:", e);
    return { currency, rate: FALLBACK[currency] ?? 1, live: false };
  }
}

export function roundLocal(amount: number, currency: string): number {
  return currency === "UGX" ? Math.ceil(amount / 100) * 100 : Math.ceil(amount);
}

// Local-currency amount for an invoice/payment: the stored figure if there is one,
// otherwise today's live conversion of the USD amount.
export async function resolveLocalAmount(
  row: { amount_usd: any; amount_local?: any; amount_zmw?: any; currency?: string | null },
  fallbackCurrency: string,
): Promise<{ currency: string; amount: number; rate: number | null }> {
  const currency = row.currency && row.currency !== "USD" ? row.currency : fallbackCurrency;
  if (row.amount_local != null) return { currency, amount: Number(row.amount_local), rate: null };
  if (currency === "ZMW" && row.amount_zmw != null) return { currency, amount: Number(row.amount_zmw), rate: null };
  const fx = await getUsdRate(currency);
  return { currency, amount: roundLocal(Number(row.amount_usd) * fx.rate, currency), rate: fx.rate };
}
