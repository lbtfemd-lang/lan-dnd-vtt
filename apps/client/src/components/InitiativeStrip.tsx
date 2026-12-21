import { useEffect, useRef } from "react";
import { Eye, Skull } from "lucide-react";
import { isOpening } from "../demo/opening";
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

  const opening = useVttStore(isOpening);
  const highlight = useVttStore(s => s.openingHighlight);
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
      className={`vtt-metal vtt-pop pointer-events-auto absolute z-20 flex -translate-x-1/2 items-center gap-2.5 rounded-md px-3.5 ${
        isDm
          ? "top-3 left-[calc(50%+100px)] 2xl:left-1/2 h-[52px] max-w-[368px] 2xl:max-w-[min(48vw,520px)]"
          : "top-[20px] left-1/2 h-[58px] max-w-[min(58vw,520px)]"
      }`}
    >
      <button
        type="button"
        onClick={() => {
          setRightPanelOpen(true);
          setRightTab("combat");
        }}
        title="Открыть полную панель боя"
        className="vtt-serif shrink-0 border-r border-[#6f5c48] pr-3 text-[16px] text-[#e6c48b] hover:text-[#ffdf8d] transition-colors whitespace-nowrap tabular-nums"
      >
        Раунд {encounter?.round ?? 1}
      </button>

      {encounterView.isHiddenTurn && (
        <span className="shrink-0 rounded border border-[#695037] bg-[#100d12] px-2 py-0.5 text-[12px] text-[#cab6ce]">
          Скрытый ход
        </span>
      )}

      <div
        ref={listRef}
        className="flex min-w-0 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {entries.map((entry) => {
          const isCurrent = !encounterView.isHiddenTurn && encounterView.activeEntry?.id === entry.id;
          const tok = entry.tokenId ? tokens.find((t) => t.id === entry.tokenId) ?? null : null;
          const isControlled = tok ? canControlToken(tok, me, viewAsPlayer) : false;

          return (
            <button
              key={entry.id}
              data-linked={opening && !!tok && highlight === tok.id || undefined}
              onMouseEnter={() => opening && useVttStore.setState({openingHighlight: entry.tokenId})}
              onMouseLeave={() => opening && useVttStore.setState({openingHighlight: null})}
              onFocus={() => opening && useVttStore.setState({openingHighlight: entry.tokenId})}
              onBlur={() => opening && useVttStore.setState({openingHighlight: null})}
              type="button"
              data-active-turn={isCurrent ? "true" : undefined}
              onClick={() => handleClickEntry(entry.tokenId)}
              title={`${entry.name} · Инициатива ${entry.initiative}`}
              className={`flex h-10 shrink-0 items-center gap-2 border-b-2 px-2 transition-colors ${
                isCurrent
                  ? "border-[#ffc665] bg-gradient-to-b from-transparent to-[#936527]/35 text-[#ffdc91]"
                  : "border-transparent text-[#f8eaca]/85 hover:bg-white/[0.04] hover:text-[#ffdf8d]"
              } ${entry.defeated ? "opacity-45 line-through" : ""}`}
            >
              {tok?.imageUrl ? (
                <img
                  src={tok.imageUrl}
                  alt=""
                  className="h-8 w-8 shrink-0 rounded-full border border-[#a88955] object-cover object-[50%_20%]"
                />
              ) : isControlled && tok ? (
                <span
                  className="vtt-serif flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#a88955] text-xs font-semibold text-[#f8eaca]"
                  style={{ backgroundColor: tok.color }}
                >
                  {entry.name.slice(0, 2).toUpperCase()}
                </span>
              ) : entry.hidden ? (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d9a441] bg-[#2a1f16] text-[#ffdf8d]">
                  <Eye className="h-4 w-4" />
                </span>
              ) : (
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#a88955] bg-[#5b1723] text-[#f8eaca]">
                  <Skull className="h-4 w-4" />
                </span>
              )}
              <span className="max-w-[96px] truncate text-[14px] vtt-serif">
                {entry.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
