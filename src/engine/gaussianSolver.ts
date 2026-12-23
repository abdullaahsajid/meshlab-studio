import { cleanZero, toSubscript } from "./matrixBuilder";
import type { EliminationStep } from "./types";

export const SINGULAR_TOL = 1e-10;

export interface GaussianSolveOutput {
  singular: boolean;
  solution: number[];
  steps: EliminationStep[];
  residualNorm: number;
  conditionEstimate: number;
}

function cloneMatrix(m: readonly (readonly number[])[]): number[][] {
  return m.map((row) => [...row]);
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Formats a floating-point number as a clean reduced fraction when close to a
 * small-denominator rational (e.g., 0.6666667 -> "2/3", 1.5 -> "3/2").
 */
export function toFraction(value: number, maxDenom = 64): string {
  const cleaned = cleanZero(value, 1e-10);
  if (cleaned === 0) return "0";
  if (Math.abs(cleaned - Math.round(cleaned)) < 1e-8) {
    return String(Math.round(cleaned));
  }

  const sign = cleaned < 0 ? "−" : "";
  const abs = Math.abs(cleaned);

  let bestNum = 1;
  let bestDen = 1;
  let bestErr = Infinity;

  for (let d = 1; d <= maxDenom; d++) {
    const n = Math.round(abs * d);
    const err = Math.abs(abs - n / d);
    if (err < bestErr) {
      bestErr = err;
      bestNum = n;
      bestDen = d;
      if (err < 1e-8) break;
    }
  }

  if (bestErr < 1e-6) {
    const divisor = gcd(bestNum, bestDen);
    const num = bestNum / divisor;
    const den = bestDen / divisor;
    return den === 1 ? `${sign}${num}` : `${sign}${num}/${den}`;
  }

  return `${sign}${abs.toFixed(3).replace(/\.?0+$/, "")}`;
}

export function formatNumber(value: number, decimals = 2): string {
  const cleaned = cleanZero(value, 1e-9);
  if (cleaned === 0) return (0).toFixed(decimals);
  return cleaned < 0
    ? `−${Math.abs(cleaned).toFixed(decimals)}`
    : cleaned.toFixed(decimals);
}

function formatScalar(value: number): string {
  const frac = toFraction(value, 32);
  if (!frac.includes(".") && frac.length <= 7) return frac;
  return cleanZero(value, 1e-9)
    .toFixed(4)
    .replace(/\.?0+$/, "");
}

export function solveGaussian(
  A: readonly (readonly number[])[],
  b: readonly number[],
): GaussianSolveOutput {
  const n = A.length;
  if (n === 0) {
    return {
      singular: false,
      solution: [],
      steps: [],
      residualNorm: 0,
      conditionEstimate: 1,
    };
  }

  const M: number[][] = A.map((row, i) => [...row, b[i] ?? 0]);
  const steps: EliminationStep[] = [];
  let maxPivot = 0;
  let minPivot = Infinity;

  const pushStep = (
    type: EliminationStep["type"],
    label: string,
    formula: string,
    activeRow: number | null,
    pivotRow: number | null,
    pivotCol: number | null,
    multiplier: number | null,
    changedCells: [number, number][],
    currentValues?: (number | null)[],
  ) => {
    steps.push({
      stepIndex: steps.length,
      type,
      label,
      formula,
      activeRow,
      pivotRow,
      pivotCol,
      multiplier,
      changedCells,
      matrix: cloneMatrix(M),
      currentValues: currentValues ? [...currentValues] : undefined,
    });
  };

  pushStep(
    "INITIAL",
    "Initial Augmented Matrix [A | b]",
    "Assembled from Kirchhoff's Voltage Law around each mesh loop",
    null,
    null,
    null,
    null,
    [],
    new Array<number | null>(n).fill(null),
  );

  // Forward elimination with partial pivoting + row normalization.
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let bestAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const candidate = Math.abs(M[r][col]);
      if (candidate > bestAbs) {
        bestAbs = candidate;
        pivotRow = r;
      }
    }

    if (bestAbs < SINGULAR_TOL || !Number.isFinite(bestAbs)) {
      pushStep(
        "DONE",
        "Singular Matrix Detected",
        `Pivot in column ${col + 1} is 0 — equations are linearly dependent`,
        col,
        pivotRow,
        col,
        null,
        [],
      );
      return {
        singular: true,
        solution: [],
        steps,
        residualNorm: 0,
        conditionEstimate: Infinity,
      };
    }

    maxPivot = Math.max(maxPivot, bestAbs);
    minPivot = Math.min(minPivot, bestAbs);

    if (pivotRow !== col) {
      const temp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = temp;
      const changed: [number, number][] = [];
      for (let c = 0; c <= n; c++) {
        changed.push([col, c], [pivotRow, c]);
      }
      pushStep(
        "SWAP",
        `Swap R${col + 1} ↔ R${pivotRow + 1}`,
        `Partial pivoting: move larger |${formatScalar(
          M[col][col],
        )}| into pivot (${col + 1}, ${col + 1})`,
        col,
        col,
        col,
        null,
        changed,
      );
    }

    // Eliminate all entries below pivot (keep row col unnormalized first so multipliers read directly).
    for (let r = col + 1; r < n; r++) {
      const target = M[r][col];
      if (Math.abs(target) < 1e-12) {
        M[r][col] = 0;
        continue;
      }

      const factor = target / M[col][col];
      const changed: [number, number][] = [];
      for (let c = col; c <= n; c++) {
        const prev = M[r][c];
        const next = c === col ? 0 : cleanZero(M[r][c] - factor * M[col][c], 1e-12);
        M[r][c] = next;
        if (Math.abs(next - prev) > 1e-12) {
          changed.push([r, c]);
        }
      }

      const opSign = factor < 0 ? "+" : "−";
      const absFactor = formatScalar(Math.abs(factor));
      pushStep(
        "ELIMINATE",
        `Eliminate R${r + 1}, Col ${col + 1}`,
        `R${r + 1} ← R${r + 1} ${opSign} (${absFactor})·R${col + 1}`,
        r,
        col,
        col,
        factor,
        changed,
      );
    }

    // Normalize pivot row so leading diagonal entry equals 1.
    const pivotVal = M[col][col];
    if (Math.abs(pivotVal - 1) > 1e-9) {
      const changed: [number, number][] = [];
      for (let c = col; c <= n; c++) {
        const prev = M[col][c];
        const next = c === col ? 1 : cleanZero(M[col][c] / pivotVal, 1e-12);
        M[col][c] = next;
        if (Math.abs(next - prev) > 1e-12) {
          changed.push([col, c]);
        }
      }

      pushStep(
        "NORMALIZE",
        `Normalize Row ${col + 1}`,
        `R${col + 1} ← R${col + 1} / ${formatScalar(pivotVal)}`,
        col,
        col,
        col,
        1 / pivotVal,
        changed,
      );
    }
  }

  // Back substitution from I_n down to I_1.
  const solution: (number | null)[] = new Array<number | null>(n).fill(null);

  for (let r = n - 1; r >= 0; r--) {
    let rhs = M[r][n];
    const subParts: string[] = [];

    for (let c = r + 1; c < n; c++) {
      const coeff = cleanZero(M[r][c], 1e-12);
      if (coeff === 0) continue;
      const solvedVal = solution[c] as number;
      rhs -= coeff * solvedVal;
      const sign = coeff < 0 ? "+" : "−";
      subParts.push(
        `${sign} (${formatScalar(Math.abs(coeff))})(${formatNumber(solvedVal, 2)})`,
      );
    }

    const val = cleanZero(rhs / M[r][r], 1e-12);
    solution[r] = val;

    const varName = `I${toSubscript(r + 1)}`;
    const expr =
      subParts.length === 0
        ? `${formatScalar(M[r][n])}`
        : `${formatScalar(M[r][n])} ${subParts.join(" ")}`;
    const formula =
      Math.abs(M[r][r] - 1) < 1e-9
        ? `${varName} = ${expr} = ${formatNumber(val, 2)} A`
        : `${varName} = (${expr}) / ${formatScalar(M[r][r])} = ${formatNumber(
            val,
            2,
          )} A`;

    pushStep(
      "BACK_SUB",
      `Solve for ${varName}`,
      formula,
      r,
      r,
      r,
      null,
      [[r, n]],
      solution,
    );
  }

  const finalSolution = solution.map((v) => v ?? 0);
  const summary = finalSolution
    .map((v, i) => `I${toSubscript(i + 1)} = ${formatNumber(v, 2)} A`)
    .join(", ");

  pushStep(
    "DONE",
    "System Solved",
    summary,
    null,
    null,
    null,
    null,
    [],
    finalSolution,
  );

  // Compute residual norm ||Ax - b||_2 against original unmutated A and b.
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    let ax = 0;
    for (let j = 0; j < n; j++) {
      ax += A[i][j] * finalSolution[j];
    }
    const diff = ax - b[i];
    sumSq += diff * diff;
  }

  const residualNorm = Math.sqrt(sumSq);
  const conditionEstimate =
    minPivot > 0 && Number.isFinite(minPivot) ? maxPivot / minPivot : Infinity;

  return {
    singular: false,
    solution: finalSolution,
    steps,
    residualNorm,
    conditionEstimate,
  };
}
