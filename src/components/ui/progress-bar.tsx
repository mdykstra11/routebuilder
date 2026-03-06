interface ProgressBarProps {
  projected: number;
  budget: number | null;
  label: string;
}

export function ProgressBar({ projected, budget, label }: ProgressBarProps) {
  if (!budget) {
    return (
      <div>
        <div className="flex justify-between text-sm mb-1">
          <span className="text-gray-600">{label}</span>
          <span className="text-gray-500 text-xs">No budget set</span>
        </div>
        <div className="h-2 bg-gray-100 rounded-full" />
      </div>
    );
  }

  const pct = Math.min((projected / budget) * 100, 100);
  const overBudget = projected > budget;
  const nearBudget = pct >= 80;

  const barColor = overBudget
    ? "bg-red-500"
    : nearBudget
    ? "bg-yellow-400"
    : "bg-blue-500";

  const textColor = overBudget
    ? "text-red-600 font-semibold"
    : nearBudget
    ? "text-yellow-700"
    : "text-gray-700";

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-600">{label}</span>
        <span className={textColor}>
          ${Math.round(projected).toLocaleString()} / ${Math.round(budget).toLocaleString()}
          {overBudget && " ⚠"}
        </span>
      </div>
      <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-xs text-gray-400 mt-0.5">{Math.round(pct)}% used</div>
    </div>
  );
}
