/**
 * Core business logic for the Campaign Tracker app.
 * All campaign creation, postcard date, and budget forecasting logic lives here.
 */

import { prisma, Prisma } from "./prisma";
import { addDays, startOfMonth, endOfMonth, differenceInDays, format, parseISO } from "date-fns";

// ─── Types ────────────────────────────────────────────────────────────────────

export type CampaignType = "pest" | "termite" | "rodent" | "mosquito" | "other";

export interface PostcardDates {
  orderDate: Date;       // Day 0 — same as service date
  delivery1: Date;       // Day 7
  delivery2: Date;       // Day 14
  delivery3: Date;       // Day 21
}

export interface BudgetImpactPreview {
  // Trigger info
  totalPostcards: number;
  postcardCost: number;
  postcardMonth: string; // "YYYY-MM"

  // Campaign info
  isNewCampaign: boolean;
  newEndDate: Date;

  // Meta cost from new campaign
  metaCostImpact: { [month: string]: number }; // month => cost

  // Monthly forecast after adding this trigger
  monthlyForecast: {
    month: string;
    projectedPostcardCost: number;
    projectedMetaCost: number;
    projectedTotal: number;
    postcardBudget: number | null;
    metaBudget: number | null;
    totalBudget: number | null;
    postcardWarning: "none" | "yellow" | "red";
    metaWarning: "none" | "yellow" | "red";
    totalWarning: "none" | "yellow" | "red";
  }[];
}

// ─── Date Calculations ────────────────────────────────────────────────────────

/**
 * Given a service date (Day 0), return all postcard-related dates.
 */
export function calculatePostcardDates(serviceDate: Date): PostcardDates {
  return {
    orderDate: serviceDate,           // Day 0
    delivery1: addDays(serviceDate, 7),  // Day 7
    delivery2: addDays(serviceDate, 14), // Day 14
    delivery3: addDays(serviceDate, 21), // Day 21
  };
}

/**
 * Standard campaign end date is service date + 28 days.
 */
export function calculateCandidateCampaignEndDate(serviceDate: Date): Date {
  return addDays(serviceDate, 28);
}

/**
 * Total postcards = neighbors × postcards per neighbor.
 */
export function calculateTotalPostcards(
  neighborsCount: number,
  postcardCountPerNeighbor: number
): number {
  return neighborsCount * postcardCountPerNeighbor;
}

// ─── Cost Calculations ────────────────────────────────────────────────────────

/**
 * Postcard cost = total postcards × unit cost.
 */
export function calculateProjectedPostcardCost(
  totalPostcards: number,
  postcardUnitCost: number
): number {
  return totalPostcards * postcardUnitCost;
}

/**
 * Projected Meta cost for a campaign during a specific month.
 * Prorates based on how many campaign days fall within that month.
 */
export function calculateProjectedMetaCostForMonth(
  campaign: { startDate: Date; scheduledEndDate: Date; dailyAdBudget: number },
  month: string // "YYYY-MM"
): number {
  const [year, monthNum] = month.split("-").map(Number);
  const monthStart = startOfMonth(new Date(year, monthNum - 1, 1));
  const monthEnd = endOfMonth(new Date(year, monthNum - 1, 1));

  const campaignStart = new Date(campaign.startDate);
  const campaignEnd = new Date(campaign.scheduledEndDate);

  // Find overlap between campaign window and this month
  const overlapStart = campaignStart > monthStart ? campaignStart : monthStart;
  const overlapEnd = campaignEnd < monthEnd ? campaignEnd : monthEnd;

  if (overlapStart > overlapEnd) return 0;

  // +1 because both start and end dates are inclusive
  const overlapDays = differenceInDays(overlapEnd, overlapStart) + 1;
  return overlapDays * campaign.dailyAdBudget;
}

/**
 * Budget warning level based on projected vs budget.
 */
export function calculateBudgetWarning(
  projected: number,
  budget: number | null
): "none" | "yellow" | "red" {
  if (!budget || budget <= 0) return "none";
  const pct = projected / budget;
  if (pct >= 1.0) return "red";
  if (pct >= 0.8) return "yellow";
  return "none";
}

// ─── Monthly Client Forecast ──────────────────────────────────────────────────

