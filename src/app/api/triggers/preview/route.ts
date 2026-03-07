export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { previewBudgetImpactForTrigger } from "@/lib/business-logic";

export async function POST(req: Request) {
  const body = await req.json();

  if (!body.clientId || !body.serviceDate || !body.city || !body.state) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  const preview = await previewBudgetImpactForTrigger({
    clientId: body.clientId,
    serviceDate: new Date(body.serviceDate),
    city: body.city,
    state: body.state,
    campaignType: body.campaignType ?? null,
    thanksioListId: body.thanksioListId ?? null,
    neighborsCount: Number(body.neighborsCount) || 15,
    postcardCountPerNeighbor: Number(body.postcardCountPerNeighbor) || 3,
  });

  return NextResponse.json(preview);
}