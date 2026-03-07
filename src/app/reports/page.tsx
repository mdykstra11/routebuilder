import { prisma } from "@/lib/prisma";
import { calculateProjectedMetaCostForMonth, calculateMonthlyClientForecast, refreshCampaignStatuses } from "@/lib/business-logic";
import { formatCurrencyExact, formatMonth, campaignTypeLabel, formatDate } from "@/lib/utils";
import { StatusBadge, WarningBadge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress-bar";
import { format, addMonths, startOfMonth, endOfMonth } from "date-fns";
import { ReportsFilters } from "./reports-filters";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: { clientId?: string; month?: string; city?: string; campaignType?: string; status?: string };
}) {
  await refreshCampaignStatuses();

  const today = new Date();
  const month = searchParams.month || format(today, "yyyy-MM");
  const clientId = searchParams.clientId;
  const city = searchParams.city;
  const campaignType = searchParams.campaignType;
  const status = searchParams.status;

  const [year, monthNum] = month.split("-").map(Number);
  const monthStart = startOfMonth(new Date(year, monthNum - 1, 1));
  const monthEnd = endOfMonth(new Date(year, monthNum - 1, 1));

  const clients = await prisma.client.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  // Client-level monthly forecasts
  const clientsToForecast = clientId ? clients.filter((c) => c.id === clientId) : clients;
  const clientForecasts = await Promise.all(
    clientsToForecast.map(async (c) => {
      const f = await calculateMonthlyClientForecast(c.id, month);
      return { ...c, ...f };
    })
  );

  // Campaign breakdown for selected month + filters
  const campaigns = await prisma.zipCampaign.findMany({
    where: {
      ...(clientId && { clientId }),
      ...(city && { city }),
      ...(campaignType && { campaignType }),
      ...(status && { status }),
      startDate: { lte: monthEnd },
      scheduledEndDate: { gte: monthStart },
    },
    include: { client: { select: { id: true, name: true } } },
    orderBy: [{ clientId: "asc" }, { city: "asc" }],
  });

  const campaignsWithSpend = campaigns.map((c) => ({
    ...c,
    projectedMeta: calculateProjectedMetaCostForMonth(
      { startDate: c.startDate, scheduledEndDate: c.scheduledEndDate, dailyAdBudget: c.dailyAdBudget },
      month
    ),
  }));

  // Weekly forecast — next 8 weeks
  const weeklyForecast: { label: string; meta: number }[] = [];
  for (let w = 0; w < 8; w++) {
    const wStart = new Date(today);
    wStart.setDate(today.getDate() + w * 7);
    const wEnd = new Date(wStart);
    wEnd.setDate(wStart.getDate() + 6);

    const meta = campaigns.reduce((sum, c) => {
      const overlap = overlapDays(c.startDate, c.scheduledEndDate, wStart, wEnd);
      return sum + overlap * c.dailyAdBudget;
    }, 0);

    weeklyForecast.push({
      label: `${format(wStart, "MMM d")}–${format(wEnd, "MMM d")}`,
      meta,
    });
  }

  // CSV export data (stringified for the client button)
  const csvData = [
    ["Client", "City", "State", "Type", "Status", "Start", "End", "Daily Budget", "Projected Meta"],
    ...campaignsWithSpend.map((c) => [
      c.client.name,
      c.city,
      c.state,
      c.campaignType,
      c.status,
      format(new Date(c.startDate), "yyyy-MM-dd"),
      format(new Date(c.scheduledEndDate), "yyyy-MM-dd"),
      c.dailyAdBudget,
      c.projectedMeta.toFixed(2),
    ]),
  ]
    .map((r) => r.join(","))
    .join("\n");

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reports & Forecasts</h1>
          <p className="text-sm text-gray-500 mt-0.5">{formatMonth(month)}</p>
        </div>
      </div>

      <ReportsFilters
        clients={clients}
        currentMonth={month}
        currentClientId={clientId}
        csvData={csvData}
        csvFilename={`campaigns-${month}.csv`}
      />

      {/* Client Monthly Summary */}
      {clientForecasts.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <h2 className="text-base font-semibold text-gray-800 mb-5">Monthly Budget Summary</h2>
          <div className="space-y-8">
            {clientForecasts.map((cf) => (
              <div key={cf.id}>
                <div className="flex items-center gap-2 mb-4">
                  <span className="font-semibold text-gray-900">{cf.name}</span>
                  <WarningBadge level={cf.totalWarning} />
                </div>
                <div className="grid grid-cols-3 gap-6 mb-4">
                  <div className="text-sm">
                    <span className="text-gray-500">Projected Postcards:</span>{" "}
                    <strong>{formatCurrencyExact(cf.projectedPostcardCost)}</strong>
                  </div>
                  <div className="text-sm">
                    <span className="text-gray-500">Projected Meta:</span>{" "}
                    <strong>{formatCurrencyExact(cf.projectedMetaCost)}</strong>
                  </div>
                  <div className="text-sm">
                    <span className="text-gray-500">Projected Total:</span>{" "}
                    <strong className={cf.totalWarning === "red" ? "text-red-700" : ""}>
                      {formatCurrencyExact(cf.projectedTotal)}
                    </strong>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-6">
                  <ProgressBar projected={cf.projectedPostcardCost} budget={cf.postcardBudget} label="Postcards" />
                  <ProgressBar projected={cf.projectedMetaCost} budget={cf.metaBudget} label="Meta Ads" />
                  <ProgressBar projected={cf.projectedTotal} budget={cf.totalBudget} label="Total" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Campaign breakdown table */}
      {campaignsWithSpend.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">
              Campaign Breakdown — {formatMonth(month)}
            </span>
            <span className="text-xs text-gray-400">{campaignsWithSpend.length} campaigns</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
              <thead>
                <tr>
                  <th className="th">Client</th>
                  <th className="th">City</th>
                  <th className="th">Type</th>
                  <th className="th">Status</th>
                  <th className="th">Start</th>
                  <th className="th">End</th>
                  <th className="th">Daily Budget</th>
                  <th className="th">Proj. Meta This Month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {campaignsWithSpend.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="table-cell font-medium text-gray-800">{c.client.name}</td>
                    <td className="table-cell text-gray-700">{c.city}, {c.state}</td>
                    <td className="table-cell">
                      <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                        {campaignTypeLabel(c.campaignType ?? "")}
                      </span>
                    </td>
                    <td className="table-cell"><StatusBadge status={c.status} /></td>
                    <td className="table-cell text-sm text-gray-600">{formatDate(c.startDate)}</td>
                    <td className="table-cell text-sm text-gray-600">{formatDate(c.scheduledEndDate)}</td>
                    <td className="table-cell text-gray-700">${c.dailyAdBudget}/day</td>
                    <td className="table-cell font-semibold text-gray-900">{formatCurrencyExact(c.projectedMeta)}</td>
                  </tr>
                ))}
                <tr className="bg-gray-50 font-semibold">
                  <td colSpan={7} className="table-cell text-right text-gray-700">Total Projected Meta</td>
                  <td className="table-cell text-gray-900">
                    {formatCurrencyExact(campaignsWithSpend.reduce((s, c) => s + c.projectedMeta, 0))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Weekly forecast */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <h2 className="text-base font-semibold text-gray-800 mb-4">Weekly Meta Forecast (Next 8 Weeks)</h2>
        <div className="space-y-2">
          {weeklyForecast.map((w, i) => {
            const maxMeta = Math.max(...weeklyForecast.map((x) => x.meta), 1);
            const pct = (w.meta / maxMeta) * 100;
            return (
              <div key={i} className="flex items-center gap-4">
                <div className="w-36 text-xs text-gray-500 flex-none">{w.label}</div>
                <div className="flex-1 bg-gray-100 rounded-full h-5 overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="w-20 text-xs font-medium text-gray-700 text-right">
                  {formatCurrencyExact(w.meta)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function overlapDays(campaignStart: Date, campaignEnd: Date, windowStart: Date, windowEnd: Date): number {
  const s = new Date(campaignStart) > windowStart ? new Date(campaignStart) : windowStart;
  const e = new Date(campaignEnd) < windowEnd ? new Date(campaignEnd) : windowEnd;
  if (s > e) return 0;
  return Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
}
