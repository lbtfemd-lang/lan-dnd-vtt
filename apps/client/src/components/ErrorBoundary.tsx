import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  onReset?: () => void;
  fallbackLabel?: string;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("UI ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="vtt-glass max-w-md rounded-2xl p-6 space-y-3 text-center">
            <h2 className="text-base font-bold text-red-300">
              {this.props.fallbackLabel ?? "Ошибка интерфейса"}
            </h2>
            <p className="rounded-lg border border-red-500/25 bg-red-950/30 p-2.5 font-mono text-xs text-red-200 break-words">
              {this.state.error.message}
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ error: null });
                  this.props.onReset?.();
                }}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Закрыть окно
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-white/10 bg-white/5 px-4 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              >
                Перезагрузить
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
