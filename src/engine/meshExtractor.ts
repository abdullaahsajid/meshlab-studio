import {
  ZERO_TOL,
  type GraphEdge,
  type HalfEdge,
  type TopologyGraph,
} from "./topology";
import type { GridPoint, MeshLoop, MeshLoopEdge } from "./types";

export const LOOP_COLORS = [
  "#38bdf8",
  "#f59e0b",
  "#10b981",
  "#fb7185",
  "#a3e635",
  "#22d3ee",
];

export interface MeshExtractionResult {
  loops: MeshLoop[];
  shortCircuit: boolean;
  shortCircuitEdgeIds: string[];
  shortCircuitMessage: string;
}

interface RawFace {
  polygon: GridPoint[];
  edges: MeshLoopEdge[];
  signedArea: number;
}

/**
 * Shoelace signed area sum: sum(x[i]*y[i+1] - x[i+1]*y[i]).
 * In SVG coordinates (y downward), visually CLOCKWISE loops have POSITIVE area
 * and the infinite outer face has the largest NEGATIVE area.
 */
export function computeSignedArea(polygon: readonly GridPoint[]): number {
  let sum = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const p1 = polygon[i];
    const p2 = polygon[(i + 1) % n];
    sum += p1.x * p2.y - p2.x * p1.y;
  }
  return sum;
}

function computeCentroid(polygon: readonly GridPoint[]): GridPoint {
  const n = polygon.length;
  if (n === 0) return { x: 0, y: 0 };

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const p1 = polygon[i];
    const p2 = polygon[(i + 1) % n];
    const cross = p1.x * p2.y - p2.x * p1.y;
    twiceArea += cross;
    cx += (p1.x + p2.x) * cross;
    cy += (p1.y + p2.y) * cross;
  }

  if (Math.abs(twiceArea) < 1e-6) {
    const avgX = polygon.reduce((acc, p) => acc + p.x, 0) / n;
    const avgY = polygon.reduce((acc, p) => acc + p.y, 0) / n;
    return { x: avgX, y: avgY };
  }

  return {
    x: cx / (3 * twiceArea),
    y: cy / (3 * twiceArea),
  };
}

function simplifyBridgePairs(edges: MeshLoopEdge[]): MeshLoopEdge[] {
  const counts = new Map<string, number>();
  for (const e of edges) {
    counts.set(e.edgeId, (counts.get(e.edgeId) ?? 0) + e.direction);
  }
  const result: MeshLoopEdge[] = [];
  const seen = new Set<string>();
  for (const e of edges) {
    const net = counts.get(e.edgeId) ?? 0;
    if (net === 0) continue;
    if (seen.has(e.edgeId)) continue;
    seen.add(e.edgeId);
    result.push({
      edgeId: e.edgeId,
      kind: e.kind,
      direction: net > 0 ? 1 : -1,
    });
  }
  return result;
}

function crossProduct(a: GridPoint, b: GridPoint, c: GridPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsProperlyIntersect(e1: GraphEdge, e2: GraphEdge): boolean {
  if (
    e1.fromKey === e2.fromKey ||
    e1.fromKey === e2.toKey ||
    e1.toKey === e2.fromKey ||
    e1.toKey === e2.toKey
  ) {
    return false;
  }
  const d1 = crossProduct(e1.a, e1.b, e2.a);
  const d2 = crossProduct(e1.a, e1.b, e2.b);
  const d3 = crossProduct(e2.a, e2.b, e1.a);
  const d4 = crossProduct(e2.a, e2.b, e1.b);

  return (
    ((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) &&
    ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))
  );
}

function hasProperEdgeCrossing(edges: readonly GraphEdge[]): boolean {
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      if (segmentsProperlyIntersect(edges[i], edges[j])) {
        return true;
      }
    }
  }
  return false;
}

function findConnectedComponents(
  topology: TopologyGraph,
): { vertices: string[]; edges: GraphEdge[] }[] {
  const visited = new Set<string>();
  const components: { vertices: string[]; edges: GraphEdge[] }[] = [];

  for (const startKey of topology.activeVertices.keys()) {
    if (visited.has(startKey)) continue;
    const queue = [startKey];
    visited.add(startKey);
    const compVerts: string[] = [];
    const compEdgeIds = new Set<string>();

    while (queue.length > 0) {
      const curr = queue.shift()!;
      compVerts.push(curr);
      const outgoing = topology.adjacency.get(curr) ?? [];
      for (const h of outgoing) {
        compEdgeIds.add(h.edgeId);
        if (!visited.has(h.toKey)) {
          visited.add(h.toKey);
          queue.push(h.toKey);
        }
      }
    }

    const compEdges = Array.from(compEdgeIds).map(
      (id) => topology.edgeById.get(id)!,
    );
    components.push({ vertices: compVerts, edges: compEdges });
  }

  return components;
}

