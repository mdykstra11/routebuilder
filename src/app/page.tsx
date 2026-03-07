import { getDashboardData } from "@/lib/business-logic";
import { StatCard } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge, ExtendedBadge, WarningBadge } from "@/components/ui/badge";
import { formatDate, formatShortDate, formatCurrency, formatMonth, daysRemaining } from "@/lib/utils";
import { BudgetReminderBanner } from "@/components/budget-reminder-banner";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const data = await getDashboardData();
  const dayOfMonth = new Date().getDate();

  return (
    <div className="space-y-8">
      {/* Monthly budget reminder — shows days 1–7 of each month */}
      <BudgetReminderBanner currentMonth={data.currentMonth} dayOfMonth={dayOfMonth} />

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">{formatMonth(data.currentMonth)}</p>
        </div>
        <Link
          href="/triggers"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          + Add Service Address
        </Link>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          label="Active City Campaigns"
          value={data.activeCampaigns}
          icon="📍"
          highlight="blue"
        />
        <StatCard
          label="Triggers This Month"
          value={data.triggersThisMonth}
          icon="⚡"
        />
        <StatCard
          label="Postcards Scheduled"
          value={data.postcardsThisMonth.toLocaleString()}
          sub="this month"
          icon="📬"
        />
        <StatCard
          label="Projected Meta Spend"
          value={formatCurrency(data.projectedMetaSpendThisMonth)}
          sub="this month"
          icon="📱"
          highlight={
            data.clientForecasts.some((f) => f.metaWarning === "red")
              ? "red"
              : data.clientForecasts.some((f) => f.metaWarning === "yellow")
              ? "yellow"
              : undefined
          }
        />
        <StatCard
          label="Projected Total Spend"
          value={formatCurrency(data.projectedTotalSpendThisMonth)}
          sub="postcards + Meta"
          icon="💰"
          highlight={
            data.clientForecasts.some((f) => f.totalWarning === "red")
              ? "red"
              : data.clientForecasts.some((f) => f.totalWarning === "yellow")
              ? "yellow"
              : undefined
          }
        />
        <StatCard
          label="Campaigns Extended"
          value={data.recentlyExtended.length}
          sub="active with extensions"
          icon="↑"
          highlight={data.recentlyExtended.length > 0 ? "purple" : undefined}
        />
      </div>

      {/* Budget Progress by Client */}
      {data.clientForecasts.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-base font-semibold text-gray-800 mb-5">Budget Status This Month</h2>
          <div className="space-y-8">
            {data.clientForecasts.map((cf) => (
              <div key={cf.clientId}>
                <div className="flex items-center gap-2 mb-4">
                  <span className="font-medium text-gray-900">{cf.clientName}</span>
                  <WarningBadge level={cf.totalWarning} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <ProgressBar
                    projected={cf.projectedPostcardCost}
                    budget={cf.postcardBudget}
                    label="Postcards"
                  />
                  <ProgressBar
                    projected={cf.projectedMetaCost}
                    budget={cf.metaBudget}
                    label="Meta Ads"
                  />
                  <ProgressBar
                    projected={cf.projectedTotal}
                    budget={cf.totalBudget}
                    label="Total"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3-panel row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming Postcard Drops */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">📬 Upcoming Drops</h2>
          {data.upcomingDrops.length === 0 ? (
            <p className="text-sm text-gray-400">No drops in the next 7 days.</p>
          ) : (
            <ul className="space-y-3">
              {data.upcomingDrops.slice(0, 6).map((t) => {
                const today = new Date();
                const drops = [
                  { label: "PC 1", date: new Date(t.postcard1DeliveryDate) },
                  { label: "PC 2", date: new Date(t.postcard2DeliveryDate) },
                  { label: "PC 3", date: new Date(t.postcard3DeliveryDate) },
                ].filter(
                  (d) =>
                    d.date >= today &&
                    d.date <= new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000)
                );
                return drops.map((drop) => (
                  <li key={`${t.id}-${drop.label}`} className="flex items-start gap-2 text-sm">
                    <span className="text-blue-500 font-semibold w-10 flex-none">{drop.label}</span>
                    <div>
                      <div className="font-medium text-gray-800">{formatShortDate(drop.date)}</div>
                      <div className="text-gray-400 text-xs">
                        {t.client.name} · {t.city}, {t.state}
                      </div>
                    </div>
                  </li>
                ));
              })}
            </ul>
          )}
        </div>

        {/* Campaigns Ending Soon */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">⏳ Ending Soon</h2>
          {data.campaignsEndingSoon.length === 0 ? (
            <p className="text-sm text-gray-400">No campaigns ending in 7 days.</p>
          ) : (
            <ul className="space-y-3">
              {data.campaignsEndingSoon.map((c) => {
                const days = daysRemaining(c.scheduledEndDate);
                return (
                  <li key={c.id}>
                    <Link href={`/campaigns/${c.id}`} className="block hover:bg-gray-50 -mx-2 px-2 py-1.5 rounded-lg transition-colors">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-800">{c.city}, {c.state}</span>
                        <span className={`text-xs font-semibold ${days <= 2 ? "text-red-600" : "text-yellow-600"}`}>
                          {days === 0 ? "Today" : `${days}d left`}
                        </span>
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5">{c.client.name} · {c.campaignType}</div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Recently Extended */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">↑ Recently Extended</h2>
          {data.recentlyExtended.length === 0 ? (
            <p className="text-sm text-gray-400">No recently extended campaigns.</p>
          ) : (
            <ul className="space-y-3">
              {data.recentlyExtended.map((c) => (
                <li key={c.id}>
                  <Link href={`/campaigns/${c.id}`} className="block hover:bg-gray-50 -mx-2 px-2 py-1.5 rounded-lg transition-colors">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-gray-800">{c.city}, {c.state}</span>
                      <ExtendedBadge count={c.extensionCount} />
                    </div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      {c.client.name} · ends {formatShortDate(c.scheduledEndDate)}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      {data.recentActivity.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-gray-800 mb-4">Recent Activity</h2>
          <ul className="divide-y divide-gray-100">
            {data.recentActivity.map((log) => (
              <li key={log.id} className="py-2.5 flex items-start gap-3 text-sm">
                <span className="text-gray-400 text-xs w-20 flex-none pt-0.5">
                  {formatShortDate(log.createdAt)}
                </span>
                <div className="flex-1 text-gray-700">{log.message}</div>
                {log.client && (
                  <span className="text-xs text-gray-400 flex-none">{log.client.name}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
