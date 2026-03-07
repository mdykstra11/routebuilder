"use client";

import { useState, useEffect } from "react";
import { AddTriggerModal } from "@/components/triggers/add-trigger-modal";
import { useRouter } from "next/navigation";

interface Client {
  id: string;
  name: string;
}

export function AddServiceAddressButton() {
  const [open, setOpen] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const router = useRouter();

  useEffect(() => {
    fetch("/api/clients")
      .then((r) => r.json())
      .then((data: Client[]) => setClients(data))
      .catch(() => {});
  }, []);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
      >
        + Add Campaign
      </button>

      {open && (
        <AddTriggerModal
          clients={clients}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