/**
 * Checks the zero-resistance subgraph (wires, closed switches, intact fuses,
 * and voltage sources treated as ideal 0-ohm paths) for any cycle with non-zero net voltage.
 */
function detectZeroResistanceShort(
  topology: TopologyGraph,
): { edgeIds: string[]; message: string } | null {
  const zeroEdges = topology.activeEdges.filter(
    (e) => e.resistance <= ZERO_TOL,
  );
  if (zeroEdges.length === 0) return null;

  const adj = new Map<string, { to: string; edge: GraphEdge; dir: 1 | -1 }[]>();
  for (const edge of zeroEdges) {
    if (!adj.has(edge.fromKey)) adj.set(edge.fromKey, []);
    if (!adj.has(edge.toKey)) adj.set(edge.toKey, []);
    adj.get(edge.fromKey)!.push({ to: edge.toKey, edge, dir: 1 });
    adj.get(edge.toKey)!.push({ to: edge.fromKey, edge, dir: -1 });
  }

  const visited = new Set<string>();
  const depth = new Map<string, number>();
  const parentEdge = new Map<
    string,
    { parent: string; edge: GraphEdge; dir: 1 | -1 }
  >();
  const treeEdgeIds = new Set<string>();

  for (const root of adj.keys()) {
    if (visited.has(root)) continue;
    const stack: string[] = [root];
    visited.add(root);
    depth.set(root, 0);

    while (stack.length > 0) {
      const u = stack.pop()!;
      const uDepth = depth.get(u)!;
      for (const link of adj.get(u) ?? []) {
        if (!visited.has(link.to)) {
          visited.add(link.to);
          depth.set(link.to, uDepth + 1);
          parentEdge.set(link.to, {
            parent: u,
            edge: link.edge,
            dir: link.dir,
          });
          treeEdgeIds.add(link.edge.id);
          stack.push(link.to);
        }
      }
    }
  }

  for (const edge of zeroEdges) {
    if (treeEdgeIds.has(edge.id)) continue;

    // Trace cycle formed by adding edge (from -> to) and returning (to -> from) along tree.
    let u = edge.toKey;
    let v = edge.fromKey;
    const pathFromTo: { edge: GraphEdge; dir: 1 | -1 }[] = [];
    const pathFromFrom: { edge: GraphEdge; dir: 1 | -1 }[] = [];

    while ((depth.get(u) ?? 0) > (depth.get(v) ?? 0)) {
      const pe = parentEdge.get(u)!;
      pathFromTo.push({ edge: pe.edge, dir: pe.dir === 1 ? -1 : 1 });
      u = pe.parent;
    }
    while ((depth.get(v) ?? 0) > (depth.get(u) ?? 0)) {
      const pe = parentEdge.get(v)!;
      pathFromFrom.push({ edge: pe.edge, dir: pe.dir });
      v = pe.parent;
    }
    while (u !== v) {
      const peU = parentEdge.get(u)!;
      const peV = parentEdge.get(v)!;
      pathFromTo.push({ edge: peU.edge, dir: peU.dir === 1 ? -1 : 1 });
      pathFromFrom.push({ edge: peV.edge, dir: peV.dir });
      u = peU.parent;
      v = peV.parent;
    }

    const cycle = [
      { edge, dir: 1 as 1 | -1 },
      ...pathFromTo,
      ...pathFromFrom.reverse(),
    ];

    const netVoltage = cycle.reduce(
      (sum, step) => sum + step.dir * step.edge.voltageRise,
      0,
    );
    if (Math.abs(netVoltage) > 1e-9) {
      const sourceLabels = cycle
        .filter((s) => s.edge.component?.type === "battery")
        .map((s) => s.edge.component!.label);
      const uniqueSources = Array.from(new Set(sourceLabels));
      return {
        edgeIds: cycle.map((s) => s.edge.id),
        message: `Short circuit detected across ${
          uniqueSources.join(", ") || "voltage source"
        }: a 0 Ω closed path has net voltage ${Math.abs(netVoltage).toFixed(2)} V.`,
      };
    }
  }

  return null;
}

