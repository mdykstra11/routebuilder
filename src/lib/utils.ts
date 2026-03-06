import { format, differenceInDays } from "date-fns";

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(new Date(date), "MMM d, yyyy");
}

export function formatShortDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(new Date(date), "MMM d");
}

export function formatMonth(month: string): string {
  const [year, m] = month.split("-");
  const d = new Date(Number(year), Number(m) - 1, 1);
  return format(d, "MMMM yyyy");
}

export function formatCurrency(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCurrencyExact(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function daysRemaining(endDate: Date | string): number {
  return differenceInDays(new Date(endDate), new Date());
}

export function currentMonth(): string {
  return format(new Date(), "yyyy-MM");
}

export function campaignTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    pest: "Pest",
    termite: "Termite",
    rodent: "Rodent",
    mosquito: "Mosquito",
    other: "Other",
  };
  return labels[type] ?? type;
}

export function statusColor(status: string): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case "active":
      return { bg: "bg-green-50", text: "text-green-700", border: "border-green-200" };
    case "scheduled":
      return { bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" };
    case "paused":
      return { bg: "bg-yellow-50", text: "text-yellow-700", border: "border-yellow-200" };
    case "completed":
      return { bg: "bg-gray-100", text: "text-gray-600", border: "border-gray-200" };
    case "pending":
      return { bg: "bg-orange-50", text: "text-orange-700", border: "border-orange-200" };
    case "linked":
      return { bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" };
    case "cancelled":
      return { bg: "bg-red-50", text: "text-red-700", border: "border-red-200" };
    default:
      return { bg: "bg-gray-50", text: "text-gray-600", border: "border-gray-200" };
  }
}

export function warningColor(level: "none" | "yellow" | "red"): string {
  if (level === "red") return "text-red-600";
  if (level === "yellow") return "text-yellow-600";
  return "text-gray-700";
}

export function budgetPct(projected: number, budget: number | null): number | null {
  if (!budget || budget <= 0) return null;
  return Math.round((projected / budget) * 100);
}

export const CAMPAIGN_TYPES = [
  { value: "pest", label: "Pest" },
  { value: "termite", label: "Termite" },
  { value: "rodent", label: "Rodent" },
  { value: "mosquito", label: "Mosquito" },
  { value: "other", label: "Other" },
] as const;
