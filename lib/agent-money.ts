// Agent earnings are kept in Zambian Kwacha (the scheme's base: K10/call, K1,000 bonus).
// Ugandan agents see and are paid the UGX equivalent at today's rate.
import { getUsdRate, roundLocal } from "@/lib/fx";

export function agentCurrency(country?: string | null): "ZMW" | "UGX" {
  return (country ?? "ZM").toUpperCase() === "UG" ? "UGX" : "ZMW";
}

// How many units of the agent's currency equal K1
export async function zmwToAgentRate(country?: string | null): Promise<number> {
  if (agentCurrency(country) === "ZMW") return 1;
  const [zmw, ugx] = await Promise.all([getUsdRate("ZMW"), getUsdRate("UGX")]);
  return ugx.rate / zmw.rate;
}

export function agentAmount(zmw: number | string | null | undefined, country: string | null | undefined, rate: number): number {
  const cur = agentCurrency(country);
  const v = Number(zmw ?? 0) * (cur === "ZMW" ? 1 : rate);
  return cur === "ZMW" ? Math.round(v) : roundLocal(v, cur);
}

export function agentMoney(zmw: number | string | null | undefined, country: string | null | undefined, rate: number): string {
  const cur = agentCurrency(country);
  const v = agentAmount(zmw, country, rate);
  return cur === "ZMW" ? `K${v.toLocaleString("en-US")}` : `UGX ${v.toLocaleString("en-US")}`;
}
