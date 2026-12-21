import { Link2, Link2Off } from "lucide-react";
import { useVttStore } from "../store";
import {
  formatTokenHp,
  getControlledTokens,
  getVisibleEncounterState,
  isEffectiveDm,
} from "../lib/tactical";

/**
 * BG3-inspired vertical party portrait column (`.hand`) on the left edge of the map canvas.
 * Arched brass frames, crimson HP strip, active leader pointer, and companion follow chains.
 */
export function PartyRail() {
  const {
    me,
    tokens,
    actors,
    encounter,
    viewAsPlayer,
    activeHeroTokenId,
    partyFollow,
    linkedCompanionIds,
    toolbarCollapsed,
    setActiveHeroTokenId,
    setInspectedEntity,
    setOpenActorId,
    toggleLinkedCompanion,
    focusLocalCamera,
  } = useVttStore();

  const controlledTokens = getControlledTokens(tokens, actors, me, viewAsPlayer);
  if (controlledTokens.length === 0) return null;

  const effectiveDm = isEffectiveDm(me, viewAsPlayer);
  const encounterView = getVisibleEncounterState(encounter);
  const activeHero =
    controlledTokens.find((t) => t.id === activeHeroTokenId) ?? controlledTokens[0] ?? null;

  const handlePortraitClick = (tok: (typeof controlledTokens)[number]) => {
    const isAlreadyActive = activeHero?.id === tok.id;
    const isActiveCombat = encounterView.active;

    if (isActiveCombat) {
      // In combat, clicking a companion opens inspection (or switches only if it's their turn or DM)
      const isTurnOwner = encounterView.activeTokenId === tok.id;
      if (isAlreadyActive && tok.actorId) {
        setOpenActorId(tok.actorId, "main");
        return;
      }
      if (isTurnOwner || effectiveDm) {
        setActiveHeroTokenId(tok.id);
      }
      setInspectedEntity({ kind: "token", id: tok.id });
      focusLocalCamera(tok.x, tok.y);
      return;
    }

    if (isAlreadyActive && tok.actorId) {
      setOpenActorId(tok.actorId, "main");
      return;
    }
    setActiveHeroTokenId(tok.id);
    setInspectedEntity({ kind: "token", id: tok.id });
    focusLocalCamera(tok.x, tok.y);
  };

  return (
    <aside
      aria-label="Отряд"
      className={`pointer-events-none absolute left-3 z-20 flex flex-col gap-2.5 ${
        toolbarCollapsed ? "top-14" : "top-[72px]"
      }`}
    >
      <div className="pointer-events-auto flex max-h-[calc(100vh-235px)] flex-col gap-3 overflow-y-auto overflow-x-visible pr-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {controlledTokens.map((tok, index) => {
          const isLeader = activeHero?.id === tok.id;
          const isLinked = !isLeader && partyFollow && linkedCompanionIds.includes(tok.id);
          const nextTok = controlledTokens[index + 1];
          const nextLinked =
            Boolean(nextTok) &&
            !encounterView.active &&
            partyFollow &&
            (isLeader || linkedCompanionIds.includes(tok.id)) &&
            (nextTok!.id === activeHero?.id || linkedCompanionIds.includes(nextTok!.id));

          const hpInfo = formatTokenHp(tok);
          const hpPercent = hpInfo.ratio !== null ? Math.round(hpInfo.ratio * 100) : 100;
          const actor = tok.actorId ? actors.find((a) => a.id === tok.actorId) : null;
          const subtitleRole = actor?.stats.charClass || (actor?.kind === "npc" ? "Призыв" : "Герой");
          const isTurnOwner = Boolean(
            encounterView.active && !encounterView.isHiddenTurn && encounterView.activeTokenId === tok.id
          );

          return (
            <div key={tok.id} className="relative flex flex-col items-center">
              {/* Top active brass diamond flag */}
              {isLeader && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 left-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border border-[#46301e] bg-[#ffe8a6] shadow-[0_0_0_1px_#d8b274]"
                />
              )}

              <button
                type="button"
                onClick={() => handlePortraitClick(tok)}
                aria-label={`${tok.name} · ${hpInfo.text}`}
                aria-pressed={isLeader}
                title={`${tok.name} · ${subtitleRole} · ${hpInfo.text}${
                  isLeader ? " (нажмите ещё раз, чтобы открыть лист)" : ""
                }`}
                className={`group relative block h-[82px] w-[68px] xl:h-[96px] xl:w-[78px] 2xl:h-[116px] 2xl:w-[94px] overflow-hidden p-[3px] transition ${
                  isLeader ? "vtt-brass-card vtt-brass-card-active" : "vtt-brass-card hover:brightness-110"
                }`}
              >
                <div className="relative h-full w-full overflow-hidden rounded-t-[42px] rounded-b-[4px] bg-[#1a151c]">
                  {tok.imageUrl ? (
                    <img
                      src={tok.imageUrl}
                      alt=""
                      className="h-full w-full object-cover object-[50%_22%]"
                    />
                  ) : (
                    <div
                      className="vtt-serif flex h-full w-full items-center justify-center text-lg font-bold text-[#f8eaca]"
                      style={{
                        background: `radial-gradient(circle at 50% 35%, ${tok.color}aa, #17131a 85%)`,
                      }}
                    >
                      {tok.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  {/* Bottom gradient scrim + HP text + crimson HP gauge */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0d090e] via-[#100b10e0] to-transparent px-1 pt-4 pb-1">
                    <div className="text-[11px] xl:text-[12px] 2xl:text-[13px] font-semibold leading-none text-[#f8eaca] drop-shadow">
                      {hpInfo.exact ? `${hpInfo.current}/${hpInfo.max}` : hpInfo.text}
                    </div>
                    <div
                      className="mt-1 h-[4px] w-full overflow-hidden border-t border-[#ef9082]/40 bg-[#321421]"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full bg-[#e44451]"
                        style={{ width: `${hpPercent}%` }}
                      />
                    </div>
                  </div>
                </div>
              </button>

              {/* Right-side active arrow OR green companion follow toggle */}
              {isLeader ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-2 top-1/2 z-10 h-3 w-3 -translate-y-1/2 rotate-45 border-2 border-[#44250f] bg-[#ffde91] shadow-[0_0_0_1px_#ffdf97]"
                />
              ) : (
                !encounterView.active && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLinkedCompanion(tok.id);
                    }}
                    title={isLinked ? `${tok.name}: идёт с лидером (нажмите, чтобы отцепить)` : `${tok.name}: отдельно (прицепить к лидеру)`}
                    aria-label={isLinked ? `Отцепить ${tok.name} от следования` : `Прицепить ${tok.name} к следованию`}
                    className={`absolute -right-2.5 top-1/2 z-10 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] transition ${
                      isLinked
                        ? "border-[#2a6b4d] bg-[#132920] text-[#6bd597] shadow-[0_0_0_1px_#6bd59766]"
                        : "border-[#695037] bg-[#16151a] text-slate-400 hover:text-[#e6c48b]"
                    }`}
                  >
                    {isLinked ? <Link2 className="h-2.5 w-2.5" /> : <Link2Off className="h-2.5 w-2.5" />}
                  </button>
                )
              )}

              {/* Active combat turn pip */}
              {isTurnOwner && (
                <span className="mt-0.5 rounded bg-[#936527]/80 px-1.5 py-[1px] text-[10px] font-semibold text-[#ffdf8d]">
                  Ход
                </span>
              )}

              {/* Brass chain link connecting following party cards */}
              {nextLinked && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-3.5 left-1/2 z-10 h-4 w-2 -translate-x-1/2 rounded-full border-2 border-[#b09968] bg-[#21191e] shadow-[0_0_0_2px_#18121a]"
                />
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
