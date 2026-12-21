import { useVttStore } from "./store";
import { LoginScreen } from "./components/LoginScreen";
import { SceneSidebar } from "./components/SceneSidebar";
import { VttCanvas } from "./components/VttCanvas";
import { RightPanel } from "./components/RightPanel";
import { TokenInspector } from "./components/TokenInspector";
import { CharacterSheetModal } from "./components/CharacterSheetModal";
import { HandoutModal } from "./components/HandoutModal";
import { DiceOverlay } from "./components/DiceOverlay";

export function App() {
  const me = useVttStore((s) => s.me);
  const toast = useVttStore((s) => s.toast);
  const clearToast = useVttStore((s) => s.clearToast);

  if (!me) {
    return <LoginScreen />;
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-950 text-slate-100">
      <SceneSidebar />
      <main className="relative flex-1 min-w-0 h-full overflow-hidden">
        <VttCanvas />
        <TokenInspector />
        <DiceOverlay />
        {toast && (
          <div
            onClick={clearToast}
            className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-30 cursor-pointer rounded-xl border px-4 py-2 text-xs font-medium shadow-xl backdrop-blur ${
              toast.type === "error"
                ? "border-red-500/40 bg-red-950/90 text-red-200"
                : "border-amber-500/40 bg-slate-900/90 text-amber-200"
            }`}
          >
            {toast.text}
          </div>
        )}
      </main>
      <RightPanel />
      <CharacterSheetModal />
      <HandoutModal />
    </div>
  );
}
