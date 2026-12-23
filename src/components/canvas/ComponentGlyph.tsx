import type {
  BranchResult,
  CircuitComponent,
  GridPoint,
} from "../../engine/types";
import type { ToolMode } from "../../state/labReducer";

interface ComponentGlyphProps {
  component: CircuitComponent;
  branch?: BranchResult;
  selected: boolean;
  isFaultMasked: boolean;
  isProbed: boolean;
  toolMode: ToolMode;
  showConventionalCurrent: boolean;
  simPaused: boolean;
  onBodyPointerDown: (e: React.PointerEvent, component: CircuitComponent) => void;
  onTerminalPointerDown: (
    e: React.PointerEvent,
    component: CircuitComponent,
    end: "a" | "b",
  ) => void;
  onClick: (e: React.MouseEvent, component: CircuitComponent) => void;
}

function getThermalColor(loadRatio: number, status?: BranchResult["status"]): string {
  if (status === "blown" || status === "overload") return "#ef4444";
  if (loadRatio > 0.75) return "#f59e0b";
  return "#38bdf8";
}

function labelDisplay(
  comp: CircuitComponent,
  isFaultMasked: boolean,
): { main: string; value: string } {
  if (comp.type === "battery") {
    return {
      main: comp.label,
      value: isFaultMasked ? "? V" : `${(comp.voltage ?? 0).toFixed(0)}V`,
    };
  }
  if (comp.type === "resistor" || comp.type === "bulb") {
    return {
      main: comp.label,
      value: isFaultMasked ? "" : `${(comp.resistance ?? 0).toFixed(0)}Ω`,
    };
  }
  if (comp.type === "fuse") {
    return { main: comp.label, value: `${comp.maxCurrent.toFixed(1)}A` };
  }
  return { main: comp.label, value: comp.closed === false ? "OPEN" : "ON" };
}

