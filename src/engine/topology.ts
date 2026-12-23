import {
  GRID,
  type CircuitComponent,
  type GridPoint,
  type WireSegment,
} from "./types";

export const ZERO_TOL = 1e-12;
export const SHORT_FAULT_OHMS = 0.001;

export interface GraphEdge {
  id: string;
  kind: "component" | "wire";
  orderIndex: number;
  fromKey: string;
  toKey: string;
  a: GridPoint;
  b: GridPoint;
  resistance: number;
  voltageRise: number;
  component?: CircuitComponent;
  wire?: WireSegment;
}

export interface HalfEdge {
  id: string;
  edgeId: string;
  kind: "component" | "wire";
  fromKey: string;
  toKey: string;
  from: GridPoint;
  to: GridPoint;
  direction: 1 | -1;
  angle: number;
  twinId: string;
  edge: GraphEdge;
}

export interface TopologyGraph {
  vertices: Map<string, GridPoint>;
  allEdges: GraphEdge[];
  activeVertices: Map<string, GridPoint>;
  activeEdges: GraphEdge[];
  prunedEdgeIds: Set<string>;
  edgeById: Map<string, GraphEdge>;
  adjacency: Map<string, HalfEdge[]>;
  halfEdgeById: Map<string, HalfEdge>;
  hasAnyBattery: boolean;
  hasActiveBattery: boolean;
}

export function snapCoord(value: number): number {
  return Math.round(value / GRID) * GRID;
}

export function snapPoint(p: GridPoint): GridPoint {
  return { x: snapCoord(p.x), y: snapCoord(p.y) };
}

export function pointKey(p: GridPoint): string {
  const s = snapPoint(p);
  return `${s.x},${s.y}`;
}

export function parsePointKey(key: string): GridPoint {
  const [xs, ys] = key.split(",");
  return { x: Number(xs), y: Number(ys) };
}

export function samePoint(a: GridPoint, b: GridPoint): boolean {
  return pointKey(a) === pointKey(b);
}

export function isComponentConductive(
  component: CircuitComponent,
  forcedBlownIds: ReadonlySet<string> = new Set(),
): boolean {
  if (component.fault === "open") return false;
  if (component.type === "switch" && component.closed === false) return false;
  if (
    component.type === "fuse" &&
    (component.blown === true || forcedBlownIds.has(component.id))
  ) {
    return false;
  }
  return true;
}

export function effectiveResistance(component: CircuitComponent): number {
  if (component.fault === "short") return SHORT_FAULT_OHMS;
  if (component.type === "resistor" || component.type === "bulb") {
    return Math.max(0, component.resistance ?? 0);
  }
  return 0;
}

export function effectiveVoltage(component: CircuitComponent): number {
  if (component.type !== "battery") return 0;
  if (component.fault === "open" || component.fault === "short") return 0;
  const nominal = component.voltage ?? 0;
  return component.fault === "weak_battery" ? 0.5 * nominal : nominal;
}