/**
 * Calculate projected postcard and Meta spend for a client in a given month.
 * This reads live data from the DB.
 */
export async function calculateMonthlyClientForecast(
  clientId: string,
  month: string // "YYYY-MM"
): Promise<{
  projectedPostcardCost: number;
  projectedMetaCost: number;
  projectedTotal: number;
  postcardBudget: number | null;
  metaBudget: number | null;
  totalBudget: number | null;
  postcardWarning: "none" | "yellow" | "red";
  metaWarning: "none" | "yellow" | "red";
  totalWarning: "none" | "yellow" | "red";
}> {
  const [year, monthNum] = month.split("-").map(Number);
  const monthStart = startOfMonth(new Date(year, monthNum - 1, 1));
  const monthEnd = endOfMonth(new Date(year, monthNum - 1, 1));

  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: {
      defaultDailyAdBudget: true,
      postcardUnitCost: true,
      monthlyPostcardBudget: true,
      totalMonthlyBudget: true,
    },
  });

  if (!client) {
    return {
      projectedPostcardCost: 0,
      projectedMetaCost: 0,
      projectedTotal: 0,
      postcardBudget: null,
      metaBudget: null,
      totalBudget: null,
      postcardWarning: "none",
      metaWarning: "none",
      totalWarning: "none",
    };
  }

  // Postcard cost: triggers with postcardOrderDate in this month
  const triggers = await prisma.serviceTrigger.findMany({
    where: {
      clientId,
      status: { not: "cancelled" },
      postcardOrderDate: {
        gte: monthStart,
        lte: monthEnd,
      },
    },
    select: { estimatedPostcardCost: true },
  });
  const projectedPostcardCost = triggers.reduce(
    (sum, t) => sum + t.estimatedPostcardCost,
    0
  );

  // Meta cost: daily ad budget × days in this month
  const daysInMonth = monthEnd.getDate();
  const projectedMetaCost = Math.round((client.defaultDailyAdBudget ?? 0) * daysInMonth);

  const projectedTotal = projectedPostcardCost + projectedMetaCost;

  return {
    projectedPostcardCost,
    projectedMetaCost,
    projectedTotal,
    postcardBudget: client.monthlyPostcardBudget,
    metaBudget: projectedMetaCost, // same computed value — shown as the flat commitment
    totalBudget: client.totalMonthlyBudget,
    postcardWarning: calculateBudgetWarning(projectedPostcardCost, client.monthlyPostcardBudget),
    metaWarning: "none",
    totalWarning: calculateBudgetWarning(projectedTotal, client.totalMonthlyBudget),
  };
}

// ─── Budget Impact Preview ────────────────────────────────────────────────────

/**
 * Preview the budget impact before saving a new service trigger.
 * Each trigger always creates its own new campaign.
 */
