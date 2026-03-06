export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getDashboardData } from "@/lib/business-logic";

export async function GET() {
  const data = await getDashboardData();
  return NextResponse.json(data);
}