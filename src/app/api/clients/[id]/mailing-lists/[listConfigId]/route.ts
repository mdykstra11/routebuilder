export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function PUT(
  req: Request,
  { params }: { params: { id: string; listConfigId: string } }
) {
  const body = await req.json();
  const record = await prisma.clientMailingList.update({
    where: { id: params.listConfigId },
    data: {
      neighborsCount: Number(body.neighborsCount) || 15,
      postcardCountPerNeighbor: Number(body.postcardCountPerNeighbor) || 3,
      costPerCard: Number(body.costPerCard) || 0.75,
      metaCampaignName: body.metaCampaignName ?? undefined,
      metaAdSetName: body.metaAdSetName ?? undefined,
      impressions: body.impressions !== undefined ? Number(body.impressions) : undefined,
      clicks: body.clicks !== undefined ? Number(body.clicks) : undefined,
    },
  });
  return NextResponse.json(record);
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string; listConfigId: string } }
) {
  await prisma.clientMailingList.delete({ where: { id: params.listConfigId } });
  return NextResponse.json({ ok: true });
}