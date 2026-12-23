import {
  Activity,
  BatteryCharging,
  Cable,
  Lightbulb,
  MousePointer2,
  Shield,
  ToggleRight,
  Trash2,
  Waves,
} from "lucide-react";
import type { ComponentType } from "../../engine/types";
import type { ToolMode } from "../../state/labReducer";

interface PartPaletteProps {
  toolMode: ToolMode;
  isFaultMode: boolean;
  showConventionalCurrent: boolean;
  onSelectTool: (mode: ToolMode) => void;
  onToggleCurrentDirection: () => void;
  onStartPartDrag: (type: ComponentType) => void;
}

const TOOLS: { mode: ToolMode; label: string; icon: typeof MousePointer2; faultSafe: boolean }[] = [
  { mode: "select", label: "Select", icon: MousePointer2, faultSafe: true },
  { mode: "probe", label: "Probe", icon: Activity, faultSafe: true },
  { mode: "wire", label: "Wire", icon: Cable, faultSafe: false },
  { mode: "delete", label: "Delete", icon: Trash2, faultSafe: false },
];

const PARTS: { type: ComponentType; label: string; icon: typeof BatteryCharging }[] = [
  { type: "battery", label: "Battery", icon: BatteryCharging },
  { type: "resistor", label: "Resistor", icon: Waves },
  { type: "bulb", label: "Bulb", icon: Lightbulb },
  { type: "fuse", label: "Fuse", icon: Shield },
  { type: "switch", label: "Switch", icon: ToggleRight },
];

export function PartPalette({
  toolMode,
  isFaultMode,
  showConventionalCurrent,
  onSelectTool,
  onToggleCurrentDirection,
  onStartPartDrag,
}: PartPaletteProps) {
  return (
    <aside
      aria-label="Circuit tools and parts palette"
      className="z-10 flex w-14 shrink-0 flex-col items-center gap-1 border-r border-[#232b3a] bg-[#121722]/95 py-2 backdrop-blur-sm"
    >
      <div className="flex flex-col items-center gap-1">
        {TOOLS.map(({ mode, label, icon: Icon, faultSafe }) => {
          const disabled = isFaultMode && !faultSafe;
          const active = toolMode === mode;
          return (
            <button
              key={mode}
              type="button"
              title={disabled ? `${label} (Lab mode only)` : label}
              aria-label={label}
              disabled={disabled}
              onClick={() => onSelectTool(mode)}
              className={`flex h-9 w-10 flex-col items-center justify-center gap-0.5 rounded-md border text-[8.5px] font-medium transition ${
                active
                  ? "border-[#38bdf8]/60 bg-[#38bdf8]/15 text-[#38bdf8]"
                  : "border-transparent text-[#8b9bb4] hover:border-[#232b3a] hover:bg-[#1a2130] hover:text-[#e6edf7]"
              } disabled:cursor-not-allowed disabled:opacity-30`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="my-1 h-px w-8 bg-[#232b3a]" />

      <div className="flex flex-col items-center gap-1">
        {PARTS.map(({ type, label, icon: Icon }) => {
          const active = toolMode === `place:${type}`;
          return (
            <button
              key={type}
              type="button"
              draggable={!isFaultMode}
              disabled={isFaultMode}
              title={
                isFaultMode
                  ? `${label} (Lab mode only)`
                  : `Click or drag to place ${label}`
              }
              aria-label={`Place ${label}`}
              onClick={() => onSelectTool(active ? "select" : `place:${type}`)}
              onDragStart={(e) => {
                e.dataTransfer.setData("application/x-meshlab-part", type);
                e.dataTransfer.effectAllowed = "copy";
                onStartPartDrag(type);
              }}
              className={`flex h-9 w-10 flex-col items-center justify-center gap-0.5 rounded-md border text-[8px] font-medium transition ${
                active
                  ? "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#f59e0b]"
                  : "border-transparent text-[#8b9bb4] hover:border-[#232b3a] hover:bg-[#1a2130] hover:text-[#e6edf7]"
              } disabled:cursor-not-allowed disabled:opacity-30`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-auto flex flex-col items-center gap-1.5 pt-2">
        <button
          type="button"
          onClick={onToggleCurrentDirection}
          title={
            showConventionalCurrent
              ? "Showing conventional current (+ → −). Click for electron flow."
              : "Showing electron flow (− → +). Click for conventional current."
          }
          className="flex h-8 w-10 flex-col items-center justify-center rounded-md border border-[#232b3a] bg-[#0b0e14] font-mono text-[8.5px] font-semibold text-[#38bdf8] transition hover:border-[#38bdf8]/50"
        >
          <span>{showConventionalCurrent ? "+→−" : "e⁻"}</span>
        </button>
        <div
          title="Grid snap size"
          className="rounded border border-[#232b3a] bg-[#0b0e14] px-1.5 py-0.5 font-mono text-[8.5px] text-[#8b9bb4] tabular-nums"
        >
          40px
        </div>
      </div>
    </aside>
  );
}
