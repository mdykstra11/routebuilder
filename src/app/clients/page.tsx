import { prisma } from "@/lib/prisma";
import { formatCurrencyExact, formatDate } from "@/lib/utils";
import { ClientEditForm } from "./client-edit-form";
import { ClientCreateForm } from "./client-create-form";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: {
      _count: {
        select: { serviceTriggers: true, zipCampaigns: true },
      },
    },
    // thanksioSubAccountId is auto-included as it's on the model
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Client Settings</h1>
          <p className="text-sm text-gray-500 mt-0.5">{clients.length} clients</p>
        </div>
        <ClientCreateForm />
      </div>

      <div className="space-y-6">
        {clients.map((client) => (
          <div key={client.id} className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="font-semibold text-gray-900">{client.name}</h2>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    client.active
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {client.active ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="text-xs text-gray-400">
                {client._count.serviceTriggers} triggers · {client._count.zipCampaigns} campaigns
              </div>
            </div>

            <div className="p-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-6">
                <InfoItem label="Daily Ad Budget" value={`$${client.defaultDailyAdBudget}/day`} />
                <InfoItem label="Postcard Unit Cost" value={formatCurrencyExact(client.postcardUnitCost)} />
                <InfoItem label="Monthly Postcard Budget" value={client.monthlyPostcardBudget ? formatCurrencyExact(client.monthlyPostcardBudget) : "Not set"} />
                <InfoItem label="Monthly Meta Budget" value={client.monthlyMetaBudget ? formatCurrencyExact(client.monthlyMetaBudget) : "Not set"} />
                <InfoItem label="Total Monthly Budget" value={client.totalMonthlyBudget ? formatCurrencyExact(client.totalMonthlyBudget) : "Not set"} />
                <InfoItem label="Thanks.io Sub-Account" value={client.thanksioSubAccountId ? `ID: ${client.thanksioSubAccountId}` : "Not configured"} />
                <InfoItem label="Created" value={formatDate(client.createdAt)} />
              </div>
              {client.notes && (
                <div className="text-sm text-gray-500 bg-gray-50 rounded-lg p-3 mb-4">
                  {client.notes}
                </div>
              )}
              <ClientEditForm client={client} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-gray-400 mb-0.5">{label}</div>
      <div className="text-sm font-medium text-gray-800">{value}</div>
    </div>
  );
}
