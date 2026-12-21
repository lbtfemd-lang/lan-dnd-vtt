import { useEffect, useRef } from "react";
import { Eye, Skull } from "lucide-react";
import { useVttStore } from "../store";
import {
  canControlToken,
  getVisibleEncounterState,
  isEffectiveDm,
} from "../lib/tactical";

/**
 * Top-center blackened-metal & brass initiative order strip (`.order`).
 * Automatically hides GM-secret entries from players and handles turnIndex === -1 cleanly.
 */
export function InitiativeStrip() {
  const {
    me,
    tokens,
    encounter,
    viewAsPlayer,
    setActiveHeroTokenId,
    setInspectedEntity,
    setTargetTokenId,
    setRightTab,
    setRightPanelOpen,
    focusLocalCamera,
  } = useVttStore();

  const listRef = useRef<HTMLDivElement | null>(null);
  const isDm = isEffectiveDm(me, viewAsPlayer);
  const encounterView = getVisibleEncounterState(encounter);

  const rawEntries = encounter?.entries ?? [];
  const entries = isDm ? rawEntries : rawEntries.filter((e) => !e.hidden);

  useEffect(() => {
    const scroller = listRef.current;
    if (!scroller || !encounterView.activeEntry) return;
    const activeBtn = scroller.querySelector<HTMLElement>('[data-active-turn="true"]');
    activeBtn?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [encounterView.activeEntry?.id, encounter?.round]);

  if (!encounterView.active || entries.length === 0) return null;

  const handleClickEntry = (tokenId: string | null) => {
    if (!tokenId) return;
    const tok = tokens.find((t) => t.id === tokenId && (isDm || !t.hidden));
    if (!tok) return;
    setInspectedEntity({ kind: "token", id: tok.id });
    if (canControlToken(tok, me, viewAsPlayer)) {
      if (isDm || encounterView.activeTokenId === tok.id) {
        setActiveHeroTokenId(tok.id);
      }
    } else {
      setTargetTokenId(tok.id);
    }
    focusLocalCamera(tok.x, tok.y);
  };

  return (
    <div
      aria-label="Порядок инициативы"
      className="vtt-metal vtt-pop pointer-events-auto absolute top-3 left-1/2 z-20 flex max-w-[min(58vw,640px)] -translate-x-1/2 items-center gap-1.5 2xl:gap-2 rounded-md px-2.5 2xl:px-3 py-1.5"
    >
      <button
        type="button"
        onClick={() => {
          setRightPanelOpen(true);
          setRightTab("combat");
        }}
        title="Открыть полную панель боя"
        className="vtt-serif shrink-0 border-r border-[#a78a50]/70 pr-2.5 2xl:pr-3 text-[14px] 2xl:text-[17px] text-[#e6c48b] hover:text-[#ffdf8d] transition whitespace-nowrap"
      >
        Раунд {encounter?.round ?? 1}
      </button>

      {encounterView.isHiddenTurn && (
        <span className="shrink-0 rounded border border-[#695037] bg-[#100d12] px-2 py-0.5 text-[12px] text-[#dccbdc]">
          Скрытый ход
        </span>
      )}

      <div
        ref={listRef}
        className="flex min-w-0 items-center gap-1 2xl:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {entries.map((entry) => {
          const isCurrent = !encounterView.isHiddenTurn && encounterView.activeEntry?.id === entry.id;
          const tok = entry.tokenId ? tokens.find((t) => t.id === entry.tokenId) ?? null : null;
          const isControlled = tok ? canControlToken(tok, me, viewAsPlayer) : false;

          return (
            <button
              key={entry.id}
              type="button"
              data-active-turn={isCurrent ? "true" : undefined}
              onClick={() => handleClickEntry(entry.tokenId)}
              title={`${entry.name} · Инициатива ${entry.initiative}`}
              className={`flex h-10 2xl:h-11 shrink-0 items-center gap-1.5 2xl:gap-2 border-b-2 px-1.5 2xl:px-2 transition ${
                isCurrent
                  ? "border-[#ffc665] bg-gradient-to-b from-transparent to-[#936527]/35 text-[#ffdc91]"
                  : "border-transparent text-[#f8eaca]/85 hover:bg-white/[0.04] hover:text-[#ffdf8d]"
              } ${entry.defeated ? "opacity-45 line-through" : ""}`}
            >
              {tok?.imageUrl ? (
                <img
                  src={tok.imageUrl}
                  alt=""
                  className="h-7 w-7 2xl:h-8 2xl:w-8 shrink-0 rounded-full border border-[#a88955] object-cover object-[50%_20%]"
                />
              ) : isControlled && tok ? (
                <span
                  className="vtt-serif flex h-7 w-7 2xl:h-8 2xl:w-8 shrink-0 items-center justify-center rounded-full border border-[#a88955] text-xs font-bold text-[#f8eaca]"
                  style={{ backgroundColor: tok.color }}
                >
                  {entry.name.slice(0, 2).toUpperCase()}
                </span>
              ) : entry.hidden ? (
                <span className="flex h-7 w-7 2xl:h-8 2xl:w-8 shrink-0 items-center justify-center rounded-full border border-[#d9a441] bg-[#2a1f16] text-[#ffdf8d]">
                  <Eye className="h-3.5 w-3.5 2xl:h-4 2xl:w-4" />
                </span>
              ) : (
                <span className="flex h-7 w-7 2xl:h-8 2xl:w-8 shrink-0 items-center justify-center rounded-full border border-[#a88955] bg-[#5b1723] text-[#f8eaca]">
                  <Skull className="h-3.5 w-3.5 2xl:h-4 2xl:w-4" />
                </span>
              )}
              <span className="max-w-[92px] truncate text-[12.5px] 2xl:text-[15px] vtt-serif">
                {entry.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
