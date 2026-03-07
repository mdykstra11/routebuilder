import { prisma } from "@/lib/prisma";
import { refreshCampaignStatuses, calculateProjectedMetaCostForMonth } from "@/lib/business-logic";
import { formatDate, formatCurrency, campaignTypeLabel, daysRemaining } from "@/lib/utils";
import { StatusBadge } from "@/components/ui/badge";
import { DeleteCampaignButton } from "@/components/campaigns/delete-campaign-button";
import Link from "next/link";
import { format } from "date-fns";
import { AddServiceAddressButton } from "@/components/campaigns/add-service-address-button";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  await refreshCampaignStatuses();

  const currentMonth = format(new Date(), "yyyy-MM");

  const campaigns = await prisma.zipCampaign.findMany({
    include: {
      client: { select: { id: true, name: true } },
      zipCampaignTriggers: {
        take: 1,
        include: {
          serviceTrigger: {
            select: { address1: true, city: true, state: true, zipCode: true, totalPostcards: true, estimatedPostcardCost: true },
          },
        },
      },
    },
    orderBy: [
      { status: "asc" },
      { scheduledEndDate: "asc" },
    ],
  });

  // Add projected spend for current month
  const campaignsWithSpend = campaigns.map((c) => ({
    ...c,
    projectedThisMonth: calculateProjectedMetaCostForMonth(
      { startDate: c.startDate, scheduledEndDate: c.scheduledEndDate, dailyAdBudget: c.dailyAdBudget },
      currentMonth
    ),
    trigger: c.zipCampaignTriggers[0]?.serviceTrigger ?? null,
  }));

  const active = campaignsWithSpend.filter((c) => c.status === "active" || c.status === "scheduled");
  const completed = campaignsWithSpend.filter((c) => c.status === "completed" || c.status === "paused");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Campaigns</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {active.length} active · {completed.length} completed/paused
          </p>
        </div>
        <AddServiceAddressButton />
      </div>

      {/* Active campaigns */}
      <CampaignsTable title="Active & Scheduled" campaigns={active} currentMonth={currentMonth} />

      {/* Completed/paused */}
      {completed.length > 0 && (
        <CampaignsTable title="Completed & Paused" campaigns={completed} currentMonth={currentMonth} muted />
      )}
    </div>
  );
}

type TriggerInfo = {
  address1: string;
  city: string;
  state: string;
  zipCode: string;
  totalPostcards: number;
  estimatedPostcardCost: number;
} | null;

type CampaignRow = {
  id: string;
  city: string;
  state: string;
  campaignType: string | null;
  status: string;
  startDate: Date;
  scheduledEndDate: Date;
  dailyAdBudget: number;
  projectedThisMonth: number;
  trigger: TriggerInfo;
  client: { id: string; name: string };
};

function CampaignsTable({
  title,
  campaigns,
  currentMonth,
  muted,
}: {
  title: string;
  campaigns: CampaignRow[];
  currentMonth: string;
  muted?: boolean;
}) {
  if (campaigns.length === 0) return null;

  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden ${muted ? "opacity-75" : ""}`}>
      <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
        <span className="text-sm font-semibold text-gray-700">{title}</span>
        <span className="ml-2 text-xs text-gray-400">{campaigns.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-100">
          <thead>
            <tr>
              <th className="th">Client</th>
              <th className="th">Address</th>
              <th className="th">Type</th>
              <th className="th">Start</th>
              <th className="th">End</th>
              <th className="th">Days Left</th>
              <th className="th">Daily Budget</th>
              <th className="th">Postcards</th>
              <th className="th">Proj. This Month</th>
              <th className="th">Status</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {campaigns.map((c) => {
              const days = daysRemaining(c.scheduledEndDate);
              const daysColor =
                c.status === "active" && days <= 3
                  ? "text-red-600 font-semibold"
                  : c.status === "active" && days <= 7
                  ? "text-yellow-600 font-medium"
                  : "text-gray-700";

              return (
                <tr key={c.id} className="hover:bg-gray-50 transition-colors">
                  <td className="table-cell font-medium text-gray-800">{c.client.name}</td>
                  <td className="table-cell">
                    {c.trigger ? (
                      <>
                        <div className="text-sm text-gray-800 font-medium">{c.trigger.address1}</div>
                        <div className="text-xs text-gray-400">{c.trigger.city}, {c.trigger.state}</div>
                      </>
                    ) : (
                      <span className="text-gray-400 text-sm">{c.city}, {c.state}</span>
                    )}
                  </td>
                  <td className="table-cell">
                    <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full font-medium">
                      {campaignTypeLabel(c.campaignType ?? "")}
                    </span>
                  </td>
                  <td className="table-cell text-sm text-gray-600">{formatDate(c.startDate)}</td>
                  <td className="table-cell text-sm text-gray-600">{formatDate(c.scheduledEndDate)}</td>
                  <td className={`table-cell text-sm ${daysColor}`}>
                    {c.status === "completed" ? "—" : days < 0 ? "Ended" : `${days}d`}
                  </td>
                  <td className="table-cell text-gray-700">${c.dailyAdBudget}/day</td>
                  <td className="table-cell text-center text-gray-700">
                    {c.trigger ? c.trigger.totalPostcards.toLocaleString() : "—"}
                  </td>
                  <td className="table-cell text-gray-700">
                    {c.projectedThisMonth > 0 ? formatCurrency(c.projectedThisMonth) : "—"}
                  </td>
                  <td className="table-cell">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-3">
                      <Link
                        href={`/campaigns/${c.id}`}
                        className="text-xs text-blue-600 hover:underline font-medium"
                      >
                        View →
                      </Link>
                      <DeleteCampaignButton campaignId={c.id} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
