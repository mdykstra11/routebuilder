export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { serviceTriggers: true, zipCampaigns: true },
      },
    },
  });
  return NextResponse.json(clients);
}

export async function POST(req: Request) {
  const body = await req.json();
  const client = await prisma.client.create({
    data: {
      name: body.name,
      active: body.active ?? true,
      defaultDailyAdBudget: Number(body.defaultDailyAdBudget) || 10,
      postcardUnitCost: Number(body.postcardUnitCost) || 0.75,
      monthlyPostcardBudget: body.monthlyPostcardBudget ? Number(body.monthlyPostcardBudget) : null,
      monthlyMetaBudget: body.monthlyMetaBudget ? Number(body.monthlyMetaBudget) : null,
      totalMonthlyBudget: body.totalMonthlyBudget ? Number(body.totalMonthlyBudget) : null,
      notes: body.notes || null,
    },
  });
  return NextResponse.json(client, { status: 201 });
}