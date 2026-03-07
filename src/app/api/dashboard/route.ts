export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getDashboardData } from "@/lib/business-logic";

export async function GET() {
  try {
    const data = await getDashboardData();
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}