export async function previewBudgetImpactForTrigger(data: {
  clientId: string;
  serviceDate: Date;
  campaignType: string | null;
  thanksioListId?: string | null;
  neighborsCount: number;
  postcardCountPerNeighbor: number;
}): Promise<BudgetImpactPreview> {
  const client = await prisma.client.findUnique({
    where: { id: data.clientId },
    select: {
      postcardUnitCost: true,
      defaultDailyAdBudget: true,
      monthlyPostcardBudget: true,
      monthlyMetaBudget: true,
      totalMonthlyBudget: true,
    },
  });

  const postcardUnitCost = client?.postcardUnitCost ?? 0.75;
  const dailyAdBudget = client?.defaultDailyAdBudget ?? 10;

  const dates = calculatePostcardDates(data.serviceDate);
  const totalPostcards = calculateTotalPostcards(
    data.neighborsCount,
    data.postcardCountPerNeighbor
  );
  const postcardCost = calculateProjectedPostcardCost(totalPostcards, postcardUnitCost);
  const postcardMonth = format(dates.orderDate, "yyyy-MM");

  const newEndDate = calculateCandidateCampaignEndDate(data.serviceDate);
  // Campaign Meta ads start on Day 7 (first postcard delivery)
  const campaignStartDate = dates.delivery1;

  // Always a new campaign — calculate full Meta cost
  const newCampaign = { startDate: campaignStartDate, scheduledEndDate: newEndDate, dailyAdBudget };
  const metaCostImpact = getMetaCostByMonth(newCampaign);

  // Calculate revised monthly forecasts for affected months
  const affectedMonths = Array.from(new Set<string>([postcardMonth, ...Object.keys(metaCostImpact)])).sort();
  const monthlyForecast = [];

  for (const month of affectedMonths) {
    const current = await calculateMonthlyClientForecast(data.clientId, month);
    const addedPostcard = month === postcardMonth ? postcardCost : 0;
    const addedMeta = metaCostImpact[month] ?? 0;

    const newPostcard = current.projectedPostcardCost + addedPostcard;
    const newMeta = current.projectedMetaCost + addedMeta;
    const newTotal = newPostcard + newMeta;

    monthlyForecast.push({
      month,
      projectedPostcardCost: newPostcard,
      projectedMetaCost: newMeta,
      projectedTotal: newTotal,
      postcardBudget: client?.monthlyPostcardBudget ?? null,
      metaBudget: client?.monthlyMetaBudget ?? null,
      totalBudget: client?.totalMonthlyBudget ?? null,
      postcardWarning: calculateBudgetWarning(newPostcard, client?.monthlyPostcardBudget ?? null),
      metaWarning: calculateBudgetWarning(newMeta, client?.monthlyMetaBudget ?? null),
      totalWarning: calculateBudgetWarning(newTotal, client?.totalMonthlyBudget ?? null),
    });
  }

  return {
    totalPostcards,
    postcardCost,
    postcardMonth,
    isNewCampaign: true,
    newEndDate,
    metaCostImpact,
    monthlyForecast,
  };
}

/**
 * Helper: Get Meta cost broken down by month for a campaign.
 */
function getMetaCostByMonth(campaign: {
  startDate: Date;
  scheduledEndDate: Date;
  dailyAdBudget: number;
}): { [month: string]: number } {
  const result: { [month: string]: number } = {};
  const start = new Date(campaign.startDate);
  const end = new Date(campaign.scheduledEndDate);

  // Iterate through each month the campaign touches
  let cursor = startOfMonth(start);
  while (cursor <= end) {
    const month = format(cursor, "yyyy-MM");
    const cost = calculateProjectedMetaCostForMonth(campaign, month);
    if (cost > 0) result[month] = cost;
    // Advance to next month
    cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
  }
  return result;
}

// ─── Create Campaign for Trigger ──────────────────────────────────────────────

/**
 * After a trigger is saved, create a new campaign for it.
 * Each service address gets its own dedicated campaign.
 */
export async function createCampaignForTrigger(
  triggerId: string,
  triggerData: {
    clientId: string;
    serviceDate: Date;
    zipCode: string;
    city: string;
    state: string;
    campaignType: string | null;
    thanksioListId: string | null;
    thanksioListName: string | null;
    postcard1DeliveryDate: Date;
    address1: string;
  },
  candidateEndDate: Date
): Promise<{ zipCampaignId: string }> {
  const client = await prisma.client.findUnique({
    where: { id: triggerData.clientId },
    select: { defaultDailyAdBudget: true, name: true },
  });
  const dailyAdBudget = client?.defaultDailyAdBudget ?? 10;
  const clientName = client?.name ?? "Client";
  const metaCampaignName = `${clientName} - Neighborhood Blast`;
  const metaAdSetName = triggerData.thanksioListName ?? triggerData.campaignType ?? "Ad Set";

  const newCampaign = await prisma.zipCampaign.create({
    data: {
      clientId: triggerData.clientId,
      zipCode: triggerData.zipCode,
      city: triggerData.city,
      state: triggerData.state,
      campaignType: triggerData.campaignType ?? null,
      thanksioListId: triggerData.thanksioListId ?? null,
      thanksioListName: triggerData.thanksioListName ?? null,
      metaCampaignName,
      metaAdSetName,
      startDate: triggerData.postcard1DeliveryDate, // Day 7
      scheduledEndDate: candidateEndDate,           // Day 28
      dailyAdBudget,
      status: "scheduled",
      totalTriggerCount: 1,
      lastTriggerDate: triggerData.serviceDate,
      extensionCount: 0,
    },
  });

  await prisma.zipCampaignTrigger.create({
    data: {
      zipCampaignId: newCampaign.id,
      serviceTriggerId: triggerId,
      causedExtension: false,
    },
  });

  await prisma.activityLog.create({
    data: {
      clientId: triggerData.clientId,
      entityType: "campaign",
      entityId: newCampaign.id,
      actionType: "created",
      message: `Campaign created for ${triggerData.address1}, ${triggerData.city}, ${triggerData.state} (${triggerData.thanksioListName ?? triggerData.campaignType ?? ""}).`,
    },
  });

  return { zipCampaignId: newCampaign.id };
}

