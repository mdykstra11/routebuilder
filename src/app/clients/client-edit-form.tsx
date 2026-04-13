"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

interface Client {
  id: string;
  name: string;
  active: boolean;
  defaultDailyAdBudget: number;
  postcardUnitCost: number;
  monthlyPostcardBudget: number | null;
  monthlyMetaBudget: number | null;
  totalMonthlyBudget: number | null;
  notes: string | null;
  thanksioSubAccountId: string | null;
}

interface SubAccount {
  id: string;
  name: string;
}

interface ThanksioList {
  id: string;
  name: string;
}

interface MailingListConfig {
  id: string;
  thanksioListId: string;
  thanksioListName: string;
  neighborsCount: number;
  postcardCountPerNeighbor: number;
  costPerCard: number;
  metaCampaignName: string | null;
  metaAdSetName: string | null;
  impressions: number;
  clicks: number;
}

export function ClientEditForm({ client }: { client: Client }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: client.name,
    active: client.active,
    defaultDailyAdBudget: String(client.defaultDailyAdBudget),
    postcardUnitCost: String(client.postcardUnitCost),
    monthlyPostcardBudget: client.monthlyPostcardBudget != null ? String(client.monthlyPostcardBudget) : "",
    monthlyMetaBudget: client.monthlyMetaBudget != null ? String(client.monthlyMetaBudget) : "",
    totalMonthlyBudget: client.totalMonthlyBudget != null ? String(client.totalMonthlyBudget) : "",
    notes: client.notes ?? "",
    thanksioSubAccountId: client.thanksioSubAccountId ?? "",
  });

  const [subAccounts, setSubAccounts] = useState<SubAccount[]>([]);
  const [subAccountsLoading, setSubAccountsLoading] = useState(false);
  const [subAccountsError, setSubAccountsError] = useState<string | null>(null);

  // Mailing list configs already saved for this client
  const [listConfigs, setListConfigs] = useState<MailingListConfig[]>([]);
  const [listConfigsLoading, setListConfigsLoading] = useState(false);

  // Available Thanks.io lists for the selected sub-account
  const [availableLists, setAvailableLists] = useState<ThanksioList[]>([]);
  const [availableListsLoading, setAvailableListsLoading] = useState(false);

  // "Add list" inline form
  const [addingList, setAddingList] = useState(false);
  const [newList, setNewList] = useState({
    thanksioListId: "",
    thanksioListName: "",
    neighborsCount: "15",
    postcardCountPerNeighbor: "3",
    costPerCard: "0.75",
  });
  const [addListError, setAddListError] = useState<string | null>(null);

  // Inline editing state for existing list configs
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editListForm, setEditListForm] = useState<{
    metaCampaignName: string;
    metaAdSetName: string;
    impressions: string;
    clicks: string;
  }>({ metaCampaignName: "", metaAdSetName: "", impressions: "0", clicks: "0" });

  const router = useRouter();

  function set(field: string, value: string | boolean) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function loadSubAccounts() {
    setSubAccountsLoading(true);
    setSubAccountsError(null);
    try {
      const res = await fetch("/api/thanksio/sub-accounts");
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setSubAccounts(await res.json());
    } catch (e) {
      setSubAccountsError(e instanceof Error ? e.message : "Failed to load sub-accounts");
    } finally {
      setSubAccountsLoading(false);
    }
  }

  async function loadListConfigs() {
    setListConfigsLoading(true);
    try {
      const res = await fetch(`/api/clients/${client.id}/mailing-lists`);
      if (res.ok) setListConfigs(await res.json());
    } finally {
      setListConfigsLoading(false);
    }
  }

  async function loadAvailableLists(subAccountId: string) {
    if (!subAccountId) { setAvailableLists([]); return; }
    setAvailableListsLoading(true);
    try {
      const res = await fetch(`/api/thanksio/lists?subAccountId=${subAccountId}`);
      if (res.ok) setAvailableLists(await res.json());
    } finally {
      setAvailableListsLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      loadSubAccounts();
      loadListConfigs();
      if (form.thanksioSubAccountId) loadAvailableLists(form.thanksioSubAccountId);
    }
  }, [open]);

  // Reload available lists when sub-account changes
  useEffect(() => {
    if (open) loadAvailableLists(form.thanksioSubAccountId);
  }, [form.thanksioSubAccountId]);

  async function handleSave() {
    setSaving(true);
    await fetch(`/api/clients/${client.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        defaultDailyAdBudget: Number(form.defaultDailyAdBudget),
        postcardUnitCost: Number(form.postcardUnitCost),
        monthlyPostcardBudget: form.monthlyPostcardBudget ? Number(form.monthlyPostcardBudget) : null,
        monthlyMetaBudget: form.monthlyMetaBudget ? Number(form.monthlyMetaBudget) : null,
        totalMonthlyBudget: form.totalMonthlyBudget ? Number(form.totalMonthlyBudget) : null,
        thanksioSubAccountId: form.thanksioSubAccountId || null,
      }),
    });
    setSaving(false);
    setOpen(false);
    router.refresh();
  }

  async function handleAddList() {
    setAddListError(null);
    if (!newList.thanksioListId) { setAddListError("Select a mailing list."); return; }
    const res = await fetch(`/api/clients/${client.id}/mailing-lists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        thanksioListId: newList.thanksioListId,
        thanksioListName: newList.thanksioListName,
        neighborsCount: Number(newList.neighborsCount),
        postcardCountPerNeighbor: Number(newList.postcardCountPerNeighbor),
        costPerCard: Number(newList.costPerCard),
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setAddListError(data.error || "Failed to add list");
      return;
    }
    setAddingList(false);
    setNewList({ thanksioListId: "", thanksioListName: "", neighborsCount: "15", postcardCountPerNeighbor: "3", costPerCard: "0.75" });
    await loadListConfigs();
  }

  function startEditList(cfg: MailingListConfig) {
    setEditingListId(cfg.id);
    setEditListForm({
      metaCampaignName: cfg.metaCampaignName ?? "",
      metaAdSetName: cfg.metaAdSetName ?? "",
      impressions: String(cfg.impressions),
      clicks: String(cfg.clicks),
    });
  }

  async function handleSaveListEdit(configId: string) {
    await fetch(`/api/clients/${client.id}/mailing-lists/${configId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        metaCampaignName: editListForm.metaCampaignName || null,
        metaAdSetName: editListForm.metaAdSetName || null,
        impressions: Number(editListForm.impressions) || 0,
        clicks: Number(editListForm.clicks) || 0,
      }),
    });
    setEditingListId(null);
    await loadListConfigs();
  }

  async function handleRemoveList(configId: string) {
    if (!confirm("Remove this mailing list from this client?")) return;
    await fetch(`/api/clients/${client.id}/mailing-lists/${configId}`, { method: "DELETE" });
    await loadListConfigs();
  }

  // Lists not yet configured for this client
  const unconfiguredLists = availableLists.filter(
    (l) => !listConfigs.some((c) => c.thanksioListId === l.id)
  );

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="text-sm text-blue-600 hover:underline">
        Edit Settings
      </button>
    );
  }

  return (
    <div className="border border-blue-200 rounded-xl p-5 bg-blue-50 space-y-4">
      <div className="text-sm font-semibold text-blue-800 mb-2">Editing: {client.name}</div>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Client Name">
          <input className={input} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Status">
          <select className={input} value={form.active ? "true" : "false"} onChange={(e) => set("active", e.target.value === "true")}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </Field>
        <Field label="Default Daily Ad Budget ($)">
          <input className={input} type="number" min={0} step={0.01} value={form.defaultDailyAdBudget} onChange={(e) => set("defaultDailyAdBudget", e.target.value)} />
        </Field>
        <Field label="Monthly Postcard Budget ($)">
          <input className={input} type="number" min={0} placeholder="No limit" value={form.monthlyPostcardBudget} onChange={(e) => set("monthlyPostcardBudget", e.target.value)} />
        </Field>
        <Field label="Monthly Meta Budget ($)">
          <input className={input} type="number" min={0} placeholder="No limit" value={form.monthlyMetaBudget} onChange={(e) => set("monthlyMetaBudget", e.target.value)} />
        </Field>
        <Field label="Total Monthly Budget ($)">
          <input className={input} type="number" min={0} placeholder="No limit" value={form.totalMonthlyBudget} onChange={(e) => set("totalMonthlyBudget", e.target.value)} />
        </Field>
      </div>

      <Field label="Notes">
        <textarea className={input} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>

      {/* Thanks.io Integration */}
      <div className="border-t border-blue-200 pt-4 space-y-4">
        <div className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Thanks.io Integration</div>

        {/* Sub-Account */}
        {subAccountsLoading && <p className="text-sm text-gray-500">Loading sub-accounts...</p>}
        {subAccountsError && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center justify-between">
            <span>{subAccountsError}</span>
            <button onClick={loadSubAccounts} className="ml-3 underline text-red-700 text-xs">Retry</button>
          </div>
        )}
        {!subAccountsLoading && !subAccountsError && (
          <Field label="Sub-Account">
            {subAccounts.length === 0 ? (
              <p className="text-sm text-gray-400 italic">No sub-accounts found. Set your Thanks.io API key in Settings.</p>
            ) : (
              <select className={input} value={form.thanksioSubAccountId} onChange={(e) => set("thanksioSubAccountId", e.target.value)}>
                <option value="">— None —</option>
                {subAccounts.map((sa) => (
                  <option key={sa.id} value={sa.id}>{sa.name}</option>
                ))}
              </select>
            )}
          </Field>
        )}

        {/* Mailing List Configs */}
        {form.thanksioSubAccountId && (
          <div>
            <div className="text-xs font-medium text-gray-600 mb-2">Mailing Lists</div>

            {listConfigsLoading && <p className="text-sm text-gray-400">Loading...</p>}

            {!listConfigsLoading && (
              <div className="space-y-2">
                {listConfigs.map((cfg) => (
                  <div key={cfg.id} className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                    <div className="px-4 py-3 flex items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-gray-800 truncate">{cfg.thanksioListName}</div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          {cfg.neighborsCount} neighbors · {cfg.postcardCountPerNeighbor} cards/neighbor · ${cfg.costPerCard.toFixed(2)}/card
                          <span className="ml-2 text-gray-400">
                            = {cfg.neighborsCount * cfg.postcardCountPerNeighbor} total · ${(cfg.neighborsCount * cfg.postcardCountPerNeighbor * cfg.costPerCard).toFixed(2)}
                          </span>
                        </div>
                        {(cfg.metaCampaignName || cfg.metaAdSetName) && (
                          <div className="text-xs text-blue-600 mt-0.5">
                            Meta: {[cfg.metaCampaignName, cfg.metaAdSetName].filter(Boolean).join(" / ")}
                            {(cfg.impressions > 0 || cfg.clicks > 0) && (
                              <span className="ml-2 text-gray-500">
                                {cfg.impressions.toLocaleString()} impressions · {cfg.clicks.toLocaleString()} clicks
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => editingListId === cfg.id ? setEditingListId(null) : startEditList(cfg)}
                          className="text-xs text-blue-600 hover:text-blue-800"
                        >
                          {editingListId === cfg.id ? "Cancel" : "Edit Meta"}
                        </button>
                        <button
                          onClick={() => handleRemoveList(cfg.id)}
                          className="text-xs text-red-500 hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    {editingListId === cfg.id && (
                      <div className="border-t border-gray-100 px-4 py-3 bg-gray-50 space-y-3">
                        <div className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Meta Ad Connection</div>
                        <div className="grid grid-cols-2 gap-3">
                          <Field label="Meta Campaign Name">
                            <input
                              className={input}
                              value={editListForm.metaCampaignName}
                              onChange={(e) => setEditListForm((f) => ({ ...f, metaCampaignName: e.target.value }))}
                              placeholder="e.g. Pest Control - Spring"
                            />
                          </Field>
                          <Field label="Meta Ad Set Name">
                            <input
                              className={input}
                              value={editListForm.metaAdSetName}
                              onChange={(e) => setEditListForm((f) => ({ ...f, metaAdSetName: e.target.value }))}
                              placeholder="e.g. Retargeting - Zip 90210"
                            />
                          </Field>
                          <Field label="Impressions">
                            <input
                              className={input}
                              type="number"
                              min={0}
                              value={editListForm.impressions}
                              onChange={(e) => setEditListForm((f) => ({ ...f, impressions: e.target.value }))}
                            />
                          </Field>
                          <Field label="Clicks">
                            <input
                              className={input}
                              type="number"
                              min={0}
                              value={editListForm.clicks}
                              onChange={(e) => setEditListForm((f) => ({ ...f, clicks: e.target.value }))}
                            />
                          </Field>
                        </div>
                        <button
                          onClick={() => handleSaveListEdit(cfg.id)}
                          className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {/* Add list form */}
                {addingList ? (
                  <div className="bg-white border border-blue-200 rounded-lg p-4 space-y-3">
                    {addListError && (
                      <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">{addListError}</div>
                    )}
                    <Field label="Mailing List">
                      {availableListsLoading ? (
                        <p className="text-sm text-gray-400">Loading lists...</p>
                      ) : unconfiguredLists.length === 0 ? (
                        <p className="text-sm text-gray-400 italic">All available lists are already configured.</p>
                      ) : (
                        <select
                          className={input}
                          value={newList.thanksioListId}
                          onChange={(e) => {
                            const selected = availableLists.find((l) => l.id === e.target.value);
                            setNewList((n) => ({ ...n, thanksioListId: e.target.value, thanksioListName: selected?.name ?? "" }));
                          }}
                        >
                          <option value="">— Select a list —</option>
                          {unconfiguredLists.map((l) => (
                            <option key={l.id} value={l.id}>{l.name}</option>
                          ))}
                        </select>
                      )}
                    </Field>
                    <div className="grid grid-cols-3 gap-3">
                      <Field label="Neighbors">
                        <input className={input} type="number" min={1} value={newList.neighborsCount}
                          onChange={(e) => setNewList((n) => ({ ...n, neighborsCount: e.target.value }))} />
                      </Field>
                      <Field label="Cards / Neighbor">
                        <input className={input} type="number" min={1} value={newList.postcardCountPerNeighbor}
                          onChange={(e) => setNewList((n) => ({ ...n, postcardCountPerNeighbor: e.target.value }))} />
                      </Field>
                      <Field label="Cost / Card ($)">
                        <input className={input} type="number" min={0} step={0.01} value={newList.costPerCard}
                          onChange={(e) => setNewList((n) => ({ ...n, costPerCard: e.target.value }))} />
                      </Field>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleAddList} className="px-3 py-1.5 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                        Add List
                      </button>
                      <button onClick={() => { setAddingList(false); setAddListError(null); }} className="px-3 py-1.5 text-xs text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setAddingList(true)}
                    className="w-full text-sm text-blue-600 border border-dashed border-blue-300 rounded-lg py-2 hover:bg-blue-50"
                  >
                    + Add Mailing List
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex gap-2 pt-2 border-t border-blue-200">
        <button
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
        <button
          onClick={() => setOpen(false)}
          className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

const input = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
      {children}
    </div>
  );
}
