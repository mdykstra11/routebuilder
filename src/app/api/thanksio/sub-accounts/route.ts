export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getSubAccounts } from "@/lib/thanksio";

export async function GET() {
  try {
    const subAccounts = await getSubAccounts();
    return NextResponse.json(subAccounts);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}