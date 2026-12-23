import type { WireSegment } from "../../engine/types";
import type { ToolMode } from "../../state/labReducer";

interface WireLayerProps {
  wires: readonly WireSegment[];
  wireCurrents: Readonly<Record<string, number>>;
  selectedPartId: string | null;
  isShortCircuit: boolean;
  simPaused: boolean;
  showConventionalCurrent: boolean;
  toolMode: ToolMode;
  onWireClick: (wire: WireSegment) => void;
}

export function WireLayer({
  wires,
  wireCurrents,
  selectedPartId,
  isShortCircuit,
  simPaused,
  showConventionalCurrent,
  toolMode,
  onWireClick,
}: WireLayerProps) {
  const cursorClass =
    toolMode === "probe"
      ? "cursor-crosshair"
      : toolMode === "delete"
        ? "cursor-pointer"
        : "cursor-pointer";

  return (
    <g aria-label="Circuit wires">
      {wires.map((wire) => {
        const rawI = wireCurrents[wire.id] ?? 0;
        const absI = Math.abs(rawI);
        const flowing = absI >= 1e-4;
        const selected = selectedPartId === wire.id;
        const overloaded = isShortCircuit || absI >= 5;

        const dir = showConventionalCurrent ? Math.sign(rawI) : -Math.sign(rawI);
        const duration = Math.max(0.2, Math.min(2.5, 1.4 / Math.max(absI, 0.25)));

        return (
          <g
            key={wire.id}
            onClick={(e) => {
              e.stopPropagation();
              onWireClick(wire);
            }}
            className={cursorClass}
          >
            {/* Wide invisible hit target for easy probing/selection */}
            <line
              x1={wire.a.x}
              y1={wire.a.y}
              x2={wire.b.x}
              y2={wire.b.y}
              stroke="transparent"
              strokeWidth={18}
              strokeLinecap="round"
            />

            {/* Selection highlight halo */}
            {selected && (
              <line
                x1={wire.a.x}
                y1={wire.a.y}
                x2={wire.b.x}
                y2={wire.b.y}
                stroke="#38bdf8"
                strokeOpacity={0.35}
                strokeWidth={10}
                strokeLinecap="round"
              />
            )}

            {/* Outer insulation jacket */}
            <line
              x1={wire.a.x}
              y1={wire.a.y}
              x2={wire.b.x}
              y2={wire.b.y}
              stroke={overloaded ? "#ef4444" : "#334155"}
              strokeWidth={4.5}
              strokeLinecap="round"
              className={overloaded ? "animate-overload-pulse" : undefined}
            />

            {/* Inner conductor core */}
            <line
              x1={wire.a.x}
              y1={wire.a.y}
              x2={wire.b.x}
              y2={wire.b.y}
              stroke={overloaded ? "#7f1d1d" : "#161d2b"}
              strokeWidth={2.5}
              strokeLinecap="round"
            />

            {/* Animated current dots */}
            {(flowing || isShortCircuit) && (
              <line
                x1={wire.a.x}
                y1={wire.a.y}
                x2={wire.b.x}
                y2={wire.b.y}
                stroke={overloaded ? "#fca5a5" : "#38bdf8"}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeDasharray="6 10"
                className={
                  overloaded
                    ? "animate-current-flow animate-overload-pulse"
                    : "animate-current-flow"
                }
                style={{
                  animationDuration: isShortCircuit ? "0.22s" : `${duration.toFixed(3)}s`,
                  animationDirection: dir < 0 ? "reverse" : "normal",
                  animationPlayState: simPaused ? "paused" : "running",
                }}
              />
            )}

            {/* Junction endpoint dots */}
            <circle cx={wire.a.x} cy={wire.a.y} r={3.5} fill="#475569" />
            <circle cx={wire.b.x} cy={wire.b.y} r={3.5} fill="#475569" />
          </g>
        );
      })}
    </g>
  );
}