export function buildTopology(
  components: readonly CircuitComponent[],
  wires: readonly WireSegment[],
  forcedBlownIds: ReadonlySet<string> = new Set(),
): TopologyGraph {
  const vertices = new Map<string, GridPoint>();
  const allEdges: GraphEdge[] = [];
  const edgeById = new Map<string, GraphEdge>();

  let hasAnyBattery = false;
  let orderIndex = 0;

  for (const component of components) {
    if (component.type === "battery") hasAnyBattery = true;
    const a = snapPoint(component.a);
    const b = snapPoint(component.b);
    const fromKey = pointKey(a);
    const toKey = pointKey(b);
    if (fromKey === toKey) continue;
    if (!isComponentConductive(component, forcedBlownIds)) continue;

    vertices.set(fromKey, a);
    vertices.set(toKey, b);

    const edge: GraphEdge = {
      id: component.id,
      kind: "component",
      orderIndex: orderIndex++,
      fromKey,
      toKey,
      a,
      b,
      resistance: effectiveResistance(component),
      voltageRise: effectiveVoltage(component),
      component,
    };
    allEdges.push(edge);
    edgeById.set(edge.id, edge);
  }

  for (const wire of wires) {
    const a = snapPoint(wire.a);
    const b = snapPoint(wire.b);
    const fromKey = pointKey(a);
    const toKey = pointKey(b);
    if (fromKey === toKey) continue;

    vertices.set(fromKey, a);
    vertices.set(toKey, b);

    const edge: GraphEdge = {
      id: wire.id,
      kind: "wire",
      orderIndex: orderIndex++,
      fromKey,
      toKey,
      a,
      b,
      resistance: 0,
      voltageRise: 0,
      wire,
    };
    allEdges.push(edge);
    edgeById.set(edge.id, edge);
  }

  // Iteratively prune degree-1 dangling vertices and their incident edges.
  const prunedEdgeIds = new Set<string>();
  const activeEdgeSet = new Set<string>(allEdges.map((e) => e.id));
  const vertexEdges = new Map<string, Set<string>>();

  for (const key of vertices.keys()) {
    vertexEdges.set(key, new Set());
  }
  for (const edge of allEdges) {
    vertexEdges.get(edge.fromKey)?.add(edge.id);
    vertexEdges.get(edge.toKey)?.add(edge.id);
  }

  const queue: string[] = [];
  for (const [key, incident] of vertexEdges.entries()) {
    if (incident.size === 1) queue.push(key);
  }

  while (queue.length > 0) {
    const vKey = queue.shift()!;
    const incident = vertexEdges.get(vKey);
    if (!incident || incident.size !== 1) continue;

    const [edgeId] = incident;
    if (!activeEdgeSet.has(edgeId)) continue;

    const edge = edgeById.get(edgeId)!;
    activeEdgeSet.delete(edgeId);
    prunedEdgeIds.add(edgeId);

    vertexEdges.get(edge.fromKey)?.delete(edgeId);
    vertexEdges.get(edge.toKey)?.delete(edgeId);

    const otherKey = edge.fromKey === vKey ? edge.toKey : edge.fromKey;
    const otherIncident = vertexEdges.get(otherKey);
    if (otherIncident && otherIncident.size === 1) {
      queue.push(otherKey);
    }
  }

  const activeEdges = allEdges.filter((e) => activeEdgeSet.has(e.id));
  const activeVertices = new Map<string, GridPoint>();
  for (const edge of activeEdges) {
    activeVertices.set(edge.fromKey, edge.a);
    activeVertices.set(edge.toKey, edge.b);
  }

  const adjacency = new Map<string, HalfEdge[]>();
  const halfEdgeById = new Map<string, HalfEdge>();
  for (const key of activeVertices.keys()) {
    adjacency.set(key, []);
  }

  let hasActiveBattery = false;
  for (const edge of activeEdges) {
    if (edge.component?.type === "battery") hasActiveBattery = true;

    const fwdId = `${edge.id}:+1`;
    const revId = `${edge.id}:-1`;
    const fwd: HalfEdge = {
      id: fwdId,
      edgeId: edge.id,
      kind: edge.kind,
      fromKey: edge.fromKey,
      toKey: edge.toKey,
      from: edge.a,
      to: edge.b,
      direction: 1,
      angle: Math.atan2(edge.b.y - edge.a.y, edge.b.x - edge.a.x),
      twinId: revId,
      edge,
    };
    const rev: HalfEdge = {
      id: revId,
      edgeId: edge.id,
      kind: edge.kind,
      fromKey: edge.toKey,
      toKey: edge.fromKey,
      from: edge.b,
      to: edge.a,
      direction: -1,
      angle: Math.atan2(edge.a.y - edge.b.y, edge.a.x - edge.b.x),
      twinId: fwdId,
      edge,
    };
    adjacency.get(edge.fromKey)!.push(fwd);
    adjacency.get(edge.toKey)!.push(rev);
    halfEdgeById.set(fwdId, fwd);
    halfEdgeById.set(revId, rev);
  }

  // Sort outgoing half-edges ascending by atan2(dy, dx).
  // Deterministic tie-breaker guarantees parallel multigraph edges form clean inner faces.
  for (const [vKey, list] of adjacency.entries()) {
    list.sort((h1, h2) => {
      const diff = h1.angle - h2.angle;
      if (Math.abs(diff) > 1e-9) return diff;
      if (h1.toKey !== h2.toKey) {
        return h1.toKey.localeCompare(h2.toKey);
      }
      const canonical = vKey < h1.toKey;
      return canonical
        ? h1.edge.orderIndex - h2.edge.orderIndex
        : h2.edge.orderIndex - h1.edge.orderIndex;
    });
  }

  return {
    vertices,
    allEdges,
    activeVertices,
    activeEdges,
    prunedEdgeIds,
    edgeById,
    adjacency,
    halfEdgeById,
    hasAnyBattery,
    hasActiveBattery,
  };
}
