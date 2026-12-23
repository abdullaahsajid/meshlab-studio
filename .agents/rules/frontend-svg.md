---
trigger: model_decision
description: Rules for editing src/components/ or src/index.css (SVG circuit rendering, palette, animations, workbench layout)
---

# Frontend & SVG Circuit Canvas Rules

- Use custom SVG and Tailwind CSS v4 utilities only; no heavy graph/diagramming libraries.
- Maintain the dark precision electronics workbench palette (`#0b0e14`, `#121722`, `#1a2130`, `#232b3a`, `#38bdf8`, `#f59e0b`, `#ef4444`, `#10b981`). No purple/pink gradients.
- All numeric readouts, equations, matrix entries, and multimeter values must use `font-mono tabular-nums`.
- Snap all component placement, drags, endpoint edits, and wire drawing to `GRID = 40`, preventing zero-length collapse (`a === b`).
- Sync `hoveredLoopId` and `selectedLoopId` bidirectionally between `LoopOverlay.tsx`, `EquationList.tsx`, and `EliminationPlayer.tsx`.
- In `fault_game` mode, never leak internal `fault` types or diagnostic labels in `ComponentGlyph.tsx` or `BranchTable.tsx`; reveal only physical symptoms and Probe readings until submitted or revealed.
- Keep components concise (under ~260 lines each) and accessible with clear titles/aria labels.
