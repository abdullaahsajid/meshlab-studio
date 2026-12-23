export const GRID = 40;

export interface GridPoint {
  x: number;
  y: number;
}

export type ComponentType = "battery" | "resistor" | "bulb" | "fuse" | "switch";

export type FaultType = "none" | "open" | "short" | "weak_battery";

export interface CircuitComponent {
  id: string;
  type: ComponentType;
  label: string;
  a: GridPoint;
  b: GridPoint;
  voltage?: number;
  resistance?: number;
  maxCurrent: number;
  closed?: boolean;
  blown?: boolean;
  fault?: FaultType;
}

export interface WireSegment {
  id: string;
  a: GridPoint;
  b: GridPoint;
}

export interface MeshLoopEdge {
  edgeId: string;
  kind: "component" | "wire";
  direction: 1 | -1;
}

export interface MeshLoop {
  id: string;
  index: number;
  label: string;
  polygon: GridPoint[];
  edges: MeshLoopEdge[];
  color: string;
  centroid: GridPoint;
}

export interface EquationTerm {
  componentId: string;
  componentLabel: string;
  kind: "resistance" | "voltage";
  value: number;
  sharedWithLoopIndices: number[];
  note: string;
}

export interface CircuitEquation {
  loopId: string;
  label: string;
  coefficients: number[];
  rhs: number;
  formatted: string;
  terms: EquationTerm[];
}

export type EliminationStepType =
  | "INITIAL"
  | "SWAP"
  | "ELIMINATE"
  | "NORMALIZE"
  | "BACK_SUB"
  | "DONE";

export interface EliminationStep {
  stepIndex: number;
  type: EliminationStepType;
  label: string;
  formula: string;
  activeRow: number | null;
  pivotRow: number | null;
  pivotCol: number | null;
  multiplier: number | null;
  changedCells: [number, number][];
  matrix: number[][];
  currentValues?: (number | null)[];
}

export type BranchStatus =
  | "off"
  | "normal"
  | "warm"
  | "overload"
  | "blown"
  | "fault_open"
  | "fault_short";

export interface BranchResult {
  componentId: string;
  label: string;
  type: ComponentType;
  current: number;
  voltageDrop: number;
  power: number;
  loadRatio: number;
  status: BranchStatus;
}

export interface VerificationReport {
  residualNorm: number;
  maxKclError: number;
  maxKvlError: number;
  powerSupplied: number;
  powerDissipated: number;
  powerBalanced: boolean;
  conditionEstimate: number;
}

export type SolveStatus =
  | "ok"
  | "open_circuit"
  | "short_circuit"
  | "no_source"
  | "singular";

export interface SolveResult {
  status: SolveStatus;
  message: string;
  loops: MeshLoop[];
  equations: CircuitEquation[];
  steps: EliminationStep[];
  meshCurrents: number[];
  branches: BranchResult[];
  wireCurrents: Record<string, number>;
  blownFuseIds: string[];
  verification: VerificationReport;
  effectiveA: number[][];
  effectiveB: number[];
}

export interface CircuitPreset {
  id: string;
  name: string;
  description: string;
  components: CircuitComponent[];
  wires: WireSegment[];
}

export interface FaultScenario {
  presetId: string;
  presetName: string;
  targetComponentId: string;
  targetLabel: string;
  faultType: Exclude<FaultType, "none">;
  healthyComponents: CircuitComponent[];
  healthyWires: WireSegment[];
  hiddenComponents: CircuitComponent[];
  hiddenWires: WireSegment[];
  symptomHint: string;
  matrixHint: string;
  explanation: string;
}
