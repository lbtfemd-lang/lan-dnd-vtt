import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Compass,
  Crosshair,
  Dices,
  Eye,
  LogOut,
  Menu,
  MessageSquare,
  RefreshCw,
  Ruler,
  ScrollText,
  Swords,
  Users,
  X,
} from "lucide-react";
import { useVttStore } from "./store";
import { isEffectiveDm } from "./lib/tactical";
import { LoginScreen } from "./components/LoginScreen";
import { TopBar } from "./components/TopBar";
import { FloatingToolbar } from "./components/FloatingToolbar";
import { PartyRail } from "./components/PartyRail";
import { InitiativeStrip } from "./components/InitiativeStrip";
import { StatusBar } from "./components/StatusBar";
import { OpeningBelt } from "./components/OpeningBelt";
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
  const activeScene = useVttStore((s) => s.activeScene);
  const scenes = useVttStore((s) => s.scenes);
  const tokens = useVttStore((s) => s.tokens);
  const encounter = useVttStore((s) => s.encounter);
  const tool = useVttStore((s) => s.tool);
  const demoMode = useVttStore((s) => s.demoMode);
  const demoScenario = useVttStore((s) => s.demoScenario);
  const demoSubMode = useVttStore((s) => s.demoSubMode);
  const demoSquad = useVttStore((s) => s.demoSquad);
  const toast = useVttStore((s) => s.toast);
  const clearToast = useVttStore((s) => s.clearToast);
  const dismissReconnectedNotice = useVttStore((s) => s.dismissReconnectedNotice);
  const setViewAsPlayer = useVttStore((s) => s.setViewAsPlayer);
  const setTool = useVttStore((s) => s.setTool);
  const recenterCamera = useVttStore((s) => s.recenterCamera);
  const switchScene = useVttStore((s) => s.switchScene);
  const setOpenActorId = useVttStore((s) => s.setOpenActorId);
  const setDemoScenario = useVttStore((s) => s.setDemoScenario);
  const setDemoSubMode = useVttStore((s) => s.setDemoSubMode);
  const setDemoSquad = useVttStore((s) => s.setDemoSquad);
  const exitDemoMode = useVttStore((s) => s.exitDemoMode);
  const logout = useVttStore((s) => s.logout);
  const rightTab = useVttStore((s) => s.rightTab);
  const rightPanelOpen = useVttStore((s) => s.rightPanelOpen);
  const setRightTab = useVttStore((s) => s.setRightTab);
  const setRightPanelOpen = useVttStore((s) => s.setRightPanelOpen);
  const tryRestoreSession = useVttStore((s) => s.tryRestoreSession);
  const enterDemoMode = useVttStore((s) => s.enterDemoMode);
  const [restoring, setRestoring] = useState(true);
  const [playerMenuOpen, setPlayerMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!playerMenuOpen) return;
    const onPointerDown = (ev: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setPlayerMenuOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setPlayerMenuOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [playerMenuOpen]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("demo") === "1") {
      const scenarioParam = params.get("state");
      const subParam = params.get("sub");
      const squadParam = params.get("squad");
      const scenario: DemoScenarioId =
        scenarioParam === "opening" || scenarioParam === "combat" || scenarioParam === "dm" ? scenarioParam : "explore";
      const sub: DemoCombatSubMode =
        subParam === "reaction" || subParam === "hiddenTurn" || subParam === "groupRoute"
          ? subParam
          : "normal";
      const squad: DemoSquadPreset =
        squadParam === "solo" || squadParam === "duo" || squadParam === "squad4"
          ? squadParam
          : scenario === "combat" || scenario === "opening"
            ? "squad4"
            : "duo";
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
  const effectiveDm = isEffectiveDm(me, viewAsPlayer);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#131217] text-[#f8eaca]">
      {effectiveDm && (
        <>
          <TopBar />
          <DemoTopStrip />
        </>
      )}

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
          {effectiveDm && <FloatingToolbar />}
          {!effectiveDm && activeScene && (
            <header className="pointer-events-none absolute top-[20px] left-[24px] z-20 border-l-2 border-[#e6c48b] bg-gradient-to-r from-[#130e13d9] via-[#130e1399] to-transparent pl-3.5 pr-8 py-1">
              <h1 className="vtt-serif text-[22px] leading-tight tracking-wide text-[#f8eaca] drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                <span className="mr-2 text-[#e6c48b]" aria-hidden="true">
                  ✧
                </span>
                {activeScene.name}
              </h1>
            </header>
          )}
          <PartyRail />
          <InitiativeStrip />

          {/* Top-right circular Brass quick buttons */}
          {effectiveDm ? (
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
          ) : (
            <div
              ref={menuRef}
              className="pointer-events-none absolute top-[20px] right-[24px] z-30 flex items-center gap-2.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (activeHero?.actorId) setOpenActorId(activeHero.actorId, "main");
                }}
                disabled={!activeHero?.actorId}
                title={demoMode && demoScenario === "opening" ? "Лист персонажа · C" : "Лист персонажа"}
                aria-label="Лист персонажа"
                className="vtt-brass-circle pointer-events-auto flex h-11 w-11 items-center justify-center text-[#e6c48b] transition hover:brightness-115 disabled:opacity-50"
              >
                <ScrollText className="h-5 w-5" />
              </button>

              {(
                [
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
                      setPlayerMenuOpen(false);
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

              <button
                type="button"
                onClick={() => setPlayerMenuOpen((v) => !v)}
                title="Меню и инструменты"
                aria-label="Меню"
                aria-expanded={playerMenuOpen}
                className={`vtt-brass-circle pointer-events-auto flex h-11 w-11 items-center justify-center text-[#e6c48b] transition hover:brightness-115 ${
                  playerMenuOpen ? "border-[#ffdf8d] text-[#ffdf8d]" : ""
                }`}
              >
                <Menu className="h-5 w-5" />
              </button>

              {playerMenuOpen && (
                <div
                  role="menu"
                  aria-label="Меню игрока"
                  className="vtt-metal vtt-pop pointer-events-auto absolute top-[52px] right-0 w-[264px] rounded-md p-2.5 text-[12px] text-[#f8eaca] shadow-2xl"
                >
                  <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#cab6ce]">
                    Карта и инструменты
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setTool(tool === "ruler" ? "pan" : "ruler");
                        setPlayerMenuOpen(false);
                      }}
                      className={`flex items-center justify-between rounded px-2.5 py-1.5 text-left transition ${
                        tool === "ruler"
                          ? "bg-[#936527]/35 text-[#ffdf8d]"
                          : "hover:bg-white/[0.06]"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Ruler className="h-3.5 w-3.5 text-[#e6c48b]" />
                        Линейка
                      </span>
                      <span className="text-[11px] text-[#cab6ce]">M</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        recenterCamera();
                        setPlayerMenuOpen(false);
                      }}
                      className="flex items-center gap-2 rounded px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]"
                    >
                      <Crosshair className="h-3.5 w-3.5 text-[#e6c48b]" />
                      Центр карты
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRightPanelOpen(true);
                        setRightTab("combat");
                        setPlayerMenuOpen(false);
                      }}
                      className="flex items-center gap-2 rounded px-2.5 py-1.5 text-left transition hover:bg-white/[0.06]"
                    >
                      <Swords className="h-3.5 w-3.5 text-[#e6c48b]" />
                      Очередь инициативы
                    </button>
                  </div>

                  {scenes.length > 1 && (
                    <div className="mt-2.5 border-t border-[#695037]/50 pt-2">
                      <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[#cab6ce]">
                        Сцены
                      </div>
                      <div className="flex flex-col gap-1">
                        {scenes.map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => {
                              void switchScene(sc.id);
                              setPlayerMenuOpen(false);
                            }}
                            className={`flex items-center gap-2 rounded px-2.5 py-1 text-left transition ${
                              activeScene?.id === sc.id
                                ? "bg-[#936527]/30 text-[#ffdf8d]"
                                : "text-[#f8eaca]/85 hover:bg-white/[0.06]"
                            }`}
                          >
                            <Compass className="h-3.5 w-3.5 shrink-0 text-[#e6c48b]" />
                            <span className="truncate">{sc.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {demoMode && (
                    <div className="mt-2.5 border-t border-[#695037]/50 pt-2">
                      <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-[#cab6ce]">
                        Стенд UI
                      </div>
                      <div className="flex flex-col gap-1">
                        {(
                          [
                            { id: "opening", label: "R5 · Первый выстрел" },
                            { id: "explore", label: "1. Исследование (Игрок)" },
                            { id: "combat", label: "2. Бой (Игрок)" },
                            { id: "dm", label: "3. Мастер (ДМ)" },
                          ] as const
                        ).map((sc) => (
                          <button
                            key={sc.id}
                            type="button"
                            aria-pressed={demoScenario === sc.id}
                            onClick={() => {
                              setDemoScenario(sc.id);
                              setPlayerMenuOpen(false);
                            }}
                            className={`rounded px-2.5 py-1 text-left transition ${
                              demoScenario === sc.id
                                ? "bg-[#936527]/35 text-[#ffdf8d]"
                                : "text-[#f8eaca]/85 hover:bg-white/[0.06]"
                            }`}
                          >
                            {sc.label}
                          </button>
                        ))}
                      </div>
                      {demoScenario === "combat" && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {(
                            [
                              { id: "normal", label: "Ход Элиры" },
                              { id: "reaction", label: "Реакция" },
                              { id: "hiddenTurn", label: "Скрытый ход" },
                            ] as const
                          ).map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setDemoSubMode(sub.id);
                                setPlayerMenuOpen(false);
                              }}
                              className={`rounded px-2 py-0.5 text-[11px] transition ${
                                demoSubMode === sub.id
                                  ? "bg-sky-500/25 text-sky-200"
                                  : "bg-white/5 text-[#cab6ce] hover:text-[#f8eaca]"
                              }`}
                            >
                              {sub.label}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {(
                          [
                            { id: "solo", label: "1 герой" },
                            { id: "duo", label: "2 героя" },
                            { id: "squad4", label: "4 + призыв" },
                          ] as const
                        ).map((sq) => (
                          <button
                            key={sq.id}
                            type="button"
                            onClick={() => {
                              setDemoSquad(sq.id);
                              setPlayerMenuOpen(false);
                            }}
                            className={`rounded px-2 py-0.5 text-[11px] transition ${
                              demoSquad === sq.id
                                ? "bg-emerald-500/20 text-emerald-200"
                                : "bg-white/5 text-[#cab6ce] hover:text-[#f8eaca]"
                            }`}
                          >
                            {sq.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-2.5 border-t border-[#695037]/50 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerMenuOpen(false);
                        if (demoMode) exitDemoMode();
                        else logout();
                      }}
                      className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[#ffb4b4] transition hover:bg-white/[0.06]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {demoMode ? "Выйти из стенда" : "Выйти из стола"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {demoMode && demoScenario === "opening" ? <OpeningBelt /> : <TokenInspector />}
          <DemoCanvasOverlays />

          {effectiveDm ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 2xl:bottom-4 z-20 flex flex-col items-stretch gap-2">
              <div className="flex justify-end">
                <DiceOverlay />
              </div>
              <div className="flex items-end justify-between gap-2">
                <StatusBar />
                <HeroActionBar />
              </div>
            </div>
          ) : demoMode && demoScenario === "opening" ? null : (
            <>
              {tool !== "pan" && !rightPanelOpen && (
                <div className="pointer-events-none absolute bottom-[14px] left-[24px] z-20">
                  <StatusBar />
                </div>
              )}
              {!encounter?.active && (
                <div className="pointer-events-none absolute bottom-[134px] right-[24px] z-20">
                  <DiceOverlay />
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-[14px] z-20 flex justify-center px-3">
                <HeroActionBar />
              </div>
            </>
          )}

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