// ─── Action Item Generation ───────────────────────────────────────────────────

function campaignTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    pest: "Pest",
    termite: "Termite",
    rodent: "Rodent",
    mosquito: "Mosquito",
    other: "Other",
  };
  return labels[type] ?? type;
}

/**
 * Generate action items after a new service trigger is saved.
 * Creates an "Add ZIP XXXXX to Meta campaign" action only if the ZIP
 * is not already active in another campaign for this client.
 */
export async function generateActionsForNewTrigger(params: {
  triggerId: string;
  clientId: string;
  address1: string;
  zipCode: string;
  city: string;
  state: string;
  campaignType: string | null;
  thanksioListName: string | null;
  postcardOrderDate: Date;
  campaignId: string;
}): Promise<void> {
  const { clientId, zipCode, city, state, campaignId } = params;

  const campaign = await prisma.zipCampaign.findUnique({
    where: { id: campaignId },
    select: { startDate: true },
  });
  if (!campaign) return;

  // Check if this ZIP is already active in another campaign for this client
  const otherActiveZipCount = await prisma.zipCampaign.count({
    where: {
      clientId,
      zipCode,
      status: { in: ["active", "scheduled"] },
      id: { not: campaignId },
    },
  });

  if (otherActiveZipCount === 0) {
    // ZIP is not yet targeted — log the action to add it
    const listLabel = params.thanksioListName ?? params.campaignType ?? "";
    await prisma.actionItem.create({
      data: {
        clientId,
        entityType: "campaign",
        entityId: campaignId,
        actionType: "add_zip_to_meta",
        title: `Add ${zipCode} to Meta Set${listLabel ? ` - ${listLabel}` : ""}`,
        description: `${zipCode} (${city}, ${state}) is not currently targeted in any other active campaign. Add it to the Meta Ad Set.`,
        dueDate: new Date(campaign.startDate),
      },
    });
  }
}

/**
 * Create "Remove ZIP XXXXX from Meta campaign" actions for campaigns that just completed,
 * but only if the ZIP is no longer active in any other campaign for that client.
 * Skips any that already have a pending remove action.
 */
async function generateStopActionsForCompletedCampaigns(
  campaigns: { id: string; clientId: string; zipCode: string | null; city: string; state: string; campaignType: string | null; thanksioListName: string | null; scheduledEndDate: Date }[]
): Promise<void> {
  if (campaigns.length === 0) return;

  const existing = await prisma.actionItem.findMany({
    where: {
      entityType: "campaign",
      entityId: { in: campaigns.map((c) => c.id) },
      actionType: "remove_zip_from_meta",
      status: "pending",
    },
    select: { entityId: true },
  });
  const alreadyHasAction = new Set(existing.map((e) => e.entityId));

  const actions: Prisma.ActionItemCreateManyInput[] = [];

  for (const c of campaigns) {
    if (alreadyHasAction.has(c.id)) continue;

    // Check if ZIP is still active in another campaign for this client
    const otherActiveZipCount = await prisma.zipCampaign.count({
      where: {
        clientId: c.clientId,
        zipCode: c.zipCode ?? undefined,
        status: { in: ["active", "scheduled"] },
      },
    });

    if (otherActiveZipCount === 0) {
      const listLabel = c.thanksioListName ?? c.campaignType ?? "";
      actions.push({
        clientId: c.clientId,
        entityType: "campaign",
        entityId: c.id,
        actionType: "remove_zip_from_meta",
        title: `Remove ${c.zipCode ?? c.city} from Meta Set${listLabel ? ` - ${listLabel}` : ""}`,
        description: `${c.zipCode ?? c.city} (${c.city}, ${c.state}) is no longer in use by any active campaign. Remove it from the Meta Ad Set.`,
        dueDate: new Date(c.scheduledEndDate),
      });
    }
  }

  if (actions.length > 0) {
    await prisma.actionItem.createMany({ data: actions });
  }
}

