# MeshLab Studio — Engineering Guidelines

MeshLab Studio is a zero-backend interactive DC circuit simulator with live linear algebra visualization (Kirchhoff mesh equations, step-by-step Gaussian elimination, fuse/overload physics, and "Find the Fault" diagnostics).

## Architecture Rules
- **Pure Math Engine**: `src/engine/` must contain pure TypeScript ONLY with **zero** React, DOM, or browser API imports. All topology, mesh extraction, matrix construction, elimination steps, physics, and fault generation live here and are unit-tested with Vitest.
- **Modular Components**: Keep every React component focused and under ~260 lines. Avoid unrelated rewrites or speculative abstractions.
- **State Discipline**: Keep global editor/simulation state in `src/state/labReducer.ts` with synchronous solving (`solveCircuit`) so the circuit canvas and linear algebra panel never drift out of sync.
- **Zero Stubs**: No placeholders, TODOs, fake numbers, or stubbed handlers. Every readout is computed live by the engine.

## Visual Design Language
- Dark precision electronics workbench:
  - Lab background: `#0b0e14`
  - Panel surface: `#121722`
  - Elevated surface: `#1a2130`
  - Border: `#232b3a`
  - Primary text: `#e6edf7`
  - Muted text: `#8b9bb4`
  - Cyan primary / current: `#38bdf8`
  - Warm amber bulb glow: `#f59e0b`
  - Crimson overload / blown fuse: `#ef4444`
  - Emerald verified balance: `#10b981`
- No purple/pink gradients or generic SaaS card styling.
- Use `tabular-nums` monospace typography for every equation, matrix cell, branch table cell, and live electrical readout so numbers never jitter.
- Grid snapping uses `GRID = 40` everywhere in canvas interactions and presets.

## Verification
- After changing `src/engine/`, run `npm run test` and `npx tsc --noEmit`.
- Before finishing any milestone, run `npm run test`, `npx tsc --noEmit`, and `npm run build` with exit code 0.
