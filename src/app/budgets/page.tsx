import { prisma } from "@/lib/prisma";
import { calculateMonthlyClientForecast } from "@/lib/business-logic";
import { formatCurrencyExact, formatMonth } from "@/lib/utils";
import { format } from "date-fns";
import { BudgetTable } from "./budget-table";

export const dynamic = "force-dynamic";

export default async function BudgetsPage() {
  const currentMonth = format(new Date(), "yyyy-MM");

  const clients = await prisma.client.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
  });

  // Fetch current month projected spend for each client so users
  // have context when setting budgets.
  const clientsWithForecast = await Promise.all(
    clients.map(async (c) => {
      const forecast = await calculateMonthlyClientForecast(c.id, currentMonth);
      return { ...c, forecast };
    })
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Monthly Budgets</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {formatMonth(currentMonth)} — edit all clients in one place
        </p>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl px-5 py-3 text-sm text-blue-800">
        Changes save per row. Projected spend shown for context — update budgets before the month gets underway.
      </div>

      <BudgetTable clients={clientsWithForecast} />
    </div>
  );
}
