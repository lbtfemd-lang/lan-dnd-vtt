import {
  Backpack,
  BookOpen,
  ChevronRight,
  Crosshair,
  Footprints,
  Loader2,
  ScrollText,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Users,
} from "lucide-react";
import { effectiveAc } from "@vtt/shared";
import { useVttStore } from "../store";
import {
  evaluateCombatAction,
  formatSceneDistance,
  formatSceneNumber,
  formatTokenHp,
  getControlledTokens,
  getVisibleEncounterState,
  isEffectiveDm,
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
    encounter,
    viewAsPlayer,
    activeHeroTokenId,
    targetTokenId,
    hoveredTargetTokenId,
    selectedActionId,
    pendingActions,
    demoMode,
    demoActionUsed,
    partyFollow,
    linkedCompanionIds,
    setSelectedActionId,
    setOpenActorId,
    setRightTab,
    setRightPanelOpen,
    togglePartyFollow,
    attackTarget,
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
  const resolvedTargetId = targetTokenId ?? hoveredTargetTokenId;
  const targetToken =
    resolvedTargetId &&
    tokens.find((t) => t.id === resolvedTargetId && (effectiveDm || !t.hidden))
      ? tokens.find((t) => t.id === resolvedTargetId)!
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
  const attackPending = pendingActions["attack"]?.label ?? null;
  const turnPending = Boolean(pendingActions["turn"]);
  const actions = heroActor?.stats.actions ?? [];
  const activeActionId =
    selectedActionId && actions.some((a) => a.id === selectedActionId)
      ? selectedActionId
      : actions[0]?.id ?? null;
  const activeAction = actions.find((a) => a.id === activeActionId) ?? null;
  const otherCompanionsCount = linkedCompanionIds.filter(
    (cid) => cid !== activeHero.id && controlledTokens.some((ct) => ct.id === cid)
  ).length;

  // Evaluate ONLY the currently selected weapon so switching back to Bow clears stale melee errors
  const selectedEval =
    showCombatTray && activeAction
      ? evaluateCombatAction({
          action: activeAction,
          heroToken: activeHero,
          targetToken,
          scene: activeScene,
          diagonalRule: diagRule,
          pendingReason: attackPending ? "Ожидание ответа..." : null,
        })
      : null;
  const selectedBlockedNote =
    selectedEval && !selectedEval.available && selectedEval.reason && selectedEval.reason !== "Выберите цель на карте"
      ? selectedEval.reason
      : null;

  return (
    <section
      aria-label="Панель действующего героя"
      className="pointer-events-auto relative ml-6 flex items-center"
    >
      {/* Main Blackened-Metal & Brass Tray (~844x136 budget, centered in viewport) */}
      <div
        className={`vtt-metal vtt-pop relative flex h-[106px] items-center gap-4 pl-[104px] py-2.5 ${
          showEndTurn
            ? "rounded-l-[48px] rounded-r-[56px] pr-2"
            : "rounded-l-[48px] rounded-r-[8px] pr-3.5"
        }`}
      >
        {/* Overhanging Round Portrait Medallion -> opens Sheet */}
        <button
          type="button"
          onClick={() => heroActor && setOpenActorId(heroActor.id, "main")}
          aria-label={`Лист героя: ${activeHero.name}`}
          title={`Открыть лист героя (${activeHero.name})`}
          className="vtt-brass-circle group absolute -left-6 top-1/2 z-10 flex h-[118px] w-[118px] -translate-y-1/2 items-center justify-center p-[3px] transition-[filter] duration-150 hover:brightness-110"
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
          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full border border-[#d6ad70] bg-gradient-to-b from-[#982438] to-[#4b0d1d] px-2.5 py-0.5 text-[13px] font-semibold leading-none tabular-nums text-[#f8eaca] shadow-[0_2px_4px_#000] whitespace-nowrap">
            {hpDisplay.exact ? `${hpDisplay.current}/${hpDisplay.max}` : hpDisplay.text}
          </span>
        </button>

        {/* Meter Block: Name (Georgia >=22px), AC & Movement (figures >=14px), Resource */}
        <div className="grid min-w-[172px] grid-cols-2 items-center gap-x-3 gap-y-1 text-[14px] tabular-nums">
          <div className="col-span-2 flex items-center justify-between gap-2">
            <span className="vtt-serif truncate text-[23px] leading-none text-[#ffda90]">
              {activeHero.name}
            </span>
          </div>

          <span className="flex items-center gap-1.5 text-[14px] text-[#f8eaca]">
            <Shield className="h-4 w-4 text-[#d9b477] shrink-0" />
            КД {ac ?? "—"}
          </span>

          <span
            className="flex items-center gap-1.5 text-[14px] text-[#f8eaca] whitespace-nowrap"
            title="Доступная дистанция перемещения"
          >
            <Footprints className="h-4 w-4 text-[#d9b477] shrink-0" />
            {encounterView.active
              ? `${formatSceneNumber(remainingMove, activeScene)} / ${formatSceneDistance(speedUnits, activeScene)}`
              : formatSceneDistance(speedUnits, activeScene)}
          </span>

          {/* Bottom resource indicator (no duplicated target chip or melee error here) */}
          <div className="col-span-2 flex items-center gap-1.5 text-[13px]">
            {encounterView.active ? (
              <span
                className={
                  encounterView.isHiddenTurn || (demoMode && demoActionUsed)
                    ? "text-[#b5a795]"
                    : isMyTurn
                    ? "text-[#b8dfc7] font-medium"
                    : "text-[#e6c48b]"
                }
              >
                <span className={`mr-1.5 ${demoMode && demoActionUsed ? "text-[#7c6e78]" : "text-[#6bd597]"}`}>
                  ◆
                </span>
                {encounterView.isHiddenTurn
                  ? "Скрытый ход"
                  : demoMode && demoActionUsed
                  ? "Действие потрачено"
                  : isMyTurn
                  ? selectedEval?.costLabel ?? "Действие"
                  : `Ход: ${encounterView.activeEntry?.name ?? "—"}`}
              </span>
            ) : controlledTokens.length > 1 ? (
              <button
                type="button"
                onClick={togglePartyFollow}
                className="flex items-center gap-1.5 text-left text-[#b8dfc7] hover:text-[#ffdf8d] transition-colors"
                title="Переключить совместное следование отряда"
              >
                <span className="text-[#6bd597]">◆</span>
                {partyFollow && otherCompanionsCount > 0
                  ? `Со мной · ${otherCompanionsCount}`
                  : "По одному"}
              </button>
            ) : (
              <span className="text-[#b8dfc7]">
                <span className="mr-1.5 text-[#6bd597]">◆</span>
                Исследование
              </span>
            )}
          </div>
        </div>

        {/* Action Tiles separated by clean spacing (no extra inner divider frames) */}
        <div className="ml-1 flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            {showCombatTray ? (
              <>
                {actions.slice(0, 3).map((act, idx) => {
                  const isSelected = activeActionId === act.id;
                  const evalRes = evaluateCombatAction({
                    action: act,
                    heroToken: activeHero,
                    targetToken,
                    scene: activeScene,
                    diagonalRule: diagRule,
                    pendingReason: attackPending ? "Ожидание ответа..." : null,
                  });
                  const isBonus = evalRes.costLabel === "Бонус";
                  const canAttackNow =
                    evalRes.available &&
                    Boolean(heroActor) &&
                    !attackPending &&
                    !(demoMode && !isBonus && demoActionUsed);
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
                      aria-pressed={isSelected}
                      onClick={() => {
                        if (!isSelected) {
                          setSelectedActionId(act.id);
                          return;
                        }
                        if (!heroActor || !canAttackNow || !targetToken) return;
                        void attackTarget(heroActor.id, act.id, targetToken.id, "normal");
                      }}
                      title={
                        evalRes.reason ??
                        `${act.name} (${evalRes.costLabel}) · ${act.range}${act.damageFormula ? ` · ${act.damageFormula}` : ""}`
                      }
                      aria-label={`${act.name}${isSelected ? " (выбрано)" : ""}${evalRes.reason ? ` (${evalRes.reason})` : ""}`}
                      className={`relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border bg-gradient-to-b px-1 transition-[filter,border-color,background] duration-150 ${iconTints} ${
                        isSelected
                          ? "border-[#ffdf8d] from-[#3e2919] to-[#141218] shadow-[inset_0_1px_0_rgba(255,223,141,0.2)]"
                          : "border-[#5e5143] from-[#232028] to-[#131117] hover:border-[#a88955]"
                      } ${!evalRes.available && !isSelected ? "opacity-65" : ""}`}
                    >
                      <span className="absolute top-1 right-1.5 text-[10px] font-semibold leading-none text-[#b5a38e]">
                        {idx + 1}
                      </span>
                      {attackPending && isSelected ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Icon className="h-6 w-6" />
                      )}
                      <span className="max-w-[62px] truncate text-[12px] font-medium leading-none text-[#f8eaca]">
                        {shortName}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => heroActor && setOpenActorId(heroActor.id, "inventory")}
                  title="Открыть инвентарь / рюкзак"
                  className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#5e5143] bg-gradient-to-b from-[#232028] to-[#131117] px-1 text-[#e8be8b] transition-[filter,border-color] duration-150 hover:border-[#a88955]"
                >
                  <span className="absolute top-1 right-1.5 text-[10px] font-semibold leading-none text-[#b5a38e]">
                    4
                  </span>
                  <Backpack className="h-6 w-6" />
                  <span className="text-[12px] font-medium leading-none text-[#f8eaca]">
                    Рюкзак
                  </span>
                </button>

                {heroActor && (
                  <button
                    type="button"
                    onClick={() => setOpenActorId(heroActor.id, "main")}
                    title="Открыть полный лист героя"
                    className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#5e5143] bg-gradient-to-b from-[#232028] to-[#131117] px-1 text-[#96d4b5] transition-[filter,border-color] duration-150 hover:border-[#a88955]"
                  >
                    <BookOpen className="h-6 w-6" />
                    <span className="text-[12px] font-medium leading-none text-[#f8eaca]">
                      Лист
                    </span>
                  </button>
                )}
              </>
            ) : (
              /* Exploration Tiles: Лист · Отряд · Рюкзак · Журнал (door prompt stays at the door itself) */
              <>
                {heroActor && (
                  <button
                    type="button"
                    onClick={() => setOpenActorId(heroActor.id, "main")}
                    title="Открыть полный лист героя"
                    className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#5e5143] bg-gradient-to-b from-[#232028] to-[#131117] px-1 text-[#f2c57c] transition-[filter,border-color] duration-150 hover:border-[#a88955]"
                  >
                    <span className="absolute top-1 right-1.5 text-[10px] font-semibold leading-none text-[#b5a38e]">
                      1
                    </span>
                    <BookOpen className="h-6 w-6" />
                    <span className="text-[12px] font-medium leading-none text-[#f8eaca]">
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
                  className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#5e5143] bg-gradient-to-b from-[#232028] to-[#131117] px-1 text-[#95c9de] transition-[filter,border-color] duration-150 hover:border-[#a88955]"
                >
                  <span className="absolute top-1 right-1.5 text-[10px] font-semibold leading-none text-[#b5a38e]">
                    2
                  </span>
                  <Users className="h-6 w-6" />
                  <span className="text-[12px] font-medium leading-none text-[#f8eaca]">
                    Отряд
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => heroActor && setOpenActorId(heroActor.id, "inventory")}
                  title="Открыть инвентарь / рюкзак"
                  className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#5e5143] bg-gradient-to-b from-[#232028] to-[#131117] px-1 text-[#e8be8b] transition-[filter,border-color] duration-150 hover:border-[#a88955]"
                >
                  <span className="absolute top-1 right-1.5 text-[10px] font-semibold leading-none text-[#b5a38e]">
                    3
                  </span>
                  <Backpack className="h-6 w-6" />
                  <span className="text-[12px] font-medium leading-none text-[#f8eaca]">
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
                  className="relative flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[4px] border border-[#5e5143] bg-gradient-to-b from-[#232028] to-[#131117] px-1 text-[#96d4b5] transition-[filter,border-color] duration-150 hover:border-[#a88955]"
                >
                  <span className="absolute top-1 right-1.5 text-[10px] font-semibold leading-none text-[#b5a38e]">
                    4
                  </span>
                  <ScrollText className="h-6 w-6" />
                  <span className="text-[12px] font-medium leading-none text-[#f8eaca]">
                    Журнал
                  </span>
                </button>
              </>
            )}
          </div>

          {selectedBlockedNote && (
            <div className="text-[12px] leading-none text-[#f2a0a8]">
              {activeAction?.name}: {selectedBlockedNote}
            </div>
          )}
        </div>

        {/* Dedicated Round End Turn Medallion */}
        {showEndTurn && (
          <button
            type="button"
            disabled={turnPending}
            onClick={() => void nextTurn()}
            title="Завершить текущий ход"
            className="vtt-next-circle vtt-serif ml-2 flex h-[96px] w-[96px] shrink-0 flex-col items-center justify-center gap-0.5 text-[16px] leading-tight transition-[filter] duration-150 hover:brightness-115 disabled:opacity-50"
          >
            {turnPending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ChevronRight className="h-5 w-5" />
            )}
            <span>Конец</span>
            <span>хода</span>
          </button>
        )}
      </div>
    </section>
  );
}
