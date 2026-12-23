import {
  createFaultScenario,
  faultLabel,
  type FaultDifficulty,
} from "../engine/faultEngine";
import { solveCircuit } from "../engine/physicsAnalyzer";
import { clonePreset } from "../engine/presets";
import { pointKey, samePoint, snapPoint } from "../engine/topology";
import type {
  CircuitComponent,
  ComponentType,
  FaultScenario,
  FaultType,
  GridPoint,
  SolveResult,
  WireSegment,
} from "../engine/types";

export type ToolMode =
  | "select"
  | "wire"
  | "probe"
  | "delete"
  | `place:${ComponentType}`;

export type AppMode = "lab" | "fault_game";

export type MatrixTab = "equations" | "elimination" | "parts" | "verify";

export interface ProbeReading {
  targetId: string;
  targetLabel: string;
  kind: "component" | "wire";
  voltage: number;
  current: number;
  power: number;
  note: string;
}

export interface FaultGameStats {
  score: number;
  streak: number;
  bestStreak: number;
}

export interface FaultSession {
  difficulty: FaultDifficulty;
  scenario: FaultScenario;
  hintRevealed: boolean;
  suspectId: string | null;
  suspectFault: Exclude<FaultType, "none">;
  outcome: "playing" | "won" | "gave_up" | "wrong";
  lastGuessMessage: string | null;
  probeHistory: ProbeReading[];
}

export interface CircuitSnapshot {
  components: CircuitComponent[];
  wires: WireSegment[];
}

export interface LabState {
  presetId: string;
  components: CircuitComponent[];
  wires: WireSegment[];
  solveResult: SolveResult;
  history: {
    past: CircuitSnapshot[];
    future: CircuitSnapshot[];
  };
  savedLab: {
    presetId: string;
    components: CircuitComponent[];
    wires: WireSegment[];
  } | null;
  selectedPartId: string | null;
  selectedLoopId: string | null;
  hoveredLoopId: string | null;
  toolMode: ToolMode;
  appMode: AppMode;
  faultSession: FaultSession | null;
  faultStats: FaultGameStats;
  simPaused: boolean;
  activeMatrixTab: MatrixTab;
  showConventionalCurrent: boolean;
  lastProbe: ProbeReading | null;
}

const STATS_KEY = "meshlab_fault_stats_v1";
const MAX_HISTORY = 40;

function loadFaultStats(): FaultGameStats {
  try {
    const raw = window.localStorage.getItem(STATS_KEY);
    if (!raw) return { score: 0, streak: 0, bestStreak: 0 };
    const parsed = JSON.parse(raw) as Partial<FaultGameStats>;
    return {
      score: typeof parsed.score === "number" ? parsed.score : 0,
      streak: typeof parsed.streak === "number" ? parsed.streak : 0,
      bestStreak: typeof parsed.bestStreak === "number" ? parsed.bestStreak : 0,
    };
  } catch {
    return { score: 0, streak: 0, bestStreak: 0 };
  }
}

function saveFaultStats(stats: FaultGameStats): void {
  try {
    window.localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota or sandbox errors gracefully.
  }
}

function cloneSnapshot(
  components: readonly CircuitComponent[],
  wires: readonly WireSegment[],
): CircuitSnapshot {
  return {
    components: components.map((c) => ({ ...c, a: { ...c.a }, b: { ...c.b } })),
    wires: wires.map((w) => ({ ...w, a: { ...w.a }, b: { ...w.b } })),
  };
}

function pushHistory(state: LabState): LabState["history"] {
  const past = [
    ...state.history.past.slice(-(MAX_HISTORY - 1)),
    cloneSnapshot(state.components, state.wires),
  ];
  return { past, future: [] };
}

function withSolved(state: LabState): LabState {
  const solveResult = solveCircuit(state.components, state.wires);
  const loopIds = new Set(solveResult.loops.map((l) => l.id));
  return {
    ...state,
    solveResult,
    selectedLoopId:
      state.selectedLoopId && loopIds.has(state.selectedLoopId)
        ? state.selectedLoopId
        : null,
    hoveredLoopId:
      state.hoveredLoopId && loopIds.has(state.hoveredLoopId)
        ? state.hoveredLoopId
        : null,
  };
}

function makeNextId(
  existing: readonly { id: string }[],
  prefix: string,
): { id: string; num: number } {
  const used = new Set(existing.map((item) => item.id));
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return { id: `${prefix}${n}`, num: n };
}

