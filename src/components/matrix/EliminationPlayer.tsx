import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { formatNumber, toFraction } from "../../engine/gaussianSolver";
import { toSubscript } from "../../engine/matrixBuilder";
import type { EliminationStep, MeshLoop } from "../../engine/types";

interface EliminationPlayerProps {
  loops: readonly MeshLoop[];
  steps: readonly EliminationStep[];
  hoveredLoopId: string | null;
  selectedLoopId: string | null;
  onHoverLoop: (loopId: string | null) => void;
  onSelectLoop: (loopId: string) => void;
}

const STEP_BADGE: Record<EliminationStep["type"], string> = {
  INITIAL: "border-[#232b3a] bg-[#1a2130] text-[#8b9bb4]",
  SWAP: "border-[#f59e0b]/50 bg-[#f59e0b]/15 text-[#f59e0b]",
  ELIMINATE: "border-[#38bdf8]/50 bg-[#38bdf8]/15 text-[#38bdf8]",
  NORMALIZE: "border-[#10b981]/50 bg-[#10b981]/15 text-[#10b981]",
  BACK_SUB: "border-[#38bdf8]/50 bg-[#38bdf8]/15 text-[#38bdf8]",
  DONE: "border-[#10b981]/60 bg-[#10b981]/15 text-[#10b981]",
};

