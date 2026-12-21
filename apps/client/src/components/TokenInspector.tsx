import { useState } from "react";
import {
  BookOpen,
  ClipboardList,
  Crosshair,
  DoorClosed,
  DoorOpen,
  Eye,
  EyeOff,
  Flame,
  Hammer,
  Loader2,
  Lock,
  Package,
  RotateCcw,
  Sparkles,
  Swords,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import { DND_CONDITIONS } from "@vtt/shared";
import { useVttStore } from "../store";
import {
  canControlToken,
  describeDoorInteraction,
  describeObjectApproach,
  formatSceneDistance,
  formatTokenHp,
  isEffectiveDm,
  measureDistanceBetweenPoints,
} from "../lib/tactical";

type InspectorTab = "main" | "conditions" | "vision";

export function TokenInspector() {
  const {
    me,
    users,
    campaign,
    activeScene,
    tokens,
    actors,
    walls,
    encounter,
    viewAsPlayer,
    activeHeroTokenId,
    inspectedEntity,
    targetTokenId,
    pendingActions,
    demoObjects,
    setInspectedEntity,
    setTargetTokenId,
    setOpenActorId,
    setRightTab,
    updateToken,
    damageToken,
    deleteToken,
    toggleDoor,
    approachAndToggleDoor,
    interactDemoObject,
    upsertEncounterEntry,
  } = useVttStore();

  const [tab, setTab] = useState<InspectorTab>("main");
  const [deltaInput, setDeltaInput] = useState("");

  if (!inspectedEntity) return null;

  const effectiveDm = isEffectiveDm(me, viewAsPlayer);
  const heroToken = activeHeroTokenId
    ? tokens.find((t) => t.id === activeHeroTokenId) ?? null
    : null;
  const diagRule = campaign?.settings.diagonalRule ?? "5-5-5";

  // === Case 1: Door inspection (DM panel only; player uses compact door callout next to door on map) ===
  if (inspectedEntity.kind === "door") {
    if (!effectiveDm) return null;
    const door = walls.find(
      (w) =>
        w.id === inspectedEntity.id &&
        (w.kind === "door" || (effectiveDm && w.kind === "secret_door"))
    );
    if (!door || !activeScene) return null;

    const doorPending = Boolean(pendingActions[`door:${door.id}`]);
    const isSecret = door.kind === "secret_door";
    const info = describeDoorInteraction({
      door,
      heroToken,
      scene: activeScene,
      effectiveDm,
      playersAllowed: campaign?.settings.playersCanOpenUnlockedDoors ?? true,
      diagonalRule: diagRule,
    });
    const { isOpen, isLocked, stateLabel, distanceUnits, buttonLabel, blockedReason, helperText } =
      info;

    return (
      <aside
        aria-label="Осмотр двери"
        className="vtt-metal vtt-pop pointer-events-auto absolute top-[68px] right-3 z-25 w-[min(90vw,312px)] rounded-md p-3 space-y-2.5 2xl:w-[348px] 2xl:p-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#a88955]/70 bg-[#100d12] text-[#e6c48b]">
              {isLocked ? (
                <Lock className="h-4 w-4 text-[#fda4af]" />
              ) : isOpen ? (
                <DoorOpen className="h-4 w-4 text-[#6bd597]" />
              ) : (
                <DoorClosed className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="vtt-serif text-[16px] font-normal text-[#ffdf8d] truncate 2xl:text-[18px]">
                {isSecret ? "Потайная дверь" : "Дверь"}
              </div>
              <div className="text-[12px] text-[#dccbdc] 2xl:text-[13px]">
                Состояние:{" "}
                <span
                  className={
                    isOpen
                      ? "text-[#6bd597] font-semibold"
                      : isLocked
                      ? "text-[#fda4af] font-semibold"
                      : "text-[#ffdf8d] font-semibold"
                  }
                >
                  {stateLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setInspectedEntity(null)}
            className="rounded p-1 text-[#cab6ce] hover:bg-white/10 hover:text-[#ffdf8d]"
            title="Закрыть осмотр (Esc)"
            aria-label="Закрыть осмотр двери"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded border border-[#695037] bg-[#100d12] px-2.5 py-2 text-[12px] text-[#f8eaca]/90 space-y-1 2xl:text-[13px]">
          {heroToken && distanceUnits !== null && (
            <div>
              От <strong className="text-[#ffdf8d]">{heroToken.name}</strong>:{" "}
              <span className="font-semibold text-[#f8eaca]">
                {formatSceneDistance(distanceUnits, activeScene)}
              </span>
              {info.needsApproach && (
                <span className="ml-1.5 text-[#e6c48b]">· требуется подход</span>
              )}
            </div>
          )}
          <div className="text-[#cab6ce]">
            {isOpen
              ? "Проход свободен, видимость через проём открыта."
              : helperText}
          </div>
        </div>

        {blockedReason && (
          <div className="rounded border border-[#b83244] bg-[#321421] px-2.5 py-1.5 text-[12px] text-[#fecdd3] 2xl:text-[13px]">
            {blockedReason}
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={doorPending || Boolean(blockedReason)}
            onClick={() => void approachAndToggleDoor(door.id)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded border border-[#d6b77f] bg-gradient-to-b from-[#693817] to-[#28150c] px-3 py-2 text-[13px] font-semibold text-[#fff2da] hover:brightness-115 disabled:opacity-45 transition 2xl:text-[14px]"
          >
            {!doorPending && !blockedReason && (
              <kbd className="vtt-keycap h-5 w-5 text-[11px]">E</kbd>
            )}
            {doorPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isLocked && !effectiveDm ? (
              <Lock className="h-4 w-4" />
            ) : isOpen ? (
              <DoorClosed className="h-4 w-4" />
            ) : (
              <DoorOpen className="h-4 w-4" />
            )}
            {doorPending ? "Ожидание ответа сервера..." : buttonLabel}
          </button>

          {effectiveDm && (
            <button
              type="button"
              disabled={doorPending}
              onClick={() => void toggleDoor(door.id, isLocked ? "closed" : "locked")}
              className="flex min-h-[44px] items-center gap-1 rounded border border-[#8a7057] bg-[#16151a] px-2.5 py-2 text-[12px] font-medium text-[#e6c48b] hover:border-[#ffdf8d] disabled:opacity-45"
              title={isLocked ? "Отпереть дверь" : "Запереть дверь"}
            >
              {isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {isLocked ? "Отпереть" : "Запереть"}
            </button>
          )}
        </div>
      </aside>
    );
  }

  // === Case 1b: Demo interactable world object (blacksmith, chest, noticeboard) ===
  if (inspectedEntity.kind === "demo_object") {
    const obj = demoObjects.find((o) => o.id === inspectedEntity.id);
    if (!obj || !activeScene) return null;

    const approach = describeObjectApproach(heroToken, { x: obj.x, y: obj.y }, activeScene, diagRule);
    const pending = Boolean(pendingActions[`obj:${obj.id}`]);
    const Icon =
      obj.kind === "npc" ? Hammer : obj.kind === "chest" ? Package : ClipboardList;

    return (
      <aside
        aria-label={`Осмотр: ${obj.name}`}
        className="vtt-metal vtt-pop pointer-events-auto absolute top-[68px] right-3 z-25 w-[min(90vw,312px)] rounded-md p-3 space-y-2.5 2xl:w-[348px] 2xl:p-3.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#a88955]/70 bg-[#100d12] text-[#e6c48b]">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="vtt-serif text-[16px] font-normal text-[#ffdf8d] truncate 2xl:text-[18px]">{obj.name}</div>
              <div className="text-[12px] text-[#dccbdc] 2xl:text-[13px]">
                Статус:{" "}
                <span className={obj.locked ? "font-semibold text-[#fda4af]" : "font-semibold text-[#6bd597]"}>
                  {obj.stateLabel}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setInspectedEntity(null)}
            className="rounded p-1 text-[#cab6ce] hover:bg-white/10 hover:text-[#ffdf8d]"
            aria-label={`Закрыть осмотр: ${obj.name}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded border border-[#695037] bg-[#100d12] px-2.5 py-2 text-[12px] text-[#f8eaca]/90 space-y-1 2xl:text-[13px]">
          {heroToken && approach.distanceUnits !== null && (
            <div>
              От <strong className="text-[#ffdf8d]">{heroToken.name}</strong>:{" "}
              <span className="font-semibold text-[#f8eaca]">
                {formatSceneDistance(approach.distanceUnits, activeScene)}
              </span>
              {approach.needsApproach && approach.route && (
                <span className="ml-1.5 text-[#e6c48b]">· подход {formatSceneDistance(approach.route.distanceUnits, activeScene)}</span>
              )}
            </div>
          )}
          <div className="text-[#cab6ce]">{obj.description}</div>
        </div>

        {obj.blockedReason && (
          <div className="rounded border border-[#b83244] bg-[#321421] px-2.5 py-1.5 text-[12px] text-[#fecdd3] 2xl:text-[13px]">
            {obj.blockedReason}
          </div>
        )}

        <button
          type="button"
          disabled={pending}
          onClick={() => void interactDemoObject(obj.id)}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded border border-[#d6b77f] bg-gradient-to-b from-[#693817] to-[#28150c] px-3 py-2 text-[13px] font-semibold text-[#fff2da] hover:brightness-115 disabled:opacity-45 transition 2xl:text-[14px]"
        >
          {!pending && <kbd className="vtt-keycap h-5 w-5 text-[11px]">E</kbd>}
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
          {pending
            ? "Ожидание ответа..."
            : approach.needsApproach
            ? `Подойти и ${obj.actionLabel.toLowerCase()}`
            : obj.actionLabel}
        </button>
      </aside>
    );
  }

  // === Case 2: Token inspection (DM uses full corner panel; player uses compact TargetCallout anchored next to target) ===
  const token = tokens.find(
    (t) => t.id === inspectedEntity.id && (effectiveDm || !t.hidden)
  );
  if (!token) return null;

  const linkedActor = token.actorId
    ? actors.find((a) => a.id === token.actorId) ?? null
    : null;
  const isControllable = canControlToken(token, me, viewAsPlayer);
  if (!effectiveDm && (token.id === targetTokenId || (encounter?.active && !isControllable))) {
    return null;
  }
  const inCombat = encounter?.entries.some((e) => e.tokenId === token.id) ?? false;
  const isTarget = targetTokenId === token.id;
  const hpInfo = formatTokenHp(token);
  const distFromHero =
    heroToken && activeScene && heroToken.id !== token.id
      ? measureDistanceBetweenPoints(heroToken, token, activeScene, diagRule)
      : null;

  const applyCustomDelta = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number.parseInt(deltaInput, 10);
    if (Number.isNaN(val) || val === 0) return;
    setDeltaInput("");
    await damageToken(token.id, val);
  };

  const toggleCondition = (condId: string) => {
    const exists = token.conditions.includes(condId);
    const next = exists
      ? token.conditions.filter((c) => c !== condId)
      : [...token.conditions, condId];
    void updateToken({ id: token.id, conditions: next });
  };

  const handleAddToCombat = async () => {
    await upsertEncounterEntry({
      id: `enc_${token.id}`,
      tokenId: token.id,
      actorId: token.actorId,
      name: token.name,
      initiative: 0,
      tieBreaker: 0,
      groupKey: null,
      hidden: token.hidden,
      defeated: false,
    });
    setRightTab("combat");
  };

  const moveDist = activeScene
    ? Number((token.moveUsedCells * activeScene.cellDistance).toFixed(1))
    : 0;

  return (
    <aside
      aria-label={`Осмотр: ${token.name}`}
      className="vtt-metal vtt-pop pointer-events-auto absolute top-[68px] right-3 z-25 w-[min(92vw,315px)] max-h-[calc(100%-210px)] overflow-y-auto rounded-md p-3 space-y-2.5"
    >
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {token.imageUrl ? (
            <img
              src={token.imageUrl}
              alt={token.name}
              className="h-10 w-10 shrink-0 rounded-full border border-[#a88955] object-cover object-[50%_20%]"
            />
          ) : (
            <span
              className="vtt-serif flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#a88955] text-xs font-bold text-[#f8eaca]"
              style={{ backgroundColor: token.color }}
            >
              {token.hidden ? "?" : token.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="vtt-serif text-[16px] font-normal text-[#ffdf8d] truncate">{token.name}</div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={`rounded px-1.5 py-0.5 font-semibold ${
                  hpInfo.exact
                    ? "bg-[#132920] text-[#6bd597] border border-[#2a6b4d]"
                    : "bg-[#3b1523] text-[#f8eaca] border border-[#a12c3c]"
                }`}
              >
                {hpInfo.text}
              </span>
              {token.hidden && (
                <span className="rounded bg-[#342615] px-1.5 py-0.5 text-[#ffdf8d]">
                  Скрыт от игроков
                </span>
              )}
              {!isControllable && !effectiveDm && (
                <span className="rounded bg-[#321421] px-1.5 py-0.5 text-[#fecdd3]">
                  Чужой / цель
                </span>
              )}
              {distFromHero !== null && activeScene && (
                <span className="rounded border border-[#695037] bg-[#100d12] px-1.5 py-0.5 text-[#e6c48b]">
                  {formatSceneDistance(distFromHero, activeScene)}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setInspectedEntity(null)}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          title="Закрыть осмотр (Esc)"
          aria-label="Закрыть осмотр"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Action buttons for inspection / targeting (never gives hero bar to enemy!) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {heroToken && heroToken.id !== token.id && (
          <button
            type="button"
            onClick={() => setTargetTokenId(isTarget ? null : token.id)}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
              isTarget
                ? "border-[#d6b77f] bg-[#2c2317] text-[#ffdf8d]"
                : "border-[#a88955]/30 bg-[#16141a] text-[#f8eaca] hover:border-[#d6b77f]/60"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            {isTarget ? "Снять цель" : "Выбрать целью"}
          </button>
        )}

        {linkedActor && (effectiveDm || isControllable || linkedActor.visibility === "public") && (
          <button
            type="button"
            onClick={() => setOpenActorId(linkedActor.id)}
            className="flex items-center gap-1 rounded-md border border-[#6984a1]/40 bg-[#18212b] px-2 py-1 text-xs font-medium text-[#b5cde0] hover:border-[#9ec0d9] transition-colors"
            title="Открыть лист персонажа"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Лист
          </button>
        )}

        {effectiveDm && !inCombat && (
          <button
            type="button"
            onClick={() => void handleAddToCombat()}
            className="flex items-center gap-1 rounded-md border border-[#a88955]/45 bg-[#241c14] px-2 py-1 text-xs font-medium text-[#e6c48b] hover:border-[#ffdf8d] transition-colors"
            title="Добавить в бой"
          >
            <Swords className="h-3.5 w-3.5" />
            В бой
          </button>
        )}
      </div>

      {/* Conditions visible on inspected token */}
      {!effectiveDm && token.conditions.length > 0 && (
        <div className="flex flex-wrap gap-1 border-t border-white/10 pt-2">
          {token.conditions.map((cid) => {
            const def = DND_CONDITIONS.find((c) => c.id === cid);
            return (
              <span
                key={cid}
                className="rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[11px] text-[#f8eaca]"
              >
                {def?.label ?? cid}
              </span>
            );
          })}
        </div>
      )}

      {effectiveDm && (
        <>
          <div className="flex gap-1 border-b border-white/10 pb-1.5">
            {(
              [
                ["main", "Основное", Swords],
                ["conditions", `Статусы (${token.conditions.length})`, Sparkles],
                ["vision", "Свет и права", Flame],
              ] as [InspectorTab, string, typeof Swords][]
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors ${
                  tab === id
                    ? "bg-[#2c2317] text-[#ffdf8d] border border-[#a88955]/60"
                    : "text-[#b5a795] border border-transparent hover:bg-white/[0.04] hover:text-[#f8eaca]"
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>

          {tab === "main" && (
            <div className="space-y-2">
              <div className="flex items-center gap-1 tabular-nums">
                {[-10, -5, -1, 1, 5, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => void damageToken(token.id, d)}
                    className={`flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
                      d < 0
                        ? "bg-[#2a1419] text-[#f2a0a8] hover:border-[#e44451]/60 border border-[#e44451]/30"
                        : "bg-[#13261d] text-[#8be0ad] hover:border-[#6bd597]/60 border border-[#6bd597]/30"
                    }`}
                  >
                    {d > 0 ? `+${d}` : d}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <form onSubmit={applyCustomDelta} className="flex flex-1 gap-1">
                  <input
                    type="text"
                    value={deltaInput}
                    onChange={(e) => setDeltaInput(e.target.value)}
                    placeholder="Урон/хил (-12)"
                    className="min-w-0 flex-1 rounded-md border border-[#a88955]/30 bg-[#141218] px-2 py-1 text-xs text-[#f8eaca] placeholder:text-[#7c6e78] focus:border-[#d6b77f] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-md border border-[#a88955]/35 bg-[#1f1c24] px-2 text-xs font-medium text-[#f8eaca] hover:border-[#d6b77f]"
                  >
                    OK
                  </button>
                </form>

                {encounter?.active && (
                  <button
                    type="button"
                    onClick={() => void updateToken({ id: token.id, moveUsedCells: 0 })}
                    className="flex items-center gap-1 rounded-md border border-[#a88955]/30 bg-[#16141a] px-2 py-1 text-[11px] text-[#e6c48b] hover:border-[#d6b77f] tabular-nums"
                    title="Сбросить пройденную дистанцию"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {moveDist}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void updateToken({ id: token.id, hidden: !token.hidden })}
                  className={`rounded-md border p-1.5 transition-colors ${
                    token.hidden
                      ? "border-[#d6b77f] bg-[#2c2317] text-[#ffdf8d]"
                      : "border-[#a88955]/30 bg-[#16141a] text-[#dcd2c0] hover:border-[#d6b77f]/60"
                  }`}
                  title={token.hidden ? "Показать игрокам" : "Скрыть от игроков"}
                >
                  {token.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => void deleteToken(token.id)}
                  className="rounded-md border border-[#e44451]/30 bg-[#2a1419] p-1.5 text-[#f2a0a8] hover:border-[#e44451]/60"
                  title="Удалить токен"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {tab === "conditions" && (
            <div className="flex flex-wrap gap-1.5">
              {DND_CONDITIONS.map((c) => {
                const active = token.conditions.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCondition(c.id)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "text-[#131217] border-white/60 shadow"
                        : "border-[#a88955]/25 bg-[#16141a] text-[#dcd2c0] hover:border-[#a88955]/60"
                    }`}
                    style={active ? { backgroundColor: c.color } : undefined}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          )}

          {tab === "vision" && (
            <div className="space-y-2 text-[11px]">
              <div className="grid grid-cols-4 gap-1.5 tabular-nums">
                <label className="text-[#b5a795]">
                  Зрение
                  <input
                    type="number"
                    min={0}
                    value={token.visionRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, visionRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-md border border-[#a88955]/30 bg-[#141218] px-1.5 py-1 text-xs text-[#f8eaca]"
                  />
                </label>
                <label className="text-[#b5a795]">
                  Тёмное
                  <input
                    type="number"
                    min={0}
                    value={token.darkvisionRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, darkvisionRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-md border border-[#a88955]/30 bg-[#141218] px-1.5 py-1 text-xs text-[#f8eaca]"
                  />
                </label>
                <label className="text-[#b5a795]">
                  Яркий
                  <input
                    type="number"
                    min={0}
                    value={token.lightBrightRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, lightBrightRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-md border border-[#a88955]/30 bg-[#141218] px-1.5 py-1 text-xs text-[#e6c48b]"
                  />
                </label>
                <label className="text-[#b5a795]">
                  Тусклый
                  <input
                    type="number"
                    min={0}
                    value={token.lightDimRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, lightDimRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-md border border-[#a88955]/30 bg-[#141218] px-1.5 py-1 text-xs text-[#e6c48b]"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={token.barMode}
                  onChange={(e) =>
                    void updateToken({ id: token.id, barMode: e.target.value as typeof token.barMode })
                  }
                  className="flex-1 rounded-md border border-[#a88955]/30 bg-[#141218] px-2 py-1 text-xs text-[#f8eaca]"
                >
                  <option value="none">HP: скрыто от игроков</option>
                  <option value="public_bar">HP: статус (здоров/ранен)</option>
                  <option value="public_exact">HP: точные цифры</option>
                  <option value="owner">HP: только владелец</option>
                </select>
                <input
                  type="color"
                  value={token.lightColor}
                  onChange={(e) => void updateToken({ id: token.id, lightColor: e.target.value })}
                  className="h-7 w-10 cursor-pointer rounded-md border border-[#a88955]/30 bg-[#141218]"
                  title="Цвет света"
                />
              </div>

              {users.filter((u) => u.role === "player").length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[#b5a795] mr-1">Двигают:</span>
                  {users
                    .filter((u) => u.role === "player")
                    .map((u) => {
                      const checked = token.controlledByUserIds.includes(u.id);
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            const next = checked
                              ? token.controlledByUserIds.filter((id) => id !== u.id)
                              : [...token.controlledByUserIds, u.id];
                            void updateToken({ id: token.id, controlledByUserIds: next });
                          }}
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            checked
                              ? "border-[#7eb8d6]/70 bg-[#1b2733] text-[#dce6f2]"
                              : "border-[#a88955]/25 bg-[#16141a] text-[#b5a795] hover:text-[#f8eaca]"
                          }`}
                        >
                          {u.name}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </aside>
  );
}
