import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  name: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Unexpected render error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.name}]`, error, info.componentStack);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: "" });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-lg border border-[#ef4444]/40 bg-[#121722] p-6 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ef4444]/15 text-[#ef4444]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[#e6edf7]">
            {this.props.name} encountered an error
          </h3>
          <p className="mt-1 max-w-md font-mono text-xs text-[#8b9bb4]">
            {this.state.message}
          </p>
        </div>
        <button
          type="button"
          onClick={this.handleRecover}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#232b3a] bg-[#1a2130] px-3 py-1.5 text-xs font-medium text-[#e6edf7] hover:border-[#38bdf8]/50 hover:text-[#38bdf8]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry Panel
        </button>
      </div>
    );
  }
}
