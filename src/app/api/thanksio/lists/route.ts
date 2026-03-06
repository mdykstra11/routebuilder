export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getListsForSubAccount } from "@/lib/thanksio";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const subAccountId = searchParams.get("subAccountId");
  if (!subAccountId) {
    return NextResponse.json({ error: "subAccountId is required" }, { status: 400 });
  }
  try {
    const lists = await getListsForSubAccount(subAccountId);
    return NextResponse.json(lists);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}