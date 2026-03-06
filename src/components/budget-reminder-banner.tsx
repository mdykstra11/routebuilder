"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Props {
  currentMonth: string; // "YYYY-MM"
  dayOfMonth: number;
}

export function BudgetReminderBanner({ currentMonth, dayOfMonth }: Props) {
  const [dismissed, setDismissed] = useState(true); // start hidden to avoid flash

  useEffect(() => {
    const key = `budget_reminder_dismissed_${currentMonth}`;
    setDismissed(localStorage.getItem(key) === "true");
  }, [currentMonth]);

  function dismiss() {
    localStorage.setItem(`budget_reminder_dismissed_${currentMonth}`, "true");
    setDismissed(true);
  }

  // Only show during the first 7 days of the month
  if (dayOfMonth > 7 || dismissed) return null;

  const [year, month] = currentMonth.split("-");
  const monthName = new Date(Number(year), Number(month) - 1, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="flex items-center gap-4 bg-blue-600 text-white px-5 py-3 rounded-xl shadow-sm">
      <span className="text-xl flex-none">📅</span>
      <div className="flex-1 text-sm">
        <span className="font-semibold">New month — update your budgets.</span>{" "}
        Set monthly postcard and Meta budgets for {monthName} before campaigns get underway.
      </div>
      <Link
        href="/budgets"
        className="flex-none px-4 py-1.5 bg-white text-blue-700 font-semibold text-sm rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap"
      >
        Update Budgets →
      </Link>
      <button
        onClick={dismiss}
        className="flex-none text-blue-200 hover:text-white transition-colors p-1 rounded"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}
