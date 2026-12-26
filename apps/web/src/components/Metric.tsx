export function Metric({ label, value, suffix = "" }: { label: string; value?: number | string | null; suffix?: string }) {
  const numeric = typeof value === "number" ? value : null;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-xs text-white/55">
        <span>{label}</span>
        <span className="text-white/85">
          {value ?? "—"}
          {numeric !== null ? suffix : ""}
        </span>
      </div>
      {numeric !== null && (
        <div className="metric-bar">
          <span style={{ width: `${Math.max(4, Math.min(100, numeric))}%` }} />
        </div>
      )}
    </div>
  );
}
