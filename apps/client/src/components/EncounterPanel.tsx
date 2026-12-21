import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  EyeOff,
  Loader2,
  Play,
  Plus,
  Skull,
  Square,
  Trash2,
} from "lucide-react";
import { useVttStore } from "../store";
import {
  canControlToken,
  formatTokenHp,
  getVisibleEncounterState,
  isEffectiveDm,
} from "../lib/tactical";

export function EncounterPanel() {
  const {
    me,
    viewAsPlayer,
    tokens,
    encounter,
    pendingActions,
    startEncounter,
    endEncounter,
    nextTurn,
    prevTurn,
    upsertEncounterEntry,
    removeEncounterEntry,
    rollAllInitiative,
    setActiveHeroTokenId,
    setInspectedEntity,
    setTargetTokenId,
    focusLocalCamera,
  } = useVttStore();

  const isDm = isEffectiveDm(me, viewAsPlayer);
  const rawEntries = encounter?.entries ?? [];
  const entries = isDm ? rawEntries : rawEntries.filter((e) => !e.hidden);
  const encounterView = getVisibleEncounterState(encounter);
  const turnPending = Boolean(pendingActions["turn"]);

  const handleAddAllTokens = async () => {
    const existingTokenIds = new Set(rawEntries.map((e) => e.tokenId).filter(Boolean));
    for (const t of tokens) {
      if (t.layer !== "tokens" || existingTokenIds.has(t.id)) continue;
      await upsertEncounterEntry({
        id: `enc_${t.id}`,
        tokenId: t.id,
        actorId: t.actorId,
        name: t.name,
        initiative: 0,
        tieBreaker: 0,
        groupKey: null,
        hidden: t.hidden,
        defeated: false,
      });
    }
  };

  const handleSelectEntry = (tokenId: string | null) => {
    if (!tokenId) return;
    const tok = tokens.find((t) => t.id === tokenId && (isDm || !t.hidden));
    if (!tok) return;
    if (canControlToken(tok, me, viewAsPlayer)) {
      setActiveHeroTokenId(tok.id);
      setInspectedEntity({ kind: "token", id: tok.id });
    } else {
      setInspectedEntity({ kind: "token", id: tok.id });
      setTargetTokenId(tok.id);
    }
    focusLocalCamera(tok.x, tok.y);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header / Round controls */}
      <div className="border-b border-[#a88955]/25 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="vtt-serif text-sm font-normal text-[#ffdf8d] tabular-nums">
              {encounterView.active ? `Раунд ${encounter?.round ?? 1}` : "Бой не активен"}
            </div>
            {encounterView.active && encounterView.isHiddenTurn && (
              <div className="text-[11px] text-[#b5a795]">
                Скрытый ход · действует неизвестный участник
              </div>
            )}
            {encounterView.active && !encounterView.isHiddenTurn && encounterView.activeEntry && (
              <div className="text-[11px] text-[#e6c48b] truncate max-w-44">
                Ход: {encounterView.activeEntry.name}
              </div>
            )}
          </div>
          {isDm && (
            <div className="flex gap-1">
              {!encounterView.active ? (
                <button
                  type="button"
                  onClick={() => void startEncounter()}
                  className="flex items-center gap-1 rounded-md bg-[#13261d] border border-[#6bd597]/40 px-2.5 py-1 text-xs font-medium text-[#8be0ad] hover:border-[#6bd597]/70 transition-colors"
                >
                  <Play className="h-3 w-3" />
                  Начать
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void endEncounter()}
                  className="flex items-center gap-1 rounded-md bg-[#2a1419] border border-[#e44451]/35 px-2.5 py-1 text-xs font-medium text-[#f2a0a8] hover:border-[#e44451]/60 transition-colors"
                >
                  <Square className="h-3 w-3" />
                  Стоп
                </button>
              )}
            </div>
          )}
        </div>

        {isDm && (
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => void prevTurn()}
              disabled={!encounterView.active || rawEntries.length === 0 || turnPending}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#a88955]/30 bg-[#16141a] text-[#dcd2c0] hover:border-[#d6b77f]/60 hover:text-[#ffdf8d] disabled:opacity-40 transition-colors"
              title="Предыдущий ход"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void nextTurn()}
              disabled={!encounterView.active || rawEntries.length === 0 || turnPending}
              className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[#d6b77f] bg-gradient-to-b from-[#452a18] to-[#131117] text-xs font-semibold text-[#ffdf8d] shadow-[inset_0_1px_0_rgba(255,223,141,0.18)] hover:brightness-115 disabled:opacity-40 transition-[filter]"
              title="Следующий ход (Shift+Space)"
            >
              {turnPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Следующий ход
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {isDm && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => void handleAddAllTokens()}
              className="flex items-center justify-center gap-1 rounded-md border border-[#a88955]/30 bg-[#16141a] py-1.5 text-[11px] font-medium text-[#f8eaca] hover:border-[#d6b77f]/60 transition-colors"
            >
              <Plus className="h-3 w-3 text-[#d6b77f]" />
              Все токены
            </button>
            <button
              type="button"
              onClick={() => void rollAllInitiative()}
              disabled={rawEntries.length === 0}
              className="flex items-center justify-center gap-1 rounded-md border border-[#a88955]/30 bg-[#16141a] py-1.5 text-[11px] font-medium text-[#f8eaca] hover:border-[#d6b77f]/60 disabled:opacity-40 transition-colors"
            >
              <Dices className="h-3 w-3 text-[#d6b77f]" />
              Бросить всем
            </button>
          </div>
        )}
      </div>

      {/* Entry list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {entries.length === 0 && (
          <div className="rounded-lg border border-dashed border-[#a88955]/30 p-4 text-center text-xs text-[#b5a795]">
            {isDm
              ? "Добавь токены кнопкой «Все токены» или через инспектор токена."
              : "Список инициативы пока пуст."}
          </div>
        )}

        {entries.map((entry) => {
          const isTurn = Boolean(
            encounterView.active &&
              !encounterView.isHiddenTurn &&
              encounterView.activeEntry?.id === entry.id
          );
          const tok = entry.tokenId
            ? tokens.find((t) => t.id === entry.tokenId && (isDm || !t.hidden))
            : undefined;
          const hpInfo = tok ? formatTokenHp(tok) : null;

          return (
            <div
              key={entry.id}
              onClick={() => handleSelectEntry(entry.tokenId)}
              className={`flex items-center gap-2 rounded-lg border p-2 transition-colors cursor-pointer ${
                isTurn
                  ? "border-[#d6b77f] bg-[#221c15]"
                  : entry.defeated
                  ? "border-[#a88955]/15 bg-[#121015] opacity-50"
                  : "border-[#a88955]/25 bg-[#16141a] hover:border-[#a88955]/55"
              }`}
            >
              {isDm ? (
                <input
                  type="number"
                  value={entry.initiative}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => {
                    const val = Number.parseInt(e.target.value, 10);
                    void upsertEncounterEntry({
                      ...entry,
                      initiative: Number.isNaN(val) ? 0 : val,
                    });
                  }}
                  className="w-11 shrink-0 rounded-md border border-[#a88955]/30 bg-[#131117] px-1.5 py-1.5 text-center font-mono tabular-nums text-sm font-semibold text-[#ffdf8d] focus:border-[#d6b77f] focus:outline-none"
                />
              ) : (
                <div className="w-10 shrink-0 rounded-md border border-[#a88955]/25 bg-[#131117] py-1.5 text-center font-mono tabular-nums text-sm font-semibold text-[#ffdf8d]">
                  {entry.initiative}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div
                  className={`flex items-center gap-1.5 truncate text-xs font-semibold ${
                    entry.defeated
                      ? "line-through text-slate-500"
                      : isTurn
                      ? "text-[#ffdf8d]"
                      : "text-[#f8eaca]"
                  }`}
                >
                  {entry.hidden && (
                    <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#e6c48b]" aria-label="Скрытый участник" />
                  )}
                  <span className="truncate">{entry.name}</span>
                </div>
                {hpInfo && (
                  <div
                    className={`text-[11px] font-mono tabular-nums ${
                      hpInfo.exact ? "text-[#6bd597]" : "text-[#e6c48b]/85"
                    }`}
                  >
                    {hpInfo.text}
                  </div>
                )}
              </div>

              {isDm && (
                <div className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() =>
                      void upsertEncounterEntry({ ...entry, hidden: !entry.hidden })
                    }
                    className={`rounded p-1 hover:bg-slate-800 ${
                      entry.hidden ? "text-amber-400" : "text-slate-500"
                    }`}
                    title="Скрыть от игроков"
                  >
                    {entry.hidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void upsertEncounterEntry({ ...entry, defeated: !entry.defeated })
                    }
                    className={`rounded p-1 hover:bg-slate-800 ${
                      entry.defeated ? "text-red-400" : "text-slate-500"
                    }`}
                    title="Повержен"
                  >
                    <Skull className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeEncounterEntry(entry.id)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-red-300"
                    title="Убрать из боя"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isDm && (
        <div className="border-t border-slate-800 px-3 py-2 text-[10px] text-slate-500">
          Клик по строке — фокус на токене • <kbd className="text-slate-300">Shift+Space</kbd> — след. ход
        </div>
      )}
    </div>
  );
}
