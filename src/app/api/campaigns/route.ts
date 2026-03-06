export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { refreshCampaignStatuses } from "@/lib/business-logic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");
  const status = searchParams.get("status");
  const zipCode = searchParams.get("zipCode");
  const campaignType = searchParams.get("campaignType");

  // Auto-refresh statuses on every list fetch
  await refreshCampaignStatuses();

  const campaigns = await prisma.zipCampaign.findMany({
    where: {
      ...(clientId && { clientId }),
      ...(status && { status }),
      ...(zipCode && { zipCode }),
      ...(campaignType && { campaignType }),
    },
    include: {
      client: { select: { id: true, name: true, defaultDailyAdBudget: true } },
      _count: { select: { zipCampaignTriggers: true } },
    },
    orderBy: [{ status: "asc" }, { scheduledEndDate: "asc" }],
  });

  return NextResponse.json(campaigns);
}