interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  sub?: string;
  highlight?: "blue" | "green" | "yellow" | "red" | "purple";
  icon?: string;
}

export function StatCard({ label, value, sub, highlight, icon }: StatCardProps) {
  const highlightStyles = {
    blue: "border-blue-200 bg-blue-50",
    green: "border-green-200 bg-green-50",
    yellow: "border-yellow-200 bg-yellow-50",
    red: "border-red-200 bg-red-50",
    purple: "border-purple-200 bg-purple-50",
  };
  const valueStyles = {
    blue: "text-blue-700",
    green: "text-green-700",
    yellow: "text-yellow-700",
    red: "text-red-700",
    purple: "text-purple-700",
  };

  return (
    <div
      className={`bg-white rounded-xl border shadow-sm p-5 ${
        highlight ? highlightStyles[highlight] : "border-gray-200"
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="text-sm text-gray-500 font-medium">{label}</div>
        {icon && <span className="text-xl">{icon}</span>}
      </div>
      <div
        className={`text-3xl font-bold mt-2 ${
          highlight ? valueStyles[highlight] : "text-gray-900"
        }`}
      >
        {value}
      </div>
      {sub && <div className="text-xs text-gray-400 mt-1">{sub}</div>}
    </div>
  );
}
