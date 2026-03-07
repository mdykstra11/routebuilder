import { prisma } from "@/lib/prisma";
import { calculateProjectedMetaCostForMonth } from "@/lib/business-logic";
import { formatDate, formatCurrency, formatCurrencyExact, formatMonth, campaignTypeLabel, daysRemaining } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/badge";
import Link from "next/link";
import { notFound } from "next/navigation";
import { format, addMonths, startOfMonth } from "date-fns";
import { CampaignActions } from "./campaign-actions";
import { DeleteCampaignButton } from "@/components/campaigns/delete-campaign-button";

export const dynamic = "force-dynamic";

export default async function CampaignDetailPage({ params }: { params: { id: string } }) {
  const campaign = await prisma.zipCampaign.findUnique({
    where: { id: params.id },
    include: {
      client: true,
      zipCampaignTriggers: {
        include: { serviceTrigger: true },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });

  if (!campaign) notFound();

  const trigger = campaign.zipCampaignTriggers[0]?.serviceTrigger ?? null;

  // Monthly spend breakdown
  const monthlySpend: { month: string; projected: number }[] = [];
  let cursor = startOfMonth(new Date(campaign.startDate));
  while (cursor <= new Date(campaign.scheduledEndDate)) {
    const month = format(cursor, "yyyy-MM");
    const projected = calculateProjectedMetaCostForMonth(
      { startDate: campaign.startDate, scheduledEndDate: campaign.scheduledEndDate, dailyAdBudget: campaign.dailyAdBudget },
      month
    );
    if (projected > 0) monthlySpend.push({ month, projected });
    cursor = addMonths(cursor, 1);
  }

  const days = daysRemaining(campaign.scheduledEndDate);
  const totalProjectedMeta = monthlySpend.reduce((s, m) => s + m.projected, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/campaigns" className="text-gray-400 hover:text-gray-600 text-sm">
          ← Campaigns
        </Link>
      </div>

      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-gray-900">
              {trigger ? trigger.address1 : `${campaign.city}, ${campaign.state}`}
            </h1>
            <StatusBadge status={campaign.status} />
          </div>
          <p className="text-sm text-gray-500 mt-1">
            {campaign.client.name} · {campaign.city}, {campaign.state}
            {campaign.campaignType ? ` · ${campaignTypeLabel(campaign.campaignType)}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <CampaignActions campaignId={campaign.id} currentStatus={campaign.status} />
          <DeleteCampaignButton campaignId={campaign.id} redirectAfter="/campaigns" />
        </div>
      </div>

      {/* Service address card */}
      {trigger && (
        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
          <div className="text-xs font-semibold text-blue-600 uppercase tracking-wide mb-2">Service Address</div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-gray-500 text-xs mb-0.5">Address</div>
              <div className="font-medium text-gray-900">{trigger.address1}</div>
              {trigger.address2 && <div className="text-gray-600">{trigger.address2}</div>}
              <div className="text-gray-600">{trigger.city}, {trigger.state} {trigger.zipCode}</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs mb-0.5">Service Date</div>
              <div className="font-medium text-gray-900">{formatDate(trigger.serviceDate)}</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs mb-0.5">Total Postcards</div>
              <div className="font-medium text-gray-900">{trigger.totalPostcards.toLocaleString()}</div>
              <div className="text-gray-400 text-xs">{trigger.neighborsCount} neighbors × {trigger.postcardCountPerNeighbor}</div>
            </div>
            <div>
              <div className="text-gray-500 text-xs mb-0.5">Postcard Cost</div>
              <div className="font-medium text-gray-900">{formatCurrencyExact(trigger.estimatedPostcardCost)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Campaign info cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Start Date</div>
          <div className="font-semibold text-gray-900">{formatDate(campaign.startDate)}</div>
          <div className="text-xs text-gray-400 mt-0.5">Meta ads begin</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Scheduled End</div>
          <div className="font-semibold text-gray-900">{formatDate(campaign.scheduledEndDate)}</div>
          {campaign.status !== "completed" && (
            <div className={`text-xs mt-0.5 ${days <= 3 ? "text-red-600 font-medium" : days <= 7 ? "text-yellow-600" : "text-gray-400"}`}>
              {days < 0 ? "Past end date" : `${days} days remaining`}
            </div>
          )}
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Daily Budget</div>
          <div className="font-semibold text-gray-900">${campaign.dailyAdBudget}/day</div>
          <div className="text-xs text-gray-400 mt-0.5">Meta ad spend</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-xs text-gray-500 mb-1">Total Projected</div>
          <div className="font-semibold text-gray-900">{formatCurrencyExact(totalProjectedMeta)}</div>
          <div className="text-xs text-gray-400 mt-0.5">Meta only</div>
        </div>
      </div>

      {/* Campaign name info */}
      {campaign.metaCampaignName && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-sm">
          <div className="font-medium text-gray-700 mb-1">Meta Campaign Details</div>
          <div className="text-gray-600">
            <span className="text-gray-400">Campaign:</span> {campaign.metaCampaignName}
          </div>
          {campaign.metaAdSetName && (
            <div className="text-gray-600">
              <span className="text-gray-400">Ad Set:</span> {campaign.metaAdSetName}
            </div>
          )}
        </div>
      )}

      {/* Monthly spend breakdown */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Projected Meta Spend by Month</h2>
        {monthlySpend.length === 0 ? (
          <p className="text-sm text-gray-400">No projected spend.</p>
        ) : (
          <div className="space-y-3 max-w-xs">
            {monthlySpend.map((m) => (
              <div key={m.month} className="flex items-center justify-between">
                <div className="text-sm text-gray-700">{formatMonth(m.month)}</div>
                <div className="text-sm font-semibold text-gray-900">{formatCurrencyExact(m.projected)}</div>
              </div>
            ))}
            <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
              <div className="text-sm font-medium text-gray-700">Total</div>
              <div className="text-sm font-bold text-gray-900">{formatCurrencyExact(totalProjectedMeta)}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