function componentPrefix(type: ComponentType): string {
  switch (type) {
    case "battery":
      return "V";
    case "resistor":
      return "R";
    case "bulb":
      return "B";
    case "fuse":
      return "F";
    case "switch":
      return "SW";
  }
}

export function createComponentDefaults(
  type: ComponentType,
  a: GridPoint,
  b: GridPoint,
  existing: readonly CircuitComponent[],
): CircuitComponent {
  const { id } = makeNextId(existing, componentPrefix(type));
  const sa = snapPoint(a);
  const sb = snapPoint(b);
  switch (type) {
    case "battery":
      return { id, type, label: id, a: sa, b: sb, voltage: 12, maxCurrent: 10 };
    case "resistor":
      return {
        id,
        type,
        label: id,
        a: sa,
        b: sb,
        resistance: 4,
        maxCurrent: 5,
      };
    case "bulb":
      return {
        id,
        type,
        label: id,
        a: sa,
        b: sb,
        resistance: 4,
        maxCurrent: 2.5,
      };
    case "fuse":
      return {
        id,
        type,
        label: id,
        a: sa,
        b: sb,
        blown: false,
        maxCurrent: 2,
      };
    case "switch":
      return {
        id,
        type,
        label: id,
        a: sa,
        b: sb,
        closed: true,
        maxCurrent: 10,
      };
  }
}

function pointStrictlyOnAxisSegment(
  p: GridPoint,
  a: GridPoint,
  b: GridPoint,
): boolean {
  if (samePoint(p, a) || samePoint(p, b)) return false;
  if (a.y === b.y && p.y === a.y) {
    return p.x > Math.min(a.x, b.x) && p.x < Math.max(a.x, b.x);
  }
  if (a.x === b.x && p.x === a.x) {
    return p.y > Math.min(a.y, b.y) && p.y < Math.max(a.y, b.y);
  }
  return false;
}

function wirePairKey(a: GridPoint, b: GridPoint): string {
  const k1 = pointKey(a);
  const k2 = pointKey(b);
  return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
}

function splitWireAtPoints(
  wire: WireSegment,
  points: readonly GridPoint[],
  existingWires: readonly WireSegment[],
): WireSegment[] {
  const interiors = points.filter((p) =>
    pointStrictlyOnAxisSegment(p, wire.a, wire.b),
  );
  if (interiors.length === 0) return [wire];

  const uniqueMap = new Map<string, GridPoint>();
  uniqueMap.set(pointKey(wire.a), wire.a);
  uniqueMap.set(pointKey(wire.b), wire.b);
  for (const pt of interiors) {
    uniqueMap.set(pointKey(pt), pt);
  }
  const sorted = Array.from(uniqueMap.values()).sort((p1, p2) =>
    wire.a.y === wire.b.y ? p1.x - p2.x : p1.y - p2.y,
  );

  const result: WireSegment[] = [];
  const tempPool: { id: string }[] = [...existingWires];
  for (let i = 0; i < sorted.length - 1; i++) {
    const segId = i === 0 ? wire.id : makeNextId(tempPool, "W").id;
    if (i > 0) tempPool.push({ id: segId });
    result.push({ id: segId, a: sorted[i], b: sorted[i + 1] });
  }
  return result;
}

function addWireSegmentsWithSplits(
  existingWires: readonly WireSegment[],
  components: readonly CircuitComponent[],
  from: GridPoint,
  to: GridPoint,
): WireSegment[] {
  const a = snapPoint(from);
  const b = snapPoint(to);
  if (samePoint(a, b)) return [...existingWires];

  // Auto orthogonal L-shape if diagonal.
  const rawSegments: { a: GridPoint; b: GridPoint }[] =
    a.x !== b.x && a.y !== b.y
      ? [
          { a, b: { x: b.x, y: a.y } },
          { a: { x: b.x, y: a.y }, b },
        ]
      : [{ a, b }];

  const junctionPoints: GridPoint[] = [];
  for (const c of components) {
    junctionPoints.push(snapPoint(c.a), snapPoint(c.b));
  }
  for (const w of existingWires) {
    junctionPoints.push(snapPoint(w.a), snapPoint(w.b));
  }
  for (const seg of rawSegments) {
    junctionPoints.push(seg.a, seg.b);
  }

  let nextWires: WireSegment[] = [];
  for (const w of existingWires) {
    nextWires.push(...splitWireAtPoints(w, junctionPoints, [...existingWires, ...nextWires]));
  }

  const seenPairs = new Set(nextWires.map((w) => wirePairKey(w.a, w.b)));

  for (const seg of rawSegments) {
    if (samePoint(seg.a, seg.b)) continue;
    const { id } = makeNextId(nextWires, "W");
    const splitNew = splitWireAtPoints(
      { id, a: seg.a, b: seg.b },
      junctionPoints,
      nextWires,
    );
    for (const piece of splitNew) {
      if (samePoint(piece.a, piece.b)) continue;
      const pk = wirePairKey(piece.a, piece.b);
      if (seenPairs.has(pk)) continue;
      seenPairs.add(pk);
      nextWires.push(piece);
    }
  }

  return nextWires;
}

