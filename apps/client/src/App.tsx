import { useEffect, useState } from "react";
import { BookOpen, Dices, Eye, MessageSquare, RefreshCw, Swords, Users, X } from "lucide-react";
import { useVttStore } from "./store";
import { LoginScreen } from "./components/LoginScreen";
import { TopBar } from "./components/TopBar";
import { FloatingToolbar } from "./components/FloatingToolbar";
import { PartyRail } from "./components/PartyRail";
import { InitiativeStrip } from "./components/InitiativeStrip";
import { StatusBar } from "./components/StatusBar";
import { HeroActionBar } from "./components/HeroActionBar";
import { VttCanvas } from "./components/VttCanvas";
import { RightPanel } from "./components/RightPanel";
import { TokenInspector } from "./components/TokenInspector";
import { CharacterSheetModal } from "./components/CharacterSheetModal";
import { HandoutModal } from "./components/HandoutModal";
import { DiceOverlay } from "./components/DiceOverlay";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { DemoCanvasOverlays, DemoTopStrip } from "./components/DemoOverlay";
import type { DemoCombatSubMode, DemoScenarioId, DemoSquadPreset } from "./demo/showcaseData";

export function App() {
  const me = useVttStore((s) => s.me);
  const connectionStatus = useVttStore((s) => s.connectionStatus);
  const reconnectedNotice = useVttStore((s) => s.reconnectedNotice);
  const viewAsPlayer = useVttStore((s) => s.viewAsPlayer);
  const activeHeroTokenId = useVttStore((s) => s.activeHeroTokenId);
  const tokens = useVttStore((s) => s.tokens);
  const toast = useVttStore((s) => s.toast);
  const clearToast = useVttStore((s) => s.clearToast);
  const dismissReconnectedNotice = useVttStore((s) => s.dismissReconnectedNotice);
  const setViewAsPlayer = useVttStore((s) => s.setViewAsPlayer);
  const rightTab = useVttStore((s) => s.rightTab);
  const rightPanelOpen = useVttStore((s) => s.rightPanelOpen);
  const setRightTab = useVttStore((s) => s.setRightTab);
  const setRightPanelOpen = useVttStore((s) => s.setRightPanelOpen);
  const tryRestoreSession = useVttStore((s) => s.tryRestoreSession);
  const enterDemoMode = useVttStore((s) => s.enterDemoMode);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      const scenarioParam = params.get("state");
      const subParam = params.get("sub");
      const squadParam = params.get("squad");
      const scenario: DemoScenarioId =
        scenarioParam === "combat" || scenarioParam === "dm" ? scenarioParam : "explore";
      const sub: DemoCombatSubMode =
        subParam === "reaction" || subParam === "hiddenTurn" || subParam === "groupRoute"
          ? subParam
          : "normal";
      const squad: DemoSquadPreset =
        squadParam === "solo" || squadParam === "squad4" ? squadParam : "duo";
      enterDemoMode(scenario, sub, squad);
      setRestoring(false);
      return;
    }
    void tryRestoreSession().finally(() => setRestoring(false));
  }, [tryRestoreSession, enterDemoMode]);

  if (restoring && !me) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#131217] text-[#f8eaca]">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#a88955]/50 bg-[#1c1a20] text-[#e6c48b]">
          <Dices className="h-6 w-6" />
        </div>
        <div className="text-xs text-[#cab6ce]">Восстановление сессии</div>
      </div>
    );
  }

  if (!me) {
    return <LoginScreen />;
  }

  const activeHero = activeHeroTokenId
    ? tokens.find((t) => t.id === activeHeroTokenId) ?? null
    : null;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#131217] text-[#f8eaca]">
      <TopBar />
      <DemoTopStrip />

      {viewAsPlayer && (
        <div className="flex items-center justify-between gap-2 border-b border-[#6984a1]/45 bg-[#161b22] px-3 py-1 text-xs text-[#dce6f2]">
          <span className="flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5 text-[#7eb8d6]" />
            Режим предпросмотра «Глазами игрока» — скрытые враги, потайные двери и заметки ДМа спрятаны.
          </span>
          <button
            type="button"
            onClick={() => setViewAsPlayer(false)}
            className="rounded-md border border-[#6984a1]/50 bg-[#1f2732] px-2.5 py-0.5 text-[11px] font-medium text-[#dce6f2] hover:border-[#9ec0d9] transition-colors"
          >
            Вернуть вид ДМа
          </button>
        </div>
      )}

      {connectionStatus === "reconnecting" && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 border-b border-[#a88955]/50 bg-[#1e1914] px-3 py-1 text-xs text-[#ffdf8d]"
        >
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#e6c48b]" />
          <span>
            Переподключение к серверу...{" "}
            {activeHero
              ? `Выбранный герой (${activeHero.name}) сохранён; незавершённые команды не будут отправлены повторно.`
              : "Ожидание восстановления связи."}
          </span>
        </div>
      )}

      {connectionStatus === "connected" && reconnectedNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-2 border-b border-[#2a6b4d] bg-[#132920] px-3 py-1 text-xs text-[#b8dfc7]"
        >
          <span>{reconnectedNotice}</span>
          <button
            type="button"
            onClick={dismissReconnectedNotice}
            className="rounded p-0.5 text-[#6bd597] hover:bg-white/10"
            aria-label="Скрыть уведомление о переподключении"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <main className="relative flex-1 min-w-0 h-full overflow-hidden">
          <VttCanvas />
          <FloatingToolbar />
          <PartyRail />
          <InitiativeStrip />

          {/* Top-right circular Brass quick panel buttons matching Brass-UI-kit */}
          <div className="pointer-events-none absolute top-3 right-3 z-25 flex items-center gap-2">
            {(
              [
                { id: "actors", label: "Отряд", icon: Users },
                { id: "combat", label: "Бой", icon: Swords },
                { id: "world", label: "Журнал", icon: BookOpen },
                { id: "chat", label: "Чат", icon: MessageSquare },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              const isActive = rightPanelOpen && rightTab === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => {
                    if (isActive) {
                      setRightPanelOpen(false);
                    } else {
                      setRightPanelOpen(true);
                      setRightTab(btn.id);
                    }
                  }}
                  title={btn.label}
                  aria-label={`Панель: ${btn.label}`}
                  aria-pressed={isActive}
                  className={`vtt-brass-circle pointer-events-auto flex h-11 w-11 items-center justify-center text-[#e6c48b] transition hover:brightness-115 ${
                    isActive ? "border-[#ffdf8d] text-[#ffdf8d]" : ""
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </button>
              );
            })}
          </div>

          <TokenInspector />
          <DemoCanvasOverlays />

          {/* Bottom non-overlapping overlay stack: dedicated Dice slot above StatusBar + HeroActionBar */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 2xl:bottom-4 z-20 flex flex-col items-stretch gap-2">
            <div className="flex justify-end">
              <DiceOverlay />
            </div>
            <div className="flex items-end justify-between gap-2">
              <StatusBar />
              <HeroActionBar />
            </div>
          </div>

          {toast && (
            <div
              role="status"
              onClick={clearToast}
              className={`vtt-metal vtt-pop absolute top-[74px] left-1/2 -translate-x-1/2 z-40 cursor-pointer rounded-md px-4 py-2 text-xs font-medium ${
                toast.type === "error"
                  ? "border-[#b83244] text-red-200"
                  : "border-[#d6b77f] text-[#ffdf8d]"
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
