/**
 * Core business logic for the Campaign Tracker app.
 * All campaign extension, postcard date, and budget forecasting logic lives here.
 */

import { prisma } from "./prisma";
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

  // ZIP campaign info
  isNewCampaign: boolean;
  existingCampaignId: string | null;
  willExtend: boolean;
  oldEndDate: Date | null;
  newEndDate: Date;

  // Incremental Meta cost from new campaign or extension
  metaCostImpact: { [month: string]: number }; // month => incremental cost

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

// ─── ZIP Campaign Lookup ──────────────────────────────────────────────────────

/**
 * Find an existing ZIP campaign for a client+ZIP+type that is either:
 *   - Still active/scheduled, OR
 *   - Recently ended (within the last 14 days)
 *
 * Returns the campaign with the latest scheduledEndDate if multiple match.
 */
export async function findMatchingZipCampaign(
  clientId: string,
  zipCode: string,
  thanksioListId: string | null,
  campaignType: string | null,
  today: Date = new Date()
): Promise<{ id: string; scheduledEndDate: Date; status: string; extensionCount: number; dailyAdBudget: number; startDate: Date } | null> {
  const fourteenDaysAgo = addDays(today, -14);

  // Prefer matching on thanksioListId; fall back to campaignType for legacy data
  const typeWhere = thanksioListId
    ? { thanksioListId }
    : { campaignType: campaignType ?? undefined };

  const campaign = await prisma.zipCampaign.findFirst({
    where: {
      clientId,
      zipCode,
      ...typeWhere,
      OR: [
        { status: { in: ["scheduled", "active"] } },
        { scheduledEndDate: { gte: fourteenDaysAgo } },
      ],
    },
    orderBy: { scheduledEndDate: "desc" },
    select: {
      id: true,
      scheduledEndDate: true,
      status: true,
      extensionCount: true,
      dailyAdBudget: true,
      startDate: true,
    },
  });

  return campaign;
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
      postcardUnitCost: true,
      monthlyPostcardBudget: true,
      monthlyMetaBudget: true,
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

  // Meta cost: all active/scheduled campaigns that overlap this month
  const campaigns = await prisma.zipCampaign.findMany({
    where: {
      clientId,
      status: { in: ["scheduled", "active", "paused"] },
      startDate: { lte: monthEnd },
      scheduledEndDate: { gte: monthStart },
    },
    select: { startDate: true, scheduledEndDate: true, dailyAdBudget: true },
  });
  const projectedMetaCost = campaigns.reduce(
    (sum, c) => sum + calculateProjectedMetaCostForMonth(c, month),
    0
  );

  const projectedTotal = projectedPostcardCost + projectedMetaCost;

  return {
    projectedPostcardCost,
    projectedMetaCost,
    projectedTotal,
    postcardBudget: client.monthlyPostcardBudget,
    metaBudget: client.monthlyMetaBudget,
    totalBudget: client.totalMonthlyBudget,
    postcardWarning: calculateBudgetWarning(projectedPostcardCost, client.monthlyPostcardBudget),
    metaWarning: calculateBudgetWarning(projectedMetaCost, client.monthlyMetaBudget),
    totalWarning: calculateBudgetWarning(projectedTotal, client.totalMonthlyBudget),
  };
}

// ─── Budget Impact Preview ────────────────────────────────────────────────────

/**
 * Preview the budget impact before saving a new service trigger.
 * Returns what will happen to ZIP campaigns and monthly budgets.
 */
