import { statusColor } from "@/lib/utils";

interface BadgeProps {
  status: string;
  label?: string;
}

export function StatusBadge({ status, label }: BadgeProps) {
  const colors = statusColor(status);
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${colors.bg} ${colors.text} ${colors.border}`}
    >
      {label ?? status}
    </span>
  );
}

interface ExtendedBadgeProps {
  count: number;
}

export function ExtendedBadge({ count }: ExtendedBadgeProps) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
      ↑ {count}x extended
    </span>
  );
}

interface WarningBadgeProps {
  level: "none" | "yellow" | "red";
  label?: string;
}

export function WarningBadge({ level, label }: WarningBadgeProps) {
  if (level === "none") return null;
  if (level === "red") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-200">
        ⚠ {label ?? "Over budget"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-yellow-100 text-yellow-800 border border-yellow-200">
      ! {label ?? "Near budget"}
    </span>
  );
}
