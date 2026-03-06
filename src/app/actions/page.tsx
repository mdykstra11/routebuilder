import { prisma } from "@/lib/prisma";
import { refreshCampaignStatuses } from "@/lib/business-logic";
import { ActionsClient } from "./actions-client";

export const dynamic = "force-dynamic";

export default async function ActionsPage() {
  await refreshCampaignStatuses();

  // Fetch all pending actions, grouped by client
  const actions = await prisma.actionItem.findMany({
    where: { status: "pending" },
    include: {
      client: { select: { id: true, name: true } },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  });

  // Also fetch dismissed/done for the "show completed" toggle
  const completedActions = await prisma.actionItem.findMany({
    where: { status: { in: ["done", "dismissed"] } },
    include: {
      client: { select: { id: true, name: true } },
    },
    orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
    take: 50,
  });

  const pendingCount = actions.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Actions</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {pendingCount === 0
            ? "All caught up — no pending actions."
            : `${pendingCount} pending action${pendingCount !== 1 ? "s" : ""} across all clients`}
        </p>
      </div>

      <ActionsClient actions={actions} completedActions={completedActions} />
    </div>
  );
}
