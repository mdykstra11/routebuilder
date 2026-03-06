"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type ActionItem = {
  id: string;
  clientId: string;
  entityType: string;
  entityId: string;
  actionType: string;
  title: string;
  description: string;
  dueDate: Date | string | null;
  status: string;
  completedAt: Date | string | null;
  notes: string | null;
  client: { id: string; name: string };
};

const ACTION_ICONS: Record<string, string> = {
  add_to_thanksio: "📬",
  create_meta_campaign: "🚀",
  start_meta_campaign: "▶️",
  stop_meta_campaign: "⏹️",
  update_meta_end_date: "📅",
  meta_already_running: "ℹ️",
};

const ACTION_COLORS: Record<string, string> = {
  add_to_thanksio: "bg-blue-50 border-blue-200",
  create_meta_campaign: "bg-green-50 border-green-200",
  start_meta_campaign: "bg-green-50 border-green-200",
  stop_meta_campaign: "bg-red-50 border-red-200",
  update_meta_end_date: "bg-yellow-50 border-yellow-200",
  meta_already_running: "bg-gray-50 border-gray-200",
};

function formatDueDate(d: Date | string | null): string {
  if (!d) return "";
  const date = new Date(d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((date.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff === 0) return "Due today";
  if (diff === 1) return "Due tomorrow";
  return `Due in ${diff}d`;
}

function dueDateClass(d: Date | string | null): string {
  if (!d) return "text-gray-400";
  const date = new Date(d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((date.getTime() - today.getTime()) / 86400000);
  if (diff < 0) return "text-red-600 font-semibold";
  if (diff <= 1) return "text-orange-600 font-semibold";
  return "text-gray-500";
}

function ActionCard({
  action,
  onMark,
}: {
  action: ActionItem;
  onMark: (id: string, status: "done" | "dismissed") => void;
}) {
  const [isPending, startTransition] = useTransition();
  const colorClass = ACTION_COLORS[action.actionType] ?? "bg-gray-50 border-gray-200";
  const icon = ACTION_ICONS[action.actionType] ?? "•";

  return (
    <div
      className={`flex items-start gap-3 border rounded-xl px-4 py-3 transition-opacity ${colorClass} ${isPending ? "opacity-50" : ""}`}
    >
      <span className="text-lg flex-none mt-0.5">{icon}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="font-semibold text-sm text-gray-900">{action.title}</span>
          {action.dueDate && (
            <span className={`text-xs ${dueDateClass(action.dueDate)}`}>
              {formatDueDate(action.dueDate)}
            </span>
          )}
        </div>
        <p className="text-sm text-gray-600 mt-0.5">{action.description}</p>
      </div>
      <div className="flex items-center gap-1.5 flex-none ml-2">
        <button
          onClick={() => startTransition(() => onMark(action.id, "done"))}
          disabled={isPending}
          className="px-3 py-1 text-xs font-semibold bg-white border border-gray-300 rounded-lg text-gray-700 hover:bg-green-50 hover:border-green-400 hover:text-green-700 transition-colors"
        >
          ✓ Done
        </button>
        <button
          onClick={() => startTransition(() => onMark(action.id, "dismissed"))}
          disabled={isPending}
          className="px-2 py-1 text-xs text-gray-400 hover:text-gray-600 transition-colors"
          title="Dismiss"
        >
          ✕
        </button>
      </div>
    </div>
  );
}

export function ActionsClient({
  actions: initialActions,
  completedActions,
}: {
  actions: ActionItem[];
  completedActions: ActionItem[];
}) {
  const router = useRouter();
  const [actions, setActions] = useState(initialActions);
  const [showCompleted, setShowCompleted] = useState(false);

  async function markAction(id: string, status: "done" | "dismissed") {
    await fetch(`/api/actions/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setActions((prev) => prev.filter((a) => a.id !== id));
    router.refresh();
  }

  // Group pending actions by client
  const byClient = actions.reduce<Record<string, { clientName: string; items: ActionItem[] }>>(
    (acc, action) => {
      const key = action.clientId;
      if (!acc[key]) acc[key] = { clientName: action.client.name, items: [] };
      acc[key].items.push(action);
      return acc;
    },
    {}
  );

  const clientGroups = Object.values(byClient).sort((a, b) =>
    a.clientName.localeCompare(b.clientName)
  );

  // Group completed actions by client
  const completedByClient = completedActions.reduce<
    Record<string, { clientName: string; items: ActionItem[] }>
  >((acc, action) => {
    const key = action.clientId;
    if (!acc[key]) acc[key] = { clientName: action.client.name, items: [] };
    acc[key].items.push(action);
    return acc;
  }, {});
  const completedGroups = Object.values(completedByClient).sort((a, b) =>
    a.clientName.localeCompare(b.clientName)
  );

  return (
    <div className="space-y-6">
      {/* Pending actions */}
      {actions.length === 0 ? (
        <div className="bg-green-50 border border-green-200 rounded-xl px-5 py-8 text-center">
          <div className="text-3xl mb-2">✅</div>
          <p className="text-sm font-semibold text-green-800">All actions complete!</p>
          <p className="text-sm text-green-600 mt-0.5">No pending items right now.</p>
        </div>
      ) : (
        clientGroups.map(({ clientName, items }) => (
          <div key={clientName} className="space-y-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-gray-900">{clientName}</h2>
              <span className="text-xs bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full font-medium">
                {items.length}
              </span>
            </div>
            <div className="space-y-2">
              {items.map((action) => (
                <ActionCard key={action.id} action={action} onMark={markAction} />
              ))}
            </div>
          </div>
        ))
      )}

      {/* Completed / dismissed toggle */}
      {completedActions.length > 0 && (
        <div>
          <button
            onClick={() => setShowCompleted((v) => !v)}
            className="text-sm text-gray-500 hover:text-gray-700 underline"
          >
            {showCompleted ? "Hide" : "Show"} completed & dismissed ({completedActions.length})
          </button>

          {showCompleted && (
            <div className="mt-3 space-y-4">
              {completedGroups.map(({ clientName, items }) => (
                <div key={clientName} className="space-y-2">
                  <h3 className="text-sm font-semibold text-gray-500">{clientName}</h3>
                  {items.map((action) => (
                    <div
                      key={action.id}
                      className="flex items-start gap-3 border border-gray-200 rounded-xl px-4 py-3 bg-white opacity-60"
                    >
                      <span className="text-lg flex-none mt-0.5">
                        {ACTION_ICONS[action.actionType] ?? "•"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-gray-700 line-through">
                            {action.title}
                          </span>
                          <span className="text-xs text-gray-400 capitalize">{action.status}</span>
                        </div>
                        <p className="text-sm text-gray-500 mt-0.5">{action.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
