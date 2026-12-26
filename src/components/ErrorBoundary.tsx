import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Something unexpected went wrong.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("DoneIn5 UI Error:", error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF7] p-6 text-[#1E1B4B] dark:bg-[#131126] dark:text-[#F5F3FF]">
        <div className="pop-card w-full max-w-md bg-white p-6 text-center dark:bg-[#1D193A]">
          <h1 className="font-display text-2xl font-bold">Oops — hiccup in DoneIn5</h1>
          <p className="mt-2 text-sm font-medium text-[#1E1B4B]/75 dark:text-[#DDD6FE]">
            Your saved tasks are safe in your browser. Reload to jump right back in.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="pop-btn mt-5 cursor-pointer rounded-2xl bg-[#10B981] px-5 py-2.5 text-sm font-bold text-[#1E1B4B]"
          >
            Reload DoneIn5
          </button>
        </div>
      </div>
    );
  }
}
