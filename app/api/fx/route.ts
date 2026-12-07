import { NextRequest, NextResponse } from "next/server";
import { getUsdRate } from "@/lib/fx";

export async function GET(req: NextRequest) {
  const currency = (req.nextUrl.searchParams.get("currency") ?? "ZMW").toUpperCase();
  if (!["ZMW", "UGX"].includes(currency)) {
    return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
  }
  return NextResponse.json(await getUsdRate(currency));
}
