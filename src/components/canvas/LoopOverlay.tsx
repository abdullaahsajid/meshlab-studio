import { toSubscript } from "../../engine/matrixBuilder";
import type { MeshLoop } from "../../engine/types";

interface LoopOverlayProps {
  loops: readonly MeshLoop[];
  meshCurrents: readonly number[];
  hoveredLoopId: string | null;
  selectedLoopId: string | null;
  onHoverLoop: (loopId: string | null) => void;
  onSelectLoop: (loopId: string) => void;
}

export function LoopOverlay({
  loops,
  meshCurrents,
  hoveredLoopId,
  selectedLoopId,
  onHoverLoop,
  onSelectLoop,
}: LoopOverlayProps) {
  return (
    <g aria-label="Mesh loop overlays">
      {loops.map((loop) => {
        const isHovered = hoveredLoopId === loop.id;
        const isSelected = selectedLoopId === loop.id;
        const active = isHovered || isSelected;
        const pointsStr = loop.polygon.map((p) => `${p.x},${p.y}`).join(" ");
        const { x: cx, y: cy } = loop.centroid;
        const current = meshCurrents[loop.index] ?? 0;

        const r = 22;
        // Clockwise curved arrow around centroid (SVG y-down: sweep=1 is clockwise).
        const startX = cx - r * 0.72;
        const startY = cy - r * 0.7;
        const endX = cx - r * 0.72;
        const endY = cy + r * 0.7;

        return (
          <g key={loop.id}>
            <polygon
              points={pointsStr}
              fill={loop.color}
              fillOpacity={isSelected ? 0.22 : isHovered ? 0.16 : 0.055}
              stroke={loop.color}
              strokeOpacity={isSelected ? 0.85 : isHovered ? 0.65 : 0.2}
              strokeWidth={active ? 2 : 1}
              strokeDasharray="6 4"
              className="cursor-pointer transition-all duration-150"
              onMouseEnter={() => onHoverLoop(loop.id)}
              onMouseLeave={() => onHoverLoop(null)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectLoop(loop.id);
              }}
            />

            {/* Clockwise loop indicator arrow */}
            <g className="pointer-events-none select-none">
              <path
                d={`M ${startX} ${startY} A ${r} ${r} 0 1 1 ${endX} ${endY}`}
                fill="none"
                stroke={loop.color}
                strokeOpacity={active ? 0.95 : 0.52}
                strokeWidth={active ? 2 : 1.5}
                strokeLinecap="round"
              />
              {/* Arrowhead pointing up-right near top-left end */}
              <path
                d={`M ${endX - 4} ${endY - 5} L ${endX + 1} ${endY + 1} L ${endX + 5} ${endY - 5}`}
                fill="none"
                stroke={loop.color}
                strokeOpacity={active ? 0.95 : 0.52}
                strokeWidth={active ? 1.8 : 1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
                transform={`rotate(-145 ${endX} ${endY})`}
              />

              {/* Centroid mesh current pill */}
              <rect
                x={cx - (active ? 34 : 20)}
                y={cy - 10}
                width={active ? 68 : 40}
                height={20}
                rx={10}
                fill="#0b0e14"
                fillOpacity={active ? 0.94 : 0.78}
                stroke={loop.color}
                strokeOpacity={active ? 0.9 : 0.45}
                strokeWidth={active ? 1.4 : 1}
              />
              <text
                x={cx}
                y={cy + 3.5}
                textAnchor="middle"
                fill={loop.color}
                className="font-mono text-[10px] font-semibold tabular-nums"
              >
                {active
                  ? `I${toSubscript(loop.index + 1)} ${current.toFixed(2)}A`
                  : `I${toSubscript(loop.index + 1)}`}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}