export async function previewBudgetImpactForTrigger(data: {
  clientId: string;
  serviceDate: Date;
  zipCode: string;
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

  const existingCampaign = await findMatchingZipCampaign(
    data.clientId,
    data.zipCode,
    data.thanksioListId ?? null,
    data.campaignType ?? null,
    data.serviceDate
  );

  const candidateEndDate = calculateCandidateCampaignEndDate(data.serviceDate);
  // Campaign Meta ads start on Day 7 (first postcard delivery)
  const campaignStartDate = dates.delivery1;

  let isNewCampaign = false;
  let willExtend = false;
  let oldEndDate: Date | null = null;
  let newEndDate: Date;
  let metaCostImpact: { [month: string]: number } = {};

  if (!existingCampaign) {
    // New campaign will be created
    isNewCampaign = true;
    newEndDate = candidateEndDate;

    // Calculate Meta cost for new campaign across all affected months
    const newCampaign = { startDate: campaignStartDate, scheduledEndDate: newEndDate, dailyAdBudget };
    metaCostImpact = getMetaCostByMonth(newCampaign);
  } else {
    oldEndDate = new Date(existingCampaign.scheduledEndDate);
    newEndDate = candidateEndDate > oldEndDate ? candidateEndDate : oldEndDate;

    if (candidateEndDate > oldEndDate) {
      // Extension: incremental cost is only the additional days
      willExtend = true;
      const oldCost = getMetaCostByMonth({
        startDate: existingCampaign.startDate,
        scheduledEndDate: oldEndDate,
        dailyAdBudget: existingCampaign.dailyAdBudget,
      });
      const newCost = getMetaCostByMonth({
        startDate: existingCampaign.startDate,
        scheduledEndDate: newEndDate,
        dailyAdBudget: existingCampaign.dailyAdBudget,
      });
      // Incremental = new total - old total per month
      const allMonths = Array.from(new Set([...Object.keys(oldCost), ...Object.keys(newCost)]));
      for (const m of allMonths) {
        const inc = (newCost[m] ?? 0) - (oldCost[m] ?? 0);
        if (inc > 0) metaCostImpact[m] = inc;
      }
    }
    // If no extension, no Meta cost impact (campaign already counted)
  }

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
    isNewCampaign,
    existingCampaignId: existingCampaign?.id ?? null,
    willExtend,
    oldEndDate,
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

// ─── Apply ZIP Campaign Extension ─────────────────────────────────────────────

/**
 * After a trigger is saved, apply the ZIP campaign extension logic.
 * Creates a new campaign or extends an existing one.
 * Returns the ZIP campaign ID and whether an extension occurred.
 */
export async function applyZipCampaignExtension(
  triggerId: string,
  triggerData: {
    clientId: string;
    serviceDate: Date;
    zipCode: string;
    campaignType: string | null;
    thanksioListId: string | null;
    thanksioListName: string | null;
    postcard1DeliveryDate: Date;
    address1: string;
  },
  existingCampaignId: string | null,
  willExtend: boolean,
  candidateEndDate: Date
): Promise<{ zipCampaignId: string; isNew: boolean; extended: boolean }> {
  const today = new Date();

  if (!existingCampaignId) {
    // Create a new ZIP campaign
    const client = await prisma.client.findUnique({
      where: { id: triggerData.clientId },
      select: { defaultDailyAdBudget: true, name: true },
    });
    const dailyAdBudget = client?.defaultDailyAdBudget ?? 10;
    const typeLabel = triggerData.thanksioListName ?? triggerData.campaignType ?? "Campaign";
    const campaignName = `${client?.name ?? "Client"} - ZIP ${triggerData.zipCode} - ${typeLabel}`;

    const newCampaign = await prisma.zipCampaign.create({
      data: {
        clientId: triggerData.clientId,
        zipCode: triggerData.zipCode,
        campaignType: triggerData.campaignType ?? null,
        thanksioListId: triggerData.thanksioListId ?? null,
        thanksioListName: triggerData.thanksioListName ?? null,
        metaCampaignName: campaignName,
        metaAdSetName: `${campaignName} - AdSet`,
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
        message: `New ZIP campaign created for ZIP ${triggerData.zipCode} (${triggerData.thanksioListName ?? triggerData.campaignType ?? ""}). Triggered by ${triggerData.address1}.`,
      },
    });

    return { zipCampaignId: newCampaign.id, isNew: true, extended: false };
  } else {
    // Link to existing campaign, possibly extend
    const existing = await prisma.zipCampaign.findUnique({
      where: { id: existingCampaignId },
    });
    if (!existing) throw new Error("Campaign not found");

    const updatedEndDate = willExtend ? candidateEndDate : existing.scheduledEndDate;

    await prisma.zipCampaign.update({
      where: { id: existingCampaignId },
      data: {
        scheduledEndDate: updatedEndDate,
        totalTriggerCount: { increment: 1 },
        lastTriggerDate: triggerData.serviceDate,
        extensionCount: willExtend ? { increment: 1 } : undefined,
        // Promote to active if it's still scheduled and today >= startDate
        status:
          existing.status === "scheduled" && today >= new Date(existing.startDate)
            ? "active"
            : undefined,
      },
    });

    await prisma.zipCampaignTrigger.create({
      data: {
        zipCampaignId: existingCampaignId,
        serviceTriggerId: triggerId,
        causedExtension: willExtend,
      },
    });

    if (willExtend) {
      await prisma.activityLog.create({
        data: {
          clientId: triggerData.clientId,
          entityType: "campaign",
          entityId: existingCampaignId,
          actionType: "extended",
          message: `Campaign extended from ${format(new Date(existing.scheduledEndDate), "MMM d")} to ${format(updatedEndDate, "MMM d, yyyy")} due to new trigger at ${triggerData.address1}.`,
        },
      });
    } else {
      await prisma.activityLog.create({
        data: {
          clientId: triggerData.clientId,
          entityType: "campaign",
          entityId: existingCampaignId,
          actionType: "linked",
          message: `New trigger at ${triggerData.address1} linked to existing campaign for ZIP ${triggerData.zipCode}.`,
        },
      });
    }

    return { zipCampaignId: existingCampaignId, isNew: false, extended: willExtend };
  }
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
 * Always creates an "add_to_thanksio" action, plus a campaign-related action
 * depending on whether the campaign is new, extended, or already running.
 */
export async function generateActionsForNewTrigger(params: {
  triggerId: string;
  clientId: string;
  address1: string;
  zipCode: string;
  campaignType: string | null;
  thanksioListName: string | null;
  postcardOrderDate: Date;
  campaignId: string;
  isNew: boolean;
  extended: boolean;
  oldEndDate?: Date | null;
}): Promise<void> {
  const { triggerId, clientId, address1, zipCode, campaignType, thanksioListName,
          postcardOrderDate, campaignId, isNew, extended, oldEndDate } = params;

  const campaign = await prisma.zipCampaign.findUnique({
    where: { id: campaignId },
    select: { startDate: true, scheduledEndDate: true },
  });
  if (!campaign) return;

  const typeLabel = thanksioListName ?? campaignTypeLabel(campaignType ?? "");
  const actions: Parameters<typeof prisma.actionItem.createMany>[0]["data"] = [];

  // Always: add address to Thanks.io
  actions.push({
    clientId,
    entityType: "trigger",
    entityId: triggerId,
    actionType: "add_to_thanksio",
    title: "Add to Thanks.io",
    description: `Add ${address1} (ZIP ${zipCode}) to Thanks.io mailing list "${typeLabel}".`,
    dueDate: postcardOrderDate,
  });

  if (isNew) {
    actions.push({
      clientId,
      entityType: "campaign",
      entityId: campaignId,
      actionType: "create_meta_campaign",
      title: "Create Meta Campaign",
      description: `Create a new Meta campaign for ZIP ${zipCode} (${typeLabel}). Campaign starts ${format(new Date(campaign.startDate), "MMM d, yyyy")}.`,
      dueDate: new Date(campaign.startDate),
    });
  } else if (extended && oldEndDate) {
    actions.push({
      clientId,
      entityType: "campaign",
      entityId: campaignId,
      actionType: "update_meta_end_date",
      title: "Update Meta End Date",
      description: `Extend Meta campaign for ZIP ${zipCode} (${typeLabel}) to ${format(new Date(campaign.scheduledEndDate), "MMM d, yyyy")}.`,
      dueDate: new Date(oldEndDate),
    });
  } else {
    actions.push({
      clientId,
      entityType: "campaign",
      entityId: campaignId,
      actionType: "meta_already_running",
      title: "Meta Campaign Running",
      description: `FYI: Meta campaign for ZIP ${zipCode} (${typeLabel}) is already running through ${format(new Date(campaign.scheduledEndDate), "MMM d, yyyy")}. No action needed.`,
      dueDate: null,
    });
  }

  await prisma.actionItem.createMany({ data: actions });
}

/**
 * Create stop_meta_campaign actions for campaigns that just completed.
 * Skips any that already have a pending stop action.
 */
async function generateStopActionsForCompletedCampaigns(
  campaigns: { id: string; clientId: string; zipCode: string; campaignType: string | null; thanksioListName: string | null; scheduledEndDate: Date }[]
): Promise<void> {
  if (campaigns.length === 0) return;

  const existing = await prisma.actionItem.findMany({
    where: {
      entityType: "campaign",
      entityId: { in: campaigns.map((c) => c.id) },
      actionType: "stop_meta_campaign",
      status: "pending",
    },
    select: { entityId: true },
  });
  const alreadyHasAction = new Set(existing.map((e) => e.entityId));

  const actions = campaigns
    .filter((c) => !alreadyHasAction.has(c.id))
    .map((c) => {
      const typeLabel = c.thanksioListName ?? campaignTypeLabel(c.campaignType ?? "");
      return {
        clientId: c.clientId,
        entityType: "campaign",
        entityId: c.id,
        actionType: "stop_meta_campaign",
        title: "Stop Meta Campaign",
        description: `Meta campaign for ZIP ${c.zipCode} (${typeLabel}) has ended. Pause or stop it in Meta Ads Manager.`,
        dueDate: new Date(c.scheduledEndDate),
      };
    });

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
    recentlyExtended,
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
      include: { client: { select: { name: true } } },
      orderBy: { scheduledEndDate: "asc" },
      take: 5,
    }),

    // Recently extended campaigns (extensionCount > 0, updated recently)
    prisma.zipCampaign.findMany({
      where: {
        extensionCount: { gt: 0 },
        status: { in: ["active", "scheduled"] },
      },
      include: { client: { select: { name: true } } },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),

    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      include: { client: { select: { name: true } } },
    }),
  ]);

  // Compute per-client monthly forecasts
  const clientForecasts = await Promise.all(
    clients.map(async (c) => {
      const f = await calculateMonthlyClientForecast(c.id, currentMonth);
      return { clientId: c.id, clientName: c.name, ...f };
    })
  );

  const totalProjectedMeta = clientForecasts.reduce((s, f) => s + f.projectedMetaCost, 0);
  const totalProjectedPostcard = clientForecasts.reduce((s, f) => s + f.projectedPostcardCost, 0);

  return {
    activeCampaigns,
    triggersThisMonth,
    postcardsThisMonth: postcardsThisMonth._sum.totalPostcards ?? 0,
    projectedMetaSpendThisMonth: totalProjectedMeta,
    projectedTotalSpendThisMonth: totalProjectedMeta + totalProjectedPostcard,
    clientForecasts,
    upcomingDrops,
    campaignsEndingSoon,
    recentlyExtended,
    recentActivity,
    currentMonth,
  };
}
