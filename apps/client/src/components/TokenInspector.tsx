import { useState } from "react";
import { BookOpen, Eye, EyeOff, Flame, RotateCcw, Sparkles, Swords, Trash2, X } from "lucide-react";
import { DND_CONDITIONS } from "@vtt/shared";
import { useVttStore } from "../store";

type InspectorTab = "main" | "conditions" | "vision";

export function TokenInspector() {
  const {
    me,
    users,
    activeScene,
    tokens,
    actors,
    encounter,
    selectedTokenId,
    setSelectedTokenId,
    setOpenActorId,
    setRightTab,
    updateToken,
    damageToken,
    deleteToken,
    upsertEncounterEntry,
  } = useVttStore();

  const [tab, setTab] = useState<InspectorTab>("main");
  const [deltaInput, setDeltaInput] = useState("");

  const token = tokens.find((t) => t.id === selectedTokenId);
  if (!token) return null;

  const isDm = me?.role === "dm";
  const linkedActor = token.actorId ? actors.find((a) => a.id === token.actorId) : null;
  const inCombat = encounter?.entries.some((e) => e.tokenId === token.id) ?? false;

  if (!isDm && !linkedActor) return null;

  const applyCustomDelta = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number.parseInt(deltaInput, 10);
    if (Number.isNaN(val) || val === 0) return;
    setDeltaInput("");
    await damageToken(token.id, val);
  };

  const toggleCondition = (condId: string) => {
    const exists = token.conditions.includes(condId);
    const next = exists ? token.conditions.filter((c) => c !== condId) : [...token.conditions, condId];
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

  const moveDist = activeScene ? Number((token.moveUsedCells * activeScene.cellDistance).toFixed(1)) : 0;

  return (
    <div className="vtt-glass vtt-pop absolute bottom-14 left-1/2 -translate-x-1/2 z-20 w-[min(92vw,440px)] rounded-2xl p-3 space-y-2.5">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-4 w-4 rounded-full shrink-0 ring-2 ring-amber-400/60"
            style={{ backgroundColor: token.color }}
          />
          <span className="text-sm font-bold text-slate-50 truncate">{token.name}</span>
          {token.hpCurrent !== null && token.hpMax !== null && (
            <span className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              {token.hpCurrent}/{token.hpMax} HP
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {linkedActor && (
            <button
              type="button"
              onClick={() => setOpenActorId(linkedActor.id)}
              className="flex items-center gap-1 rounded-lg bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25"
              title="Открыть лист персонажа"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Лист
            </button>
          )}
          {isDm && !inCombat && (
            <button
              type="button"
              onClick={() => void handleAddToCombat()}
              className="flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/25"
              title="Добавить в бой"
            >
              <Swords className="h-3.5 w-3.5" />
              В бой
            </button>
          )}
          <button
            type="button"
            onClick={() => setSelectedTokenId(null)}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isDm && (
        <>
          {/* Compact tabs */}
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
                className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-medium transition ${
                  tab === id
                    ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40"
                    : "text-slate-400 hover:bg-white/5 hover:text-slate-200"
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            ))}
          </div>

          {tab === "main" && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5">
                {[-10, -5, -1, 1, 5, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => void damageToken(token.id, d)}
                    className={`flex-1 rounded-lg py-1 text-[11px] font-semibold transition ${
                      d < 0
                        ? "bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/25"
                        : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/25"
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
                    placeholder="Урон/хил (напр. -12)"
                    className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-white/10 bg-white/10 px-2.5 text-xs font-medium text-slate-100 hover:bg-white/15"
                  >
                    OK
                  </button>
                </form>

                {encounter?.active && (
                  <button
                    type="button"
                    onClick={() => void updateToken({ id: token.id, moveUsedCells: 0 })}
                    className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-amber-200 hover:bg-white/10"
                    title="Сбросить пройденную дистанцию"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {moveDist} {activeScene?.gridUnit}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void updateToken({ id: token.id, hidden: !token.hidden })}
                  className={`rounded-lg border p-1.5 transition ${
                    token.hidden
                      ? "border-amber-400/50 bg-amber-500/20 text-amber-300"
                      : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                  title={token.hidden ? "Показать игрокам" : "Скрыть от игроков"}
                >
                  {token.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => void deleteToken(token.id)}
                  className="rounded-lg border border-red-500/25 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/20"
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
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? "text-slate-950 border-white/60 shadow"
                        : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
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
              <div className="grid grid-cols-4 gap-1.5">
                <label className="text-slate-400">
                  Зрение
                  <input
                    type="number"
                    min={0}
                    value={token.visionRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, visionRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-lg border border-white/10 bg-slate-950/70 px-1.5 py-1 text-xs text-slate-100"
                  />
                </label>
                <label className="text-slate-400">
                  Тёмное
                  <input
                    type="number"
                    min={0}
                    value={token.darkvisionRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, darkvisionRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-lg border border-white/10 bg-slate-950/70 px-1.5 py-1 text-xs text-slate-100"
                  />
                </label>
                <label className="text-slate-400">
                  Яркий
                  <input
                    type="number"
                    min={0}
                    value={token.lightBrightRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, lightBrightRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-lg border border-white/10 bg-slate-950/70 px-1.5 py-1 text-xs text-amber-200"
                  />
                </label>
                <label className="text-slate-400">
                  Тусклый
                  <input
                    type="number"
                    min={0}
                    value={token.lightDimRange}
                    onChange={(e) =>
                      void updateToken({ id: token.id, lightDimRange: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="mt-0.5 w-full rounded-lg border border-white/10 bg-slate-950/70 px-1.5 py-1 text-xs text-amber-200"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={token.barMode}
                  onChange={(e) =>
                    void updateToken({ id: token.id, barMode: e.target.value as typeof token.barMode })
                  }
                  className="flex-1 rounded-lg border border-white/10 bg-slate-950/70 px-2 py-1 text-xs text-slate-200"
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
                  className="h-7 w-10 cursor-pointer rounded-lg border border-white/10 bg-slate-950"
                  title="Цвет света"
                />
              </div>

              {users.filter((u) => u.role === "player").length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-slate-500 mr-1">Двигают:</span>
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
                          className={`rounded-md border px-2 py-0.5 text-[10px] ${
                            checked
                              ? "border-sky-400 bg-sky-500/20 text-sky-200"
                              : "border-white/10 bg-white/5 text-slate-400"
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
    </div>
  );
}
