import { CheckSquare, Sigma, SlidersHorizontal, Table2 } from "lucide-react";
import { formatNumber } from "../../engine/gaussianSolver";
import { toSubscript } from "../../engine/matrixBuilder";
import type { LabAction, LabState, MatrixTab } from "../../state/labReducer";
import { BranchTable } from "./BranchTable";
import { ConservationCard } from "./ConservationCard";
import { EliminationPlayer } from "./EliminationPlayer";
import { EquationList } from "./EquationList";

interface MatrixPanelProps {
  state: LabState;
  dispatch: React.Dispatch<LabAction>;
}

const TABS: { id: MatrixTab; label: string; icon: typeof Sigma }[] = [
  { id: "equations", label: "Equations", icon: Sigma },
  { id: "elimination", label: "Row Reduction", icon: SlidersHorizontal },
  { id: "parts", label: "Parts", icon: Table2 },
  { id: "verify", label: "Verify", icon: CheckSquare },
];

export function MatrixPanel({ state, dispatch }: MatrixPanelProps) {
  const { solveResult } = state;
  const isFaultMode = state.appMode === "fault_game";
  const faultOutcome = state.faultSession?.outcome ?? "playing";
  const isFaultMasked =
    isFaultMode && faultOutcome !== "won" && faultOutcome !== "gave_up";

  const hasMatrix =
    solveResult.effectiveA.length > 0 && solveResult.effectiveB.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#121722]">
      {/* Tab Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#232b3a] px-3 pt-2.5">
        <div role="tablist" aria-label="Linear algebra views" className="flex gap-1">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = state.activeMatrixTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => dispatch({ type: "SET_MATRIX_TAB", tab: id })}
                className={`inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-2.5 py-2 text-xs font-medium transition ${
                  active
                    ? "border-[#38bdf8] bg-[#1a2130]/70 text-[#38bdf8]"
                    : "border-transparent text-[#8b9bb4] hover:text-[#e6edf7]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {solveResult.loops.length > 0 && (
          <span className="mb-1.5 hidden rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 font-mono text-[10px] text-[#8b9bb4] tabular-nums sm:inline-block">
            {solveResult.loops.length}×{solveResult.loops.length}
          </span>
        )}
      </div>

      {/* Persistent compact [A | b] matrix strip */}
      {hasMatrix && state.activeMatrixTab !== "elimination" && (
        <div className="shrink-0 border-b border-[#232b3a] bg-[#0b0e14]/70 px-3 py-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[#8b9bb4] uppercase">
                [A | b]
              </span>
              <div className="flex items-stretch gap-1">
                <div className="w-1 rounded-l border-y border-l border-[#475569]" />
                <div className="flex flex-col gap-0.5 font-mono text-[11px] tabular-nums">
                  {solveResult.effectiveA.map((row, r) => {
                    const loop = solveResult.loops[r];
                    const active =
                      loop &&
                      (state.hoveredLoopId === loop.id ||
                        state.selectedLoopId === loop.id);
                    return (
                      <div
                        key={`mini-${r}`}
                        onMouseEnter={() =>
                          loop && dispatch({ type: "HOVER_LOOP", loopId: loop.id })
                        }
                        onMouseLeave={() =>
                          loop && dispatch({ type: "HOVER_LOOP", loopId: null })
                        }
                        onClick={() =>
                          loop &&
                          dispatch({ type: "SELECT_LOOP", loopId: loop.id })
                        }
                        className={`flex cursor-pointer items-center gap-2 rounded px-1.5 py-0.5 transition ${
                          active ? "bg-[#38bdf8]/15" : "hover:bg-[#1a2130]"
                        }`}
                      >
                        {row.map((cell, c) => (
                          <span
                            key={`mc-${r}-${c}`}
                            className="w-9 text-right text-[#e6edf7]"
                          >
                            {formatNumber(cell, 1).replace(/\.0$/, "")}
                          </span>
                        ))}
                        <span className="h-3 w-px bg-[#334155]" />
                        <span className="w-9 text-right font-medium text-[#f59e0b]">
                          {formatNumber(solveResult.effectiveB[r], 1).replace(
                            /\.0$/,
                            "",
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="w-1 rounded-r border-y border-r border-[#475569]" />
              </div>
            </div>

            {solveResult.meshCurrents.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {solveResult.meshCurrents.map((val, i) => (
                  <span
                    key={`mi-${i}`}
                    className="rounded border border-[#232b3a] bg-[#121722] px-1.5 py-0.5 font-mono text-[10.5px] tabular-nums"
                    style={{ color: solveResult.loops[i]?.color ?? "#38bdf8" }}
                  >
                    I{toSubscript(i + 1)}={formatNumber(val, 2)}A
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Active tab body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {state.activeMatrixTab === "equations" && (
          <EquationList
            loops={solveResult.loops}
            equations={solveResult.equations}
            meshCurrents={solveResult.meshCurrents}
            hoveredLoopId={state.hoveredLoopId}
            selectedLoopId={state.selectedLoopId}
            onHoverLoop={(loopId) => dispatch({ type: "HOVER_LOOP", loopId })}
            onSelectLoop={(loopId) => dispatch({ type: "SELECT_LOOP", loopId })}
          />
        )}

        {state.activeMatrixTab === "elimination" && (
          <EliminationPlayer
            loops={solveResult.loops}
            steps={solveResult.steps}
            hoveredLoopId={state.hoveredLoopId}
            selectedLoopId={state.selectedLoopId}
            onHoverLoop={(loopId) => dispatch({ type: "HOVER_LOOP", loopId })}
            onSelectLoop={(loopId) => dispatch({ type: "SELECT_LOOP", loopId })}
          />
        )}

        {state.activeMatrixTab === "parts" && (
          <BranchTable
            branches={solveResult.branches}
            selectedPartId={state.selectedPartId}
            isFaultMasked={isFaultMasked}
            onSelectPart={(id) => dispatch({ type: "SELECT_PART", partId: id })}
          />
        )}

        {state.activeMatrixTab === "verify" && (
          <ConservationCard solveResult={solveResult} />
        )}
      </div>
    </div>
  );
}
