export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: {
      _count: { select: { serviceTriggers: true, zipCampaigns: true } },
    },
  });
  if (!client) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(client);
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json();
  const client = await prisma.client.update({
    where: { id: params.id },
    data: {
      name: body.name,
      active: body.active,
      defaultDailyAdBudget: body.defaultDailyAdBudget != null ? Number(body.defaultDailyAdBudget) : undefined,
      postcardUnitCost: body.postcardUnitCost != null ? Number(body.postcardUnitCost) : undefined,
      monthlyPostcardBudget: body.monthlyPostcardBudget != null ? Number(body.monthlyPostcardBudget) || null : undefined,
      monthlyMetaBudget: body.monthlyMetaBudget != null ? Number(body.monthlyMetaBudget) || null : undefined,
      totalMonthlyBudget: body.totalMonthlyBudget != null ? Number(body.totalMonthlyBudget) || null : undefined,
      notes: body.notes ?? undefined,
      thanksioSubAccountId: body.thanksioSubAccountId !== undefined ? (body.thanksioSubAccountId || null) : undefined,
    },
  });
  return NextResponse.json(client);
}