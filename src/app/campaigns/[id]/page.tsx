import { prisma } from "@/lib/prisma";
import { calculateProjectedMetaCostForMonth } from "@/lib/business-logic";
import { formatDate, formatCurrency, formatCurrencyExact, formatMonth, campaignTypeLabel, daysRemaining } from "@/lib/utils";
import { StatusBadge, ExtendedBadge } from "@/components/ui/badge";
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
      },
    },
  });

  if (!campaign) notFound();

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

  // Extension history
  const extensions = await prisma.activityLog.findMany({
    where: { entityId: campaign.id, actionType: "extended" },
    orderBy: { createdAt: "asc" },
  });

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
              {campaign.city}, {campaign.state} — {campaignTypeLabel(campaign.campaignType ?? "")}
            </h1>
            <StatusBadge status={campaign.status} />
            <ExtendedBadge count={campaign.extensionCount} />
          </div>
          <p className="text-sm text-gray-500 mt-1">{campaign.client.name}</p>
        </div>
        <div className="flex items-center gap-3">
          <CampaignActions campaignId={campaign.id} currentStatus={campaign.status} />
          <DeleteCampaignButton campaignId={campaign.id} redirectAfter="/campaigns" />
        </div>
      </div>

      {/* Info cards */}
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly spend breakdown */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">Projected Meta Spend by Month</h2>
          {monthlySpend.length === 0 ? (
            <p className="text-sm text-gray-400">No projected spend.</p>
          ) : (
            <div className="space-y-3">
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

        {/* Extension history */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">
            Extension History
            {campaign.extensionCount > 0 && (
              <span className="ml-2 text-sm font-normal text-purple-600">
                ({campaign.extensionCount} extension{campaign.extensionCount !== 1 ? "s" : ""})
              </span>
            )}
          </h2>
          {extensions.length === 0 ? (
            <p className="text-sm text-gray-400">No extensions. Campaign runs as originally scheduled.</p>
          ) : (
            <div className="space-y-3">
              {extensions.map((ext, i) => (
                <div key={ext.id} className="flex gap-3 text-sm">
                  <div className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 text-xs flex items-center justify-center flex-none font-bold">
                    {i + 1}
                  </div>
                  <div>
                    <div className="text-gray-700">{ext.message}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{formatDate(ext.createdAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Linked service triggers */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-700">
            Linked Service Addresses ({campaign.zipCampaignTriggers.length})
          </span>
        </div>
        <table className="min-w-full divide-y divide-gray-100">
          <thead>
            <tr>
              <th className="th">#</th>
              <th className="th">Service Date</th>
              <th className="th">Address</th>
              <th className="th">Postcards</th>
              <th className="th">Postcard Cost</th>
              <th className="th">Triggered Extension</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {campaign.zipCampaignTriggers.map((zct, i) => (
              <tr key={zct.id} className={zct.causedExtension ? "bg-purple-50" : ""}>
                <td className="table-cell text-gray-400 text-xs">{i + 1}</td>
                <td className="table-cell text-gray-700">{formatDate(zct.serviceTrigger.serviceDate)}</td>
                <td className="table-cell">
                  <div className="text-sm text-gray-800">{zct.serviceTrigger.address1}</div>
                  <div className="text-xs text-gray-400">{zct.serviceTrigger.city}, {zct.serviceTrigger.state}</div>
                </td>
                <td className="table-cell text-center text-gray-700">{zct.serviceTrigger.totalPostcards}</td>
                <td className="table-cell text-gray-700">{formatCurrencyExact(zct.serviceTrigger.estimatedPostcardCost)}</td>
                <td className="table-cell">
                  {zct.causedExtension ? (
                    <span className="text-xs font-semibold text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">
                      ↑ Yes
                    </span>
                  ) : (
                    <span className="text-xs text-gray-400">No</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
