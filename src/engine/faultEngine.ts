import { solveCircuit } from "./physicsAnalyzer";
import { clonePreset } from "./presets";
import type {
  CircuitComponent,
  FaultScenario,
  FaultType,
} from "./types";

export type FaultDifficulty = "2-loop" | "3-loop" | "random";

interface FaultCandidate {
  componentId: string;
  faultType: Exclude<FaultType, "none">;
}

function getCandidates(
  components: readonly CircuitComponent[],
): FaultCandidate[] {
  const candidates: FaultCandidate[] = [];
  for (const comp of components) {
    if (comp.type === "battery") {
      candidates.push({ componentId: comp.id, faultType: "weak_battery" });
    } else if (comp.type === "resistor" || comp.type === "bulb") {
      candidates.push({ componentId: comp.id, faultType: "open" });
      candidates.push({ componentId: comp.id, faultType: "short" });
    }
  }
  return candidates;
}

export function faultLabel(type: Exclude<FaultType, "none">): string {
  if (type === "open") return "Open Circuit";
  if (type === "short") return "Internal Short";
  return "Weak Battery";
}

function buildClues(
  target: CircuitComponent,
  faultType: Exclude<FaultType, "none">,
  healthyResult: ReturnType<typeof solveCircuit>,
  faultyResult: ReturnType<typeof solveCircuit>,
): { symptomHint: string; matrixHint: string; explanation: string } {
  const healthyBranch = healthyResult.branches.find(
    (b) => b.componentId === target.id,
  );
  const faultyBranch = faultyResult.branches.find(
    (b) => b.componentId === target.id,
  );
  const hLoops = healthyResult.loops.length;
  const fLoops = faultyResult.loops.length;

  const hCurrent = Math.abs(healthyBranch?.current ?? 0).toFixed(2);
  const fCurrent = Math.abs(faultyBranch?.current ?? 0).toFixed(2);

  if (faultType === "open") {
    const loopDropText =
      fLoops < hLoops
        ? `Matrix size dropped from ${hLoops}×${hLoops} to ${fLoops}×${fLoops} because an open branch removed a closed loop.`
        : "The loop topology changed significantly when a branch stopped conducting.";
    return {
      symptomHint:
        "Part of the circuit went completely dark or dropped current unexpectedly. Use the Probe tool to locate a 0.00 A branch with voltage still present.",
      matrixHint: loopDropText,
      explanation: `${target.label} failed OPEN (infinite resistance). Its normal current was ${hCurrent} A, and opening it severed the branch so current collapsed to 0.00 A.`,
    };
  }

  if (faultType === "short") {
    return {
      symptomHint:
        "Total supply current surged sharply while one load lost nearly all its voltage drop (~0.00 V). Watch for overheated or dimmed branches!",
      matrixHint:
        "One diagonal (and possibly shared off-diagonal) entry in matrix A shrank dramatically toward 0 Ω, driving a much higher mesh current.",
      explanation: `${target.label} developed an internal SHORT (~0.001 Ω). Its voltage drop collapsed near 0 V while current surged from ${hCurrent} A to ${fCurrent} A, stressing the rest of the network.`,
    };
  }

  const nominalV = target.voltage ?? 0;
  const halfV = (nominalV * 0.5).toFixed(1);
  return {
    symptomHint:
      "Every bulb looks dimmer than expected, yet ratios between branch currents look completely normal. Probe the source voltage!",
    matrixHint:
      "The resistance matrix A is completely unchanged, while the RHS voltage vector b is scaled down to 50% of nominal.",
    explanation: `${target.label} is a WEAK BATTERY supplying only ${halfV} V instead of ${nominalV.toFixed(
      1,
    )} V. Because A is unchanged and b halved, every mesh current dropped to half (${hCurrent} A → ${fCurrent} A).`,
  };
}

export function createFaultScenario(
  difficulty: FaultDifficulty = "random",
  rng: () => number = Math.random,
  forced?: {
    presetId?: string;
    componentId?: string;
    faultType?: Exclude<FaultType, "none">;
  },
): FaultScenario {
  let presetId: string;
  if (forced?.presetId) {
    presetId = forced.presetId;
  } else if (difficulty === "2-loop") {
    presetId = "classic-parallel";
  } else if (difficulty === "3-loop") {
    presetId = "wheatstone-bridge";
  } else {
    const pool = ["classic-parallel", "three-loop-lab", "wheatstone-bridge"];
    presetId = pool[Math.floor(rng() * pool.length) % pool.length];
  }

  const preset = clonePreset(presetId);
  const candidates = getCandidates(preset.components);
  const picked =
    forced?.componentId && forced?.faultType
      ? {
          componentId: forced.componentId,
          faultType: forced.faultType,
        }
      : candidates[Math.floor(rng() * candidates.length) % candidates.length];

  const target =
    preset.components.find((c) => c.id === picked.componentId) ??
    preset.components[0];

  const hiddenComponents: CircuitComponent[] = preset.components.map((c) =>
    c.id === target.id
      ? { ...c, a: { ...c.a }, b: { ...c.b }, fault: picked.faultType }
      : { ...c, a: { ...c.a }, b: { ...c.b } },
  );
  const hiddenWires = preset.wires.map((w) => ({
    ...w,
    a: { ...w.a },
    b: { ...w.b },
  }));

  const healthyResult = solveCircuit(preset.components, preset.wires);
  const faultyResult = solveCircuit(hiddenComponents, hiddenWires);
  const clues = buildClues(target, picked.faultType, healthyResult, faultyResult);

  return {
    presetId: preset.id,
    presetName: preset.name,
    targetComponentId: target.id,
    targetLabel: target.label,
    faultType: picked.faultType,
    healthyComponents: preset.components,
    healthyWires: preset.wires,
    hiddenComponents,
    hiddenWires,
    ...clues,
  };
}