// ─── Campaign Status Auto-Update ──────────────────────────────────────────────

/**
 * Auto-update campaign statuses based on today's date.
 * - scheduled → active when startDate <= today
 * - active → completed when scheduledEndDate < today
 * Also generates stop_meta_campaign actions for newly completed campaigns.
 */
export async function refreshCampaignStatuses(): Promise<void> {
  const today = new Date();

  // Activate scheduled campaigns that have started
  await prisma.zipCampaign.updateMany({
    where: {
      status: "scheduled",
      startDate: { lte: today },
    },
    data: { status: "active" },
  });

  // Find active campaigns that have ended before completing them
  const justCompleted = await prisma.zipCampaign.findMany({
    where: {
      status: "active",
      scheduledEndDate: { lt: today },
    },
    select: {
      id: true,
      clientId: true,
      zipCode: true,
      city: true,
      state: true,
      campaignType: true,
      thanksioListName: true,
      scheduledEndDate: true,
    },
  });

  if (justCompleted.length > 0) {
    await prisma.zipCampaign.updateMany({
      where: { id: { in: justCompleted.map((c) => c.id) } },
      data: { status: "completed", actualEndDate: today },
    });
    await generateStopActionsForCompletedCampaigns(justCompleted);
  }
}

// ─── Dashboard Summary ────────────────────────────────────────────────────────

export async function getDashboardData() {
  const today = new Date();
  const currentMonth = format(today, "yyyy-MM");
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);
  const soonWindow = addDays(today, 7);

  await refreshCampaignStatuses();

  const [
    activeCampaigns,
    triggersThisMonth,
    postcardsThisMonth,
    clients,
    upcomingDrops,
    campaignsEndingSoon,
    recentActivity,
  ] = await Promise.all([
    prisma.zipCampaign.count({ where: { status: { in: ["active", "scheduled"] } } }),

    prisma.serviceTrigger.count({
      where: {
        status: { not: "cancelled" },
        postcardOrderDate: { gte: monthStart, lte: monthEnd },
      },
    }),

    prisma.serviceTrigger.aggregate({
      _sum: { totalPostcards: true },
      where: {
        status: { not: "cancelled" },
        postcardOrderDate: { gte: monthStart, lte: monthEnd },
      },
    }),

    prisma.client.findMany({
      where: { active: true },
      select: { id: true, name: true },
    }),

    // Next postcard drops (delivery dates within next 7 days)
    prisma.serviceTrigger.findMany({
      where: {
        status: { not: "cancelled" },
        OR: [
          { postcard1DeliveryDate: { gte: today, lte: soonWindow } },
          { postcard2DeliveryDate: { gte: today, lte: soonWindow } },
          { postcard3DeliveryDate: { gte: today, lte: soonWindow } },
        ],
      },
      include: { client: { select: { name: true } } },
      orderBy: { postcard1DeliveryDate: "asc" },
      take: 10,
    }),

    // Campaigns ending within 7 days
    prisma.zipCampaign.findMany({
      where: {
        status: { in: ["active", "scheduled"] },
        scheduledEndDate: { gte: today, lte: soonWindow },
      },
      include: {
        client: { select: { name: true } },
        zipCampaignTriggers: {
          take: 1,
          include: { serviceTrigger: { select: { address1: true } } },
        },
      },
      orderBy: { scheduledEndDate: "asc" },
      take: 5,
    }),

    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { client: { select: { name: true } } },
    }),
  ]);

  // Compute per-client monthly forecasts (used for budget progress bars)
  const clientForecasts = await Promise.all(
    clients.map(async (c) => {
      const f = await calculateMonthlyClientForecast(c.id, currentMonth);
      return { clientId: c.id, clientName: c.name, ...f };
    })
  );

  return {
    activeCampaigns,
    triggersThisMonth,
    postcardsThisMonth: postcardsThisMonth._sum.totalPostcards ?? 0,
    clientForecasts,
    upcomingDrops,
    campaignsEndingSoon,
    recentActivity,
    currentMonth,
  };
}
