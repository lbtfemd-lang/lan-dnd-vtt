import { AlertTriangle, FlaskConical, MessageSquare, Route, ScrollText, ShieldAlert, WifiOff } from "lucide-react";
import { useVttStore } from "../store";
import { formatSceneDistance } from "../lib/tactical";
import type { DemoCombatSubMode, DemoScenarioId, DemoSquadPreset } from "../demo/showcaseData";

const SCENARIOS: { id: DemoScenarioId; label: string }[] = [
  { id: "explore", label: "1. Исследование (Игрок)" },
  { id: "combat", label: "2. Бой (Игрок)" },
  { id: "dm", label: "3. Мастер (ДМ)" },
];

const COMBAT_SUBMODES: { id: DemoCombatSubMode; label: string }[] = [
  { id: "normal", label: "Ход Элиры" },
  { id: "reaction", label: "Реакция" },
  { id: "hiddenTurn", label: "Скрытый ход (-1)" },
  { id: "groupRoute", label: "Маршрут + диалог" },
];

const SQUAD_PRESETS: { id: DemoSquadPreset; label: string }[] = [
  { id: "solo", label: "1 герой" },
  { id: "duo", label: "2 героя" },
  { id: "squad4", label: "4 + призыв" },
];

export function DemoTopStrip() {
  const {
    demoMode,
    demoScenario,
    demoSubMode,
    demoSquad,
    setDemoScenario,
    setDemoSubMode,
    setDemoSquad,
    simulateDemoReconnect,
    simulateDemoServerError,
    showHandout,
    exitDemoMode,
  } = useVttStore();

  if (!demoMode) return null;

  return (
    <div
      aria-label="Панель демонстрационных состояний"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-[#a88955]/35 bg-[#19111e] px-3 py-1.5 text-[12px]"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-200">
          <FlaskConical className="h-3 w-3" />
          Демо-стенд
        </span>

        {SCENARIOS.map((sc) => (
          <button
            key={sc.id}
            type="button"
            aria-pressed={demoScenario === sc.id}
            onClick={() => setDemoScenario(sc.id)}
            className={`rounded-lg border px-2 py-0.5 font-medium transition ${
              demoScenario === sc.id
                ? "border-amber-400 bg-amber-500/25 text-amber-100"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
          >
            {sc.label}
          </button>
        ))}

        {demoScenario === "combat" && (
          <div className="flex flex-wrap items-center gap-1 border-l border-white/15 pl-2">
            {COMBAT_SUBMODES.map((sub) => (
              <button
                key={sub.id}
                type="button"
                aria-pressed={demoSubMode === sub.id}
                onClick={() => setDemoSubMode(sub.id)}
                className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition ${
                  demoSubMode === sub.id
                    ? "bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50"
                    : "bg-white/5 text-slate-400 hover:text-slate-200"
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1 border-r border-white/10 pr-2">
          {SQUAD_PRESETS.map((sq) => (
            <button
              key={sq.id}
              type="button"
              aria-pressed={demoSquad === sq.id}
              onClick={() => setDemoSquad(sq.id)}
              className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                demoSquad === sq.id
                  ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40"
                  : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
              }`}
            >
              {sq.label}
            </button>
          ))}
        </div>

        {demoScenario === "dm" && (
          <button
            type="button"
            onClick={() => showHandout("jour_handout_1")}
            className="flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
          >
            <ScrollText className="h-3 w-3" />
            Раздатка
          </button>
        )}

        <button
          type="button"
          onClick={simulateDemoReconnect}
          className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-white/10"
        >
          <WifiOff className="h-3 w-3" />
          Переподключение
        </button>

        <button
          type="button"
          onClick={simulateDemoServerError}
          className="flex items-center gap-1 rounded-md border border-red-400/25 bg-red-500/10 px-2 py-0.5 text-[10px] text-red-200 hover:bg-red-500/20"
        >
          <AlertTriangle className="h-3 w-3" />
          Отказ сервера
        </button>

        <button
          type="button"
          onClick={exitDemoMode}
          className="rounded-md px-2 py-0.5 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
        >
          Закрыть демо
        </button>
      </div>
    </div>
  );
}

export function DemoCanvasOverlays() {
  const {
    activeScene,
    demoMode,
    demoReaction,
    demoGroupRoute,
    demoDialogue,
    resolveDemoReaction,
    resolveDemoDialogueCheck,
  } = useVttStore();

  if (!demoMode) return null;

  return (
    <>
      {/* Priority Reaction Decision Banner: z-35 sits above DiceOverlay (z-15) */}
      {demoReaction && (
        <div
          role="region"
          aria-label="Решение о реакции"
          className="vtt-metal vtt-pop pointer-events-auto absolute top-[68px] left-1/2 -translate-x-1/2 z-35 w-[min(92vw,440px)] rounded-md p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
              <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0" />
              Реакция · {demoReaction.actorName}
            </div>
            <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              {demoReaction.cost}
            </span>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">{demoReaction.trigger}</p>
          <div className="flex flex-wrap gap-1.5">
            {demoReaction.options.map((opt, idx) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => resolveDemoReaction(opt.id)}
                className={`flex-1 min-w-[160px] rounded-xl border px-3 py-1.5 text-left transition ${
                  idx === 0
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30"
                    : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                <div className="text-[11px] font-semibold">{opt.label}</div>
                <div className="text-[10px] text-slate-400">{opt.effect}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Isolated demo cards for group route & dialogue check (awaiting core contracts) */}
      {(demoGroupRoute || demoDialogue) && (
        <div className="pointer-events-auto absolute top-[68px] left-1/2 -translate-x-1/2 z-30 flex w-[min(92vw,440px)] flex-col gap-2">
          {demoGroupRoute && (
            <div className="vtt-metal vtt-pop rounded-md p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-sky-200">
                  <Route className="h-3.5 w-3.5 text-sky-400" />
                  {demoGroupRoute.title}
                </span>
                <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-slate-400">
                  Тестовые данные
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {demoGroupRoute.members.map((m) => (
                  <span
                    key={m.name}
                    className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 text-[11px] text-slate-200"
                  >
                    {m.name} → [{m.cellX},{m.cellY}] · {formatSceneDistance(m.costFeet, activeScene)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {demoDialogue && (
            <div className="vtt-metal vtt-pop rounded-md p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <MessageSquare className="h-3.5 w-3.5 text-amber-400" />
                  {demoDialogue.speaker}
                </span>
                <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-slate-400">
                  Сценарный диалог (демо)
                </span>
              </div>
              <p className="text-slate-200 leading-snug">{demoDialogue.text}</p>
              <div className="flex flex-wrap gap-1.5">
                {demoDialogue.checks.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => resolveDemoDialogueCheck(c.id)}
                    className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-left hover:bg-amber-500/25 transition"
                  >
                    <div className="text-[11px] font-semibold text-amber-100">
                      {c.label} · {c.skill} · СЛ {c.dc}
                    </div>
                    {c.alliesHelp && (
                      <div className="text-[10px] text-emerald-300">{c.alliesHelp}</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
