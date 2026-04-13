import { prisma } from "@/lib/prisma";
import { formatDate, formatCurrencyExact } from "@/lib/utils";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { DateRangeFilter } from "./date-range-filter";

export const dynamic = "force-dynamic";

export default async function CardsSentPage({
  searchParams,
}: {
  searchParams: { startDate?: string; endDate?: string; clientId?: string; preset?: string };
}) {
  const today = new Date();
  const preset = searchParams.preset ?? "this_month";
  const startDate = searchParams.startDate || format(startOfMonth(today), "yyyy-MM-dd");
  const endDate = searchParams.endDate || format(endOfMonth(today), "yyyy-MM-dd");
  const clientId = searchParams.clientId;

  const clients = await prisma.client.findMany({
    where: { active: true },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const triggers = await prisma.serviceTrigger.findMany({
    where: {
      ...(clientId && { clientId }),
      status: { not: "cancelled" },
      serviceDate: {
        gte: new Date(startDate + "T00:00:00"),
        lte: new Date(endDate + "T23:59:59"),
      },
    },
    include: {
      client: { select: { id: true, name: true, postcardUnitCost: true } },
    },
    orderBy: [{ clientId: "asc" }, { serviceDate: "asc" }],
  });

  // Fetch mailing list configs for impression/click data
  const mailingListConfigs = await prisma.clientMailingList.findMany({
    where: clientId ? { clientId } : {},
    select: {
      clientId: true,
      thanksioListId: true,
      metaCampaignName: true,
      metaAdSetName: true,
      impressions: true,
      clicks: true,
    },
  });
  const mailingListMap = new Map(
    mailingListConfigs.map((m) => [`${m.clientId}||${m.thanksioListId}`, m])
  );

  // Group by client + mailing list
  const byClientList = new Map<
    string,
    {
      clientName: string;
      mailingList: string;
      triggerCount: number;
      totalCards: number;
      costPerCard: number;
      metaCampaignName: string | null;
      metaAdSetName: string | null;
      impressions: number;
      clicks: number;
    }
  >();
  for (const t of triggers) {
    const listName = t.thanksioListName ?? "—";
    const key = `${t.clientId}||${listName}`;
    const meta = mailingListMap.get(`${t.clientId}||${t.thanksioListId}`);
    const existing = byClientList.get(key);
    if (existing) {
      existing.triggerCount += 1;
      existing.totalCards += t.totalPostcards;
    } else {
      byClientList.set(key, {
        clientName: t.client.name,
        mailingList: listName,
        triggerCount: 1,
        totalCards: t.totalPostcards,
        costPerCard: t.client.postcardUnitCost,
        metaCampaignName: meta?.metaCampaignName ?? null,
        metaAdSetName: meta?.metaAdSetName ?? null,
        impressions: meta?.impressions ?? 0,
        clicks: meta?.clicks ?? 0,
      });
    }
  }

  const rows = Array.from(byClientList.values()).sort((a, b) => {
    const cmp = a.clientName.localeCompare(b.clientName);
    return cmp !== 0 ? cmp : a.mailingList.localeCompare(b.mailingList);
  });
  const grandTotalCards = rows.reduce((s, r) => s + r.totalCards, 0);
  const grandTotalTriggers = rows.reduce((s, r) => s + r.triggerCount, 0);
  const grandTotalCost = rows.reduce((s, r) => s + r.totalCards * r.costPerCard, 0);
  const grandTotalImpressions = rows.reduce((s, r) => s + r.impressions, 0);
  const grandTotalClicks = rows.reduce((s, r) => s + r.clicks, 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Cards Sent by Customer</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {formatDate(startDate)} – {formatDate(endDate)}
        </p>
      </div>

      <DateRangeFilter
        clients={clients}
        currentStartDate={startDate}
        currentEndDate={endDate}
        currentClientId={clientId}
        currentPreset={preset}
      />

      {rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-12 text-center text-gray-400 text-sm">
          No service triggers found for the selected date range.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <span className="text-sm font-semibold text-gray-700">Summary by Customer</span>
            <span className="text-xs text-gray-400">{rows.length} row{rows.length !== 1 ? "s" : ""}</span>
          </div>
          <table className="min-w-full divide-y divide-gray-100">
            <thead>
              <tr>
                <th className="th">Customer</th>
                <th className="th">Mailing List</th>
                <th className="th text-right">Service Triggers</th>
                <th className="th text-right">Cards Sent</th>
                <th className="th text-right">Cost / Card</th>
                <th className="th text-right">Total Cost</th>
                <th className="th text-right">Impressions</th>
                <th className="th text-right">Clicks</th>
                <th className="th text-right">CTR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row, i) => {
                const ctr = row.impressions > 0 ? (row.clicks / row.impressions) * 100 : null;
                return (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="table-cell font-medium text-gray-800">{row.clientName}</td>
                    <td className="table-cell text-gray-600">
                      <div>{row.mailingList}</div>
                      {(row.metaCampaignName || row.metaAdSetName) && (
                        <div className="text-xs text-blue-500 mt-0.5">
                          {[row.metaCampaignName, row.metaAdSetName].filter(Boolean).join(" / ")}
                        </div>
                      )}
                    </td>
                    <td className="table-cell text-right text-gray-700">{row.triggerCount}</td>
                    <td className="table-cell text-right text-gray-700">{row.totalCards.toLocaleString()}</td>
                    <td className="table-cell text-right text-gray-600">{formatCurrencyExact(row.costPerCard)}</td>
                    <td className="table-cell text-right font-semibold text-gray-900">
                      {formatCurrencyExact(row.totalCards * row.costPerCard)}
                    </td>
                    <td className="table-cell text-right text-gray-700">{row.impressions > 0 ? row.impressions.toLocaleString() : "—"}</td>
                    <td className="table-cell text-right text-gray-700">{row.clicks > 0 ? row.clicks.toLocaleString() : "—"}</td>
                    <td className="table-cell text-right text-gray-600">{ctr !== null ? `${ctr.toFixed(2)}%` : "—"}</td>
                  </tr>
                );
              })}
              <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                <td colSpan={2} className="table-cell text-gray-700">Total</td>
                <td className="table-cell text-right text-gray-700">{grandTotalTriggers}</td>
                <td className="table-cell text-right text-gray-700">{grandTotalCards.toLocaleString()}</td>
                <td className="table-cell text-right text-gray-400">—</td>
                <td className="table-cell text-right text-gray-900">{formatCurrencyExact(grandTotalCost)}</td>
                <td className="table-cell text-right text-gray-700">{grandTotalImpressions > 0 ? grandTotalImpressions.toLocaleString() : "—"}</td>
                <td className="table-cell text-right text-gray-700">{grandTotalClicks > 0 ? grandTotalClicks.toLocaleString() : "—"}</td>
                <td className="table-cell text-right text-gray-600">
                  {grandTotalImpressions > 0 ? `${((grandTotalClicks / grandTotalImpressions) * 100).toFixed(2)}%` : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
