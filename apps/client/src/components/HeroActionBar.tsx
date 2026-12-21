import {
  Backpack,
  BookOpen,
  ChevronRight,
  ClipboardList,
  Crosshair,
  DoorClosed,
  DoorOpen,
  Footprints,
  Hammer,
  Loader2,
  Lock,
  Package,
  ScrollText,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Users,
  X,
} from "lucide-react";
import { effectiveAc } from "@vtt/shared";
import { useVttStore } from "../store";
import {
  describeDoorInteraction,
  describeObjectApproach,
  evaluateCombatAction,
  formatTokenHp,
  formatUnitLabel,
  getControlledTokens,
  getVisibleEncounterState,
  isEffectiveDm,
  measureDistanceBetweenPoints,
} from "../lib/tactical";

/**
 * Picks a distinct tactical icon for a hero's action based on its name/range.
 */
function pickActionIcon(name: string, range: string) {
  const hay = `${name} ${range}`.toLowerCase();
  if (hay.includes("лук") || hay.includes("выстрел") || hay.includes("арбал") || hay.includes("стрел")) {
    return Crosshair;
  }
  if (hay.includes("метк") || hay.includes("прицел") || hay.includes("плам") || hay.includes("закл")) {
    return Sparkles;
  }
  if (hay.includes("меч") || hay.includes("топор") || hay.includes("молот") || hay.includes("кинж")) {
    return Sword;
  }
  return Swords;
}

/**
 * Formats a compact, properly capitalized Russian label for a brass action tile.
 */
