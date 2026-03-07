"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Modal } from "@/components/ui/modal";
import { formatDate } from "@/lib/utils";

interface Client {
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
}

interface AddressEntry {
  address1: string;
  address2: string;
  city: string;
  state: string;
  zipCode: string;
}

interface AddTriggerModalProps {
  clients: Client[];
  onClose: () => void;
  onSaved: () => void;
}

// US state name → abbreviation
const STATE_ABBR: Record<string, string> = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS",
  Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH",
  "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC",
  "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA",
  "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN",
  Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA",
  "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY",
};

interface NominatimResult {
  display_name: string;
  address: {
    house_number?: string;
    road?: string;
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    state?: string;
    postcode?: string;
  };
}

function AddressAutocompleteInput({
  value,
  onChange,
  onSelect,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onSelect: (addr: { address1: string; city: string; state: string; zipCode: string }) => void;
  className?: string;
}) {
  const [suggestions, setSuggestions] = useState<NominatimResult[]>([]);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  function handleChange(v: string) {
    onChange(v);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (v.length < 5) { setSuggestions([]); setOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(v)}&format=json&addressdetails=1&limit=5&countrycodes=us`;
        const res = await fetch(url, { headers: { "Accept-Language": "en" } });
        const data: NominatimResult[] = await res.json();
        const filtered = data.filter((r) => r.address?.road);
        setSuggestions(filtered);
        setOpen(filtered.length > 0);
      } catch { /* skip on network error */ }
    }, 500);
  }

  function handleSelect(r: NominatimResult) {
    const a = r.address;
    const address1 = [a.house_number, a.road].filter(Boolean).join(" ");
    const city = a.city ?? a.town ?? a.suburb ?? a.village ?? "";
    const stateFull = a.state ?? "";
    const state = STATE_ABBR[stateFull] ?? stateFull.slice(0, 2).toUpperCase();
    const zipCode = a.postcode ?? "";
    onChange(address1);
    onSelect({ address1, city, state, zipCode });
    setSuggestions([]);
    setOpen(false);
  }

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <input
        type="text"
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Street address"
        className={className}
        autoComplete="off"
        onFocus={() => suggestions.length > 0 && setOpen(true)}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto text-sm">
          {suggestions.map((r, i) => {
            const a = r.address;
            const line1 = [a.house_number, a.road].filter(Boolean).join(" ");
            const city = a.city ?? a.town ?? a.suburb ?? a.village ?? "";
            const state = STATE_ABBR[a.state ?? ""] ?? a.state ?? "";
            const zip = a.postcode ?? "";
            return (
              <li
                key={i}
                onMouseDown={() => handleSelect(r)}
                className="px-4 py-2.5 hover:bg-blue-50 cursor-pointer border-b border-gray-100 last:border-0"
              >
                <div className="font-medium text-gray-800">{line1 || city}</div>
                <div className="text-xs text-gray-500">{[city, state, zip].filter(Boolean).join(", ")}</div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// Today's date as YYYY-MM-DD (local time)
function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function emptyRow(): AddressEntry {
  return { address1: "", address2: "", city: "", state: "FL", zipCode: "" };
}

export function AddTriggerModal({ clients, onClose, onSaved }: AddTriggerModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared fields
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [selectedListId, setSelectedListId] = useState("");
  const [notes, setNotes] = useState("");

  // Entered date defaults to today, not shown in form
  const enteredDate = todayString();

  // Client data
  const [clientSubAccountId, setClientSubAccountId] = useState<string | null>(null);
  const [listConfigs, setListConfigs] = useState<MailingListConfig[]>([]);
  const [listConfigsLoading, setListConfigsLoading] = useState(false);

  const selectedListConfig = listConfigs.find((c) => c.thanksioListId === selectedListId) ?? null;

  // Multiple address rows shown simultaneously
  const [rows, setRows] = useState<AddressEntry[]>([emptyRow()]);

  function updateRow(i: number, field: keyof AddressEntry, value: string) {
    setRows((prev) => prev.map((r, j) => j === i ? { ...r, [field]: value } : r));
  }

  const handleSelectAddress = useCallback((i: number) => (addr: { address1: string; city: string; state: string; zipCode: string }) => {
    setRows((prev) => prev.map((r, j) => j === i ? { ...r, ...addr } : r));
  }, []);

  function addRow() {
    setRows((prev) => [...prev, emptyRow()]);
  }

  function removeRow(i: number) {
    setRows((prev) => prev.length === 1 ? [emptyRow()] : prev.filter((_, j) => j !== i));
  }

  // Fetch client info + list configs when client changes
  useEffect(() => {
    if (!clientId) return;
    setListConfigs([]);
    setSelectedListId("");
    setListConfigsLoading(true);

    fetch(`/api/clients/${clientId}`)
      .then((r) => r.json())
      .then((c) => {
        setClientSubAccountId(c.thanksioSubAccountId ?? null);
        return fetch(`/api/clients/${clientId}/mailing-lists`);
      })
      .then((r) => r.json())
      .then((configs: MailingListConfig[]) => {
        setListConfigs(configs);
        if (configs.length === 1) setSelectedListId(configs[0].thanksioListId);
      })
      .catch(() => {})
      .finally(() => setListConfigsLoading(false));
  }, [clientId]);

  // Auto-calculated dates based on today
  const computedDates = (() => {
    const svc = new Date(enteredDate + "T12:00:00");
    const add = (d: number) => { const dt = new Date(svc); dt.setDate(dt.getDate() + d); return formatDate(dt); };
    return { order: formatDate(svc), delivery1: add(7), delivery2: add(14), delivery3: add(21), end: add(28) };
  })();

  // Valid rows = at least address1 + zipCode filled
  const validRows = rows.filter((r) => r.address1.trim() && r.zipCode.trim());

  async function handleSave() {
    setError(null);
    if (!clientId || !selectedListId) {
      setError("Select a client and mailing list.");
      return;
    }
    if (validRows.length === 0) {
      setError("Enter at least one address with a street and ZIP code.");
      return;
    }

    const selectedList = listConfigs.find((c) => c.thanksioListId === selectedListId);
    if (!selectedList) { setError("Selected list config not found."); return; }

    setSaving(true);
    try {
      const results = await Promise.all(
        validRows.map((addr) =>
          fetch("/api/triggers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientId,
              serviceDate: enteredDate,
              address1: addr.address1,
              address2: addr.address2 || null,
              city: addr.city,
              state: addr.state,
              zipCode: addr.zipCode,
              thanksioListId: selectedList.thanksioListId,
              thanksioListName: selectedList.thanksioListName,
              neighborsCount: selectedList.neighborsCount,
              postcardCountPerNeighbor: selectedList.postcardCountPerNeighbor,
              notes: notes || null,
            }),
          }).then(async (r) => {
            if (!r.ok) throw new Error("Save failed");
            return r.json() as Promise<{ thanksio?: { success: boolean; error: string | null } }>;
          })
        )
      );

      // Check if any Thanks.io calls failed
      const thanksioFailures = results.filter((r) => r.thanksio && !r.thanksio.success);
      if (thanksioFailures.length > 0) {
        const firstErr = thanksioFailures[0].thanksio?.error ?? "Unknown error";
        // Addresses were saved to DB — just warn about Thanks.io
        setError(`Addresses saved, but Thanks.io sync failed: ${firstErr}`);
        setSaving(false);
        // Still refresh the list
        onSaved();
        return;
      }

      onSaved();
    } catch {
      setError("One or more addresses failed to save. Please try again.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Add Service Addresses" onClose={onClose} extraWide>
      {saving && (
        <div className="py-16 text-center text-gray-500">
          <div className="text-3xl mb-3 animate-pulse">⟳</div>
          <div>Saving {validRows.length} address{validRows.length !== 1 ? "es" : ""} and syncing to Thanks.io...</div>
        </div>
      )}

      {!saving && (
        <div className="space-y-5">
          {error && (
            <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>
          )}

          {/* Client + Mailing List on one row */}
          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Client <span className="text-red-500">*</span>
              </label>
              <select className={inp} value={clientId} onChange={(e) => setClientId(e.target.value)}>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Mailing List <span className="text-red-500">*</span>
              </label>
              {listConfigsLoading && <p className="text-sm text-gray-400 italic mt-2">Loading lists...</p>}
              {!listConfigsLoading && listConfigs.length === 0 && (
                <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {clientSubAccountId
                    ? "No mailing lists configured. Add them in Client Settings."
                    : "No Thanks.io sub-account set. Configure it in Client Settings."}
                </div>
              )}
              {!listConfigsLoading && listConfigs.length > 0 && (
                <div className="flex gap-2 flex-wrap mt-1">
                  {listConfigs.map((cfg) => (
                    <button
                      key={cfg.thanksioListId}
                      type="button"
                      onClick={() => setSelectedListId(cfg.thanksioListId)}
                      className={`px-4 py-1.5 rounded-full text-sm border font-medium transition-colors ${
                        selectedListId === cfg.thanksioListId
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-gray-600 border-gray-300 hover:border-gray-400"
                      }`}
                    >
                      {cfg.thanksioListName}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* List config summary + computed dates side by side */}
          <div className="grid grid-cols-2 gap-4">
            {selectedListConfig ? (
              <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 text-sm text-blue-800 flex gap-5 items-center">
                <span><strong>{selectedListConfig.neighborsCount}</strong> neighbors</span>
                <span><strong>{selectedListConfig.postcardCountPerNeighbor}</strong> cards/neighbor</span>
                <span><strong>{selectedListConfig.neighborsCount * selectedListConfig.postcardCountPerNeighbor}</strong> total postcards</span>
                <span><strong>${(selectedListConfig.neighborsCount * selectedListConfig.postcardCountPerNeighbor * selectedListConfig.costPerCard).toFixed(2)}</strong>/address</span>
              </div>
            ) : <div />}
            <div className="bg-gray-50 border border-gray-200 rounded-lg px-4 py-3 text-sm text-gray-600">
              <span className="font-medium text-gray-700 mr-3">Dates from today:</span>
              <span className="mr-3">📬 PC1 <strong>{computedDates.delivery1}</strong></span>
              <span className="mr-3">PC2 <strong>{computedDates.delivery2}</strong></span>
              <span className="mr-3">PC3 <strong>{computedDates.delivery3}</strong></span>
              <span>🎯 Ends <strong>{computedDates.end}</strong></span>
            </div>
          </div>

          {/* Address rows */}
          <div>
            <div className="grid grid-cols-[2fr_1.2fr_0.5fr_0.7fr_2rem] gap-2 mb-1 px-1">
              <span className="text-xs font-medium text-gray-500">Street Address <span className="text-red-500">*</span></span>
              <span className="text-xs font-medium text-gray-500">City</span>
              <span className="text-xs font-medium text-gray-500">State</span>
              <span className="text-xs font-medium text-gray-500">ZIP <span className="text-red-500">*</span></span>
              <span />
            </div>

            <div className="space-y-2">
              {rows.map((row, i) => (
                <div key={i} className="grid grid-cols-[2fr_1.2fr_0.5fr_0.7fr_2rem] gap-2 items-center">
                  <AddressAutocompleteInput
                    value={row.address1}
                    onChange={(v) => updateRow(i, "address1", v)}
                    onSelect={handleSelectAddress(i)}
                    className={inp}
                  />
                  <input
                    type="text"
                    className={inp}
                    value={row.city}
                    onChange={(e) => updateRow(i, "city", e.target.value)}
                    placeholder="City"
                  />
                  <input
                    type="text"
                    maxLength={2}
                    className={inp}
                    value={row.state}
                    onChange={(e) => updateRow(i, "state", e.target.value.toUpperCase())}
                    placeholder="FL"
                  />
                  <input
                    type="text"
                    maxLength={5}
                    className={inp}
                    value={row.zipCode}
                    onChange={(e) => updateRow(i, "zipCode", e.target.value)}
                    placeholder="00000"
                  />
                  <button
                    type="button"
                    onClick={() => removeRow(i)}
                    className="text-gray-300 hover:text-red-400 transition-colors text-lg leading-none"
                    title="Remove row"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addRow}
              className="mt-3 w-full py-2 text-sm border border-dashed border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
            >
              + Add Another Address
            </button>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea rows={2} className={inp} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes (apply to all addresses)" />
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-gray-100">
            <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-200 rounded-lg">
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={validRows.length === 0 || !selectedListId}
              className="px-5 py-2 text-sm bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-40 transition-colors"
            >
              ✓ Save {validRows.length > 0 ? `${validRows.length} ` : ""}Address{validRows.length !== 1 ? "es" : ""}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

const inp = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