function extractPlanarFaces(
  compVerts: readonly string[],
  topology: TopologyGraph,
): RawFace[] {
  const compVertSet = new Set(compVerts);
  const usedHalfEdges = new Set<string>();
  const faces: RawFace[] = [];

  for (const vKey of compVerts) {
    const outgoing = topology.adjacency.get(vKey) ?? [];
    for (const startHalf of outgoing) {
      if (usedHalfEdges.has(startHalf.id)) continue;

      const polygon: GridPoint[] = [];
      const rawEdges: MeshLoopEdge[] = [];
      let curr: HalfEdge | undefined = startHalf;
      let guard = 0;

      while (curr && !usedHalfEdges.has(curr.id) && guard < 10000) {
        guard++;
        usedHalfEdges.add(curr.id);
        polygon.push(curr.from);
        rawEdges.push({
          edgeId: curr.edgeId,
          kind: curr.kind,
          direction: curr.direction,
        });

        const nextList = topology.adjacency.get(curr.toKey);
        if (!nextList || !compVertSet.has(curr.toKey)) break;
        const twinIdx = nextList.findIndex((h) => h.id === curr!.twinId);
        if (twinIdx === -1) break;
        // Turn right visually in SVG downward-Y coords -> clockwise inner faces.
        const nextIdx = (twinIdx - 1 + nextList.length) % nextList.length;
        curr = nextList[nextIdx];
      }

      if (polygon.length >= 2) {
        faces.push({
          polygon,
          edges: rawEdges,
          signedArea: computeSignedArea(polygon),
        });
      }
    }
  }

  if (faces.length <= 1) return [];

  // Discard strictly the single outer infinite face (most negative signed area).
  let outerIdx = 0;
  for (let i = 1; i < faces.length; i++) {
    if (faces[i].signedArea < faces[outerIdx].signedArea) {
      outerIdx = i;
    }
  }

  return faces
    .filter((_, idx) => idx !== outerIdx)
    .map((face) => ({
      ...face,
      edges: simplifyBridgePairs(face.edges),
    }))
    .filter((face) => face.edges.length >= 2);
}

/**
 * Fallback cycle basis extractor using DFS spanning tree + fundamental cycles.
 * Handles non-planar drawings with proper edge crossings.
 */
function extractFundamentalCycles(
  compVerts: readonly string[],
  compEdges: readonly GraphEdge[],
  topology: TopologyGraph,
): RawFace[] {
  const visited = new Set<string>();
  const depth = new Map<string, number>();
  const parentEdge = new Map<
    string,
    { parent: string; edge: GraphEdge; dir: 1 | -1 }
  >();
  const treeEdgeIds = new Set<string>();
  const compEdgeSet = new Set(compEdges.map((e) => e.id));

  const root = compVerts[0];
  const stack = [root];
  visited.add(root);
  depth.set(root, 0);

  while (stack.length > 0) {
    const u = stack.pop()!;
    const uDepth = depth.get(u)!;
    for (const h of topology.adjacency.get(u) ?? []) {
      if (!compEdgeSet.has(h.edgeId)) continue;
      if (!visited.has(h.toKey)) {
        visited.add(h.toKey);
        depth.set(h.toKey, uDepth + 1);
        parentEdge.set(h.toKey, {
          parent: u,
          edge: h.edge,
          dir: h.direction,
        });
        treeEdgeIds.add(h.edgeId);
        stack.push(h.toKey);
      }
    }
  }

  const cycles: RawFace[] = [];

  for (const edge of compEdges) {
    if (treeEdgeIds.has(edge.id)) continue;

    let u = edge.toKey;
    let v = edge.fromKey;
    const backFromTo: { edge: GraphEdge; dir: 1 | -1 }[] = [];
    const backFromFrom: { edge: GraphEdge; dir: 1 | -1 }[] = [];

    while ((depth.get(u) ?? 0) > (depth.get(v) ?? 0)) {
      const pe = parentEdge.get(u)!;
      backFromTo.push({ edge: pe.edge, dir: pe.dir === 1 ? -1 : 1 });
      u = pe.parent;
    }
    while ((depth.get(v) ?? 0) > (depth.get(u) ?? 0)) {
      const pe = parentEdge.get(v)!;
      backFromFrom.push({ edge: pe.edge, dir: pe.dir });
      v = pe.parent;
    }
    while (u !== v) {
      const peU = parentEdge.get(u)!;
      const peV = parentEdge.get(v)!;
      backFromTo.push({ edge: peU.edge, dir: peU.dir === 1 ? -1 : 1 });
      backFromFrom.push({ edge: peV.edge, dir: peV.dir });
      u = peU.parent;
      v = peV.parent;
    }

    const cycleSteps = [
      { edge, dir: 1 as 1 | -1 },
      ...backFromTo,
      ...backFromFrom.reverse(),
    ];

    let polygon: GridPoint[] = cycleSteps.map((s) =>
      s.dir === 1 ? s.edge.a : s.edge.b,
    );
    let edges: MeshLoopEdge[] = cycleSteps.map((s) => ({
      edgeId: s.edge.id,
      kind: s.edge.kind,
      direction: s.dir,
    }));
    let signedArea = computeSignedArea(polygon);

    // Orient visually clockwise in SVG coordinates when polygon area is non-zero.
    if (signedArea < -1e-6) {
      polygon = [...polygon].reverse();
      edges = [...edges]
        .reverse()
        .map((e) => ({ ...e, direction: e.direction === 1 ? -1 : 1 }));
      signedArea = -signedArea;
    }

    cycles.push({ polygon, edges, signedArea });
  }

  return cycles;
}

