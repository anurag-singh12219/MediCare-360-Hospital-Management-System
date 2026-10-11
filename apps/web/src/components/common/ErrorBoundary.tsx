import { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught client UI error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "70vh",
            padding: "2rem 1rem",
            textAlign: "center",
          }}
        >
          <div className="card" style={{ maxWidth: "480px", padding: "3rem 2rem" }}>
            <AlertTriangle
              size={48}
              style={{ color: "var(--status-danger-text)", margin: "0 auto 1.5rem auto" }}
            />
            <h1 style={{ fontSize: "1.75rem", fontWeight: 800, marginBottom: "0.5rem" }}>
              Something Went Wrong
            </h1>
            <p
              style={{
                color: "var(--text-secondary)",
                marginBottom: "1.5rem",
                fontSize: "0.875rem",
              }}
            >
              An unexpected client error occurred. The hospital engineering team has been notified.
            </p>
            <button onClick={() => window.location.reload()} className="btn btn-primary">
              <RefreshCw size={16} />
              <span>Reload Application</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
