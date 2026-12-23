import { solveGaussian } from "./gaussianSolver";
import { buildMeshSystem, cleanZero } from "./matrixBuilder";
import { extractMeshes } from "./meshExtractor";
import {
  buildTopology,
  effectiveResistance,
  effectiveVoltage,
  type TopologyGraph,
} from "./topology";
import type {
  BranchResult,
  BranchStatus,
  CircuitComponent,
  MeshLoop,
  SolveResult,
  VerificationReport,
  WireSegment,
} from "./types";

const MAX_FUSE_ITERATIONS = 10;

function emptyVerification(): VerificationReport {
  return {
    residualNorm: 0,
    maxKclError: 0,
    maxKvlError: 0,
    powerSupplied: 0,
    powerDissipated: 0,
    powerBalanced: true,
    conditionEstimate: 0,
  };
}

function classifyBranchStatus(
  component: CircuitComponent,
  current: number,
  loadRatio: number,
  forcedBlownIds: ReadonlySet<string>,
): BranchStatus {
  if (component.fault === "open") return "fault_open";
  if (
    component.type === "fuse" &&
    (component.blown === true || forcedBlownIds.has(component.id))
  ) {
    return "blown";
  }
  if (component.fault === "short") return "fault_short";
  if (component.type === "switch" && component.closed === false) return "off";
  if (Math.abs(current) < 1e-4) return "off";
  if (loadRatio > 1 + 1e-6) return "overload";
  if (loadRatio > 0.75) return "warm";
  return "normal";
}

function buildZeroBranches(
  components: readonly CircuitComponent[],
  forcedBlownIds: ReadonlySet<string>,
  shortEdgeIds?: ReadonlySet<string>,
): BranchResult[] {
  return components.map((comp) => {
    const isBlown =
      comp.type === "fuse" &&
      (comp.blown === true || forcedBlownIds.has(comp.id));
    const isShorted = shortEdgeIds?.has(comp.id) ?? false;
    let status: BranchStatus = "off";
    if (comp.fault === "open") status = "fault_open";
    else if (isBlown) status = "blown";
    else if (comp.fault === "short" || isShorted) status = "fault_short";

    return {
      componentId: comp.id,
      label: comp.label,
      type: comp.type,
      current: 0,
      voltageDrop: comp.type === "battery" ? effectiveVoltage(comp) : 0,
      power: 0,
      loadRatio: 0,
      status,
    };
  });
}

function computeEdgeCurrents(
  loops: readonly MeshLoop[],
  meshCurrents: readonly number[],
): Map<string, number> {
  const currents = new Map<string, number>();
  for (const loop of loops) {
    const loopI = meshCurrents[loop.index] ?? 0;
    for (const ref of loop.edges) {
      const next = (currents.get(ref.edgeId) ?? 0) + ref.direction * loopI;
      currents.set(ref.edgeId, cleanZero(next, 1e-12));
    }
  }
  return currents;
}

function computeVerification(
  topology: TopologyGraph,
  loops: readonly MeshLoop[],
  edgeCurrents: ReadonlyMap<string, number>,
  residualNorm: number,
  conditionEstimate: number,
): VerificationReport {
  // Max KCL error across all active vertices.
  let maxKclError = 0;
  for (const [vKey, outgoing] of topology.adjacency.entries()) {
    let leavingSum = 0;
    for (const h of outgoing) {
      const edgeI = edgeCurrents.get(h.edgeId) ?? 0;
      // edgeI is signed along edge direction (+1); leaving current is h.direction * edgeI.
      leavingSum += h.direction * edgeI;
    }
    maxKclError = Math.max(maxKclError, Math.abs(leavingSum));
    void vKey;
  }

  // Max KVL error across all solved loops.
  let maxKvlError = 0;
  for (const loop of loops) {
    let netRise = 0;
    let netDrop = 0;
    for (const ref of loop.edges) {
      const edge = topology.edgeById.get(ref.edgeId);
      if (!edge) continue;
      const edgeI = edgeCurrents.get(edge.id) ?? 0;
      netRise += ref.direction * edge.voltageRise;
      netDrop += ref.direction * edgeI * edge.resistance;
    }
    maxKvlError = Math.max(maxKvlError, Math.abs(netRise - netDrop));
  }

  // Power balance: active batteries supplying vs passive loads + charging batteries.
  let powerSupplied = 0;
  let powerDissipated = 0;
  for (const edge of topology.activeEdges) {
    if (edge.kind !== "component" || !edge.component) continue;
    const I = edgeCurrents.get(edge.id) ?? 0;
    if (edge.component.type === "battery") {
      const p = edge.voltageRise * I;
      if (p >= 0) powerSupplied += p;
      else powerDissipated += Math.abs(p);
    } else if (edge.resistance > 0) {
      powerDissipated += I * I * edge.resistance;
    }
  }

  return {
    residualNorm: cleanZero(residualNorm, 1e-14),
    maxKclError: cleanZero(maxKclError, 1e-14),
    maxKvlError: cleanZero(maxKvlError, 1e-14),
    powerSupplied: cleanZero(powerSupplied, 1e-12),
    powerDissipated: cleanZero(powerDissipated, 1e-12),
    powerBalanced: Math.abs(powerSupplied - powerDissipated) < 1e-4,
    conditionEstimate,
  };
}