function formatActionTileLabel(name: string): string {
  const trimmed = name.trim();
  if (/^метка\s+/i.test(trimmed)) return "Метка";
  const cleaned = trimmed.replace(/^(короткий|длинный|боевой|тяжёлый|лёгкий)\s+/i, "");
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * BG3-inspired Brass & Blackened-Metal Hero Control Tray (`.tray`).
 * Houses the overhanging Round Medallion, Hero Vitals + Follow/Turn readout,
 * priority object button, brass-framed action tiles, and separate circular End Turn button.
 */
export function HeroActionBar() {
  const {
    me,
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
    demoMode,
    demoObjects,
    partyFollow,
    linkedCompanionIds,
    setTargetTokenId,
    setOpenActorId,
    setRightTab,
    setRightPanelOpen,
    togglePartyFollow,
    attackTarget,
    approachAndToggleDoor,
    interactDemoObject,
    nextTurn,
  } = useVttStore();

  const effectiveDm = isEffectiveDm(me, viewAsPlayer);
  const controlledTokens = getControlledTokens(tokens, actors, me, viewAsPlayer);
  const activeHero =
    controlledTokens.find((t) => t.id === activeHeroTokenId) ?? controlledTokens[0] ?? null;

  if (!activeHero || !activeScene) return null;

  const heroActor = activeHero.actorId
    ? actors.find((a) => a.id === activeHero.actorId) ?? null
    : null;
  const targetToken =
    targetTokenId &&
    tokens.find((t) => t.id === targetTokenId && (effectiveDm || !t.hidden))
      ? tokens.find((t) => t.id === targetTokenId)!
      : null;

  const diagRule = campaign?.settings.diagonalRule ?? "5-5-5";
  const encounterView = getVisibleEncounterState(encounter);
  const isMyTurn = Boolean(
    encounterView.active && encounterView.activeTokenId === activeHero.id
  );
  const showCombatTray = encounterView.active || Boolean(targetToken);
  const showEndTurn = Boolean((effectiveDm || (demoMode && isMyTurn)) && encounterView.active);

  const hpDisplay = formatTokenHp(activeHero);
  const ac = heroActor ? effectiveAc(heroActor.stats) : null;
  const speedUnits = heroActor?.stats.speed ?? 30;
  const usedUnits = Number((activeHero.moveUsedCells * activeScene.cellDistance).toFixed(1));
  const remainingMove = Math.max(0, Number((speedUnits - usedUnits).toFixed(1)));
  const unitLabel = formatUnitLabel(activeScene.gridUnit);
  const targetDistance =
    targetToken && targetToken.id !== activeHero.id
      ? measureDistanceBetweenPoints(activeHero, targetToken, activeScene, diagRule)
      : null;

  const attackPending = pendingActions["attack"]?.label ?? null;
  const turnPending = Boolean(pendingActions["turn"]);
  const actions = heroActor?.stats.actions ?? [];
  const otherCompanionsCount = linkedCompanionIds.filter(
    (cid) => cid !== activeHero.id && controlledTokens.some((ct) => ct.id === cid)
  ).length;

  // Priority action for currently inspected door or world object
  const inspectedDoor =
    inspectedEntity?.kind === "door"
      ? walls.find(
          (w) =>
            w.id === inspectedEntity.id &&
            (w.kind === "door" || (effectiveDm && w.kind === "secret_door"))
        ) ?? null
      : null;
  const doorInfo = inspectedDoor
    ? describeDoorInteraction({
        door: inspectedDoor,
        heroToken: activeHero,
        scene: activeScene,
        effectiveDm,
        playersAllowed: campaign?.settings.playersCanOpenUnlockedDoors ?? true,
        diagonalRule: diagRule,
      })
    : null;

  const inspectedDemoObj =
    inspectedEntity?.kind === "demo_object"
      ? demoObjects.find((o) => o.id === inspectedEntity.id) ?? null
      : null;
  const objApproach = inspectedDemoObj
    ? describeObjectApproach(activeHero, { x: inspectedDemoObj.x, y: inspectedDemoObj.y }, activeScene, diagRule)
    : null;

  const priorityTile = (() => {
    if (inspectedDoor && doorInfo) {
      const pending = Boolean(pendingActions[`door:${inspectedDoor.id}`]);
      return {
        key: `prio-door-${inspectedDoor.id}`,
        title: doorInfo.buttonLabel,
        shortLabel: doorInfo.isOpen ? "Закрыть" : doorInfo.isLocked && !effectiveDm ? "Заперта" : "Открыть",
        sub:
          doorInfo.distanceUnits !== null
            ? `${doorInfo.distanceUnits} ${unitLabel}`
            : doorInfo.stateLabel,
        disabled: pending || Boolean(doorInfo.blockedReason),
        loading: pending,
        icon: doorInfo.isLocked && !effectiveDm ? Lock : doorInfo.isOpen ? DoorClosed : DoorOpen,
        tooltip: `${doorInfo.buttonLabel} · ${doorInfo.helperText}`,
        onClick: () => void approachAndToggleDoor(inspectedDoor.id),
      };
    }
    if (inspectedDemoObj && objApproach) {
      const pending = Boolean(pendingActions[`obj:${inspectedDemoObj.id}`]);
      const Icon =
        inspectedDemoObj.kind === "npc"
          ? Hammer
          : inspectedDemoObj.kind === "chest"
          ? Package
          : ClipboardList;
      return {
        key: `prio-obj-${inspectedDemoObj.id}`,
        title: objApproach.needsApproach
          ? `Подойти и ${inspectedDemoObj.actionLabel.toLowerCase()}`
          : inspectedDemoObj.actionLabel,
        shortLabel: inspectedDemoObj.kind === "npc" ? "Разговор" : inspectedDemoObj.kind === "chest" ? "Сундук" : "Заказы",
        sub:
          objApproach.distanceUnits !== null
            ? `${objApproach.distanceUnits} ${unitLabel}`
            : inspectedDemoObj.stateLabel,
        disabled: pending,
        loading: pending,
        icon: Icon,
        tooltip: inspectedDemoObj.blockedReason ?? inspectedDemoObj.description,
        onClick: () => void interactDemoObject(inspectedDemoObj.id),
      };
    }
    return null;
  })();

  // First melee/ranged unavailability note (shown once clearly if target selected)
  const blockedCombatNote = targetToken
    ? actions
        .slice(0, 3)
        .map((act) => ({
          act,
          res: evaluateCombatAction({
            action: act,
            heroToken: activeHero,
            targetToken,
            scene: activeScene,
            diagonalRule: diagRule,
          }),
        }))
        .find((x) => !x.res.available && x.res.reason && x.res.reason !== "Выберите цель на карте")
    : null;

  return (
    <section
      aria-label="Панель действующего героя"
      className="pointer-events-auto relative ml-6 2xl:ml-7 flex items-center"
    >
      {/* Main Blackened-Metal & Brass Tray */}
      <div
        className={`vtt-metal vtt-pop relative flex items-center gap-2.5 2xl:gap-4 pl-[64px] 2xl:pl-[96px] pr-2.5 2xl:pr-4 py-1.5 2xl:py-2.5 ${
          showEndTurn
            ? "rounded-l-[44px] rounded-r-[50px] 2xl:rounded-l-[48px] 2xl:rounded-r-[56px]"
            : "rounded-l-[44px] rounded-r-[8px] 2xl:rounded-l-[48px]"
        }`}
      >
        {/* Overhanging Round Portrait Medallion -> opens Sheet */}
        <button
          type="button"
          onClick={() => heroActor && setOpenActorId(heroActor.id, "main")}
          aria-label={`Лист героя: ${activeHero.name}`}
          title={`Открыть лист героя (${activeHero.name})`}
          className="vtt-brass-circle group absolute -left-5 2xl:-left-7 top-1/2 z-10 flex h-[80px] w-[80px] 2xl:h-[112px] 2xl:w-[112px] -translate-y-1/2 items-center justify-center p-[4px] transition-[filter] duration-150 hover:brightness-110"
        >
          <div className="relative h-full w-full overflow-hidden rounded-full bg-[#1a151c]">
            {activeHero.imageUrl ? (
              <img
                src={activeHero.imageUrl}
                alt={activeHero.name}
                className="h-full w-full object-cover object-[50%_20%]"
              />
            ) : (
              <span
                className="vtt-serif flex h-full w-full items-center justify-center text-2xl font-semibold text-[#f8eaca]"
                style={{
                  background: `radial-gradient(circle at 50% 35%, ${activeHero.color}aa, #17131a 85%)`,
                }}
              >
                {activeHero.name.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full border border-[#d6ad70] bg-gradient-to-b from-[#982438] to-[#4b0d1d] px-2 2xl:px-2.5 py-0.5 text-[11px] 2xl:text-[12px] font-semibold leading-none tabular-nums text-[#f8eaca] shadow-[0_2px_4px_#000] whitespace-nowrap">
            {hpDisplay.exact ? `${hpDisplay.current}/${hpDisplay.max}` : hpDisplay.text}
          </span>
        </button>

        {/* Meter Block: Name (Georgia), AC, Movement, Target / Follow status */}
        <div className="grid min-w-[144px] max-w-[205px] 2xl:min-w-[208px] 2xl:max-w-[248px] grid-cols-2 items-center gap-x-2 2xl:gap-x-3 gap-y-0.5 text-[12px] 2xl:text-[14px] tabular-nums">
          <div className="col-span-2 flex items-center justify-between gap-2">
            <span className="vtt-serif truncate text-[17px] 2xl:text-[24px] leading-tight text-[#ffda90]">
              {activeHero.name}
            </span>
          </div>

          <span className="flex items-center gap-1 text-[#f8eaca]">
            <Shield className="h-3.5 w-3.5 2xl:h-4 2xl:w-4 text-[#d9b477] shrink-0" />
            КД {ac ?? "—"}
          </span>

          <span
            className="flex items-center gap-1 text-[#f8eaca] whitespace-nowrap"
            title="Доступная дистанция перемещения"
          >
            <Footprints className="h-3.5 w-3.5 2xl:h-4 2xl:w-4 text-[#d9b477] shrink-0" />
            {encounterView.active ? `${remainingMove}/${speedUnits}` : speedUnits} {unitLabel}
          </span>

          {/* Bottom status row: Combat Turn / Target OR Explore Companion Follow */}
          <div className="col-span-2 mt-0.5 flex flex-wrap items-center gap-1 text-[11px] 2xl:text-[13px]">
            {encounterView.active ? (
              <span
                className={
                  encounterView.isHiddenTurn
                    ? "text-[#cab6ce]"
                    : isMyTurn
                    ? "text-[#6bd597] font-medium"
                    : "text-[#e6c48b]"
                }
              >
                <span className="mr-1 text-[#6bd597]">◆</span>
                {encounterView.isHiddenTurn
                  ? "Скрытый ход"
                  : isMyTurn
                  ? "Действие · Ваш ход"
                  : `Ход: ${encounterView.activeEntry?.name ?? "—"}`}
              </span>
            ) : controlledTokens.length > 1 ? (
              <button
                type="button"
                onClick={togglePartyFollow}
                className="flex items-center gap-1 text-left text-[#b8dfc7] hover:text-[#ffdf8d] transition-colors"
                title="Переключить совместное следование отряда"
              >
                <span className="text-[#6bd597]">◆</span>
                {partyFollow && otherCompanionsCount > 0
                  ? `Со мной · ${otherCompanionsCount}`
                  : "По одному"}
              </button>
            ) : (
              <span className="text-[#b8dfc7]">
                <span className="mr-1 text-[#6bd597]">◆</span>
                Исследование
              </span>
            )}

            {targetToken ? (
              <span className="inline-flex items-center gap-1 rounded border border-[#a88955]/70 bg-[#100d12] px-1.5 py-[1px] text-[11px] text-[#ffdf8d]">
                <Crosshair className="h-3 w-3 shrink-0" />
                <span className="max-w-[78px] 2xl:max-w-[96px] truncate">Цель: {targetToken.name}</span>
                {targetDistance !== null && (
                  <span className="font-semibold">
                    {targetDistance} {unitLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setTargetTokenId(null)}
                  className="ml-0.5 rounded p-0.5 text-[#cab6ce] hover:text-white"
                  title="Снять цель (Esc)"
                  aria-label="Снять цель"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ) : (
              showCombatTray && (
                <span className="text-[11px] text-[#cab6ce]">Выберите цель на карте</span>
              )
            )}
          </div>
        </div>

        {/* Vertical Brass Divider + Square Brass Command Tiles */}
        <div className="flex flex-col gap-1 border-l border-[#6f5c48] pl-2.5 2xl:pl-4">
          <div className="flex items-center gap-1.5 2xl:gap-2">
            {/* Priority Selected Door / Object Tile */}
            {priorityTile && (
              <button
                key={priorityTile.key}
                type="button"
                disabled={priorityTile.disabled}
                onClick={priorityTile.onClick}
                title={priorityTile.tooltip}
                aria-label={priorityTile.title}
                className="relative flex h-[56px] min-w-[68px] 2xl:h-[76px] 2xl:min-w-[96px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#ffdf8d] bg-gradient-to-b from-[#452a18] to-[#131117] px-2 text-[#ffdf8d] shadow-[inset_0_1px_0_rgba(255,223,141,0.18)] transition-[filter,border-color] duration-150 hover:brightness-115 disabled:opacity-50"
              >
                <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                  E
                </span>
                {priorityTile.loading ? (
                  <Loader2 className="h-5 w-5 2xl:h-6 2xl:w-6 animate-spin text-[#ffdf8d]" />
                ) : (
                  <priorityTile.icon className="h-5 w-5 2xl:h-6 2xl:w-6 text-[#ffdf8d]" />
                )}
                <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca] whitespace-nowrap">
                  {priorityTile.shortLabel}
                </span>
              </button>
            )}

            {/* Combat Actions (when encounter active OR target selected) */}
            {showCombatTray ? (
              <>
                {actions.slice(0, 3).map((act, idx) => {
                  const evalRes = evaluateCombatAction({
                    action: act,
                    heroToken: activeHero,
                    targetToken,
                    scene: activeScene,
                    diagonalRule: diagRule,
                    pendingReason: attackPending ? "Ожидание ответа..." : null,
                  });
                  const canClick = evalRes.available && Boolean(heroActor) && !attackPending;
                  const Icon = pickActionIcon(act.name, act.range);
                  const shortName = formatActionTileLabel(act.name);
                  const iconTints = [
                    "text-[#f2c57c]",
                    "text-[#95c9de]",
                    "text-[#cbb0eb]",
                  ][idx % 3];

                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={!canClick}
                      onClick={() => {
                        if (!heroActor || !canClick) return;
                        const resolvedTargetId = targetToken?.id ?? activeHero.id;
                        void attackTarget(heroActor.id, act.id, resolvedTargetId, "normal");
                      }}
                      title={
                        evalRes.reason ??
                        `${act.name} (${evalRes.costLabel})${act.damageFormula ? ` · ${act.damageFormula}` : ""}`
                      }
                      aria-label={`${act.name}${evalRes.reason ? ` (${evalRes.reason})` : ""}`}
                      className={`relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[4px] border bg-gradient-to-b from-[#27232c] to-[#131117] px-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 ${iconTints} ${
                        canClick
                          ? "border-[#a88955] hover:border-[#ffdf8d] hover:brightness-115"
                          : "border-[#4b3e33] opacity-55 cursor-not-allowed"
                      }`}
                    >
                      <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                        {idx + 1}
                      </span>
                      {attackPending ? (
                        <Loader2 className="h-5 w-5 2xl:h-6 2xl:w-6 animate-spin" />
                      ) : (
                        <Icon className="h-5 w-5 2xl:h-6 2xl:w-6" />
                      )}
                      <span className="max-w-[68px] 2xl:max-w-[74px] truncate text-[12px] 2xl:text-[13px] font-medium leading-tight text-[#f8eaca]">
                        {shortName}
                      </span>
                      <span className="text-[11px] leading-none text-[#e6c48b]/90 whitespace-nowrap tabular-nums">
                        {evalRes.available
                          ? act.attackBonus !== null
                            ? `+${act.attackBonus}`
                            : act.damageFormula || act.range
                          : evalRes.rangeUnits && evalRes.distanceUnits
                          ? `${evalRes.distanceUnits}>${evalRes.rangeUnits} ${unitLabel}`
                          : "Нет цели"}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => heroActor && setOpenActorId(heroActor.id, "inventory")}
                  title="Открыть инвентарь / рюкзак"
                  className="relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#8a7057] bg-gradient-to-b from-[#27232c] to-[#131117] px-1.5 text-[#e8be8b] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 hover:border-[#ffdf8d] hover:brightness-115"
                >
                  <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                    4
                  </span>
                  <Backpack className="h-5 w-5 2xl:h-6 2xl:w-6" />
                  <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca]">
                    Рюкзак
                  </span>
                </button>

                {heroActor && (
                  <button
                    type="button"
                    onClick={() => setOpenActorId(heroActor.id, "main")}
                    title="Открыть полный лист героя"
                    className="relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#8a7057] bg-gradient-to-b from-[#27232c] to-[#131117] px-1.5 text-[#96d4b5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 hover:border-[#ffdf8d] hover:brightness-115"
                  >
                    <BookOpen className="h-5 w-5 2xl:h-6 2xl:w-6" />
                    <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca]">
                      Лист
                    </span>
                  </button>
                )}
              </>
            ) : (
              /* Exploration Brass Tiles: Лист · Отряд · Рюкзак · Журнал */
              <>
                {heroActor && (
                  <button
                    type="button"
                    onClick={() => setOpenActorId(heroActor.id, "main")}
                    title="Открыть полный лист героя"
                    className="relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#8a7057] bg-gradient-to-b from-[#27232c] to-[#131117] px-2 text-[#f2c57c] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 hover:border-[#ffdf8d] hover:brightness-115"
                  >
                    <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                      1
                    </span>
                    <BookOpen className="h-5 w-5 2xl:h-6 2xl:w-6" />
                    <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca]">
                      Лист
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRightPanelOpen(true);
                    setRightTab("actors");
                  }}
                  title="Открыть список персонажей и отряд"
                  className="relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#8a7057] bg-gradient-to-b from-[#27232c] to-[#131117] px-2 text-[#95c9de] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 hover:border-[#ffdf8d] hover:brightness-115"
                >
                  <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                    2
                  </span>
                  <Users className="h-5 w-5 2xl:h-6 2xl:w-6" />
                  <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca]">
                    Отряд
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => heroActor && setOpenActorId(heroActor.id, "inventory")}
                  title="Открыть инвентарь / рюкзак"
                  className="relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#8a7057] bg-gradient-to-b from-[#27232c] to-[#131117] px-2 text-[#e8be8b] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 hover:border-[#ffdf8d] hover:brightness-115"
                >
                  <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                    3
                  </span>
                  <Backpack className="h-5 w-5 2xl:h-6 2xl:w-6" />
                  <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca]">
                    Рюкзак
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRightPanelOpen(true);
                    setRightTab("world");
                  }}
                  title="Открыть журнал, заметки и раздатки"
                  className="relative flex h-[56px] min-w-[56px] 2xl:h-[76px] 2xl:min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#8a7057] bg-gradient-to-b from-[#27232c] to-[#131117] px-2 text-[#96d4b5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[filter,border-color] duration-150 hover:border-[#ffdf8d] hover:brightness-115"
                >
                  <span className="vtt-keycap absolute -top-2 -right-1 h-5 w-5 rounded-full text-[11px]">
                    4
                  </span>
                  <ScrollText className="h-5 w-5 2xl:h-6 2xl:w-6" />
                  <span className="text-[12px] 2xl:text-[13px] font-medium leading-none text-[#f8eaca]">
                    Журнал
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Single concise unavailability readout when a combat weapon is out of reach */}
          {blockedCombatNote && (
            <div className="text-[12px] leading-none text-[#fda4af]">
              {blockedCombatNote.act.name}: {blockedCombatNote.res.reason}
            </div>
          )}
        </div>

        {/* Dedicated Round End Turn Button with gap */}
        {showEndTurn && (
          <button
            type="button"
            disabled={turnPending}
            onClick={() => void nextTurn()}
            title="Завершить текущий ход"
            className="vtt-next-circle vtt-serif ml-1 flex h-[70px] w-[70px] 2xl:h-[96px] 2xl:w-[96px] shrink-0 flex-col items-center justify-center gap-0.5 text-[13px] 2xl:text-[18px] leading-tight transition hover:brightness-115 disabled:opacity-50"
          >
            {turnPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ChevronRight className="h-4 w-4 2xl:h-5 2xl:w-5" />
            )}
            <span>Конец</span>
            <span>хода</span>
          </button>
        )}
      </div>
    </section>
  );
}
