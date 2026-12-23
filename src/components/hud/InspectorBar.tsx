import {
  ArrowLeftRight,
  RotateCw,
  ShieldAlert,
  ToggleRight,
  Trash2,
} from "lucide-react";
import type { LabAction, LabState } from "../../state/labReducer";

interface InspectorBarProps {
  state: LabState;
  dispatch: React.Dispatch<LabAction>;
}

const STATUS_STYLE: Record<string, string> = {
  off: "border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4]",
  normal: "border-[#10b981]/50 bg-[#10b981]/12 text-[#10b981]",
  warm: "border-[#f59e0b]/50 bg-[#f59e0b]/12 text-[#f59e0b]",
  overload: "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]",
  blown: "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]",
  fault_open: "border-[#ef4444]/50 bg-[#ef4444]/12 text-[#ef4444]",
  fault_short: "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]",
};

export function InspectorBar({ state, dispatch }: InspectorBarProps) {
  const blownFuseExists =
    state.solveResult.blownFuseIds.length > 0 ||
    state.components.some((c) => c.type === "fuse" && c.blown);

  const selectedComp = state.components.find(
    (c) => c.id === state.selectedPartId,
  );
  const selectedWire = state.wires.find((w) => w.id === state.selectedPartId);
  const branch = selectedComp
    ? state.solveResult.branches.find((b) => b.componentId === selectedComp.id)
    : undefined;

  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:px-4">
      {blownFuseExists && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-[#ef4444]/55 bg-[#ef4444]/12 px-3 py-1.5">
          <div className="flex items-center gap-2 text-xs text-[#fecaca]">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#ef4444]" />
            <span>
              Fuse blown by overload current. Raise its safe limit or replace it
              to re-energize.
            </span>
          </div>
          <button
            type="button"
            onClick={() => dispatch({ type: "REPLACE_BLOWN_FUSES" })}
            className="shrink-0 rounded border border-[#ef4444]/60 bg-[#ef4444]/20 px-2.5 py-1 text-xs font-semibold text-[#fef2f2] transition hover:bg-[#ef4444]/35"
          >
            Replace Blown Fuse
          </button>
        </div>
      )}

      {selectedComp ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Identity & live telemetry */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-1 font-mono text-xs font-semibold text-[#38bdf8]">
              {selectedComp.label}
              <span className="ml-1.5 text-[10px] font-normal text-[#8b9bb4] uppercase">
                {selectedComp.type}
              </span>
            </div>

            {branch && (
              <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
                <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#38bdf8]">
                  {Math.abs(branch.current).toFixed(2)} A
                </span>
                <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#e6edf7]">
                  {Math.abs(branch.voltageDrop).toFixed(2)} V
                </span>
                <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#f59e0b]">
                  {branch.power.toFixed(2)} W
                </span>
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    STATUS_STYLE[branch.status] ?? STATUS_STYLE.off
                  }`}
                >
                  {branch.status.replace("_", " ")}
                </span>
              </div>
            )}
          </div>

          {/* Sliders */}
          <div className="flex flex-wrap items-center gap-3">
            {selectedComp.type === "battery" && (
              <label className="flex items-center gap-2 text-xs text-[#8b9bb4]">
                <span>V</span>
                <input
                  type="range"
                  min={1}
                  max={48}
                  step={1}
                  value={selectedComp.voltage ?? 12}
                  className="lab-slider w-24"
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_COMPONENT",
                      id: selectedComp.id,
                      patch: { voltage: Number(e.target.value) },
                    })
                  }
                />
                <input
                  type="number"
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={selectedComp.voltage ?? 12}
                  className="h-7 w-14 rounded border border-[#232b3a] bg-[#0b0e14] px-1.5 font-mono text-xs text-[#e6edf7] tabular-nums outline-none focus:border-[#38bdf8]"
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_COMPONENT",
                      id: selectedComp.id,
                      patch: { voltage: Math.max(0, Number(e.target.value) || 0) },
                      recordHistory: true,
                    })
                  }
                />
              </label>
            )}

            {(selectedComp.type === "resistor" ||
              selectedComp.type === "bulb") && (
              <label className="flex items-center gap-2 text-xs text-[#8b9bb4]">
                <span>Ω</span>
                <input
                  type="range"
                  min={0.5}
                  max={40}
                  step={0.5}
                  value={selectedComp.resistance ?? 4}
                  className="lab-slider w-24"
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_COMPONENT",
                      id: selectedComp.id,
                      patch: { resistance: Number(e.target.value) },
                    })
                  }
                />
                <input
                  type="number"
                  min={0.1}
                  max={1000}
                  step={0.5}
                  value={selectedComp.resistance ?? 4}
                  className="h-7 w-14 rounded border border-[#232b3a] bg-[#0b0e14] px-1.5 font-mono text-xs text-[#e6edf7] tabular-nums outline-none focus:border-[#38bdf8]"
                  onChange={(e) =>
                    dispatch({
                      type: "UPDATE_COMPONENT",
                      id: selectedComp.id,
                      patch: {
                        resistance: Math.max(0.1, Number(e.target.value) || 0.1),
                      },
                      recordHistory: true,
                    })
                  }
                />
              </label>
            )}

            <label className="flex items-center gap-2 text-xs text-[#8b9bb4]">
              <span>Limit</span>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.5}
                value={selectedComp.maxCurrent}
                className="lab-slider w-20"
                onChange={(e) =>
                  dispatch({
                    type: "UPDATE_COMPONENT",
                    id: selectedComp.id,
                    patch: { maxCurrent: Number(e.target.value) },
                  })
                }
              />
              <span className="w-10 font-mono text-xs text-[#e6edf7] tabular-nums">
                {selectedComp.maxCurrent.toFixed(1)}A
              </span>
            </label>

            {/* Quick actions */}
            <div className="flex items-center gap-1">
              {selectedComp.type === "switch" && (
                <button
                  type="button"
                  title="Toggle Switch"
                  onClick={() =>
                    dispatch({ type: "TOGGLE_SWITCH", id: selectedComp.id })
                  }
                  className="inline-flex h-7 items-center gap-1 rounded border border-[#232b3a] bg-[#0b0e14] px-2 text-[11px] font-medium text-[#e6edf7] hover:border-[#38bdf8]/50 hover:text-[#38bdf8]"
                >
                  <ToggleRight className="h-3.5 w-3.5" />
                  {selectedComp.closed === false ? "Close" : "Open"}
                </button>
              )}
              <button
                type="button"
                title="Rotate 90°"
                aria-label="Rotate 90 degrees"
                onClick={() =>
                  dispatch({ type: "ROTATE_COMPONENT", id: selectedComp.id })
                }
                className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#e6edf7]"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Flip Polarity (a ↔ b)"
                aria-label="Flip Polarity"
                onClick={() =>
                  dispatch({ type: "FLIP_COMPONENT", id: selectedComp.id })
                }
                className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#e6edf7]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="Delete Component (Del)"
                aria-label="Delete Component"
                onClick={() =>
                  dispatch({ type: "DELETE_PART", id: selectedComp.id })
                }
                className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#0b0e14] text-[#8b9bb4] hover:border-[#ef4444]/60 hover:text-[#ef4444]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : selectedWire ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 font-semibold text-[#38bdf8]">
              {selectedWire.id} · WIRE
            </span>
            <span className="text-[#8b9bb4]">
              Current:{" "}
              <strong className="text-[#e6edf7]">
                {Math.abs(
                  state.solveResult.wireCurrents[selectedWire.id] ?? 0,
                ).toFixed(2)}{" "}
                A
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              dispatch({ type: "DELETE_PART", id: selectedWire.id })
            }
            className="inline-flex h-7 items-center gap-1 rounded border border-[#232b3a] bg-[#0b0e14] px-2 text-xs text-[#8b9bb4] hover:border-[#ef4444]/60 hover:text-[#ef4444]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Wire
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8b9bb4]">
          <span>
            Click any component to tune voltage, resistance, or safe current
            limit. Hover a loop to sync equations & matrix rows.
          </span>
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#10b981]">
              P<sub>in</sub>{" "}
              {state.solveResult.verification.powerSupplied.toFixed(1)} W
            </span>
            <span className="rounded border border-[#232b3a] bg-[#0b0e14] px-2 py-0.5 text-[#f59e0b]">
              P<sub>out</sub>{" "}
              {state.solveResult.verification.powerDissipated.toFixed(1)} W
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