export function EliminationPlayer({
  loops,
  steps,
  hoveredLoopId,
  selectedLoopId,
  onHoverLoop,
  onSelectLoop,
}: EliminationPlayerProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [useFractions, setUseFractions] = useState(false);

  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const step = steps[safeIndex];

  useEffect(() => {
    if (stepIndex >= steps.length && steps.length > 0) {
      setStepIndex(steps.length - 1);
      setPlaying(false);
    }
  }, [steps.length, stepIndex]);

  useEffect(() => {
    if (!playing || steps.length <= 1) return;
    if (safeIndex >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const ms = Math.round(1350 / speed);
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
    }, ms);
    return () => window.clearTimeout(timer);
  }, [playing, safeIndex, speed, steps.length]);

  if (!step || steps.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#232b3a] bg-[#0b0e14]/70 p-6 text-center text-xs text-[#8b9bb4]">
        Gaussian elimination steps appear automatically when a solvable mesh
        matrix exists.
      </div>
    );
  }

  const nRows = step.matrix.length;
  const nCols = step.matrix[0]?.length ?? 0;
  const varCount = nCols - 1;
  const changedSet = new Set(step.changedCells.map(([r, c]) => `${r},${c}`));

  const fmtCell = (val: number) =>
    useFractions ? toFraction(val, 24) : formatNumber(val, 2);

  return (
    <div className="space-y-3">
      {/* Banner */}
      <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider ${
                STEP_BADGE[step.type]
              }`}
            >
              {step.type}
            </span>
            <span className="text-xs font-semibold text-[#e6edf7]">
              {step.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setUseFractions((prev) => !prev)}
            className="rounded border border-[#232b3a] bg-[#1a2130] px-2 py-0.5 font-mono text-[10px] text-[#38bdf8] hover:border-[#38bdf8]/50"
          >
            {useFractions ? "Fractions" : "Decimals"}
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-xs text-[#e6edf7] tabular-nums">
          <span>{step.formula}</span>
          {step.multiplier !== null && step.type === "ELIMINATE" && (
            <span className="rounded border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-1.5 py-0.5 text-[10px] text-[#38bdf8]">
              m = {useFractions ? toFraction(step.multiplier) : formatNumber(step.multiplier, 3)}
            </span>
          )}
        </div>
      </div>

      {/* Augmented Matrix [A | b] with CSS brackets */}
      <div className="overflow-x-auto rounded-lg border border-[#232b3a] bg-[#0b0e14] p-4">
        <div className="mx-auto flex w-fit items-stretch gap-2">
          {/* Left bracket */}
          <div className="w-2.5 rounded-l border-y-2 border-l-2 border-[#475569]" />

          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${varCount}, minmax(56px, 1fr)) 10px minmax(56px, 1fr)`,
            }}
          >
            {/* Column headers */}
            {Array.from({ length: varCount }).map((_, c) => (
              <div
                key={`hdr-${c}`}
                className="text-center font-mono text-[10px] text-[#8b9bb4]"
              >
                I{toSubscript(c + 1)}
              </div>
            ))}
            <div />
            <div className="text-center font-mono text-[10px] text-[#f59e0b]">
              b
            </div>

            {/* Matrix rows */}
            {step.matrix.map((row, r) => {
              const loop = step.type === "INITIAL" ? loops[r] : undefined;
              const isLoopHighlighted =
                loop &&
                (hoveredLoopId === loop.id || selectedLoopId === loop.id);
              const isRowActive = step.activeRow === r;

              return (
                <div
                  key={`row-wrap-${r}`}
                  className="contents"
                  onMouseEnter={() => loop && onHoverLoop(loop.id)}
                  onMouseLeave={() => loop && onHoverLoop(null)}
                  onClick={() => loop && onSelectLoop(loop.id)}
                >
                  {row.map((val, c) => {
                    const isPivot =
                      step.pivotRow === r && step.pivotCol === c;
                    const isChanged = changedSet.has(`${r},${c}`);
                    const isRhs = c === varCount;

                    const cellContent = (
                      <div
                        key={`${safeIndex}-${r}-${c}`}
                        className={`flex h-9 items-center justify-center rounded border px-1.5 font-mono text-xs tabular-nums transition ${
                          loop ? "cursor-pointer" : ""
                        } ${
                          isPivot
                            ? "border-[#38bdf8] bg-[#38bdf8]/20 font-semibold text-[#e6edf7] ring-1 ring-[#38bdf8]/70"
                            : isLoopHighlighted
                              ? "border-[#38bdf8]/70 bg-[#38bdf8]/15 text-[#e6edf7]"
                              : isRowActive
                                ? "border-[#38bdf8]/35 bg-[#1a2130] text-[#e6edf7]"
                                : isRhs
                                  ? "border-[#232b3a] bg-[#121722] font-medium text-[#f59e0b]"
                                  : "border-[#232b3a] bg-[#121722] text-[#e6edf7]"
                        } ${isChanged ? "animate-cell-flash" : ""}`}
                        style={
                          isLoopHighlighted && loop
                            ? {
                                borderColor: loop.color,
                                boxShadow: `inset 0 0 0 1px ${loop.color}55`,
                              }
                            : undefined
                        }
                      >
                        {fmtCell(val)}
                      </div>
                    );

                    if (isRhs) {
                      return (
                        <div key={`sep-rhs-${r}`} className="contents">
                          <div className="mx-auto h-full w-px bg-[#334155]" />
                          {cellContent}
                        </div>
                      );
                    }
                    return cellContent;
                  })}
                </div>
              );
            })}
          </div>

          {/* Right bracket */}
          <div className="w-2.5 rounded-r border-y-2 border-r-2 border-[#475569]" />
        </div>

        {/* Row count hint on initial step */}
        {step.type === "INITIAL" && (
          <p className="mt-2.5 text-center text-[10px] text-[#8b9bb4]">
            Hover or click any row ({nRows}×{varCount}) to highlight its loop on
            the circuit canvas.
          </p>
        )}
      </div>

      {/* Solved current chips during BACK_SUB / DONE */}
      {step.currentValues && (
        <div className="flex flex-wrap items-center gap-2">
          {step.currentValues.map((val, idx) => {
            const color = loops[idx]?.color ?? "#38bdf8";
            return (
              <div
                key={`sol-${idx}`}
                className="flex items-center gap-1.5 rounded-md border border-[#232b3a] bg-[#0b0e14] px-2.5 py-1.5 font-mono text-xs tabular-nums"
              >
                <span style={{ color }} className="font-semibold">
                  I{toSubscript(idx + 1)}
                </span>
                <span className="text-[#8b9bb4]">=</span>
                <span
                  className={
                    val === null ? "text-[#475569]" : "font-semibold text-[#e6edf7]"
                  }
                >
                  {val === null ? "?" : `${formatNumber(val, 2)} A`}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Playback controls & scrubber */}
      <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-2.5">
        <input
          type="range"
          min={0}
          max={Math.max(0, steps.length - 1)}
          value={safeIndex}
          aria-label="Elimination step scrubber"
          onChange={(e) => {
            setPlaying(false);
            setStepIndex(Number(e.target.value));
          }}
          className="lab-slider mb-2.5 w-full"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="First step"
              aria-label="First step"
              disabled={safeIndex === 0}
              onClick={() => {
                setPlaying(false);
                setStepIndex(0);
              }}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#121722] text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#e6edf7] disabled:opacity-35"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Previous step"
              aria-label="Previous step"
              disabled={safeIndex === 0}
              onClick={() => {
                setPlaying(false);
                setStepIndex((prev) => Math.max(0, prev - 1));
              }}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#121722] text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#e6edf7] disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title={playing ? "Pause" : "Play steps"}
              aria-label={playing ? "Pause elimination" : "Play elimination"}
              onClick={() => {
                if (safeIndex >= steps.length - 1) setStepIndex(0);
                setPlaying((prev) => !prev);
              }}
              className="flex h-7 items-center gap-1 rounded border border-[#38bdf8]/50 bg-[#38bdf8]/15 px-2.5 text-xs font-medium text-[#38bdf8] hover:bg-[#38bdf8]/25"
            >
              {playing ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              title="Next step"
              aria-label="Next step"
              disabled={safeIndex >= steps.length - 1}
              onClick={() => {
                setPlaying(false);
                setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
              }}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#121722] text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#e6edf7] disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Last step"
              aria-label="Last step"
              disabled={safeIndex >= steps.length - 1}
              onClick={() => {
                setPlaying(false);
                setStepIndex(steps.length - 1);
              }}
              className="flex h-7 w-7 items-center justify-center rounded border border-[#232b3a] bg-[#121722] text-[#8b9bb4] hover:border-[#38bdf8]/50 hover:text-[#e6edf7] disabled:opacity-35"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded border border-[#232b3a] font-mono text-[10px]">
              {([0.5, 1, 2] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSpeed(s)}
                  className={`px-1.5 py-0.5 ${
                    speed === s
                      ? "bg-[#1a2130] text-[#38bdf8]"
                      : "bg-[#121722] text-[#8b9bb4] hover:text-[#e6edf7]"
                  }`}
                >
                  {s}×
                </button>
              ))}
            </div>
            <span className="font-mono text-[11px] text-[#8b9bb4] tabular-nums">
              {safeIndex + 1} / {steps.length}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
