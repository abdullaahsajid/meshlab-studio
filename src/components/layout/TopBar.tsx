import { useState } from "react";
import {
  HelpCircle,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  ShieldAlert,
  Undo2,
  Wrench,
} from "lucide-react";
import { CIRCUIT_PRESETS } from "../../engine/presets";
import type { LabAction, LabState } from "../../state/labReducer";

interface TopBarProps {
  state: LabState;
  dispatch: React.Dispatch<LabAction>;
}

function getStatusBadge(state: LabState): {
  label: string;
  className: string;
} {
  const { solveResult } = state;
  if (solveResult.status === "short_circuit") {
    return {
      label: "SHORT CIRCUIT",
      className:
        "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444] animate-overload-pulse",
    };
  }
  if (solveResult.blownFuseIds.length > 0) {
    return {
      label: "FUSE BLOWN",
      className: "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]",
    };
  }
  if (solveResult.branches.some((b) => b.status === "overload")) {
    return {
      label: "OVERLOAD",
      className:
        "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444] animate-overload-pulse",
    };
  }
  if (solveResult.status === "no_source") {
    return {
      label: "NO SOURCE",
      className: "border-[#8b9bb4]/40 bg-[#1a2130] text-[#8b9bb4]",
    };
  }
  if (solveResult.status === "open_circuit") {
    return {
      label: "OPEN CIRCUIT",
      className: "border-[#f59e0b]/45 bg-[#f59e0b]/12 text-[#f59e0b]",
    };
  }
  if (solveResult.status === "singular") {
    return {
      label: "SINGULAR",
      className: "border-[#ef4444]/50 bg-[#ef4444]/12 text-[#ef4444]",
    };
  }
  const n = solveResult.loops.length;
  return {
    label: `${n}×${n} KVL`,
    className: "border-[#10b981]/50 bg-[#10b981]/12 text-[#10b981]",
  };
}

