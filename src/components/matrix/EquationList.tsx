import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight } from "lucide-react";
import { cleanZero, toSubscript } from "../../engine/matrixBuilder";
import type { CircuitEquation, MeshLoop } from "../../engine/types";

interface EquationListProps {
  loops: readonly MeshLoop[];
  equations: readonly CircuitEquation[];
  meshCurrents: readonly number[];
  hoveredLoopId: string | null;
  selectedLoopId: string | null;
  onHoverLoop: (loopId: string | null) => void;
  onSelectLoop: (loopId: string) => void;
}

function formatSignedTerm(coeff: number, val: number, isFirst: boolean): string {
  const c = cleanZero(coeff);
  const absC = Math.abs(c);
  const cStr = Math.abs(absC - Math.round(absC)) < 1e-6
    ? String(Math.round(absC))
    : absC.toFixed(2);
  const vStr = cleanZero(val).toFixed(2);

  if (isFirst) {
    return `${c < 0 ? "−" : ""}${cStr}(${vStr})`;
  }
  return `${c < 0 ? " − " : " + "}${cStr}(${vStr})`;
}

export function EquationList({
  loops,
  equations,
  meshCurrents,
  hoveredLoopId,
  selectedLoopId,
  onHoverLoop,
  onSelectLoop,
}: EquationListProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  if (equations.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#232b3a] bg-[#0b0e14]/70 p-6 text-center text-xs text-[#8b9bb4]">
        No active closed mesh loops. Close a switch, replace a blown fuse, or
        complete a loop with a battery to generate Kirchhoff equations.
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {equations.map((eq, idx) => {
        const loop = loops[idx];
        if (!loop) return null;

        const isHovered = hoveredLoopId === loop.id;
        const isSelected = selectedLoopId === loop.id;
        const active = isHovered || isSelected;
        const isOpen = !!expanded[loop.id];

        const lhsTerms: string[] = [];
        let lhsSum = 0;
        eq.coefficients.forEach((c, j) => {
          if (Math.abs(c) < 1e-9) return;
          const xj = meshCurrents[j] ?? 0;
          lhsSum += c * xj;
          lhsTerms.push(formatSignedTerm(c, xj, lhsTerms.length === 0));
        });
        const checked = Math.abs(lhsSum - eq.rhs) < 1e-4;

        return (
          <div
            key={eq.loopId}
            onMouseEnter={() => onHoverLoop(loop.id)}
            onMouseLeave={() => onHoverLoop(null)}
            onClick={() => onSelectLoop(loop.id)}
            className={`cursor-pointer rounded-lg border bg-[#0b0e14] p-3 transition ${
              active
                ? "border-[#38bdf8]/60 bg-[#1a2130]/90"
                : "border-[#232b3a] hover:border-[#334155]"
            }`}
            style={{ borderLeftWidth: 3, borderLeftColor: loop.color }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex h-5 items-center rounded-full px-2 font-mono text-[10px] font-semibold"
                  style={{
                    backgroundColor: `${loop.color}22`,
                    color: loop.color,
                  }}
                >
                  {loop.label} · I{toSubscript(idx + 1)}
                </span>
                <span className="font-mono text-[11px] text-[#8b9bb4] tabular-nums">
                  = {(meshCurrents[idx] ?? 0).toFixed(2)} A
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((prev) => ({
                    ...prev,
                    [loop.id]: !prev[loop.id],
                  }));
                }}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[#8b9bb4] transition hover:bg-[#1a2130] hover:text-[#e6edf7]"
              >
                {isOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                Why these numbers?
              </button>
            </div>

            {/* Textbook equation */}
            <div className="mt-2 font-mono text-base font-semibold tracking-tight text-[#e6edf7] tabular-nums">
              {eq.formatted}
            </div>

            {/* Live substituted check */}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[#8b9bb4] tabular-nums">
              <span>{lhsTerms.join("") || "0"}</span>
              <span>=</span>
              <span className={checked ? "text-[#10b981]" : "text-[#ef4444]"}>
                {cleanZero(lhsSum).toFixed(2)}
              </span>
              {checked && (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#10b981]" />
              )}
            </div>

            {/* Collapsible component breakdown */}
            {isOpen && (
              <div className="mt-2.5 space-y-1 border-t border-[#232b3a] pt-2">
                {eq.terms.map((term, tIdx) => (
                  <div
                    key={`${term.componentId}-${term.kind}-${tIdx}`}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold text-[#e6edf7]">
                        {term.componentLabel}
                      </span>
                      <span className="ml-1.5 text-[#8b9bb4]">{term.note}</span>
                    </div>
                    <span
                      className={`shrink-0 font-mono tabular-nums ${
                        term.kind === "voltage"
                          ? "text-[#38bdf8]"
                          : "text-[#f59e0b]"
                      }`}
                    >
                      {term.kind === "voltage"
                        ? `${term.value >= 0 ? "+" : "−"}${Math.abs(
                            term.value,
                          ).toFixed(1)} V`
                        : `${term.value.toFixed(1)} Ω`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
