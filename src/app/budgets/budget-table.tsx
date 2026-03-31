"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatCurrencyExact } from "@/lib/utils";

interface ClientRow {
  id: string;
  name: string;
  defaultDailyAdBudget: number;
  postcardUnitCost: number;
  monthlyPostcardBudget: number | null;
  monthlyMetaBudget: number | null;
  totalMonthlyBudget: number | null;
  forecast: {
    projectedPostcardCost: number;
    projectedMetaCost: number;
    projectedTotal: number;
  };
}

interface RowState {
  defaultDailyAdBudget: string;
  postcardUnitCost: string;
  monthlyPostcardBudget: string;
  saving: boolean;
  saved: boolean;
  dirty: boolean;
}

function toStr(v: number | null): string {
  return v != null ? String(v) : "";
}

const today = new Date();
const daysInCurrentMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();

export function BudgetTable({ clients }: { clients: ClientRow[] }) {
  const router = useRouter();

  const [rows, setRows] = useState<Record<string, RowState>>(() => {
    const init: Record<string, RowState> = {};
    for (const c of clients) {
      init[c.id] = {
        defaultDailyAdBudget: toStr(c.defaultDailyAdBudget),
        postcardUnitCost: toStr(c.postcardUnitCost),
        monthlyPostcardBudget: toStr(c.monthlyPostcardBudget),
        saving: false,
        saved: false,
        dirty: false,
      };
    }
    return init;
  });

  function setField(clientId: string, field: keyof RowState, value: string) {
    setRows((prev) => ({
      ...prev,
      [clientId]: { ...prev[clientId], [field]: value, dirty: true, saved: false },
    }));
  }

  async function saveRow(clientId: string) {
    const row = rows[clientId];
    setRows((prev) => ({ ...prev, [clientId]: { ...prev[clientId], saving: true } }));

    await fetch(`/api/clients/${clientId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        defaultDailyAdBudget: Number(row.defaultDailyAdBudget) || 0,
        postcardUnitCost: Number(row.postcardUnitCost) || 0,
        monthlyPostcardBudget: row.monthlyPostcardBudget ? Number(row.monthlyPostcardBudget) : null,
        monthlyMetaBudget: row.defaultDailyAdBudget
          ? Math.round(Number(row.defaultDailyAdBudget) * daysInCurrentMonth)
          : null,
        totalMonthlyBudget: (row.monthlyPostcardBudget || row.defaultDailyAdBudget)
          ? (Number(row.monthlyPostcardBudget) || 0) + Math.round((Number(row.defaultDailyAdBudget) || 0) * daysInCurrentMonth)
          : null,
      }),
    });

    setRows((prev) => ({
      ...prev,
      [clientId]: { ...prev[clientId], saving: false, saved: true, dirty: false },
    }));
    router.refresh();
  }

  async function saveAll() {
    const dirtyIds = clients.filter((c) => rows[c.id].dirty).map((c) => c.id);
    await Promise.all(dirtyIds.map(saveRow));
  }

  const anyDirty = clients.some((c) => rows[c.id].dirty);

  return (
    <div className="space-y-4">
      {/* Save All button */}
      {anyDirty && (
        <div className="flex justify-end">
          <button
            onClick={saveAll}
            className="px-5 py-2 bg-green-600 text-white text-sm font-semibold rounded-lg hover:bg-green-700 transition-colors"
          >
            Save All Changes
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <table className="min-w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="th text-left">Client</th>
              <th className="th text-right">Proj. Postcards</th>
              <th className="th text-right">Proj. Meta</th>
              <th className="th text-right">Proj. Total</th>
              <th className="th">Daily Ad Budget</th>
              <th className="th">Postcard Unit Cost</th>
              <th className="th">Postcard Budget/mo</th>
              <th className="th">Meta Budget/mo <span className="text-gray-400 font-normal text-xs">(auto)</span></th>
              <th className="th">Total Budget/mo <span className="text-gray-400 font-normal text-xs">(auto)</span></th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {clients.map((client) => {
              const row = rows[client.id];
              return (
                <tr
                  key={client.id}
                  className={`transition-colors ${
                    row.saved
                      ? "bg-green-50"
                      : row.dirty
                      ? "bg-yellow-50"
                      : "hover:bg-gray-50"
                  }`}
                >
                  {/* Client name */}
                  <td className="table-cell">
                    <div className="font-semibold text-gray-900">{client.name}</div>
                    {row.saved && (
                      <div className="text-xs text-green-600 font-medium mt-0.5">✓ Saved</div>
                    )}
                    {row.dirty && !row.saved && (
                      <div className="text-xs text-yellow-600 font-medium mt-0.5">Unsaved</div>
                    )}
                  </td>

                  {/* Projected spend (read-only context) */}
                  <td className="table-cell text-right text-sm text-gray-600">
                    {formatCurrencyExact(client.forecast.projectedPostcardCost)}
                  </td>
                  <td className="table-cell text-right text-sm text-gray-600">
                    {formatCurrencyExact(client.forecast.projectedMetaCost)}
                  </td>
                  <td className="table-cell text-right text-sm font-medium text-gray-800">
                    {formatCurrencyExact(client.forecast.projectedTotal)}
                  </td>

                  {/* Editable fields */}
                  <td className="table-cell">
                    <div className="flex items-center gap-1">
                      <span className="text-gray-400 text-sm">$</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        className={numInput}
                        value={row.defaultDailyAdBudget}
                        onChange={(e) => setField(client.id, "defaultDailyAdBudget", e.target.value)}
                      />
                      <span className="text-gray-400 text-xs">/day</span>
                    </div>
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-1">
                      <span className="text-gray-400 text-sm">$</span>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        className={numInput}
                        value={row.postcardUnitCost}
                        onChange={(e) => setField(client.id, "postcardUnitCost", e.target.value)}
                      />
                    </div>
                  </td>
                  <td className="table-cell">
                    <div className="flex items-center gap-1">
                      <span className="text-gray-400 text-sm">$</span>
                      <input
                        type="number"
                        min={0}
                        placeholder="—"
                        className={numInput}
                        value={row.monthlyPostcardBudget}
                        onChange={(e) => setField(client.id, "monthlyPostcardBudget", e.target.value)}
                      />
                    </div>
                  </td>
                  <td className="table-cell text-right">
                    {row.defaultDailyAdBudget ? (
                      <span className="text-sm font-medium text-gray-800">
                        ${Math.round((Number(row.defaultDailyAdBudget) || 0) * daysInCurrentMonth).toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-gray-400 text-sm">—</span>
                    )}
                  </td>
                  <td className="table-cell text-right">
                    {(row.monthlyPostcardBudget || row.defaultDailyAdBudget) ? (
                      <span className="text-sm font-medium text-gray-800">
                        ${((Number(row.monthlyPostcardBudget) || 0) + Math.round((Number(row.defaultDailyAdBudget) || 0) * daysInCurrentMonth)).toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-gray-400 text-sm">—</span>
                    )}
                  </td>

                  {/* Save row button */}
                  <td className="table-cell">
                    <button
                      onClick={() => saveRow(client.id)}
                      disabled={row.saving || !row.dirty}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        row.saving
                          ? "bg-gray-100 text-gray-400"
                          : row.dirty
                          ? "bg-blue-600 text-white hover:bg-blue-700"
                          : "bg-gray-100 text-gray-300 cursor-default"
                      }`}
                    >
                      {row.saving ? "Saving…" : "Save"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-400">
        Projected spend is read-only — it updates automatically as triggers and campaigns are added.
        Leave budget fields blank to remove a budget limit.
      </p>
    </div>
  );
}

const numInput =
  "w-20 border border-gray-300 rounded-md px-2 py-1 text-sm text-right focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white";
