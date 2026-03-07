"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AddTriggerModal } from "@/components/triggers/add-trigger-modal";
import { StatusBadge } from "@/components/ui/badge";

type ZipCampaign = {
  id: string;
  city: string;
  state: string;
  campaignType: string;
  status: string;
  extensionCount: number;
  scheduledEndDate: string;
};

type Trigger = {
  id: string;
  serviceDate: string;
  address1: string;
  address2: string | null;
  city: string;
  state: string;
  zipCode: string;
  campaignType: string | null;
  thanksioListId: string | null;
  thanksioListName: string | null;
  postcard1DeliveryDate: string;
  postcard2DeliveryDate: string;
  postcard3DeliveryDate: string;
  totalPostcards: number;
  estimatedPostcardCost: number;
  status: string;
  client: { id: string; name: string };
  zipCampaignTriggers: { causedExtension: boolean; zipCampaign: ZipCampaign }[];
};

type Client = { id: string; name: string };

type SortKey = "serviceDate" | "client" | "zipCode" | "campaignType";
type SortDir = "asc" | "desc";
type GroupKey = "none" | "client" | "city" | "campaignType";

function fmt(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

function fmtCurrency(n: number) {
  return "$" + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <span className="ml-1 text-gray-300">↕</span>;
  return <span className="ml-1 text-blue-500">{sortDir === "asc" ? "↑" : "↓"}</span>;
}

const STATUSES = ["pending", "linked", "completed", "cancelled"];

export function TriggersClient({
  triggers: initialTriggers,
  clients,
}: {
  triggers: Trigger[];
  clients: Client[];
}) {
  const router = useRouter();
  const [showModal, setShowModal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    setDeletingId(id);
    setConfirmDeleteId(null);
    try {
      const res = await fetch(`/api/triggers/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      router.refresh();
    } catch {
      alert("Failed to delete address. Please try again.");
    } finally {
      setDeletingId(null);
    }
  }

  // Filters
  const [filterClient, setFilterClient] = useState("all");
  const [filterList, setFilterList] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  const uniqueListNames = useMemo(() => {
    const names = new Set<string>();
    for (const t of initialTriggers) {
      if (t.thanksioListName) names.add(t.thanksioListName);
    }
    return Array.from(names).sort();
  }, [initialTriggers]);

  // Sort
  const [sortKey, setSortKey] = useState<SortKey>("serviceDate");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Group
  const [groupBy, setGroupBy] = useState<GroupKey>("none");

  function handleSort(col: SortKey) {
    if (col === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col);
      setSortDir("asc");
    }
  }

  function handleSaved() {
    setShowModal(false);
    router.refresh();
  }

  const filtered = useMemo(() => {
    return initialTriggers.filter((t) => {
      if (filterClient !== "all" && t.client.id !== filterClient) return false;
      if (filterList !== "all" && t.thanksioListName !== filterList) return false;
      if (filterStatus !== "all" && t.status !== filterStatus) return false;
      return true;
    });
  }, [initialTriggers, filterClient, filterList, filterStatus]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let av: string, bv: string;
      if (sortKey === "serviceDate") {
        av = a.serviceDate;
        bv = b.serviceDate;
      } else if (sortKey === "client") {
        av = a.client.name;
        bv = b.client.name;
      } else if (sortKey === "zipCode") {
        av = a.zipCode;
        bv = b.zipCode;
      } else {
        av = a.thanksioListName ?? a.campaignType ?? "";
        bv = b.thanksioListName ?? b.campaignType ?? "";
      }
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortKey, sortDir]);

  // Build groups
  const groups = useMemo(() => {
    if (groupBy === "none") return [{ label: null, rows: sorted }];
    const map = new Map<string, Trigger[]>();
    for (const t of sorted) {
      const key =
        groupBy === "client" ? t.client.name :
        groupBy === "city" ? `${t.city}, ${t.state}` :
        (t.thanksioListName ?? t.campaignType ?? "Unknown");
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [sorted, groupBy]);

  const activeFilters =
    (filterClient !== "all" ? 1 : 0) +
    (filterList !== "all" ? 1 : 0) +
    (filterStatus !== "all" ? 1 : 0);

  const selectCls = "text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  function SortableTh({ col, label }: { col: SortKey; label: string }) {
    return (
      <th
        className="th cursor-pointer select-none hover:text-gray-900"
        onClick={() => handleSort(col)}
      >
        {label}
        <SortIcon col={col} sortKey={sortKey} sortDir={sortDir} />
      </th>
    );
  }

  return (
    <>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap flex-1">
          <select value={filterClient} onChange={(e) => setFilterClient(e.target.value)} className={selectCls}>
            <option value="all">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          <select value={filterList} onChange={(e) => setFilterList(e.target.value)} className={selectCls}>
            <option value="all">All lists</option>
            {uniqueListNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>

          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className={selectCls}>
            <option value="all">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize">{s}</option>
            ))}
          </select>

          {activeFilters > 0 && (
            <button
              onClick={() => { setFilterClient("all"); setFilterList("all"); setFilterStatus("all"); }}
              className="text-xs text-gray-500 hover:text-gray-700 underline"
            >
              Clear filters
            </button>
          )}

          <span className="text-sm text-gray-400 ml-1">
            {sorted.length} of {initialTriggers.length}
          </span>
        </div>

        {/* Group by */}
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">Group:</span>
          <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupKey)} className={selectCls}>
            <option value="none">None</option>
            <option value="client">Client</option>
            <option value="city">City</option>
            <option value="campaignType">Type</option>
          </select>
        </div>

        {/* Add button */}
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          + Add Service Address
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead>
              <tr>
                <SortableTh col="client" label="Client" />
                <SortableTh col="serviceDate" label="Service Date" />
                <th className="th">Address</th>
                <SortableTh col="zipCode" label="ZIP" />
                <SortableTh col="campaignType" label="Mailing List" />
                <th className="th">PC 1</th>
                <th className="th">PC 2</th>
                <th className="th">PC 3</th>
                <th className="th">Postcards</th>
                <th className="th">Cost</th>
                <th className="th">Campaign</th>
                <th className="th">Status</th>
                <th className="th w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={13} className="table-cell text-center text-gray-400 py-10">
                    {activeFilters > 0
                      ? "No service addresses match the current filters."
                      : "No service addresses yet. Add your first one above."}
                  </td>
                </tr>
              )}

              {groups.map(({ label, rows }) => (
                <React.Fragment key={label ?? "__ungrouped__"}>
                  {label !== null && (
                    <tr key={`group-${label}`} className="bg-gray-50 border-t-2 border-gray-200">
                      <td colSpan={13} className="px-4 py-2 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                        {label}
                        <span className="ml-2 font-normal normal-case text-gray-400">({rows.length})</span>
                      </td>
                    </tr>
                  )}
                  {rows.map((t) => {
                    const linkedCampaign = t.zipCampaignTriggers[0]?.zipCampaign;
                    const causedExtension = t.zipCampaignTriggers[0]?.causedExtension;
                    return (
                      <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                        <td className="table-cell font-medium text-gray-800">{t.client.name}</td>
                        <td className="table-cell text-gray-700">{fmt(t.serviceDate)}</td>
                        <td className="table-cell text-gray-700 max-w-xs">
                          <div className="truncate">{t.address1}</div>
                          {t.address2 && <div className="text-xs text-gray-400 truncate">{t.address2}</div>}
                          <div className="text-xs text-gray-400">{t.city}, {t.state}</div>
                        </td>
                        <td className="table-cell text-gray-700 font-mono">{t.zipCode}</td>
                        <td className="table-cell">
                          <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full font-medium">
                            {t.thanksioListName ?? t.campaignType ?? "—"}
                          </span>
                        </td>
                        <td className="table-cell text-xs text-gray-600">{fmt(t.postcard1DeliveryDate)}</td>
                        <td className="table-cell text-xs text-gray-600">{fmt(t.postcard2DeliveryDate)}</td>
                        <td className="table-cell text-xs text-gray-600">{fmt(t.postcard3DeliveryDate)}</td>
                        <td className="table-cell text-center text-gray-700">{t.totalPostcards}</td>
                        <td className="table-cell text-gray-700">{fmtCurrency(t.estimatedPostcardCost)}</td>
                        <td className="table-cell">
                          {linkedCampaign ? (
                            <div className="space-y-1">
                              <Link
                                href={`/campaigns/${linkedCampaign.id}`}
                                className="text-xs text-blue-600 hover:underline"
                              >
                                {linkedCampaign.city}, {linkedCampaign.state}
                              </Link>
                              <div className="flex gap-1 flex-wrap">
                                <StatusBadge status={linkedCampaign.status} />
                                {causedExtension && (
                                  <span className="text-xs px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded-full font-semibold">
                                    ↑ extended
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-gray-400 text-xs">—</span>
                          )}
                        </td>
                        <td className="table-cell">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="table-cell text-right pr-3">
                          {confirmDeleteId === t.id ? (
                            <span className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleDelete(t.id)}
                                className="text-xs px-2 py-1 bg-red-600 text-white rounded hover:bg-red-700"
                              >
                                {deletingId === t.id ? "…" : "Yes, delete"}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-xs px-2 py-1 text-gray-500 hover:text-gray-700"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(t.id)}
                              disabled={deletingId === t.id}
                              className="text-gray-300 hover:text-red-400 transition-colors disabled:opacity-40"
                              title="Delete address"
                            >
                              🗑
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <AddTriggerModal
          clients={clients}
          onClose={() => setShowModal(false)}
          onSaved={handleSaved}
        />
      )}
    </>
  );
}
