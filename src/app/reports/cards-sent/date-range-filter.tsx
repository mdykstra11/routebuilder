"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { format, startOfMonth, endOfMonth, subMonths, startOfYear } from "date-fns";

interface Client {
  id: string;
  name: string;
}

interface Props {
  clients: Client[];
  currentStartDate: string;
  currentEndDate: string;
  currentClientId?: string;
  currentPreset?: string;
}

const PRESETS = [
  { label: "This Month", value: "this_month" },
  { label: "Last Month", value: "last_month" },
  { label: "Last 3 Months", value: "last_3_months" },
  { label: "Last 6 Months", value: "last_6_months" },
  { label: "Year to Date", value: "ytd" },
  { label: "Custom Range", value: "custom" },
];

function presetDates(preset: string): { startDate: string; endDate: string } {
  const today = new Date();
  switch (preset) {
    case "this_month":
      return {
        startDate: format(startOfMonth(today), "yyyy-MM-dd"),
        endDate: format(endOfMonth(today), "yyyy-MM-dd"),
      };
    case "last_month": {
      const last = subMonths(today, 1);
      return {
        startDate: format(startOfMonth(last), "yyyy-MM-dd"),
        endDate: format(endOfMonth(last), "yyyy-MM-dd"),
      };
    }
    case "last_3_months":
      return {
        startDate: format(startOfMonth(subMonths(today, 2)), "yyyy-MM-dd"),
        endDate: format(endOfMonth(today), "yyyy-MM-dd"),
      };
    case "last_6_months":
      return {
        startDate: format(startOfMonth(subMonths(today, 5)), "yyyy-MM-dd"),
        endDate: format(endOfMonth(today), "yyyy-MM-dd"),
      };
    case "ytd":
      return {
        startDate: format(startOfYear(today), "yyyy-MM-dd"),
        endDate: format(endOfMonth(today), "yyyy-MM-dd"),
      };
    default:
      return {
        startDate: format(startOfMonth(today), "yyyy-MM-dd"),
        endDate: format(endOfMonth(today), "yyyy-MM-dd"),
      };
  }
}

const input = "border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

export function DateRangeFilter({
  clients,
  currentStartDate,
  currentEndDate,
  currentClientId,
  currentPreset,
}: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [customStart, setCustomStart] = useState(currentStartDate);
  const [customEnd, setCustomEnd] = useState(currentEndDate);

  const activePreset = currentPreset ?? "this_month";

  function applyPreset(preset: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("preset", preset);
    if (preset !== "custom") {
      const { startDate, endDate } = presetDates(preset);
      params.set("startDate", startDate);
      params.set("endDate", endDate);
    }
    router.push(`/reports/cards-sent?${params.toString()}`);
  }

  function applyCustom() {
    const params = new URLSearchParams(searchParams.toString());
    params.set("preset", "custom");
    params.set("startDate", customStart);
    params.set("endDate", customEnd);
    router.push(`/reports/cards-sent?${params.toString()}`);
  }

  function updateClient(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set("clientId", value);
    else params.delete("clientId");
    router.push(`/reports/cards-sent?${params.toString()}`);
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 space-y-3">
      <div className="flex items-center gap-4 flex-wrap">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Date Range</label>
          <select
            className={input}
            value={activePreset}
            onChange={(e) => applyPreset(e.target.value)}
          >
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Client</label>
          <select
            className={input}
            value={currentClientId ?? ""}
            onChange={(e) => updateClient(e.target.value)}
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activePreset === "custom" && (
        <div className="flex items-end gap-3 pt-1 border-t border-gray-100">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Start Date</label>
            <input
              type="date"
              className={input}
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">End Date</label>
            <input
              type="date"
              className={input}
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
            />
          </div>
          <button
            onClick={applyCustom}
            className="px-4 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors"
          >
            Apply
          </button>
        </div>
      )}
    </div>
  );
}
