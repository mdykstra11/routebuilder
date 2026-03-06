export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  calculateProjectedMetaCostForMonth,
  calculateMonthlyClientForecast,
  refreshCampaignStatuses,
} from "@/lib/business-logic";
import { format, startOfMonth, endOfMonth, addMonths } from "date-fns";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const clientId = searchParams.get("clientId");
  const month = searchParams.get("month") || format(new Date(), "yyyy-MM");
  const zipCode = searchParams.get("zipCode");
  const campaignType = searchParams.get("campaignType");
  const status = searchParams.get("status");

  await refreshCampaignStatuses();

  // Fetch clients to iterate
  const clients = await prisma.client.findMany({
    where: {
      active: true,
      ...(clientId && { id: clientId }),
    },
    select: { id: true, name: true },
  });

  // Monthly breakdown per client
  const clientForecasts = await Promise.all(
    clients.map(async (c) => {
      const f = await calculateMonthlyClientForecast(c.id, month);
      return { clientId: c.id, clientName: c.name, ...f };
    })
  );

  // Campaign-level breakdown for selected month
  const [year, monthNum] = month.split("-").map(Number);
  const monthStart = startOfMonth(new Date(year, monthNum - 1, 1));
  const monthEnd = endOfMonth(new Date(year, monthNum - 1, 1));

  const campaigns = await prisma.zipCampaign.findMany({
    where: {
      ...(clientId && { clientId }),
      ...(zipCode && { zipCode }),
      ...(campaignType && { campaignType }),
      ...(status && { status }),
      startDate: { lte: monthEnd },
      scheduledEndDate: { gte: monthStart },
    },
    include: {
      client: { select: { id: true, name: true } },
    },
    orderBy: [{ clientId: "asc" }, { zipCode: "asc" }],
  });

  const campaignBreakdown = campaigns.map((c) => ({
    ...c,
    projectedMetaThisMonth: calculateProjectedMetaCostForMonth(
      { startDate: c.startDate, scheduledEndDate: c.scheduledEndDate, dailyAdBudget: c.dailyAdBudget },
      month
    ),
  }));

  // Weekly forecast (next 8 weeks)
  const weeklyForecast = [];
  const today = new Date();
  for (let w = 0; w < 8; w++) {
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() + w * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const weekMeta = campaigns.reduce((sum, c) => {
      const overlap = getOverlapDays(c.startDate, c.scheduledEndDate, weekStart, weekEnd);
      return sum + overlap * c.dailyAdBudget;
    }, 0);

    const weekLabel = `${format(weekStart, "MMM d")}–${format(weekEnd, "MMM d")}`;
    weeklyForecast.push({ week: weekLabel, projectedMeta: weekMeta });
  }

  return NextResponse.json({
    month,
    clientForecasts,
    campaignBreakdown,
    weeklyForecast,
  });
}

function getOverlapDays(
  campaignStart: Date,
  campaignEnd: Date,
  windowStart: Date,
  windowEnd: Date
): number {
  const start = new Date(campaignStart) > windowStart ? new Date(campaignStart) : windowStart;
  const end = new Date(campaignEnd) < windowEnd ? new Date(campaignEnd) : windowEnd;
  if (start > end) return 0;
  return Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}