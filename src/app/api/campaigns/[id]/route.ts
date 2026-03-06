export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculateProjectedMetaCostForMonth } from "@/lib/business-logic";
import { format, addMonths, startOfMonth } from "date-fns";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const campaign = await prisma.zipCampaign.findUnique({
    where: { id: params.id },
    include: {
      client: true,
      zipCampaignTriggers: {
        include: {
          serviceTrigger: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Calculate projected spend by month
  const start = startOfMonth(new Date(campaign.startDate));
  const end = new Date(campaign.scheduledEndDate);
  const monthlySpend: { month: string; projected: number }[] = [];

  let cursor = start;
  while (cursor <= end) {
    const month = format(cursor, "yyyy-MM");
    const projected = calculateProjectedMetaCostForMonth(
      {
        startDate: campaign.startDate,
        scheduledEndDate: campaign.scheduledEndDate,
        dailyAdBudget: campaign.dailyAdBudget,
      },
      month
    );
    if (projected > 0) monthlySpend.push({ month, projected });
    cursor = addMonths(cursor, 1);
  }

  // Extension history from activity logs
  const extensions = await prisma.activityLog.findMany({
    where: {
      entityId: campaign.id,
      actionType: "extended",
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ ...campaign, monthlySpend, extensions });
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json();
  const allowed = ["status", "dailyAdBudget", "notes", "scheduledEndDate", "actualEndDate"];

  const data: Record<string, unknown> = {};
  for (const key of allowed) {
    if (body[key] !== undefined) {
      if (key === "scheduledEndDate" || key === "actualEndDate") {
        data[key] = body[key] ? new Date(body[key]) : null;
      } else if (key === "dailyAdBudget") {
        data[key] = Number(body[key]);
      } else {
        data[key] = body[key];
      }
    }
  }

  const campaign = await prisma.zipCampaign.update({
    where: { id: params.id },
    data,
  });

  await prisma.activityLog.create({
    data: {
      clientId: campaign.clientId,
      entityType: "campaign",
      entityId: campaign.id,
      actionType: "status_changed",
      message: `Campaign status updated to "${campaign.status}".`,
    },
  });

  return NextResponse.json(campaign);
}