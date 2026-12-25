import React from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "./Button";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected UI error occurred.",
    };
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: "" });
    }
  }

  componentDidCatch(error: Error) {
    console.error("View render error:", error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <div className="p-3 rounded-xl bg-red-950/40 border border-red-900/50 text-red-400 mb-3">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-100">Something went wrong</h2>
          <p className="text-xs text-zinc-400 max-w-md mt-1 mb-4 font-mono break-all">
            {this.state.message}
          </p>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCw className="w-3.5 h-3.5" />}
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Retry
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
