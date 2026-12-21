import { useEffect, useState } from "react";
import { Dices } from "lucide-react";
import { useVttStore } from "./store";
import { LoginScreen } from "./components/LoginScreen";
import { TopBar } from "./components/TopBar";
import { FloatingToolbar } from "./components/FloatingToolbar";
import { StatusBar } from "./components/StatusBar";
import { VttCanvas } from "./components/VttCanvas";
import { RightPanel } from "./components/RightPanel";
import { TokenInspector } from "./components/TokenInspector";
import { CharacterSheetModal } from "./components/CharacterSheetModal";
import { HandoutModal } from "./components/HandoutModal";
import { DiceOverlay } from "./components/DiceOverlay";
import { ErrorBoundary } from "./components/ErrorBoundary";

export function App() {
  const me = useVttStore((s) => s.me);
  const toast = useVttStore((s) => s.toast);
  const clearToast = useVttStore((s) => s.clearToast);
  const tryRestoreSession = useVttStore((s) => s.tryRestoreSession);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    void tryRestoreSession().finally(() => setRestoring(false));
  }, [tryRestoreSession]);

  if (restoring && !me) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#0b0c10] text-slate-300">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/15 text-amber-300 animate-pulse">
          <Dices className="h-6 w-6" />
        </div>
        <div className="text-xs text-slate-400">Восстановление сессии...</div>
      </div>
    );
  }

  if (!me) {
    return <LoginScreen />;
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b0c10] text-slate-100">
      <TopBar />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex-1 min-w-0 h-full overflow-hidden">
          <VttCanvas />
          <FloatingToolbar />
          <StatusBar />
          <TokenInspector />
          <DiceOverlay />
          {toast && (
            <div
              onClick={clearToast}
              className={`vtt-pop absolute top-4 left-1/2 -translate-x-1/2 z-40 cursor-pointer rounded-xl border px-4 py-2 text-xs font-medium shadow-2xl backdrop-blur-md ${
                toast.type === "error"
                  ? "border-red-500/45 bg-red-950/90 text-red-200"
                  : "border-amber-400/40 bg-[#141720]/95 text-amber-200"
              }`}
            >
              {toast.text}
            </div>
          )}
        </main>
        <RightPanel />
      </div>
      <ErrorBoundary
        fallbackLabel="Ошибка при открытии листа персонажа"
        onReset={() => useVttStore.getState().setOpenActorId(null)}
      >
        <CharacterSheetModal />
      </ErrorBoundary>
      <HandoutModal />
    </div>
  );
}