export function TopBar({ state, dispatch }: TopBarProps) {
  const [showHelp, setShowHelp] = useState(false);
  const badge = getStatusBadge(state);
  const isFaultMode = state.appMode === "fault_game";

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#232b3a] bg-[#121722] px-3 sm:px-4">
      {/* Brand + Preset selector */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1"
              y="1"
              width="26"
              height="26"
              rx="6"
              fill="#0b0e14"
              stroke="#232b3a"
              strokeWidth="1.5"
            />
            <rect
              x="6"
              y="7"
              width="10"
              height="14"
              rx="1.5"
              stroke="#38bdf8"
              strokeWidth="1.8"
            />
            <rect
              x="16"
              y="7"
              width="6"
              height="14"
              rx="1.5"
              stroke="#f59e0b"
              strokeWidth="1.8"
            />
            <circle cx="16" cy="7" r="2" fill="#e6edf7" />
            <circle cx="16" cy="21" r="2" fill="#e6edf7" />
          </svg>
          <div className="leading-tight hidden sm:block">
            <div className="text-sm font-semibold tracking-tight text-[#e6edf7]">
              MeshLab Studio
            </div>
            <div className="font-mono text-[10px] tracking-wider text-[#8b9bb4] uppercase">
              KVL · Linear Algebra
            </div>
          </div>
        </div>

        <div className="h-6 w-px bg-[#232b3a] hidden md:block" />

        <label className="sr-only" htmlFor="preset-select">
          Circuit Preset
        </label>
        <select
          id="preset-select"
          value={state.presetId}
          disabled={isFaultMode}
          onChange={(e) =>
            dispatch({ type: "LOAD_PRESET", presetId: e.target.value })
          }
          className="h-8 max-w-[180px] rounded-md border border-[#232b3a] bg-[#0b0e14] px-2.5 text-xs font-medium text-[#e6edf7] outline-none transition hover:border-[#38bdf8]/50 focus:border-[#38bdf8] disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-[220px]"
        >
          {CIRCUIT_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </div>

      {/* Mode segmented toggle */}
      <div
        role="tablist"
        aria-label="Workspace mode"
        className="flex shrink-0 items-center rounded-md border border-[#232b3a] bg-[#0b0e14] p-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!isFaultMode}
          onClick={() => dispatch({ type: "SET_APP_MODE", appMode: "lab" })}
          className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
            !isFaultMode
              ? "bg-[#1a2130] text-[#38bdf8] shadow-sm"
              : "text-[#8b9bb4] hover:text-[#e6edf7]"
          }`}
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>Lab</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isFaultMode}
          onClick={() =>
            dispatch({ type: "SET_APP_MODE", appMode: "fault_game" })
          }
          className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
            isFaultMode
              ? "bg-[#1a2130] text-[#f59e0b] shadow-sm"
              : "text-[#8b9bb4] hover:text-[#e6edf7]"
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Find the Fault</span>
          <span className="sm:hidden">Fault</span>
        </button>
      </div>

      {/* Actions + Status Pill */}
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          disabled={isFaultMode || state.history.past.length === 0}
          onClick={() => dispatch({ type: "UNDO" })}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] transition hover:border-[#38bdf8]/50 hover:text-[#e6edf7] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          disabled={isFaultMode || state.history.future.length === 0}
          onClick={() => dispatch({ type: "REDO" })}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] transition hover:border-[#38bdf8]/50 hover:text-[#e6edf7] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title={isFaultMode ? "New Fault Scenario" : "Reset Preset"}
          aria-label="Reset"
          onClick={() => dispatch({ type: "RESET_PRESET" })}
          className="flex h-8 w-8 items-center justify-center rounded-md border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] transition hover:border-[#38bdf8]/50 hover:text-[#e6edf7]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          title="Play / Pause Current Animation (Space)"
          aria-label={state.simPaused ? "Play animation" : "Pause animation"}
          onClick={() => dispatch({ type: "TOGGLE_SIM_PAUSED" })}
          className={`flex h-8 w-8 items-center justify-center rounded-md border transition ${
            state.simPaused
              ? "border-[#f59e0b]/50 bg-[#f59e0b]/15 text-[#f59e0b]"
              : "border-[#232b3a] bg-[#0b0e14] text-[#38bdf8] hover:border-[#38bdf8]/50"
          }`}
        >
          {state.simPaused ? (
            <Play className="h-3.5 w-3.5" />
          ) : (
            <Pause className="h-3.5 w-3.5" />
          )}
        </button>

        <div className="relative">
          <button
            type="button"
            title="Keyboard Shortcuts"
            aria-label="Keyboard Shortcuts"
            onClick={() => setShowHelp((prev) => !prev)}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] transition hover:border-[#38bdf8]/50 hover:text-[#e6edf7]"
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
          {showHelp && (
            <div className="absolute right-0 top-10 z-50 w-64 rounded-lg border border-[#232b3a] bg-[#1a2130] p-3 shadow-xl">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#e6edf7]">
                <span>Keyboard Shortcuts</span>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  className="text-[#8b9bb4] hover:text-[#e6edf7]"
                >
                  ×
                </button>
              </div>
              <dl className="space-y-1.5 text-xs">
                {[
                  ["Ctrl / Cmd + Z", "Undo edit"],
                  ["Ctrl / Cmd + Y", "Redo edit"],
                  ["Delete / Backspace", "Delete selected part"],
                  ["Space", "Play / pause flow"],
                  ["Esc", "Cancel active tool"],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center justify-between">
                    <dt className="rounded border border-[#232b3a] bg-[#0b0e14] px-1.5 py-0.5 font-mono text-[10px] text-[#38bdf8]">
                      {key}
                    </dt>
                    <dd className="text-[#8b9bb4]">{desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </div>

        <span
          className={`ml-1 hidden items-center rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold tracking-wider tabular-nums lg:inline-flex ${badge.className}`}
        >
          {badge.label}
        </span>
      </div>
    </header>
  );
}
