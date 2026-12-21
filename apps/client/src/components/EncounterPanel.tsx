import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Eye,
  EyeOff,
  Play,
  Plus,
  Skull,
  Square,
  Trash2,
} from "lucide-react";
import { useVttStore } from "../store";

export function EncounterPanel() {
  const {
    me,
    tokens,
    encounter,
    startEncounter,
    endEncounter,
    nextTurn,
    prevTurn,
    upsertEncounterEntry,
    removeEncounterEntry,
    rollAllInitiative,
    setSelectedTokenId,
    focusLocalCamera,
  } = useVttStore();

  const isDm = me?.role === "dm";
  const entries = encounter?.entries ?? [];
  const activeEntry = encounter?.active ? entries[encounter.turnIndex] : null;

  const handleAddAllTokens = async () => {
    const existingTokenIds = new Set(entries.map((e) => e.tokenId).filter(Boolean));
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
    setSelectedTokenId(tokenId);
    const tok = tokens.find((t) => t.id === tokenId);
    if (tok) focusLocalCamera(tok.x, tok.y);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header / Round controls */}
      <div className="border-b border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-200">
              {encounter?.active ? `Раунд ${encounter.round}` : "Бой не активен"}
            </div>
            {activeEntry && (
              <div className="text-[11px] text-amber-300 truncate max-w-44">
                Ход: {activeEntry.name}
              </div>
            )}
          </div>
          {isDm && (
            <div className="flex gap-1">
              {!encounter?.active ? (
                <button
                  type="button"
                  onClick={() => void startEncounter()}
                  className="flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30"
                >
                  <Play className="h-3 w-3" />
                  Начать
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void endEncounter()}
                  className="flex items-center gap-1 rounded-lg bg-red-500/15 border border-red-500/30 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/25"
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
              disabled={!encounter?.active || entries.length === 0}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
              title="Предыдущий ход"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void nextTurn()}
              disabled={!encounter?.active || entries.length === 0}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-500 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              title="Следующий ход (Shift+Space)"
            >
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
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
            >
              <Plus className="h-3 w-3" />
              Все токены
            </button>
            <button
              type="button"
              onClick={() => void rollAllInitiative()}
              disabled={entries.length === 0}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1 text-[11px] text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            >
              <Dices className="h-3 w-3" />
              Бросить всем
            </button>
          </div>
        )}
      </div>

      {/* Entry list */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
        {entries.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            {isDm
              ? "Добавь токены кнопкой «Все токены» или через инспектор токена."
              : "Список инициативы пока пуст."}
          </div>
        )}

        {entries.map((entry, idx) => {
          const isTurn = Boolean(encounter?.active && encounter.turnIndex === idx);
          const tok = entry.tokenId ? tokens.find((t) => t.id === entry.tokenId) : undefined;
          return (
            <div
              key={entry.id}
              onClick={() => handleSelectEntry(entry.tokenId)}
              className={`flex items-center gap-2 rounded-xl border p-2 transition cursor-pointer ${
                isTurn
                  ? "border-amber-400 bg-amber-500/15 shadow-sm"
                  : entry.defeated
                  ? "border-slate-800 bg-slate-950/40 opacity-50"
                  : "border-slate-800 bg-slate-950/70 hover:border-slate-700"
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
                  className="w-11 shrink-0 rounded-lg border border-amber-400/25 bg-black/40 px-1.5 py-1.5 text-center font-mono text-sm font-bold text-amber-200 transition focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400/40"
                />
              ) : (
                <div className="w-10 shrink-0 rounded-lg border border-white/10 bg-black/40 py-1.5 text-center font-mono text-sm font-bold text-amber-200">
                  {entry.initiative}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-xs font-semibold ${
                    entry.defeated ? "line-through text-slate-500" : isTurn ? "text-amber-200" : "text-slate-100"
                  }`}
                >
                  {entry.hidden ? `👁 ${entry.name}` : entry.name}
                </div>
                {tok && tok.hpCurrent !== null && tok.hpMax !== null && (
                  <div className="text-[10px] font-mono text-slate-400">
                    HP {tok.hpCurrent}/{tok.hpMax}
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
