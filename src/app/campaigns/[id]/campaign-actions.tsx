"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const statusTransitions: Record<string, { label: string; newStatus: string; color: string }[]> = {
  scheduled: [{ label: "Mark Active", newStatus: "active", color: "bg-green-600 hover:bg-green-700" }],
  active: [
    { label: "Pause", newStatus: "paused", color: "bg-yellow-600 hover:bg-yellow-700" },
    { label: "Complete", newStatus: "completed", color: "bg-gray-600 hover:bg-gray-700" },
  ],
  paused: [
    { label: "Resume", newStatus: "active", color: "bg-green-600 hover:bg-green-700" },
    { label: "Complete", newStatus: "completed", color: "bg-gray-600 hover:bg-gray-700" },
  ],
  completed: [],
};

export function CampaignActions({
  campaignId,
  currentStatus,
}: {
  campaignId: string;
  currentStatus: string;
}) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const transitions = statusTransitions[currentStatus] ?? [];

  async function updateStatus(newStatus: string) {
    setLoading(true);
    await fetch(`/api/campaigns/${campaignId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    setLoading(false);
    router.refresh();
  }

  if (transitions.length === 0) return null;

  return (
    <div className="flex gap-2">
      {transitions.map((t) => (
        <button
          key={t.newStatus}
          onClick={() => updateStatus(t.newStatus)}
          disabled={loading}
          className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors disabled:opacity-50 ${t.color}`}
        >
          {loading ? "..." : t.label}
        </button>
      ))}
    </div>
  );
}
