import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Zap } from "lucide-react";
import {
  GRID,
  type CircuitComponent,
  type ComponentType,
  type GridPoint,
  type WireSegment,
} from "../../engine/types";
import { samePoint, snapPoint } from "../../engine/topology";
import type { LabAction, LabState } from "../../state/labReducer";
import { ComponentGlyph } from "./ComponentGlyph";
import { LoopOverlay } from "./LoopOverlay";
import { PartPalette } from "./PartPalette";
import { WireLayer } from "./WireLayer";

interface CircuitCanvasProps {
  state: LabState;
  dispatch: React.Dispatch<LabAction>;
}

type DragState =
  | {
      kind: "move";
      componentId: string;
      startMouse: GridPoint;
      originA: GridPoint;
      originB: GridPoint;
      moved: boolean;
      historyPushed: boolean;
    }
  | {
      kind: "endpoint";
      componentId: string;
      end: "a" | "b";
      historyPushed: boolean;
    };

function clientToSvgGrid(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number,
): GridPoint {
  if (!svg) return { x: 0, y: 0 };
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const svgPt = pt.matrixTransform(ctm.inverse());
  return snapPoint({ x: svgPt.x, y: svgPt.y });
}

function getPlaceSpan(center: GridPoint): { a: GridPoint; b: GridPoint } {
  const c = snapPoint(center);
  return {
    a: { x: c.x - GRID * 2, y: c.y },
    b: { x: c.x + GRID * 2, y: c.y },
  };
}

