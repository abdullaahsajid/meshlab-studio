---
trigger: model_decision
description: Rules for editing src/engine/ or matrix visualization UI (Gaussian elimination, Kirchhoff mesh equations, verification metrics)
---

# Linear Solver & Matrix UI Rules

- `src/engine/` is strictly pure TypeScript: zero imports from `react`, `react-dom`, `lucide-react`, or `window`/`document`.
- Model the circuit as a geometric multigraph keyed by snapped `"x,y"` grid coordinates (`GRID = 40`). Never collapse parallel edges between the same pair of vertices.
- SVG Y-axis sign rule: because SVG `y` increases downward, shoelace area `sum(x[i]*y[i+1] - x[i+1]*y[i])` is **positive** for visually clockwise inner loops and **most negative** for the outer infinite face. Keep inner loops clockwise visually.
- Always record immutable deep-cloned matrices in `EliminationStep[]` snapshots so stepping backward/forward never mutates prior steps.
- Guard against singular matrices (`|pivot| < 1e-10`), zero-resistance voltage loops (`short_circuit`), and floating components (`open_circuit`); never emit `NaN` or `Infinity`.
- Round display noise `< 1e-9` to `0` and use `tabular-nums` monospace styling in every matrix cell and equation view.
- Every solver change requires passing unit tests in `src/engine/__tests__/engine.test.ts`.