export function extractMeshes(topology: TopologyGraph): MeshExtractionResult {
  const shortCheck = detectZeroResistanceShort(topology);
  if (shortCheck) {
    return {
      loops: [],
      shortCircuit: true,
      shortCircuitEdgeIds: shortCheck.edgeIds,
      shortCircuitMessage: shortCheck.message,
    };
  }

  const components = findConnectedComponents(topology);
  const keptFaces: RawFace[] = [];

  for (const comp of components) {
    const cyclomatic = comp.edges.length - comp.vertices.length + 1;
    if (cyclomatic <= 0) continue;

    const nonPlanar = hasProperEdgeCrossing(comp.edges);
    let faces: RawFace[] = [];

    if (!nonPlanar) {
      faces = extractPlanarFaces(comp.vertices, topology);
      const hasNegative = faces.some((f) => f.signedArea < -1e-6);
      if (faces.length !== cyclomatic || hasNegative) {
        faces = extractFundamentalCycles(comp.vertices, comp.edges, topology);
      }
    } else {
      faces = extractFundamentalCycles(comp.vertices, comp.edges, topology);
    }

    for (const face of faces) {
      let totalR = 0;
      let netV = 0;
      for (const loopEdge of face.edges) {
        const edge = topology.edgeById.get(loopEdge.edgeId);
        if (!edge) continue;
        totalR += edge.resistance;
        netV += loopEdge.direction * edge.voltageRise;
      }

      if (totalR <= ZERO_TOL) {
        if (Math.abs(netV) > 1e-9) {
          return {
            loops: [],
            shortCircuit: true,
            shortCircuitEdgeIds: face.edges.map((e) => e.edgeId),
            shortCircuitMessage: `Short circuit detected: a 0 Ω loop contains ${Math.abs(
              netV,
            ).toFixed(2)} V.`,
          };
        }
        // Ignore harmless 0 Ω, 0 V empty wire loops.
        continue;
      }

      keptFaces.push(face);
    }
  }

  const loopsWithCentroid = keptFaces.map((face) => ({
    face,
    centroid: computeCentroid(face.polygon),
  }));

  loopsWithCentroid.sort((l1, l2) => {
    if (Math.abs(l1.centroid.x - l2.centroid.x) > 4) {
      return l1.centroid.x - l2.centroid.x;
    }
    return l1.centroid.y - l2.centroid.y;
  });

  const loops: MeshLoop[] = loopsWithCentroid.map((item, index) => ({
    id: `loop-${index + 1}`,
    index,
    label: `Loop ${index + 1}`,
    polygon: item.face.polygon,
    edges: item.face.edges,
    color: LOOP_COLORS[index % LOOP_COLORS.length],
    centroid: item.centroid,
  }));

  return {
    loops,
    shortCircuit: false,
    shortCircuitEdgeIds: [],
    shortCircuitMessage: "",
  };
}
