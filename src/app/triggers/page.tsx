import { prisma } from "@/lib/prisma";
import { TriggersClient } from "./triggers-client";

export const dynamic = "force-dynamic";

export default async function TriggersPage() {
  const [triggers, clients] = await Promise.all([
    prisma.serviceTrigger.findMany({
      include: {
        client: { select: { id: true, name: true } },
        zipCampaignTriggers: {
          include: {
            zipCampaign: {
              select: {
                id: true,
                city: true,
                state: true,
                campaignType: true,
                status: true,
                extensionCount: true,
                scheduledEndDate: true,
              },
            },
          },
        },
      },
      orderBy: { serviceDate: "desc" },
    }),
    prisma.client.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Service Addresses</h1>
        <p className="text-sm text-gray-500 mt-0.5">{triggers.length} total</p>
      </div>

      <TriggersClient triggers={triggers as any} clients={clients} />
    </div>
  );
}