export function CircuitCanvas({ state, dispatch }: CircuitCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragMovedRef = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [wireStart, setWireStart] = useState<GridPoint | null>(null);
  const [hoverGrid, setHoverGrid] = useState<GridPoint | null>(null);

  useEffect(() => {
    if (state.toolMode !== "wire") setWireStart(null);
  }, [state.toolMode]);

  const isFaultMode = state.appMode === "fault_game";
  const faultOutcome = state.faultSession?.outcome ?? "playing";
  const isFaultMasked =
    isFaultMode && faultOutcome !== "won" && faultOutcome !== "gave_up";

  const branchById = new Map(
    state.solveResult.branches.map((b) => [b.componentId, b]),
  );
  const probedIds = new Set(
    state.faultSession?.probeHistory.map((p) => p.targetId) ?? [],
  );

  const placingType: ComponentType | null = state.toolMode.startsWith("place:")
    ? (state.toolMode.slice(6) as ComponentType)
    : null;

  const probeComponent = (comp: CircuitComponent) => {
    const b = branchById.get(comp.id);
    const current = Math.abs(b?.current ?? 0);
    const voltage = Math.abs(b?.voltageDrop ?? 0);
    const power = b?.power ?? 0;
    dispatch({
      type: "PROBE_TARGET",
      reading: {
        targetId: comp.id,
        targetLabel: comp.label,
        kind: "component",
        voltage,
        current,
        power,
        note: isFaultMasked
          ? current < 1e-4
            ? "No current detected"
            : voltage < 0.1
              ? "Near-zero voltage drop"
              : "Active reading"
          : b?.status ?? "normal",
      },
    });
  };

  const probeWire = (wire: WireSegment) => {
    const current = Math.abs(state.solveResult.wireCurrents[wire.id] ?? 0);
    dispatch({
      type: "PROBE_TARGET",
      reading: {
        targetId: wire.id,
        targetLabel: wire.id,
        kind: "wire",
        voltage: 0,
        current,
        power: 0,
        note: current < 1e-4 ? "Zero current" : "Conducting wire",
      },
    });
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToSvgGrid(svgRef.current, e.clientX, e.clientY);
    setHoverGrid(pt);

    if (!drag) return;
    if (drag.kind === "move") {
      const dx = pt.x - drag.startMouse.x;
      const dy = pt.y - drag.startMouse.y;
      if (dx === 0 && dy === 0) return;

      if (!drag.historyPushed) {
        dragMovedRef.current = true;
        dispatch({ type: "PUSH_HISTORY_CHECKPOINT" });
        setDrag({ ...drag, moved: true, historyPushed: true });
      }
      const comp = state.components.find((c) => c.id === drag.componentId);
      if (!comp) return;
      const targetA = { x: drag.originA.x + dx, y: drag.originA.y + dy };
      const stepDx = targetA.x - comp.a.x;
      const stepDy = targetA.y - comp.a.y;
      if (stepDx !== 0 || stepDy !== 0) {
        dispatch({
          type: "MOVE_COMPONENT",
          id: drag.componentId,
          dx: stepDx,
          dy: stepDy,
        });
      }
    } else if (drag.kind === "endpoint") {
      if (!drag.historyPushed) {
        dispatch({ type: "PUSH_HISTORY_CHECKPOINT" });
        setDrag({ ...drag, historyPushed: true });
      }
      dispatch({
        type: "MOVE_COMPONENT_ENDPOINT",
        id: drag.componentId,
        end: drag.end,
        point: pt,
      });
    }
  };

  const handleSvgPointerUp = () => {
    if (drag) setDrag(null);
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const pt = clientToSvgGrid(svgRef.current, e.clientX, e.clientY);

    if (placingType && !isFaultMode) {
      const { a, b } = getPlaceSpan(pt);
      dispatch({ type: "ADD_COMPONENT", componentType: placingType, a, b });
      return;
    }

    if (state.toolMode === "wire" && !isFaultMode) {
      if (!wireStart) {
        setWireStart(pt);
      } else if (!samePoint(wireStart, pt)) {
        dispatch({ type: "ADD_WIRE", a: wireStart, b: pt });
        setWireStart(null);
      } else {
        setWireStart(null);
      }
      return;
    }

    if (state.toolMode === "select") {
      dispatch({ type: "SELECT_PART", partId: null });
    }
  };

  const handleComponentBodyPointerDown = (
    e: React.PointerEvent,
    comp: CircuitComponent,
  ) => {
    if (state.toolMode !== "select" || isFaultMode) return;
    e.stopPropagation();
    dragMovedRef.current = false;
    const pt = clientToSvgGrid(svgRef.current, e.clientX, e.clientY);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setDrag({
      kind: "move",
      componentId: comp.id,
      startMouse: pt,
      originA: { ...comp.a },
      originB: { ...comp.b },
      moved: false,
      historyPushed: false,
    });
  };

  const handleTerminalPointerDown = (
    e: React.PointerEvent,
    comp: CircuitComponent,
    end: "a" | "b",
  ) => {
    if (state.toolMode !== "select" || isFaultMode) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setDrag({
      kind: "endpoint",
      componentId: comp.id,
      end,
      historyPushed: false,
    });
  };

  const handleComponentClick = (
    e: React.MouseEvent,
    comp: CircuitComponent,
  ) => {
    e.stopPropagation();
    if (state.toolMode === "wire" && !isFaultMode) {
      const pt = clientToSvgGrid(svgRef.current, e.clientX, e.clientY);
      if (!wireStart) {
        setWireStart(pt);
      } else if (!samePoint(wireStart, pt)) {
        dispatch({ type: "ADD_WIRE", a: wireStart, b: pt });
        setWireStart(null);
      }
      return;
    }
    if (state.toolMode === "probe") {
      probeComponent(comp);
      return;
    }
    if (state.toolMode === "delete" && !isFaultMode) {
      dispatch({ type: "DELETE_PART", id: comp.id });
      return;
    }

    // In Select mode, click toggles switch live if not dragged.
    if (comp.type === "switch" && !isFaultMode && !dragMovedRef.current) {
      dispatch({ type: "TOGGLE_SWITCH", id: comp.id });
    }
    dragMovedRef.current = false;
    dispatch({ type: "SELECT_PART", partId: comp.id });
  };

  const handleWireClick = (wire: WireSegment) => {
    if (state.toolMode === "probe") {
      probeWire(wire);
    } else if (state.toolMode === "delete" && !isFaultMode) {
      dispatch({ type: "DELETE_PART", id: wire.id });
    } else {
      dispatch({ type: "SELECT_PART", partId: wire.id });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isFaultMode) return;
    const partType = e.dataTransfer.getData("application/x-meshlab-part") as ComponentType;
    if (!partType) return;
    const pt = clientToSvgGrid(svgRef.current, e.clientX, e.clientY);
    const { a, b } = getPlaceSpan(pt);
    dispatch({ type: "ADD_COMPONENT", componentType: partType, a, b });
  };

  const statusBanner =
    state.solveResult.status === "short_circuit"
      ? { text: state.solveResult.message, tone: "crimson" as const }
      : state.solveResult.status === "singular"
        ? { text: state.solveResult.message, tone: "crimson" as const }
        : state.solveResult.blownFuseIds.length > 0 && !isFaultMasked
          ? { text: state.solveResult.message, tone: "amber" as const }
          : null;

  return (
    <div
      className="relative flex h-full w-full bg-[#0b0e14]"
      onDragOver={(e) => {
        if (!isFaultMode) e.preventDefault();
      }}
      onDrop={handleDrop}
    >
      <PartPalette
        toolMode={state.toolMode}
        isFaultMode={isFaultMode}
        showConventionalCurrent={state.showConventionalCurrent}
        onSelectTool={(mode) => {
          setWireStart(null);
          dispatch({ type: "SET_TOOL_MODE", toolMode: mode });
        }}
        onToggleCurrentDirection={() =>
          dispatch({ type: "TOGGLE_CONVENTIONAL_CURRENT" })
        }
        onStartPartDrag={(type) =>
          dispatch({ type: "SET_TOOL_MODE", toolMode: `place:${type}` })
        }
      />

      <div className="relative flex-1 overflow-hidden">
        {statusBanner && (
          <div
            className={`pointer-events-none absolute left-3 right-3 top-3 z-20 flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium backdrop-blur-md ${
              statusBanner.tone === "crimson"
                ? "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#fecaca]"
                : "border-[#f59e0b]/50 bg-[#f59e0b]/15 text-[#fde68a]"
            }`}
          >
            {statusBanner.tone === "crimson" ? (
              <Zap className="h-3.5 w-3.5 shrink-0 text-[#ef4444]" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
            )}
            <span className="truncate">{statusBanner.text}</span>
          </div>
        )}

        {/* Active tool helper pill */}
        <div className="pointer-events-none absolute bottom-2.5 right-3 z-20 rounded-full border border-[#232b3a] bg-[#121722]/90 px-2.5 py-1 font-mono text-[10px] text-[#8b9bb4]">
          {placingType
            ? `Click grid to place ${placingType.toUpperCase()} · Esc to cancel`
            : state.toolMode === "wire"
              ? wireStart
                ? "Click destination grid dot to route wire · Esc to cancel"
                : "Click start dot to draw orthogonal wire"
              : state.toolMode === "probe"
                ? "Click any component or wire to measure V / I / P"
                : state.toolMode === "delete"
                  ? "Click any part or wire to delete"
                  : isFaultMode
                    ? "Fault Mode · Probe branches & submit diagnosis"
                    : "Drag parts to move · Drag dots to rewire · Click loops"}
        </div>

        <svg
          ref={svgRef}
          viewBox="0 0 640 400"
          preserveAspectRatio="xMidYMid meet"
          className="h-full w-full touch-none select-none"
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerLeave={() => {
            setHoverGrid(null);
            if (drag) setDrag(null);
          }}
          onClick={handleSvgClick}
        >
          <defs>
            <pattern
              id="lab-dot-grid"
              width={GRID}
              height={GRID}
              patternUnits="userSpaceOnUse"
            >
              <circle cx={0} cy={0} r={1.2} fill="#232b3a" />
            </pattern>
          </defs>

          <rect width="640" height="400" fill="url(#lab-dot-grid)" />

          {/* Loop overlays beneath wires & parts */}
          <LoopOverlay
            loops={state.solveResult.loops}
            meshCurrents={state.solveResult.meshCurrents}
            hoveredLoopId={state.hoveredLoopId}
            selectedLoopId={state.selectedLoopId}
            onHoverLoop={(id) => dispatch({ type: "HOVER_LOOP", loopId: id })}
            onSelectLoop={(id) => dispatch({ type: "SELECT_LOOP", loopId: id })}
          />

          {/* Wires */}
          <WireLayer
            wires={state.wires}
            wireCurrents={state.solveResult.wireCurrents}
            selectedPartId={state.selectedPartId}
            isShortCircuit={state.solveResult.status === "short_circuit"}
            simPaused={state.simPaused}
            showConventionalCurrent={state.showConventionalCurrent}
            toolMode={state.toolMode}
            onWireClick={handleWireClick}
          />

          {/* Live wire drawing preview (orthogonal L-shape) */}
          {state.toolMode === "wire" && wireStart && hoverGrid && !samePoint(wireStart, hoverGrid) && (
            <polyline
              points={`${wireStart.x},${wireStart.y} ${hoverGrid.x},${wireStart.y} ${hoverGrid.x},${hoverGrid.y}`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              className="pointer-events-none"
            />
          )}

          {/* Grid snap ghost cursor for wire/place tools */}
          {(state.toolMode === "wire" || placingType) && hoverGrid && (
            <g className="pointer-events-none">
              <circle
                cx={hoverGrid.x}
                cy={hoverGrid.y}
                r={5}
                fill="#38bdf8"
                fillOpacity={0.25}
                stroke="#38bdf8"
                strokeWidth={1.2}
              />
              {placingType && (
                <line
                  x1={hoverGrid.x - GRID * 2}
                  y1={hoverGrid.y}
                  x2={hoverGrid.x + GRID * 2}
                  y2={hoverGrid.y}
                  stroke="#f59e0b"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
              )}
            </g>
          )}

          {/* Components */}
          <g aria-label="Circuit components">
            {state.components.map((comp) => (
              <ComponentGlyph
                key={comp.id}
                component={comp}
                branch={branchById.get(comp.id)}
                selected={state.selectedPartId === comp.id}
                isFaultMasked={isFaultMasked}
                isProbed={probedIds.has(comp.id)}
                toolMode={state.toolMode}
                showConventionalCurrent={state.showConventionalCurrent}
                simPaused={state.simPaused}
                onBodyPointerDown={handleComponentBodyPointerDown}
                onTerminalPointerDown={handleTerminalPointerDown}
                onClick={handleComponentClick}
              />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}