export function createInitialState(): LabState {
  const preset = clonePreset("classic-parallel");
  const base: LabState = {
    presetId: preset.id,
    components: preset.components,
    wires: preset.wires,
    solveResult: solveCircuit(preset.components, preset.wires),
    history: { past: [], future: [] },
    savedLab: null,
    selectedPartId: null,
    selectedLoopId: null,
    hoveredLoopId: null,
    toolMode: "select",
    appMode: "lab",
    faultSession: null,
    faultStats: loadFaultStats(),
    simPaused: false,
    activeMatrixTab: "equations",
    showConventionalCurrent: true,
    lastProbe: null,
  };
  return base;
}

export type LabAction =
  | { type: "LOAD_PRESET"; presetId: string }
  | { type: "RESET_PRESET" }
  | { type: "SET_TOOL_MODE"; toolMode: ToolMode }
  | { type: "SELECT_PART"; partId: string | null }
  | { type: "SELECT_LOOP"; loopId: string | null }
  | { type: "HOVER_LOOP"; loopId: string | null }
  | { type: "SET_MATRIX_TAB"; tab: MatrixTab }
  | { type: "TOGGLE_SIM_PAUSED" }
  | { type: "TOGGLE_CONVENTIONAL_CURRENT" }
  | { type: "SET_APP_MODE"; appMode: AppMode }
  | { type: "NEW_FAULT_SCENARIO"; difficulty?: FaultDifficulty }
  | { type: "REVEAL_FAULT_HINT" }
  | { type: "SET_SUSPECT_PART"; partId: string | null }
  | { type: "SET_SUSPECT_FAULT"; faultType: Exclude<FaultType, "none"> }
  | { type: "SUBMIT_FAULT_DIAGNOSIS" }
  | { type: "GIVE_UP_FAULT" }
  | { type: "PROBE_TARGET"; reading: ProbeReading }
  | { type: "PUSH_HISTORY_CHECKPOINT" }
  | { type: "ADD_COMPONENT"; componentType: ComponentType; a: GridPoint; b: GridPoint }
  | {
      type: "UPDATE_COMPONENT";
      id: string;
      patch: Partial<CircuitComponent>;
      recordHistory?: boolean;
    }
  | { type: "MOVE_COMPONENT"; id: string; dx: number; dy: number }
  | {
      type: "MOVE_COMPONENT_ENDPOINT";
      id: string;
      end: "a" | "b";
      point: GridPoint;
    }
  | { type: "ROTATE_COMPONENT"; id: string }
  | { type: "FLIP_COMPONENT"; id: string }
  | { type: "TOGGLE_SWITCH"; id: string }
  | { type: "REPLACE_BLOWN_FUSES" }
  | { type: "DELETE_PART"; id: string }
  | { type: "ADD_WIRE"; a: GridPoint; b: GridPoint }
  | { type: "UNDO" }
  | { type: "REDO" };

function buildFaultSession(difficulty: FaultDifficulty): FaultSession {
  const scenario = createFaultScenario(difficulty);
  return {
    difficulty,
    scenario,
    hintRevealed: false,
    suspectId: null,
    suspectFault: "open",
    outcome: "playing",
    lastGuessMessage: null,
    probeHistory: [],
  };
}

