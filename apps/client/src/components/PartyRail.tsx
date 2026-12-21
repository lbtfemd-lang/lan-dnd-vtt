import { Link2, Link2Off } from "lucide-react";
import { isOpening } from "../demo/opening";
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
    openingHighlight,
    partyFollow,
    linkedCompanionIds,
    toolbarCollapsed,
    setActiveHeroTokenId,
    setInspectedEntity,
    setOpenActorId,
    toggleLinkedCompanion,
    focusLocalCamera,
  } = useVttStore();

  const opening = useVttStore(isOpening);
  const controlledTokens = getControlledTokens(tokens, actors, me, viewAsPlayer);
  if (controlledTokens.length === 0) return null;

  const effectiveDm = isEffectiveDm(me, viewAsPlayer);
  const encounterView = getVisibleEncounterState(encounter);
  const activeHero =
    controlledTokens.find((t) => t.id === activeHeroTokenId) ?? controlledTokens[0] ?? null;
  const displayActiveId = !opening && encounterView.active
    ? (encounterView.activeTokenId ?? activeHero?.id ?? null)
    : (activeHero?.id ?? null);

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
      className={`pointer-events-none absolute z-20 flex flex-col ${
        effectiveDm
          ? toolbarCollapsed
            ? "left-3 top-14"
            : "left-3 top-[72px]"
          : opening ? "opening-rail left-[16px] top-[72px]" : "left-[24px] top-[76px]"
      }`}
    >
      <div className="pointer-events-auto flex flex-col gap-[12px] overflow-visible pr-3">
        {controlledTokens.map((tok, index) => {
          const isLeader = displayActiveId === tok.id;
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

          return (
            <div key={tok.id} className="relative flex flex-col items-center">
              {/* Top active brass diamond flag */}
              {opening && encounterView.active && (
                encounterView.activeTokenId === tok.id ? <span className="opening-flag">◆ Ход</span> :
                !encounter?.entries.some(entry => entry.tokenId === tok.id) && <span className="opening-flag away">Вне боя</span>
              )}
              {!opening && isLeader && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 left-1/2 z-10 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border border-[#46301e] bg-[#ffe8a6]"
                />
              )}

              <button
                type="button"
                onClick={() => handlePortraitClick(tok)}
                data-linked={opening && openingHighlight === tok.id || undefined}
                onMouseEnter={() => opening && useVttStore.setState({openingHighlight: tok.id})}
                onMouseLeave={() => opening && useVttStore.setState({openingHighlight: null})}
                onFocus={() => opening && useVttStore.setState({openingHighlight: tok.id})}
                onBlur={() => opening && useVttStore.setState({openingHighlight: null})}
                aria-label={`${tok.name} · ${hpInfo.text}`}
                aria-pressed={isLeader}
                title={`${tok.name} · ${subtitleRole} · ${hpInfo.text}${
                  isLeader ? " (нажмите ещё раз, чтобы открыть лист)" : ""
                }`}
                className={`group relative block h-[112px] w-[86px] overflow-hidden p-[3px] transition-[filter,border-color] duration-150 ${
                  isLeader
                    ? "vtt-brass-card vtt-brass-card-active"
                    : "vtt-brass-card opacity-90 brightness-[0.88] hover:opacity-100 hover:brightness-105"
                }`}
              >
                <div className="relative h-full w-full overflow-hidden rounded-t-[39px] rounded-b-[4px] bg-[#1a151c]">
                  {tok.imageUrl ? (
                    <img
                      src={tok.imageUrl}
                      alt=""
                      className="h-full w-full object-cover object-[50%_22%]"
                    />
                  ) : (
                    <div
                      className="vtt-serif flex h-full w-full items-center justify-center text-lg font-semibold text-[#f8eaca]"
                      style={{
                        background: `radial-gradient(circle at 50% 35%, ${tok.color}aa, #17131a 85%)`,
                      }}
                    >
                      {tok.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  {/* Bottom scrim + HP text (min 12px) + crimson HP bar */}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0d090e] via-[#100b10e0] to-transparent px-1 pt-4 pb-1">
                    <div className="text-[12px] font-semibold leading-none tabular-nums text-[#f8eaca]">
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

              {/* Right-side active arrow OR green companion follow toggle in Explore */}
              {isLeader ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-1.5 top-1/2 z-10 h-3 w-3 -translate-y-1/2 rotate-45 border border-[#44250f] bg-[#ffde91]"
                />
              ) : (
                !encounterView.active && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleLinkedCompanion(tok.id);
                    }}
                    title={opening && isLinked ? tok.name + " · Следует за лидером (" + activeHero?.name + ")" : isLinked ? `${tok.name}: идёт с лидером (нажмите, чтобы отцепить)` : `${tok.name}: отдельно (прицепить к лидеру)`}
                    aria-label={isLinked ? `Отцепить ${tok.name} от следования` : `Прицепить ${tok.name} к следованию`}
                    className={`absolute -right-2.5 top-1/2 z-10 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border text-[10px] transition-colors ${
                      isLinked
                        ? "border-[#2a6b4d] bg-[#132920] text-[#6bd597]"
                        : "border-[#695037] bg-[#16151a] text-[#b5a795] hover:text-[#e6c48b]"
                    }`}
                  >
                    {isLinked ? <Link2 className="h-2.5 w-2.5" /> : <Link2Off className="h-2.5 w-2.5" />}
                  </button>
                )
              )}

              {/* Brass chain link connecting following party cards */}
              {nextLinked && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-3.5 left-1/2 z-10 h-4 w-2 -translate-x-1/2 rounded-full border border-[#b09968] bg-[#21191e]"
                />
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