export function ComponentGlyph({
  component,
  branch,
  selected,
  isFaultMasked,
  isProbed,
  toolMode,
  showConventionalCurrent,
  simPaused,
  onBodyPointerDown,
  onTerminalPointerDown,
  onClick,
}: ComponentGlyphProps) {
  const { a, b } = component;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return null;

  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const mid: GridPoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const upsideDown = angleDeg > 90 || angleDeg < -90;

  const current = branch?.current ?? 0;
  const absI = Math.abs(current);
  const power = branch?.power ?? 0;
  const loadRatio = branch?.loadRatio ?? 0;
  const status = branch?.status ?? "off";
  const isBlown = status === "blown";
  const isOverload = status === "overload";
  const isShortVisual = status === "fault_short" && !isFaultMasked;
  const isOpenVisual = status === "fault_open" && !isFaultMasked;

  const halfBody = Math.min(26, Math.max(18, length * 0.34));
  const labels = labelDisplay(component, isFaultMasked);
  const bulbGlow =
    component.type === "bulb" ? Math.min(1, power / 14) : 0;
  const flowColor = isOverload || isShortVisual ? "#ef4444" : "#38bdf8";
  const flowDur = Math.max(0.2, Math.min(2.5, 1.4 / Math.max(absI, 0.25)));
  const flowDir = showConventionalCurrent ? Math.sign(current) : -Math.sign(current);

  const showLiveBadge = !isFaultMasked || isProbed;
  const gradId = `bulb-glow-${component.id}`;

  return (
    <g
      data-component-id={component.id}
      className={
        toolMode === "probe"
          ? "cursor-crosshair"
          : toolMode === "delete"
            ? "cursor-pointer"
            : "cursor-grab active:cursor-grabbing"
      }
      onClick={(e) => onClick(e, component)}
    >
      {/* Rotated symbol assembly anchored at midpoint */}
      <g
        transform={`translate(${mid.x}, ${mid.y}) rotate(${angleDeg})`}
        onPointerDown={(e) => onBodyPointerDown(e, component)}
      >
        {/* Invisible wide drag/click target */}
        <rect
          x={-length / 2}
          y={-22}
          width={length}
          height={44}
          fill="transparent"
        />

        {/* Selection outline */}
        {selected && (
          <rect
            x={-length / 2 + 4}
            y={-24}
            width={Math.max(16, length - 8)}
            height={48}
            rx={8}
            fill="#38bdf8"
            fillOpacity={0.08}
            stroke="#38bdf8"
            strokeOpacity={0.65}
            strokeWidth={1.3}
            strokeDasharray="4 3"
          />
        )}

        {/* Lead wires from terminals a (-length/2) and b (+length/2) to symbol */}
        <line
          x1={-length / 2}
          y1={0}
          x2={-halfBody}
          y2={0}
          stroke={isBlown ? "#ef4444" : isOverload ? "#ef4444" : "#64748b"}
          strokeWidth={3.2}
        />
        <line
          x1={halfBody}
          y1={0}
          x2={length / 2}
          y2={0}
          stroke={isBlown ? "#ef4444" : isOverload ? "#ef4444" : "#64748b"}
          strokeWidth={3.2}
        />

        {/* Lead current flow dots */}
        {absI >= 1e-4 && (
          <>
            <line
              x1={-length / 2}
              y1={0}
              x2={-halfBody}
              y2={0}
              stroke={flowColor}
              strokeWidth={2}
              strokeDasharray="6 10"
              className="animate-current-flow"
              style={{
                animationDuration: `${flowDur.toFixed(3)}s`,
                animationDirection: flowDir < 0 ? "reverse" : "normal",
                animationPlayState: simPaused ? "paused" : "running",
              }}
            />
            <line
              x1={halfBody}
              y1={0}
              x2={length / 2}
              y2={0}
              stroke={flowColor}
              strokeWidth={2}
              strokeDasharray="6 10"
              className="animate-current-flow"
              style={{
                animationDuration: `${flowDur.toFixed(3)}s`,
                animationDirection: flowDir < 0 ? "reverse" : "normal",
                animationPlayState: simPaused ? "paused" : "running",
              }}
            />
          </>
        )}

        {/* Component-specific symbol */}
        {component.type === "battery" && (
          <g>
            {/* Dark backing capsule */}
            <rect
              x={-16}
              y={-18}
              width={32}
              height={36}
              rx={5}
              fill="#0b0e14"
              stroke="#232b3a"
              strokeWidth={1}
            />
            {/* Short thick negative plate (toward terminal a) */}
            <line x1={-6} y1={-9} x2={-6} y2={9} stroke="#94a3b8" strokeWidth={4} strokeLinecap="round" />
            {/* Long thin positive plate (toward terminal b) */}
            <line x1={6} y1={-15} x2={6} y2={15} stroke="#38bdf8" strokeWidth={2.5} strokeLinecap="round" />
            <text
              x={-13}
              y={-10}
              fill="#8b9bb4"
              fontSize={10}
              textAnchor="middle"
              className="font-mono font-bold select-none"
            >
              −
            </text>
            <text
              x={13}
              y={-10}
              fill="#38bdf8"
              fontSize={10}
              textAnchor="middle"
              className="font-mono font-bold select-none"
            >
              +
            </text>
          </g>
        )}

        {component.type === "resistor" && (
          <g>
            {loadRatio > 0.75 && (
              <rect
                x={-halfBody - 3}
                y={-14}
                width={(halfBody + 3) * 2}
                height={28}
                rx={8}
                fill={getThermalColor(loadRatio, status)}
                fillOpacity={isOverload ? 0.25 : 0.14}
                className={isOverload ? "animate-overload-pulse" : undefined}
              />
            )}
            <polyline
              points={`${-halfBody},0 ${-halfBody + 6},-9 ${-halfBody + 14},9 ${-halfBody + 22},-9 ${-halfBody + 30},9 ${-halfBody + 38},-9 ${halfBody - 6},9 ${halfBody},0`}
              fill="none"
              stroke={
                isOverload || isShortVisual
                  ? "#ef4444"
                  : loadRatio > 0.75
                    ? "#f59e0b"
                    : isOpenVisual
                      ? "#475569"
                      : "#e6edf7"
              }
              strokeWidth={2.4}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={isOpenVisual ? "4 4" : undefined}
            />
          </g>
        )}

        {component.type === "bulb" && (
          <g>
            <defs>
              <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
                <stop
                  offset="0%"
                  stopColor={isOverload ? "#fef08a" : "#fde68a"}
                  stopOpacity={bulbGlow * 0.9}
                />
                <stop
                  offset="45%"
                  stopColor={isOverload ? "#ef4444" : "#f59e0b"}
                  stopOpacity={bulbGlow * 0.45}
                />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity={0} />
              </radialGradient>
            </defs>

            {bulbGlow > 0.02 && (
              <circle
                cx={0}
                cy={0}
                r={26 + bulbGlow * 18}
                fill={`url(#${gradId})`}
                className={isOverload ? "animate-bulb-flicker pointer-events-none" : "pointer-events-none"}
              />
            )}

            {/* Glass envelope */}
            <circle
              cx={0}
              cy={0}
              r={18}
              fill={bulbGlow > 0.02 ? "#2a1e0a" : "#0b0e14"}
              stroke={
                isOverload || isShortVisual
                  ? "#ef4444"
                  : bulbGlow > 0.05
                    ? "#f59e0b"
                    : "#475569"
              }
              strokeWidth={2}
            />

            {/* Filament coil */}
            <path
              d="M -12 0 L -7 0 L -4 -7 L 0 5 L 4 -7 L 7 0 L 12 0"
              fill="none"
              stroke={
                isOpenVisual
                  ? "#475569"
                  : bulbGlow > 0.02
                    ? isOverload
                      ? "#fef08a"
                      : "#fbbf24"
                    : "#64748b"
              }
              strokeWidth={bulbGlow > 0.02 ? 2.4 : 1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={isOpenVisual ? "3 4" : undefined}
            />

            {/* Crack glyph only when NOT masked in fault game */}
            {isOpenVisual && (
              <path
                d="M -6 -13 L -1 -5 L -4 2 L 2 10"
                fill="none"
                stroke="#ef4444"
                strokeWidth={1.3}
                strokeLinecap="round"
              />
            )}
          </g>
        )}

        {component.type === "fuse" && (
          <g>
            {isBlown && (
              <circle
                cx={0}
                cy={0}
                r={21}
                fill="none"
                stroke="#ef4444"
                strokeWidth={1.8}
                strokeOpacity={0.75}
                className="animate-overload-pulse"
              />
            )}
            {/* Glass capsule */}
            <rect
              x={-20}
              y={-9}
              width={40}
              height={18}
              rx={9}
              fill={isBlown ? "#2a1215" : "#0b0e14"}
              stroke={isBlown ? "#ef4444" : "#64748b"}
              strokeWidth={1.8}
            />
            {/* Metal end caps */}
            <rect x={-21} y={-9} width={7} height={18} rx={2} fill={isBlown ? "#7f1d1d" : "#475569"} />
            <rect x={14} y={-9} width={7} height={18} rx={2} fill={isBlown ? "#7f1d1d" : "#475569"} />

            {isBlown ? (
              <>
                <path d="M -14 0 L -5 -3" stroke="#ef4444" strokeWidth={1.8} strokeLinecap="round" />
                <path d="M 14 0 L 5 3" stroke="#ef4444" strokeWidth={1.8} strokeLinecap="round" />
                <circle cx={0} cy={0} r={2.5} fill="#ef4444" />
              </>
            ) : (
              <path
                d="M -14 0 Q -7 -4 0 0 T 14 0"
                fill="none"
                stroke={loadRatio > 0.75 ? "#f59e0b" : "#10b981"}
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            )}
          </g>
        )}

        {component.type === "switch" && (
          <g>
            <rect x={-22} y={-16} width={44} height={24} fill="transparent" />
            <line
              x1={-15}
              y1={0}
              x2={component.closed === false ? 11 : 15}
              y2={component.closed === false ? -15 : 0}
              stroke={component.closed === false ? "#f59e0b" : "#10b981"}
              strokeWidth={3}
              strokeLinecap="round"
            />
            <circle cx={-15} cy={0} r={4} fill="#0b0e14" stroke="#e6edf7" strokeWidth={1.8} />
            <circle cx={15} cy={0} r={4} fill="#0b0e14" stroke="#e6edf7" strokeWidth={1.8} />
          </g>
        )}

        {/* Upright text labels */}
        <g transform={upsideDown ? "rotate(180)" : undefined} className="pointer-events-none select-none">
          <text
            x={0}
            y={component.type === "bulb" ? -25 : -18}
            textAnchor="middle"
            fill="#e6edf7"
            className="font-mono text-[11px] font-semibold tabular-nums"
          >
            {labels.main}
            {labels.value ? ` · ${labels.value}` : ""}
          </text>

          {showLiveBadge && (selected || isProbed || isBlown || isOverload) && (
            <g transform={`translate(0, ${component.type === "bulb" ? 31 : 23})`}>
              <rect
                x={-30}
                y={-9}
                width={60}
                height={15}
                rx={4}
                fill="#0b0e14"
                stroke={isBlown || isOverload ? "#ef4444" : "#38bdf8"}
                strokeWidth={0.9}
              />
              <text
                x={0}
                y={2}
                textAnchor="middle"
                fill={isBlown || isOverload ? "#ef4444" : "#38bdf8"}
                className="font-mono text-[9.5px] font-medium tabular-nums"
              >
                {isBlown ? "BLOWN" : `${absI.toFixed(2)}A`}
              </text>
            </g>
          )}
        </g>
      </g>

      {/* Draggable terminal handles */}
      {toolMode === "select" && !isFaultMasked && (
        <>
          <circle
            cx={a.x}
            cy={a.y}
            r={selected ? 5.5 : 4}
            fill={selected ? "#38bdf8" : "#1a2130"}
            stroke={selected ? "#0b0e14" : "#64748b"}
            strokeWidth={1.6}
            className="cursor-crosshair transition-colors hover:stroke-[#38bdf8]"
            onPointerDown={(e) => onTerminalPointerDown(e, component, "a")}
          />
          <circle
            cx={b.x}
            cy={b.y}
            r={selected ? 5.5 : 4}
            fill={selected ? "#38bdf8" : "#1a2130"}
            stroke={selected ? "#0b0e14" : "#64748b"}
            strokeWidth={1.6}
            className="cursor-crosshair transition-colors hover:stroke-[#38bdf8]"
            onPointerDown={(e) => onTerminalPointerDown(e, component, "b")}
          />
        </>
      )}
      {(toolMode !== "select" || isFaultMasked) && (
        <>
          <circle cx={a.x} cy={a.y} r={3.5} fill="#475569" className="pointer-events-none" />
          <circle cx={b.x} cy={b.y} r={3.5} fill="#475569" className="pointer-events-none" />
        </>
      )}
    </g>
  );
}