export function labReducer(state: LabState, action: LabAction): LabState {
  switch (action.type) {
    case "LOAD_PRESET": {
      const preset = clonePreset(action.presetId);
      return withSolved({
        ...state,
        presetId: preset.id,
        components: preset.components,
        wires: preset.wires,
        history: { past: [], future: [] },
        savedLab: null,
        selectedPartId: null,
        selectedLoopId: null,
        hoveredLoopId: null,
        appMode: "lab",
        toolMode: "select",
        lastProbe: null,
      });
    }

    case "RESET_PRESET": {
      if (state.appMode === "fault_game" && state.faultSession) {
        const nextSession = buildFaultSession(state.faultSession.difficulty);
        return withSolved({
          ...state,
          components: nextSession.scenario.hiddenComponents,
          wires: nextSession.scenario.hiddenWires,
          faultSession: nextSession,
          selectedPartId: null,
          lastProbe: null,
        });
      }
      const preset = clonePreset(state.presetId);
      return withSolved({
        ...state,
        components: preset.components,
        wires: preset.wires,
        history: { past: [], future: [] },
        selectedPartId: null,
        lastProbe: null,
      });
    }

    case "SET_TOOL_MODE":
      return { ...state, toolMode: action.toolMode };

    case "SELECT_PART":
      if (state.appMode === "fault_game" && state.faultSession && action.partId) {
        const isComp = state.components.some((c) => c.id === action.partId);
        return {
          ...state,
          selectedPartId: action.partId,
          faultSession: {
            ...state.faultSession,
            suspectId: isComp ? action.partId : state.faultSession.suspectId,
          },
        };
      }
      return { ...state, selectedPartId: action.partId };

    case "SELECT_LOOP":
      return {
        ...state,
        selectedLoopId:
          state.selectedLoopId === action.loopId ? null : action.loopId,
      };

    case "HOVER_LOOP":
      return { ...state, hoveredLoopId: action.loopId };

    case "SET_MATRIX_TAB":
      return { ...state, activeMatrixTab: action.tab };

    case "TOGGLE_SIM_PAUSED":
      return { ...state, simPaused: !state.simPaused };

    case "TOGGLE_CONVENTIONAL_CURRENT":
      return {
        ...state,
        showConventionalCurrent: !state.showConventionalCurrent,
      };

    case "SET_APP_MODE": {
      if (action.appMode === state.appMode) return state;
      if (action.appMode === "fault_game") {
        const savedLab = {
          presetId: state.presetId,
          components: state.components.map((c) => ({
            ...c,
            a: { ...c.a },
            b: { ...c.b },
          })),
          wires: state.wires.map((w) => ({
            ...w,
            a: { ...w.a },
            b: { ...w.b },
          })),
        };
        const session = buildFaultSession(
          state.faultSession?.difficulty ?? "random",
        );
        return withSolved({
          ...state,
          appMode: "fault_game",
          savedLab,
          faultSession: session,
          components: session.scenario.hiddenComponents,
          wires: session.scenario.hiddenWires,
          selectedPartId: null,
          toolMode: "probe",
          lastProbe: null,
        });
      }

      // Return to Lab mode, restoring the user's lab workbench circuit.
      const restored = state.savedLab ?? clonePreset(state.presetId);
      return withSolved({
        ...state,
        appMode: "lab",
        presetId: state.savedLab?.presetId ?? state.presetId,
        components: restored.components,
        wires: restored.wires,
        savedLab: null,
        selectedPartId: null,
        toolMode: "select",
        lastProbe: null,
      });
    }

    case "NEW_FAULT_SCENARIO": {
      const difficulty =
        action.difficulty ?? state.faultSession?.difficulty ?? "random";
      const session = buildFaultSession(difficulty);
      return withSolved({
        ...state,
        appMode: "fault_game",
        faultSession: session,
        components: session.scenario.hiddenComponents,
        wires: session.scenario.hiddenWires,
        selectedPartId: null,
        toolMode: "probe",
        lastProbe: null,
      });
    }

    case "REVEAL_FAULT_HINT":
      if (!state.faultSession) return state;
      return {
        ...state,
        faultSession: { ...state.faultSession, hintRevealed: true },
      };

    case "SET_SUSPECT_PART":
      if (!state.faultSession) return state;
      return {
        ...state,
        selectedPartId: action.partId,
        faultSession: { ...state.faultSession, suspectId: action.partId },
      };

    case "SET_SUSPECT_FAULT":
      if (!state.faultSession) return state;
      return {
        ...state,
        faultSession: { ...state.faultSession, suspectFault: action.faultType },
      };

    case "SUBMIT_FAULT_DIAGNOSIS": {
      const session = state.faultSession;
      if (!session || session.outcome === "won" || session.outcome === "gave_up") {
        return state;
      }
      if (!session.suspectId) {
        return {
          ...state,
          faultSession: {
            ...session,
            lastGuessMessage: "Select a suspect component first.",
          },
        };
      }

      const correctPart = session.suspectId === session.scenario.targetComponentId;
      const correctType = session.suspectFault === session.scenario.faultType;

      if (correctPart && correctType) {
        const points = session.hintRevealed ? 100 : 150;
        const streak = state.faultStats.streak + 1;
        const nextStats: FaultGameStats = {
          score: state.faultStats.score + points,
          streak,
          bestStreak: Math.max(state.faultStats.bestStreak, streak),
        };
        saveFaultStats(nextStats);
        return {
          ...state,
          faultStats: nextStats,
          faultSession: {
            ...session,
            outcome: "won",
            lastGuessMessage: `Exact diagnosis! +${points} pts (${faultLabel(
              session.scenario.faultType,
            )} at ${session.scenario.targetLabel}).`,
          },
        };
      }

      const nextStats: FaultGameStats = {
        ...state.faultStats,
        streak: 0,
      };
      saveFaultStats(nextStats);
      const hint = correctPart
        ? `Right component (${session.scenario.targetLabel}), wrong fault type.`
        : "Not that component — check the probe voltages and matrix delta.";
      return {
        ...state,
        faultStats: nextStats,
        faultSession: {
          ...session,
          outcome: "wrong",
          lastGuessMessage: hint,
        },
      };
    }

    case "GIVE_UP_FAULT": {
      if (!state.faultSession) return state;
      const nextStats: FaultGameStats = { ...state.faultStats, streak: 0 };
      saveFaultStats(nextStats);
      return {
        ...state,
        faultStats: nextStats,
        faultSession: {
          ...state.faultSession,
          outcome: "gave_up",
          suspectId: state.faultSession.scenario.targetComponentId,
          suspectFault: state.faultSession.scenario.faultType,
          lastGuessMessage: `Revealed: ${faultLabel(
            state.faultSession.scenario.faultType,
          )} on ${state.faultSession.scenario.targetLabel}.`,
        },
      };
    }

    case "PROBE_TARGET": {
      const nextHistory = state.faultSession
        ? [
            action.reading,
            ...state.faultSession.probeHistory.filter(
              (p) => p.targetId !== action.reading.targetId,
            ),
          ].slice(0, 5)
        : [];
      return {
        ...state,
        lastProbe: action.reading,
        selectedPartId: action.reading.targetId,
        faultSession: state.faultSession
          ? {
              ...state.faultSession,
              probeHistory: nextHistory,
              suspectId:
                action.reading.kind === "component"
                  ? action.reading.targetId
                  : state.faultSession.suspectId,
            }
          : null,
      };
    }

    case "PUSH_HISTORY_CHECKPOINT":
      if (state.appMode === "fault_game") return state;
      return { ...state, history: pushHistory(state) };

    case "ADD_COMPONENT": {
      if (state.appMode === "fault_game") return state;
      const sa = snapPoint(action.a);
      const sb = snapPoint(action.b);
      if (samePoint(sa, sb)) return state;
      const nextComp = createComponentDefaults(
        action.componentType,
        sa,
        sb,
        state.components,
      );
      return withSolved({
        ...state,
        history: pushHistory(state),
        components: [...state.components, nextComp],
        selectedPartId: nextComp.id,
        toolMode: "select",
      });
    }

    case "UPDATE_COMPONENT": {
      if (state.appMode === "fault_game") return state;
      const history = action.recordHistory ? pushHistory(state) : state.history;
      const components = state.components.map((c) =>
        c.id === action.id ? { ...c, ...action.patch } : c,
      );
      return withSolved({ ...state, history, components });
    }

    case "MOVE_COMPONENT": {
      if (state.appMode === "fault_game") return state;
      const components = state.components.map((c) => {
        if (c.id !== action.id) return c;
        const a = snapPoint({ x: c.a.x + action.dx, y: c.a.y + action.dy });
        const b = snapPoint({ x: c.b.x + action.dx, y: c.b.y + action.dy });
        if (samePoint(a, b)) return c;
        return { ...c, a, b };
      });
      return withSolved({ ...state, components });
    }

    case "MOVE_COMPONENT_ENDPOINT": {
      if (state.appMode === "fault_game") return state;
      const target = snapPoint(action.point);
      const components = state.components.map((c) => {
        if (c.id !== action.id) return c;
        const nextA = action.end === "a" ? target : c.a;
        const nextB = action.end === "b" ? target : c.b;
        if (samePoint(nextA, nextB)) return c;
        return { ...c, a: nextA, b: nextB };
      });
      return withSolved({ ...state, components });
    }

    case "ROTATE_COMPONENT": {
      if (state.appMode === "fault_game") return state;
      const history = pushHistory(state);
      const components = state.components.map((c) => {
        if (c.id !== action.id) return c;
        const cx = (c.a.x + c.b.x) / 2;
        const cy = (c.a.y + c.b.y) / 2;
        const rot = (p: GridPoint): GridPoint =>
          snapPoint({ x: cx - (p.y - cy), y: cy + (p.x - cx) });
        const nextA = rot(c.a);
        const nextB = rot(c.b);
        if (samePoint(nextA, nextB)) return c;
        return { ...c, a: nextA, b: nextB };
      });
      return withSolved({ ...state, history, components });
    }

    case "FLIP_COMPONENT": {
      if (state.appMode === "fault_game") return state;
      const history = pushHistory(state);
      const components = state.components.map((c) =>
        c.id === action.id ? { ...c, a: { ...c.b }, b: { ...c.a } } : c,
      );
      return withSolved({ ...state, history, components });
    }

    case "TOGGLE_SWITCH": {
      if (state.appMode === "fault_game") return state;
      const history = pushHistory(state);
      const components = state.components.map((c) =>
        c.id === action.id && c.type === "switch"
          ? { ...c, closed: c.closed === false }
          : c,
      );
      return withSolved({ ...state, history, components });
    }

    case "REPLACE_BLOWN_FUSES": {
      if (state.appMode === "fault_game") return state;
      const blownIds = new Set(state.solveResult.blownFuseIds);
      const history = pushHistory(state);
      const components = state.components.map((c) => {
        if (c.type !== "fuse") return c;
        const wasBlown = c.blown || blownIds.has(c.id);
        if (!wasBlown) return c;
        return { ...c, blown: false, maxCurrent: Math.max(c.maxCurrent, 5) };
      });
      return withSolved({ ...state, history, components });
    }

    case "DELETE_PART": {
      if (state.appMode === "fault_game") return state;
      const hasComp = state.components.some((c) => c.id === action.id);
      const hasWire = state.wires.some((w) => w.id === action.id);
      if (!hasComp && !hasWire) return state;
      return withSolved({
        ...state,
        history: pushHistory(state),
        components: state.components.filter((c) => c.id !== action.id),
        wires: state.wires.filter((w) => w.id !== action.id),
        selectedPartId:
          state.selectedPartId === action.id ? null : state.selectedPartId,
      });
    }

    case "ADD_WIRE": {
      if (state.appMode === "fault_game") return state;
      if (samePoint(action.a, action.b)) return state;
      const nextWires = addWireSegmentsWithSplits(
        state.wires,
        state.components,
        action.a,
        action.b,
      );
      if (nextWires.length === state.wires.length) return state;
      return withSolved({
        ...state,
        history: pushHistory(state),
        wires: nextWires,
      });
    }

    case "UNDO": {
      if (state.appMode === "fault_game" || state.history.past.length === 0) {
        return state;
      }
      const prev = state.history.past[state.history.past.length - 1];
      const past = state.history.past.slice(0, -1);
      const future = [
        cloneSnapshot(state.components, state.wires),
        ...state.history.future.slice(0, MAX_HISTORY - 1),
      ];
      return withSolved({
        ...state,
        components: prev.components,
        wires: prev.wires,
        history: { past, future },
        selectedPartId: null,
      });
    }

    case "REDO": {
      if (state.appMode === "fault_game" || state.history.future.length === 0) {
        return state;
      }
      const next = state.history.future[0];
      const future = state.history.future.slice(1);
      const past = [
        ...state.history.past.slice(-(MAX_HISTORY - 1)),
        cloneSnapshot(state.components, state.wires),
      ];
      return withSolved({
        ...state,
        components: next.components,
        wires: next.wires,
        history: { past, future },
        selectedPartId: null,
      });
    }
  }
}
