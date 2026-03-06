"use client";

import { useState, useEffect, useRef, useCallback } from "react"; // useCallback kept for handleSelectAddress memoization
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

// Free address autocomplete using Nominatim (OpenStreetMap, no API key needed)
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
        // Only show results that have a road (skip pure POI or city results)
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

  // Close dropdown on outside click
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

export function AddTriggerModal({ clients, onClose, onSaved }: AddTriggerModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Shared fields for the batch
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [serviceDate, setServiceDate] = useState("");
  const [selectedListId, setSelectedListId] = useState("");
  const [notes, setNotes] = useState("");

  // Client data
  const [clientSubAccountId, setClientSubAccountId] = useState<string | null>(null);
  const [listConfigs, setListConfigs] = useState<MailingListConfig[]>([]);
  const [listConfigsLoading, setListConfigsLoading] = useState(false);

  // The selected list's config
  const selectedListConfig = listConfigs.find((c) => c.thanksioListId === selectedListId) ?? null;

  // Address queue
  const [addresses, setAddresses] = useState<AddressEntry[]>([]);
  const [currentAddress, setCurrentAddress] = useState<AddressEntry>({
    address1: "", address2: "", city: "", state: "FL", zipCode: "",
  });
  const [addError, setAddError] = useState<string | null>(null);

  function setCA(field: keyof AddressEntry, value: string) {
    setCurrentAddress((a) => ({ ...a, [field]: value }));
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

  // Auto-compute postcard dates for display
  const computedDates = serviceDate
    ? (() => {
        const svc = new Date(serviceDate + "T12:00:00");
        const add = (d: number) => { const dt = new Date(svc); dt.setDate(dt.getDate() + d); return formatDate(dt); };
        return { order: formatDate(svc), delivery1: add(7), delivery2: add(14), delivery3: add(21), end: add(28) };
      })()
    : null;

  function addAddressToQueue() {
    setAddError(null);
    if (!currentAddress.address1.trim()) { setAddError("Address is required."); return; }
    if (!currentAddress.zipCode.trim()) { setAddError("ZIP code is required."); return; }
    setAddresses((prev) => [...prev, { ...currentAddress }]);
    setCurrentAddress({ address1: "", address2: "", city: "", state: "FL", zipCode: "" });
  }

  function removeAddress(index: number) {
    setAddresses((prev) => prev.filter((_, i) => i !== index));
  }

  const handleSelectAddress = useCallback((addr: { address1: string; city: string; state: string; zipCode: string }) => {
    setCurrentAddress((a) => ({ ...a, ...addr }));
  }, []);

  async function handleSave() {
    setError(null);
    if (!clientId || !serviceDate || !selectedListId) {
      setError("Select a client, service date, and mailing list.");
      return;
    }
    const allAddresses = [...addresses];
    // If current address fields are filled, include it too
    if (currentAddress.address1.trim() && currentAddress.zipCode.trim()) {
      allAddresses.push({ ...currentAddress });
    }
    if (allAddresses.length === 0) {
      setError("Add at least one address.");
      return;
    }

    const selectedList = listConfigs.find((c) => c.thanksioListId === selectedListId);
    if (!selectedList) { setError("Selected list config not found."); return; }

    setSaving(true);
    try {
      await Promise.all(
        allAddresses.map((addr) =>
          fetch("/api/triggers", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              clientId,
              serviceDate,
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
          }).then((r) => { if (!r.ok) throw new Error("Save failed"); })
        )
      );
      onSaved();
    } catch {
      setError("One or more addresses failed to save. Please try again.");
      setSaving(false);
    }
  }

  const totalAddresses = addresses.length + (currentAddress.address1.trim() && currentAddress.zipCode.trim() ? 1 : 0);

  return (
    <Modal title="Add Service Addresses" onClose={onClose} wide>
      {saving && (
        <div className="py-16 text-center text-gray-500">
          <div className="text-3xl mb-3 animate-pulse">⟳</div>
          <div>Saving addresses...</div>
        </div>
      )}

      {!saving && (
        <div className="space-y-5">
          {error && (
            <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>
          )}

          {/* Client + Date */}
          <div className="grid grid-cols-2 gap-4">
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
                Service Date <span className="text-red-500">*</span>
              </label>
              <input type="date" className={inp} value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} />
            </div>
          </div>

          {/* Mailing List */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Mailing List <span className="text-red-500">*</span>
            </label>
            {listConfigsLoading && <p className="text-sm text-gray-400 italic">Loading lists...</p>}
            {!listConfigsLoading && listConfigs.length === 0 && (
              <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {clientSubAccountId
                  ? "No mailing lists configured for this client. Add them in Client Settings."
                  : "No Thanks.io sub-account set for this client. Configure it in Client Settings."}
              </div>
            )}
            {!listConfigsLoading && listConfigs.length > 0 && (
              <div className="flex gap-2 flex-wrap">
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

          {/* Selected list config summary */}
          {selectedListConfig && (
            <div className="bg-blue-50 border border-blue-100 rounded-lg px-4 py-3 text-sm text-blue-800 flex gap-6">
              <span><strong>{selectedListConfig.neighborsCount}</strong> neighbors</span>
              <span><strong>{selectedListConfig.postcardCountPerNeighbor}</strong> cards/neighbor</span>
              <span><strong>{selectedListConfig.neighborsCount * selectedListConfig.postcardCountPerNeighbor}</strong> total postcards</span>
              <span><strong>${(selectedListConfig.neighborsCount * selectedListConfig.postcardCountPerNeighbor * selectedListConfig.costPerCard).toFixed(2)}</strong>/address</span>
            </div>
          )}

          {/* Auto-calculated dates */}
          {computedDates && (
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm">
              <div className="font-medium text-gray-700 mb-2">Auto-calculated dates</div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-gray-600">
                <div>📅 Order date: <strong>{computedDates.order}</strong></div>
                <div>📬 Postcard 1: <strong>{computedDates.delivery1}</strong></div>
                <div>📬 Postcard 2: <strong>{computedDates.delivery2}</strong></div>
                <div>📬 Postcard 3: <strong>{computedDates.delivery3}</strong></div>
                <div>🎯 Meta campaign ends: <strong>{computedDates.end}</strong></div>
              </div>
            </div>
          )}

          {/* Address Queue */}
          {addresses.length > 0 && (
            <div className="space-y-2">
              <div className="text-sm font-medium text-gray-700">Queued addresses ({addresses.length})</div>
              {addresses.map((addr, i) => (
                <div key={i} className="flex items-center justify-between bg-green-50 border border-green-200 rounded-lg px-4 py-2 text-sm">
                  <span className="text-gray-700">
                    {addr.address1}{addr.city ? `, ${addr.city}` : ""}{addr.state ? ` ${addr.state}` : ""} {addr.zipCode}
                  </span>
                  <button onClick={() => removeAddress(i)} className="text-red-400 hover:text-red-600 text-xs ml-4">Remove</button>
                </div>
              ))}
            </div>
          )}

          {/* Address Input */}
          <div className="border border-gray-200 rounded-lg p-4 space-y-3 bg-white">
            <div className="text-sm font-medium text-gray-700">
              {addresses.length === 0 ? "Service Address" : "Add Another Address"}
            </div>

            {addError && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">{addError}</div>
            )}

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Street Address <span className="text-red-500">*</span></label>
              <AddressAutocompleteInput
                value={currentAddress.address1}
                onChange={(v) => setCA("address1", v)}
                onSelect={handleSelectAddress}
                className={inp}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <label className="block text-xs font-medium text-gray-600 mb-1">City</label>
                <input type="text" className={inp} value={currentAddress.city} onChange={(e) => setCA("city", e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">State</label>
                <input type="text" maxLength={2} className={inp} value={currentAddress.state} onChange={(e) => setCA("state", e.target.value.toUpperCase())} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">ZIP <span className="text-red-500">*</span></label>
                <input type="text" maxLength={5} className={inp} value={currentAddress.zipCode} onChange={(e) => setCA("zipCode", e.target.value)} />
              </div>
            </div>

            {addresses.length > 0 && (
              <button
                type="button"
                onClick={addAddressToQueue}
                className="w-full py-2 text-sm border border-dashed border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50"
              >
                + Add to Queue
              </button>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
            <textarea rows={2} className={inp} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes (apply to all addresses)" />
          </div>

          <div className="flex justify-between gap-3 pt-2 border-t border-gray-100">
            <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800 border border-gray-200 rounded-lg">
              Cancel
            </button>
            <div className="flex gap-3 items-center">
              {addresses.length > 0 && (
                <button
                  type="button"
                  onClick={addAddressToQueue}
                  className="px-4 py-2 text-sm border border-blue-300 text-blue-600 rounded-lg hover:bg-blue-50"
                >
                  + Add to Queue
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={totalAddresses === 0 || !selectedListId || !serviceDate}
                className="px-5 py-2 text-sm bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-40 transition-colors"
              >
                ✓ Save {totalAddresses > 0 ? `${totalAddresses} ` : ""}Address{totalAddresses !== 1 ? "es" : ""}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

const inp = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
