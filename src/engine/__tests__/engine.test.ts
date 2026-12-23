import { describe, expect, it } from "vitest";
import { createFaultScenario } from "../faultEngine";
import { toFraction } from "../gaussianSolver";
import { solveCircuit } from "../physicsAnalyzer";
import { clonePreset } from "../presets";
import type { CircuitComponent, WireSegment } from "../types";

describe("MeshLab Studio pure TS linear algebra engine", () => {
  it("solves classic-parallel to exact textbook equations and power balance", () => {
    const preset = clonePreset("classic-parallel");
    const result = solveCircuit(preset.components, preset.wires);

    expect(result.status).toBe("ok");
    expect(result.loops).toHaveLength(2);
    expect(result.effectiveA).toEqual([
      [6, -4],
      [-4, 8],
    ]);
    expect(result.effectiveB).toEqual([12, 0]);
    expect(result.equations[0].formatted).toBe("6I₁ − 4I₂ = 12");
    expect(result.equations[1].formatted).toBe("−4I₁ + 8I₂ = 0");

    expect(result.meshCurrents[0]).toBeCloseTo(3, 9);
    expect(result.meshCurrents[1]).toBeCloseTo(1.5, 9);

    const byId = new Map(result.branches.map((b) => [b.componentId, b]));
    expect(byId.get("V1")?.current).toBeCloseTo(3, 9);
    expect(byId.get("V1")?.power).toBeCloseTo(36, 9);
    expect(byId.get("R1")?.current).toBeCloseTo(3, 9);
    expect(byId.get("R1")?.power).toBeCloseTo(18, 9);
    expect(byId.get("B1")?.current).toBeCloseTo(1.5, 9);
    expect(byId.get("B1")?.power).toBeCloseTo(9, 9);
    expect(byId.get("B2")?.current).toBeCloseTo(1.5, 9);
    expect(byId.get("B2")?.power).toBeCloseTo(9, 9);

    expect(result.verification.residualNorm).toBeLessThan(1e-9);
    expect(result.verification.maxKclError).toBeLessThan(1e-9);
    expect(result.verification.maxKvlError).toBeLessThan(1e-9);
    expect(result.verification.powerSupplied).toBeCloseTo(36, 6);
    expect(result.verification.powerDissipated).toBeCloseTo(36, 6);
    expect(result.verification.powerBalanced).toBe(true);
  });

  it("records immutable Gaussian Elimination steps ending with DONE matching direct solution", () => {
    const preset = clonePreset("classic-parallel");
    const result = solveCircuit(preset.components, preset.wires);

    expect(result.steps.length).toBeGreaterThanOrEqual(4);
    expect(result.steps[0].type).toBe("INITIAL");
    expect(result.steps[0].matrix).toEqual([
      [6, -4, 12],
      [-4, 8, 0],
    ]);

    const last = result.steps[result.steps.length - 1];
    expect(last.type).toBe("DONE");
    expect(last.currentValues).toBeDefined();
    expect(last.currentValues![0]).toBeCloseTo(result.meshCurrents[0], 9);
    expect(last.currentValues![1]).toBeCloseTo(result.meshCurrents[1], 9);
    expect(toFraction(1.5)).toBe("3/2");
    expect(toFraction(4 / 6)).toBe("2/3");
  });

  it("blows fuse F1 in fuse-protection preset and drops steady-state current to 0 A", () => {
    const preset = clonePreset("fuse-protection");
    const result = solveCircuit(preset.components, preset.wires);

    expect(result.blownFuseIds).toEqual(["F1"]);
    const byId = new Map(result.branches.map((b) => [b.componentId, b]));
    expect(byId.get("F1")?.status).toBe("blown");
    for (const branch of result.branches) {
      expect(branch.current).toBeCloseTo(0, 9);
    }
  });

  it("solves three-loop-lab cleanly with exact integer mesh currents and verification", () => {
    const preset = clonePreset("three-loop-lab");
    const result = solveCircuit(preset.components, preset.wires);

    expect(result.status).toBe("ok");
    expect(result.loops).toHaveLength(3);
    expect(result.meshCurrents[0]).toBeCloseTo(6, 9);
    expect(result.meshCurrents[1]).toBeCloseTo(3, 9);
    expect(result.meshCurrents[2]).toBeCloseTo(1.5, 9);
    expect(result.verification.residualNorm).toBeLessThan(1e-9);
    expect(result.verification.maxKclError).toBeLessThan(1e-9);
    expect(result.verification.maxKvlError).toBeLessThan(1e-9);
    expect(result.verification.powerBalanced).toBe(true);
  });

  it("solves balanced wheatstone-bridge with 0 A middle bulb current", () => {
    const preset = clonePreset("wheatstone-bridge");
    const result = solveCircuit(preset.components, preset.wires);

    expect(result.status).toBe("ok");
    expect(result.loops).toHaveLength(3);
    const bridgeBulb = result.branches.find((b) => b.componentId === "B1");
    expect(bridgeBulb?.current).toBeCloseTo(0, 9);
    expect(bridgeBulb?.status).toBe("off");
    expect(result.verification.residualNorm).toBeLessThan(1e-9);
    expect(result.verification.maxKclError).toBeLessThan(1e-9);
    expect(result.verification.maxKvlError).toBeLessThan(1e-9);
    expect(result.verification.powerBalanced).toBe(true);
  });

  it("detects dead short circuit safely without NaN or Infinity", () => {
    const components: CircuitComponent[] = [
      {
        id: "V1",
        type: "battery",
        label: "V1",
        a: { x: 160, y: 280 },
        b: { x: 160, y: 120 },
        voltage: 12,
        maxCurrent: 10,
      },
    ];
    const wires: WireSegment[] = [
      { id: "W1", a: { x: 160, y: 120 }, b: { x: 280, y: 120 } },
      { id: "W2", a: { x: 280, y: 120 }, b: { x: 280, y: 280 } },
      { id: "W3", a: { x: 280, y: 280 }, b: { x: 160, y: 280 } },
    ];
    const result = solveCircuit(components, wires);

    expect(result.status).toBe("short_circuit");
    for (const branch of result.branches) {
      expect(Number.isFinite(branch.current)).toBe(true);
      expect(Number.isFinite(branch.power)).toBe(true);
    }
  });

  it("returns 0 A safely for open switches and dangling branches", () => {
    const components: CircuitComponent[] = [
      {
        id: "V1",
        type: "battery",
        label: "V1",
        a: { x: 160, y: 280 },
        b: { x: 160, y: 120 },
        voltage: 12,
        maxCurrent: 10,
      },
      {
        id: "SW1",
        type: "switch",
        label: "SW1",
        a: { x: 160, y: 120 },
        b: { x: 280, y: 120 },
        closed: false,
        maxCurrent: 10,
      },
      {
        id: "R1",
        type: "resistor",
        label: "R1",
        a: { x: 280, y: 120 },
        b: { x: 280, y: 280 },
        resistance: 4,
        maxCurrent: 5,
      },
      {
        id: "R_dangle",
        type: "resistor",
        label: "R2",
        a: { x: 280, y: 280 },
        b: { x: 360, y: 280 },
        resistance: 10,
        maxCurrent: 5,
      },
    ];
    const wires: WireSegment[] = [
      { id: "W1", a: { x: 280, y: 280 }, b: { x: 160, y: 280 } },
    ];
    const result = solveCircuit(components, wires);

    expect(result.status).toBe("open_circuit");
    for (const branch of result.branches) {
      expect(branch.current).toBeCloseTo(0, 9);
    }
  });

  it("keeps parallel multigraph edges distinct so an inner loop forms", () => {
    const components: CircuitComponent[] = [
      {
        id: "V1",
        type: "battery",
        label: "V1",
        a: { x: 120, y: 280 },
        b: { x: 120, y: 120 },
        voltage: 12,
        maxCurrent: 10,
      },
      {
        id: "B1",
        type: "bulb",
        label: "B1",
        a: { x: 280, y: 120 },
        b: { x: 280, y: 280 },
        resistance: 6,
        maxCurrent: 5,
      },
      {
        id: "B2",
        type: "bulb",
        label: "B2",
        a: { x: 280, y: 120 },
        b: { x: 280, y: 280 },
        resistance: 6,
        maxCurrent: 5,
      },
    ];
    const wires: WireSegment[] = [
      { id: "W1", a: { x: 120, y: 120 }, b: { x: 280, y: 120 } },
      { id: "W2", a: { x: 280, y: 280 }, b: { x: 120, y: 280 } },
    ];
    const result = solveCircuit(components, wires);
    expect(result.status).toBe("ok");
    expect(result.loops).toHaveLength(2);
    const byId = new Map(result.branches.map((b) => [b.componentId, b]));
    expect(Math.abs(byId.get("V1")!.current)).toBeCloseTo(4, 9);
    expect(Math.abs(byId.get("B1")!.current)).toBeCloseTo(2, 9);
    expect(Math.abs(byId.get("B2")!.current)).toBeCloseTo(2, 9);
    expect(result.verification.powerBalanced).toBe(true);
  });

  it("fault injector alters solved circuit behavior cleanly for open, short, and weak_battery", () => {
    const base = clonePreset("classic-parallel");
    const healthy = solveCircuit(base.components, base.wires);

    const openScenario = createFaultScenario("2-loop", () => 0.1, {
      presetId: "classic-parallel",
      componentId: "B2",
      faultType: "open",
    });
    const openResult = solveCircuit(
      openScenario.hiddenComponents,
      openScenario.hiddenWires,
    );
    expect(openResult.loops.length).toBeLessThan(healthy.loops.length);
    expect(
      openResult.branches.find((b) => b.componentId === "B2")?.status,
    ).toBe("fault_open");

    const shortScenario = createFaultScenario("2-loop", () => 0.1, {
      presetId: "classic-parallel",
      componentId: "B2",
      faultType: "short",
    });
    const shortResult = solveCircuit(
      shortScenario.hiddenComponents,
      shortScenario.hiddenWires,
    );
    expect(
      Math.abs(
        shortResult.branches.find((b) => b.componentId === "V1")!.current,
      ),
    ).toBeGreaterThan(
      Math.abs(healthy.branches.find((b) => b.componentId === "V1")!.current),
    );

    const weakScenario = createFaultScenario("2-loop", () => 0.1, {
      presetId: "classic-parallel",
      componentId: "V1",
      faultType: "weak_battery",
    });
    const weakResult = solveCircuit(
      weakScenario.hiddenComponents,
      weakScenario.hiddenWires,
    );
    expect(weakResult.meshCurrents[0]).toBeCloseTo(
      healthy.meshCurrents[0] * 0.5,
      9,
    );
  });
});
