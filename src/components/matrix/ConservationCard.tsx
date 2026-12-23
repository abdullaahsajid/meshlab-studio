import { AlertTriangle, CheckCircle2, Info, Zap } from "lucide-react";
import type { SolveResult } from "../../engine/types";

interface ConservationCardProps {
  solveResult: SolveResult;
}

function fmtErr(value: number): string {
  if (!Number.isFinite(value)) return "∞";
  if (value === 0) return "0.00e+0";
  if (value < 1e-4) return value.toExponential(2);
  return value.toFixed(6);
}

export function ConservationCard({ solveResult }: ConservationCardProps) {
  const { status, message, verification } = solveResult;

  if (status !== "ok") {
    const isDanger = status === "short_circuit" || status === "singular";
    return (
      <div
        className={`rounded-lg border p-4 ${
          isDanger
            ? "border-[#ef4444]/50 bg-[#ef4444]/10"
            : "border-[#f59e0b]/45 bg-[#f59e0b]/10"
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isDanger ? (
            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" />
          ) : status === "no_source" ? (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#f59e0b]" />
          )}
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-[#e6edf7] uppercase">
              {status.replace("_", " ")}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#cbd5e1]">
              {message}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const maxPower = Math.max(
    verification.powerSupplied,
    verification.powerDissipated,
    1,
  );
  const suppliedPct = (verification.powerSupplied / maxPower) * 100;
  const dissipatedPct = (verification.powerDissipated / maxPower) * 100;
  const condStr = Number.isFinite(verification.conditionEstimate)
    ? verification.conditionEstimate.toFixed(2)
    : "∞";

  return (
    <div className="space-y-3">
      {/* Power Balance Card */}
      <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-[#e6edf7]">
            Conservation of Power
          </h3>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
              verification.powerBalanced
                ? "border-[#10b981]/50 bg-[#10b981]/12 text-[#10b981]"
                : "border-[#ef4444]/50 bg-[#ef4444]/12 text-[#ef4444]"
            }`}
          >
            {verification.powerBalanced && (
              <CheckCircle2 className="h-3 w-3" />
            )}
            {verification.powerBalanced ? "BALANCED" : "IMBALANCE"}
          </span>
        </div>

        <div className="mt-3 space-y-2.5 font-mono text-xs tabular-nums">
          <div>
            <div className="mb-1 flex justify-between">
              <span className="text-[#8b9bb4]">Supplied (Sources)</span>
              <span className="font-semibold text-[#10b981]">
                {verification.powerSupplied.toFixed(2)} W
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1a2130]">
              <div
                className="h-full rounded-full bg-[#10b981] transition-all"
                style={{ width: `${suppliedPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between">
              <span className="text-[#8b9bb4]">Dissipated (Loads)</span>
              <span className="font-semibold text-[#f59e0b]">
                {verification.powerDissipated.toFixed(2)} W
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1a2130]">
              <div
                className="h-full rounded-full bg-[#f59e0b] transition-all"
                style={{ width: `${dissipatedPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Numeric Accuracy Metrics */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-3">
          <div className="text-[10px] font-medium tracking-wider text-[#8b9bb4] uppercase">
            Residual ||Ax − b||₂
          </div>
          <div
            className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
              verification.residualNorm < 1e-6
                ? "text-[#10b981]"
                : "text-[#f59e0b]"
            }`}
          >
            {fmtErr(verification.residualNorm)}
          </div>
        </div>

        <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-3">
          <div className="text-[10px] font-medium tracking-wider text-[#8b9bb4] uppercase">
            Condition κ(A)
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#38bdf8] tabular-nums">
            {condStr}
          </div>
        </div>

        <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-3">
          <div className="text-[10px] font-medium tracking-wider text-[#8b9bb4] uppercase">
            Max KCL Error
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#10b981] tabular-nums">
            {fmtErr(verification.maxKclError)} A
          </div>
        </div>

        <div className="rounded-lg border border-[#232b3a] bg-[#0b0e14] p-3">
          <div className="text-[10px] font-medium tracking-wider text-[#8b9bb4] uppercase">
            Max KVL Error
          </div>
          <div className="mt-1 font-mono text-sm font-semibold text-[#10b981] tabular-nums">
            {fmtErr(verification.maxKvlError)} V
          </div>
        </div>
      </div>

      <p className="rounded-md border border-[#232b3a] bg-[#0b0e14]/70 px-3 py-2 text-[11px] leading-relaxed text-[#8b9bb4]">
        Every readout is solved synchronously via Gaussian elimination with
        partial pivoting against the planar geometric multigraph — zero mock or
        cached values.
      </p>
    </div>
  );
}
