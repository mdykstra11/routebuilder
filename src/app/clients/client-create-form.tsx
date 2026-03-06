"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/modal";

export function ClientCreateForm() {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    defaultDailyAdBudget: "10",
    postcardUnitCost: "0.75",
    monthlyPostcardBudget: "",
    monthlyMetaBudget: "",
    totalMonthlyBudget: "",
    notes: "",
  });
  const router = useRouter();

  function set(field: string, value: string) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    await fetch("/api/clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        defaultDailyAdBudget: Number(form.defaultDailyAdBudget),
        postcardUnitCost: Number(form.postcardUnitCost),
        monthlyPostcardBudget: form.monthlyPostcardBudget ? Number(form.monthlyPostcardBudget) : null,
        monthlyMetaBudget: form.monthlyMetaBudget ? Number(form.monthlyMetaBudget) : null,
        totalMonthlyBudget: form.totalMonthlyBudget ? Number(form.totalMonthlyBudget) : null,
      }),
    });
    setSaving(false);
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
      >
        + New Client
      </button>

      {open && (
        <Modal title="Add New Client" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Client Name *</label>
              <input
                className={input}
                placeholder="e.g., Green Pest Pro"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                autoFocus
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Daily Ad Budget ($)</label>
                <input className={input} type="number" min={0} value={form.defaultDailyAdBudget} onChange={(e) => set("defaultDailyAdBudget", e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Postcard Unit Cost ($)</label>
                <input className={input} type="number" min={0} step={0.01} value={form.postcardUnitCost} onChange={(e) => set("postcardUnitCost", e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Postcard Budget/mo ($)</label>
                <input className={input} type="number" min={0} placeholder="Optional" value={form.monthlyPostcardBudget} onChange={(e) => set("monthlyPostcardBudget", e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Meta Budget/mo ($)</label>
                <input className={input} type="number" min={0} placeholder="Optional" value={form.monthlyMetaBudget} onChange={(e) => set("monthlyMetaBudget", e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Total Budget/mo ($)</label>
                <input className={input} type="number" min={0} placeholder="Optional" value={form.totalMonthlyBudget} onChange={(e) => set("totalMonthlyBudget", e.target.value)} />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea className={input} rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
            <div className="flex gap-2 pt-2 border-t border-gray-100">
              <button
                onClick={handleSave}
                disabled={saving || !form.name.trim()}
                className="px-4 py-2 text-sm bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Create Client"}
              </button>
              <button
                onClick={() => setOpen(false)}
                className="px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

const input = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