export function solveCircuit(
  components: readonly CircuitComponent[],
  wires: readonly WireSegment[],
): SolveResult {
  const forcedBlownIds = new Set<string>();
  const blownFuseIds: string[] = [];

  for (let iter = 0; iter < MAX_FUSE_ITERATIONS; iter++) {
    const topology = buildTopology(components, wires, forcedBlownIds);

    if (!topology.hasAnyBattery) {
      return {
        status: "no_source",
        message: "Add a battery source to energize the circuit.",
        loops: [],
        equations: [],
        steps: [],
        meshCurrents: [],
        branches: buildZeroBranches(components, forcedBlownIds),
        wireCurrents: {},
        blownFuseIds,
        verification: emptyVerification(),
        effectiveA: [],
        effectiveB: [],
      };
    }

    const meshResult = extractMeshes(topology);

    if (meshResult.shortCircuit) {
      const shortSet = new Set(meshResult.shortCircuitEdgeIds);
      const wireCurrents: Record<string, number> = {};
      for (const wire of wires) {
        wireCurrents[wire.id] = shortSet.has(wire.id) ? 0 : 0;
      }
      return {
        status: "short_circuit",
        message: meshResult.shortCircuitMessage,
        loops: [],
        equations: [],
        steps: [],
        meshCurrents: [],
        branches: buildZeroBranches(components, forcedBlownIds, shortSet),
        wireCurrents,
        blownFuseIds,
        verification: {
          ...emptyVerification(),
          powerBalanced: false,
          conditionEstimate: 0,
        },
        effectiveA: [],
        effectiveB: [],
      };
    }

    const { loops } = meshResult;
    if (loops.length === 0 || !topology.hasActiveBattery) {
      const fuseNote =
        blownFuseIds.length > 0
          ? `Fuse ${blownFuseIds
              .map(
                (id) => components.find((c) => c.id === id)?.label ?? id,
              )
              .join(", ")} blew due to overload — steady-state current is 0 A.`
          : "Open circuit — no closed conducting loop with a power source.";

      return {
        status: "open_circuit",
        message: fuseNote,
        loops: [],
        equations: [],
        steps: [],
        meshCurrents: [],
        branches: buildZeroBranches(components, forcedBlownIds),
        wireCurrents: Object.fromEntries(wires.map((w) => [w.id, 0])),
        blownFuseIds,
        verification: emptyVerification(),
        effectiveA: [],
        effectiveB: [],
      };
    }

    const { A, b, equations } = buildMeshSystem(loops, topology);
    const solved = solveGaussian(A, b);

    if (solved.singular) {
      return {
        status: "singular",
        message:
          "The resulting mesh matrix is singular (linearly dependent loops). Check for redundant zero-ohm paths.",
        loops,
        equations,
        steps: solved.steps,
        meshCurrents: [],
        branches: buildZeroBranches(components, forcedBlownIds),
        wireCurrents: Object.fromEntries(wires.map((w) => [w.id, 0])),
        blownFuseIds,
        verification: {
          ...emptyVerification(),
          powerBalanced: false,
          conditionEstimate: Infinity,
        },
        effectiveA: A,
        effectiveB: b,
      };
    }

    const edgeCurrents = computeEdgeCurrents(loops, solved.solution);

    // Cascade fuse protection check.
    const newlyBlown: string[] = [];
    for (const comp of components) {
      if (comp.type !== "fuse") continue;
      if (comp.blown || forcedBlownIds.has(comp.id) || comp.fault === "open") {
        continue;
      }
      const current = edgeCurrents.get(comp.id) ?? 0;
      if (Math.abs(current) > comp.maxCurrent + 1e-9) {
        newlyBlown.push(comp.id);
      }
    }

    if (newlyBlown.length > 0 && iter < MAX_FUSE_ITERATIONS - 1) {
      for (const id of newlyBlown) {
        forcedBlownIds.add(id);
        blownFuseIds.push(id);
      }
      continue;
    }

    // Build final branch results and wire currents.
    const branches: BranchResult[] = components.map((comp) => {
      const current = cleanZero(edgeCurrents.get(comp.id) ?? 0, 1e-9);
      const rEff = effectiveResistance(comp);
      const vEff = effectiveVoltage(comp);
      const voltageDrop =
        comp.type === "battery" ? vEff : cleanZero(current * rEff, 1e-9);
      const power = cleanZero(Math.abs(voltageDrop * current), 1e-9);
      const loadRatio =
        comp.maxCurrent > 0 ? Math.abs(current) / comp.maxCurrent : 0;
      const status = classifyBranchStatus(
        comp,
        current,
        loadRatio,
        forcedBlownIds,
      );

      return {
        componentId: comp.id,
        label: comp.label,
        type: comp.type,
        current,
        voltageDrop,
        power,
        loadRatio,
        status,
      };
    });

    const wireCurrents: Record<string, number> = {};
    for (const wire of wires) {
      wireCurrents[wire.id] = cleanZero(edgeCurrents.get(wire.id) ?? 0, 1e-9);
    }

    const verification = computeVerification(
      topology,
      loops,
      edgeCurrents,
      solved.residualNorm,
      solved.conditionEstimate,
    );

    const fuseMsg =
      blownFuseIds.length > 0
        ? ` (${blownFuseIds
            .map((id) => components.find((c) => c.id === id)?.label ?? id)
            .join(", ")} tripped during overload)`
        : "";

    return {
      status: "ok",
      message: `Solved ${loops.length}×${loops.length} KVL mesh system${fuseMsg}.`,
      loops,
      equations,
      steps: solved.steps,
      meshCurrents: solved.solution,
      branches,
      wireCurrents,
      blownFuseIds,
      verification,
      effectiveA: A,
      effectiveB: b,
    };
  }

  return {
    status: "open_circuit",
    message: "Fuse protection reached maximum cascade iterations.",
    loops: [],
    equations: [],
    steps: [],
    meshCurrents: [],
    branches: buildZeroBranches(components, forcedBlownIds),
    wireCurrents: Object.fromEntries(wires.map((w) => [w.id, 0])),
    blownFuseIds,
    verification: emptyVerification(),
    effectiveA: [],
    effectiveB: [],
  };
}
