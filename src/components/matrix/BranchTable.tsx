import type { BranchResult } from "../../engine/types";

interface BranchTableProps {
  branches: readonly BranchResult[];
  selectedPartId: string | null;
  isFaultMasked: boolean;
  onSelectPart: (id: string) => void;
}

const BADGE_MAP: Record<BranchResult["status"], string> = {
  off: "bg-[#1a2130] text-[#8b9bb4] border-[#232b3a]",
  normal: "bg-[#10b981]/12 text-[#10b981] border-[#10b981]/40",
  warm: "bg-[#f59e0b]/12 text-[#f59e0b] border-[#f59e0b]/40",
  overload: "bg-[#ef4444]/15 text-[#ef4444] border-[#ef4444]/50",
  blown: "bg-[#ef4444]/15 text-[#ef4444] border-[#ef4444]/50",
  fault_open: "bg-[#ef4444]/15 text-[#ef4444] border-[#ef4444]/50",
  fault_short: "bg-[#ef4444]/15 text-[#ef4444] border-[#ef4444]/50",
};

function maskedStatusLabel(b: BranchResult, isFaultMasked: boolean): {
  text: string;
  style: string;
} {
  if (!isFaultMasked) {
    return {
      text: b.status.replace("_", " "),
      style: BADGE_MAP[b.status],
    };
  }
  if (Math.abs(b.current) < 1e-4) {
    return { text: "zero", style: BADGE_MAP.off };
  }
  if (b.loadRatio > 1.0) {
    return { text: "high", style: BADGE_MAP.overload };
  }
  if (b.loadRatio > 0.75) {
    return { text: "warm", style: BADGE_MAP.warm };
  }
  return { text: "active", style: BADGE_MAP.normal };
}

export function BranchTable({
  branches,
  selectedPartId,
  isFaultMasked,
  onSelectPart,
}: BranchTableProps) {
  if (branches.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#232b3a] bg-[#0b0e14]/70 p-6 text-center text-xs text-[#8b9bb4]">
        No components on the canvas yet. Place parts from the left dock.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[#232b3a] bg-[#0b0e14]">
      <table className="w-full min-w-[380px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[#232b3a] bg-[#1a2130]/70 font-mono text-[10px] tracking-wider text-[#8b9bb4] uppercase">
            <th className="px-2.5 py-2 font-medium">Part</th>
            <th className="px-2 py-2 font-medium">Type</th>
            <th className="px-2 py-2 text-right font-medium">I (A)</th>
            <th className="px-2 py-2 text-right font-medium">V (V)</th>
            <th className="px-2 py-2 text-right font-medium">P (W)</th>
            <th className="px-2 py-2 font-medium">Load</th>
            <th className="px-2.5 py-2 text-right font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#232b3a]/70">
          {branches.map((b) => {
            const selected = selectedPartId === b.componentId;
            const pct = Math.min(100, Math.round(b.loadRatio * 100));
            const barColor =
              b.loadRatio > 1
                ? "bg-[#ef4444]"
                : b.loadRatio > 0.75
                  ? "bg-[#f59e0b]"
                  : "bg-[#10b981]";
            const badge = maskedStatusLabel(b, isFaultMasked);

            return (
              <tr
                key={b.componentId}
                onClick={() => onSelectPart(b.componentId)}
                className={`cursor-pointer transition ${
                  selected
                    ? "bg-[#38bdf8]/12"
                    : "hover:bg-[#1a2130]/60"
                }`}
              >
                <td className="px-2.5 py-2 font-mono font-semibold text-[#e6edf7]">
                  {b.label}
                </td>
                <td className="px-2 py-2 text-[11px] text-[#8b9bb4] capitalize">
                  {b.type}
                </td>
                <td className="px-2 py-2 text-right font-mono text-[#38bdf8] tabular-nums">
                  {Math.abs(b.current).toFixed(2)}
                </td>
                <td className="px-2 py-2 text-right font-mono text-[#e6edf7] tabular-nums">
                  {Math.abs(b.voltageDrop).toFixed(2)}
                </td>
                <td className="px-2 py-2 text-right font-mono text-[#f59e0b] tabular-nums">
                  {b.power.toFixed(2)}
                </td>
                <td className="px-2 py-2">
                  <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#1a2130]">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </td>
                <td className="px-2.5 py-2 text-right">
                  <span
                    className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase ${badge.style}`}
                  >
                    {badge.text}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
