"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

interface Client {
  id: string;
  name: string;
}

interface Props {
  clients: Client[];
  currentMonth: string;
  currentClientId?: string;
  csvData: string;
  csvFilename: string;
}

export function ReportsFilters({ clients, currentMonth, currentClientId, csvData, csvFilename }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function update(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    router.push(`/reports?${params.toString()}`);
  }

  function downloadCsv() {
    const blob = new Blob([csvData], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFilename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
      <div className="flex items-center gap-4 flex-wrap">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Month</label>
          <input
            type="month"
            className={input}
            value={currentMonth}
            onChange={(e) => update("month", e.target.value)}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Client</label>
          <select
            className={input}
            value={currentClientId ?? ""}
            onChange={(e) => update("clientId", e.target.value)}
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="ml-auto pt-5">
          <button
            onClick={downloadCsv}
            className="px-4 py-2 text-sm border border-gray-200 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
          >
            ↓ Export CSV
          </button>
        </div>
      </div>
    </div>
  );
}

const input = "border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
