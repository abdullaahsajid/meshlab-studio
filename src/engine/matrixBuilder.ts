import type { TopologyGraph } from "./topology";
import type { CircuitEquation, EquationTerm, MeshLoop } from "./types";

const SUBSCRIPT_DIGITS = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉"];

export function toSubscript(n: number): string {
  return String(n)
    .split("")
    .map((ch) => {
      const idx = Number(ch);
      return Number.isInteger(idx) ? SUBSCRIPT_DIGITS[idx] : ch;
    })
    .join("");
}

export function cleanZero(value: number, tol = 1e-9): number {
  return Math.abs(value) < tol ? 0 : value;
}

export function formatCoeffNumber(value: number): string {
  const cleaned = cleanZero(value);
  if (Math.abs(cleaned - Math.round(cleaned)) < 1e-9) {
    return String(Math.round(cleaned));
  }
  return cleaned.toFixed(2).replace(/\.?0+$/, "");
}

export function formatEquation(coefficients: readonly number[], rhs: number): string {
  const parts: string[] = [];

  coefficients.forEach((raw, idx) => {
    const val = cleanZero(raw);
    if (val === 0) return;

    const absStr = formatCoeffNumber(Math.abs(val));
    const varName = `I${toSubscript(idx + 1)}`;
    const coeffPrefix = absStr === "1" ? "" : absStr;

    if (parts.length === 0) {
      parts.push(val < 0 ? `−${coeffPrefix}${varName}` : `${coeffPrefix}${varName}`);
    } else {
      parts.push(val < 0 ? `− ${coeffPrefix}${varName}` : `+ ${coeffPrefix}${varName}`);
    }
  });

  const rhsClean = cleanZero(rhs);
  const rhsStr =
    rhsClean < 0
      ? `−${formatCoeffNumber(Math.abs(rhsClean))}`
      : formatCoeffNumber(rhsClean);

  if (parts.length === 0) {
    return `0 = ${rhsStr}`;
  }
  return `${parts.join(" ")} = ${rhsStr}`;
}

export interface MeshSystem {
  A: number[][];
  b: number[];
  equations: CircuitEquation[];
}

export function buildMeshSystem(
  loops: readonly MeshLoop[],
  topology: TopologyGraph,
): MeshSystem {
  const m = loops.length;
  const A: number[][] = Array.from({ length: m }, () =>
    new Array<number>(m).fill(0),
  );
  const b: number[] = new Array<number>(m).fill(0);

  // Map edgeId -> list of { loopIndex, direction } for shared-branch coupling.
  const edgeMembership = new Map<
    string,
    { loopIndex: number; direction: 1 | -1 }[]
  >();

  for (const loop of loops) {
    for (const edgeRef of loop.edges) {
      if (!edgeMembership.has(edgeRef.edgeId)) {
        edgeMembership.set(edgeRef.edgeId, []);
      }
      edgeMembership.get(edgeRef.edgeId)!.push({
        loopIndex: loop.index,
        direction: edgeRef.direction,
      });
    }
  }

  const equations: CircuitEquation[] = loops.map((loop) => {
    const i = loop.index;
    const terms: EquationTerm[] = [];

    for (const edgeRef of loop.edges) {
      const edge = topology.edgeById.get(edgeRef.edgeId);
      if (!edge || edge.kind !== "component" || !edge.component) continue;

      const comp = edge.component;
      const members = edgeMembership.get(edge.id) ?? [];

      if (edge.resistance > 0) {
        A[i][i] = cleanZero(A[i][i] + edge.resistance);
        const sharedIndices: number[] = [];

        for (const member of members) {
          if (member.loopIndex === i) continue;
          sharedIndices.push(member.loopIndex);
          // Opposite traversal subtracts shared R; same traversal adds shared R.
          const sign = member.direction === edgeRef.direction ? 1 : -1;
          A[i][member.loopIndex] = cleanZero(
            A[i][member.loopIndex] + sign * edge.resistance,
          );
        }

        const sharedNote =
          sharedIndices.length === 0
            ? `Self resistance in ${loop.label}`
            : `Shared with ${sharedIndices
                .map((idx) => `Loop ${idx + 1}`)
                .join(", ")}`;

        terms.push({
          componentId: comp.id,
          componentLabel: comp.label,
          kind: "resistance",
          value: edge.resistance,
          sharedWithLoopIndices: sharedIndices,
          note: sharedNote,
        });
      }

      if (Math.abs(edge.voltageRise) > 0) {
        const contribution = edgeRef.direction * edge.voltageRise;
        b[i] = cleanZero(b[i] + contribution);
        terms.push({
          componentId: comp.id,
          componentLabel: comp.label,
          kind: "voltage",
          value: contribution,
          sharedWithLoopIndices: [],
          note:
            edgeRef.direction === 1
              ? `Traversed (−) → (+) voltage rise (+${formatCoeffNumber(
                  edge.voltageRise,
                )} V)`
              : `Traversed (+) → (−) voltage drop (−${formatCoeffNumber(
                  edge.voltageRise,
                )} V)`,
        });
      }
    }

    const row = A[i].map((v) => cleanZero(v));
    A[i] = row;
    b[i] = cleanZero(b[i]);

    return {
      loopId: loop.id,
      label: loop.label,
      coefficients: [...row],
      rhs: b[i],
      formatted: formatEquation(row, b[i]),
      terms,
    };
  });

  return { A, b, equations };
}
