import type { ReactNode } from "react";
import { ErrorBoundary } from "./ErrorBoundary";

interface WorkbenchProps {
  canvas: ReactNode;
  bottomPanel: ReactNode;
  matrixPanel: ReactNode;
}

export function Workbench({
  canvas,
  bottomPanel,
  matrixPanel,
}: WorkbenchProps) {
  return (
    <main className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#0b0e14] min-[960px]:flex-row min-[960px]:overflow-hidden">
      {/* Left pane: Circuit Canvas + Inspector or Fault Game panel */}
      <section className="flex min-h-[460px] flex-col border-b border-[#232b3a] min-[960px]:min-h-0 min-[960px]:w-[58%] min-[960px]:border-b-0 min-[960px]:border-r">
        <div className="relative min-h-[340px] flex-1 overflow-hidden">
          <ErrorBoundary name="Circuit Canvas">{canvas}</ErrorBoundary>
        </div>
        <div className="shrink-0 border-t border-[#232b3a] bg-[#121722]">
          {bottomPanel}
        </div>
      </section>

      {/* Right pane: Live Linear Algebra Panel */}
      <section className="flex min-h-[420px] flex-col bg-[#121722] min-[960px]:min-h-0 min-[960px]:w-[42%]">
        <ErrorBoundary name="Linear Algebra Panel">{matrixPanel}</ErrorBoundary>
      </section>
    </main>
  );
}
