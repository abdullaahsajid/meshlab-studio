import {
  Activity,
  CheckCircle2,
  Eye,
  HelpCircle,
  RefreshCw,
  Send,
  Trophy,
} from "lucide-react";
import { faultLabel, type FaultDifficulty } from "../../engine/faultEngine";
import { solveCircuit } from "../../engine/physicsAnalyzer";
import type { FaultType } from "../../engine/types";
import type { LabAction, LabState } from "../../state/labReducer";

interface FaultGamePanelProps {
  state: LabState;
  dispatch: React.Dispatch<LabAction>;
}

const DIFFICULTIES: { id: FaultDifficulty; label: string }[] = [
  { id: "2-loop", label: "2-Loop Classic" },
  { id: "3-loop", label: "3-Loop Bridge" },
  { id: "random", label: "Random" },
];

const FAULT_OPTIONS: { id: Exclude<FaultType, "none">; label: string }[] = [
  { id: "open", label: "Open" },
  { id: "short", label: "Short" },
  { id: "weak_battery", label: "Weak Battery" },
];

export function FaultGamePanel({ state, dispatch }: FaultGamePanelProps) {
  const session = state.faultSession;
  if (!session) return null;

  const { scenario, outcome, hintRevealed, suspectId, suspectFault } = session;
  const resolved = outcome === "won" || outcome === "gave_up";

  const healthySolve = resolved
    ? solveCircuit(scenario.healthyComponents, scenario.healthyWires)
    : null;
  const healthyTarget = healthySolve?.branches.find(
    (b) => b.componentId === scenario.targetComponentId,
  );
  const faultyTarget = state.solveResult.branches.find(
    (b) => b.componentId === scenario.targetComponentId,
  );

  return (
    <div className="space-y-2.5 px-3 py-2.5 sm:px-4">
      {/* Header row: Difficulty + Stats + New Fault */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() =>
                dispatch({ type: "NEW_FAULT_SCENARIO", difficulty: d.id })
              }
              className={`rounded border px-2 py-1 text-[11px] font-medium transition ${
                session.difficulty === d.id
                  ? "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#f59e0b]"
                  : "border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] hover:text-[#e6edf7]"
              }`}
            >
              {d.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => dispatch({ type: "NEW_FAULT_SCENARIO" })}
            className="inline-flex items-center gap-1 rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-1 text-[11px] font-medium text-[#e6edf7] hover:border-[#38bdf8]/50 hover:text-[#38bdf8]"
          >
            <RefreshCw className="h-3 w-3" />
            New Fault
          </button>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="inline-flex items-center gap-1 rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#f59e0b]">
            <Trophy className="h-3 w-3" />
            {state.faultStats.score}
          </span>
          <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#10b981]">
            Streak {state.faultStats.streak}
          </span>
          <span className="hidden rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#8b9bb4] sm:inline">
            Best {state.faultStats.bestStreak}
          </span>
        </div>
      </div>

      {/* Clue + Multimeter Row */}
      <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr]">
        <div className="rounded-md border border-[#232b3a] bg-[#0b0e14] p-2.5 text-xs">
          <div className="font-mono text-[10px] font-semibold tracking-wider text-[#f59e0b] uppercase">
            Symptom Clue · {scenario.presetName}
          </div>
          <p className="mt-1 leading-relaxed text-[#cbd5e1]">
            {scenario.symptomHint}
          </p>
          {hintRevealed && (
            <p className="mt-1.5 border-t border-[#232b3a] pt-1.5 font-mono text-[11px] text-[#38bdf8]">
              Matrix Hint: {scenario.matrixHint}
            </p>
          )}
        </div>

        {/* Built-in Digital Multimeter */}
        <div className="rounded-md border border-[#232b3a] bg-[#0b0e14] p-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-[#38bdf8] uppercase">
              <Activity className="h-3 w-3" />
              Multimeter
            </span>
            {state.lastProbe && (
              <span className="font-mono text-[10px] text-[#e6edf7]">
                {state.lastProbe.targetLabel}
              </span>
            )}
          </div>
          {state.lastProbe ? (
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 font-mono tabular-nums">
              <div className="rounded bg-[#121722] px-1.5 py-1 text-center">
                <div className="text-[9px] text-[#8b9bb4]">V</div>
                <div className="text-xs font-semibold text-[#e6edf7]">
                  {state.lastProbe.voltage.toFixed(2)}
                </div>
              </div>
              <div className="rounded bg-[#121722] px-1.5 py-1 text-center">
                <div className="text-[9px] text-[#8b9bb4]">I (A)</div>
                <div className="text-xs font-semibold text-[#38bdf8]">
                  {state.lastProbe.current.toFixed(2)}
                </div>
              </div>
              <div className="rounded bg-[#121722] px-1.5 py-1 text-center">
                <div className="text-[9px] text-[#8b9bb4]">P (W)</div>
                <div className="text-xs font-semibold text-[#f59e0b]">
                  {state.lastProbe.power.toFixed(1)}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 font-mono text-[10.5px] text-[#8b9bb4]">
              Click any part or wire with the Probe tool to read live V / I / P.
            </p>
          )}
        </div>
      </div>

      {/* Diagnosis Controls OR Win/Reveal Comparison */}
      {resolved ? (
        <div
          className={`rounded-md border p-2.5 text-xs ${
            outcome === "won"
              ? "border-[#10b981]/55 bg-[#10b981]/12"
              : "border-[#f59e0b]/50 bg-[#f59e0b]/10"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[#e6edf7]">
              <CheckCircle2
                className={`h-4 w-4 ${
                  outcome === "won" ? "text-[#10b981]" : "text-[#f59e0b]"
                }`}
              />
              <span>{session.lastGuessMessage}</span>
            </div>
            {healthySolve && (
              <div className="flex items-center gap-2 font-mono text-[10.5px] tabular-nums">
                <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-1.5 py-0.5 text-[#10b981]">
                  Healthy: {healthySolve.loops.length}×{healthySolve.loops.length} ·{" "}
                  {Math.abs(healthyTarget?.current ?? 0).toFixed(2)}A
                </span>
                <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-1.5 py-0.5 text-[#ef4444]">
                  Faulty: {state.solveResult.loops.length}×{state.solveResult.loops.length} ·{" "}
                  {Math.abs(faultyTarget?.current ?? 0).toFixed(2)}A
                </span>
              </div>
            )}
          </div>
          <p className="mt-1.5 leading-relaxed text-[#cbd5e1]">
            {scenario.explanation}
          </p>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="suspect-part">
              Suspect component
            </label>
            <select
              id="suspect-part"
              value={suspectId ?? ""}
              onChange={(e) =>
                dispatch({
                  type: "SET_SUSPECT_PART",
                  partId: e.target.value || null,
                })
              }
              className="h-8 rounded border border-[#232b3a] bg-[#0b0e14] px-2 font-mono text-xs text-[#e6edf7] outline-none focus:border-[#38bdf8]"
            >
              <option value="">Suspect part…</option>
              {state.components.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} ({c.type})
                </option>
              ))}
            </select>

            <div className="flex overflow-hidden rounded border border-[#232b3a]">
              {FAULT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    dispatch({ type: "SET_SUSPECT_FAULT", faultType: opt.id })
                  }
                  className={`px-2 py-1.5 text-[11px] font-medium transition ${
                    suspectFault === opt.id
                      ? "bg-[#38bdf8]/20 text-[#38bdf8]"
                      : "bg-[#0b0e14] text-[#8b9bb4] hover:text-[#e6edf7]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!hintRevealed && (
              <button
                type="button"
                onClick={() => dispatch({ type: "REVEAL_FAULT_HINT" })}
                className="inline-flex h-8 items-center gap-1 rounded border border-[#232b3a] bg-[#0b0e14] px-2.5 text-xs text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#38bdf8]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                Reveal Hint
              </button>
            )}
            <button
              type="button"
              onClick={() => dispatch({ type: "GIVE_UP_FAULT" })}
              className="inline-flex h-8 items-center gap-1 rounded border border-[#232b3a] bg-[#0b0e14] px-2.5 text-xs text-[#8b9bb4] hover:border-[#f59e0b]/50 hover:text-[#f59e0b]"
            >
              <Eye className="h-3.5 w-3.5" />
              Give Up
            </button>
            <button
              type="button"
              onClick={() => dispatch({ type: "SUBMIT_FAULT_DIAGNOSIS" })}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-[#10b981]/60 bg-[#10b981]/18 px-3 text-xs font-semibold text-[#10b981] hover:bg-[#10b981]/28"
            >
              <Send className="h-3.5 w-3.5" />
              Submit
            </button>
          </div>
        </div>
      )}

      {outcome === "wrong" && session.lastGuessMessage && (
        <div className="rounded border border-[#ef4444]/45 bg-[#ef4444]/10 px-2.5 py-1.5 text-xs text-[#fecaca]">
          {session.lastGuessMessage} — Target guess:{" "}
          <span className="font-mono">{faultLabel(suspectFault)}</span>
        </div>
      )}
    </div>
  );
}
