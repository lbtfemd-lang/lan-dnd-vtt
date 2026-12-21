import { useState } from "react";
import { BookOpen, Eye, EyeOff, RotateCcw, Swords, Trash2, X } from "lucide-react";
import { DND_CONDITIONS } from "@vtt/shared";
import { useVttStore } from "../store";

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
  const [deltaInput, setDeltaInput] = useState("");

  const token = tokens.find((t) => t.id === selectedTokenId);
  if (!token) return null;

  const isDm = me?.role === "dm";
  const linkedActor = token.actorId ? actors.find((a) => a.id === token.actorId) : null;
  const inCombat = encounter?.entries.some((e) => e.tokenId === token.id) ?? false;

  // Players only see inspector if they have a linked sheet or movement counter to inspect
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
    <div className="absolute top-3 left-3 z-20 w-72 rounded-2xl border border-slate-700/80 bg-slate-900/95 p-3 shadow-2xl backdrop-blur space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-3.5 w-3.5 rounded-full shrink-0 border border-white/40"
            style={{ backgroundColor: token.color }}
          />
          <span className="text-sm font-semibold text-slate-100 truncate">{token.name}</span>
        </div>
        <button
          type="button"
          onClick={() => setSelectedTokenId(null)}
          className="text-slate-400 hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Quick actions: sheet / combat */}
      <div className="flex gap-1.5">
        {linkedActor && (
          <button
            type="button"
            onClick={() => setOpenActorId(linkedActor.id)}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
          >
            <BookOpen className="h-3.5 w-3.5" />
            Лист
          </button>
        )}
        {isDm && !inCombat && (
          <button
            type="button"
            onClick={() => void handleAddToCombat()}
            className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
          >
            <Swords className="h-3.5 w-3.5" />
            В бой
          </button>
        )}
      </div>

      {isDm && (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>HP</span>
              <span className="font-mono font-semibold">
                {token.hpCurrent ?? "—"} / {token.hpMax ?? "—"}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[-5, -1, 1, 5].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => void damageToken(token.id, d)}
                  className={`rounded-lg py-1 text-xs font-semibold transition ${
                    d < 0
                      ? "bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/30"
                      : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/30"
                  }`}
                >
                  {d > 0 ? `+${d}` : d}
                </button>
              ))}
            </div>
            <form onSubmit={applyCustomDelta} className="flex gap-1">
              <input
                type="text"
                value={deltaInput}
                onChange={(e) => setDeltaInput(e.target.value)}
                placeholder="-12 или +8"
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-800 border border-slate-700 px-2.5 text-xs text-slate-200 hover:bg-slate-700"
              >
                OK
              </button>
            </form>
          </div>

          {encounter?.active && (
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-xs">
              <span className="text-slate-400">
                Пройдено: <span className="font-mono text-amber-300">{moveDist} {activeScene?.gridUnit}</span>
              </span>
              <button
                type="button"
                onClick={() => void updateToken({ id: token.id, moveUsedCells: 0 })}
                className="text-slate-400 hover:text-slate-100"
                title="Сбросить дистанцию"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Conditions grid */}
          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Состояния
            </div>
            <div className="flex flex-wrap gap-1">
              {DND_CONDITIONS.map((c) => {
                const active = token.conditions.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCondition(c.id)}
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition ${
                      active
                        ? "text-slate-950 border-white/60"
                        : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200"
                    }`}
                    style={active ? { backgroundColor: c.color } : undefined}
                    title={c.label}
                  >
                    {c.short}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vision & Light */}
          <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-slate-950/50 p-2 text-[10px]">
            <label className="text-slate-400">
              Зрение ({activeScene?.gridUnit ?? "ft"})
              <input
                type="number"
                min={0}
                value={token.visionRange}
                onChange={(e) =>
                  void updateToken({ id: token.id, visionRange: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              Тёмное ({activeScene?.gridUnit ?? "ft"})
              <input
                type="number"
                min={0}
                value={token.darkvisionRange}
                onChange={(e) =>
                  void updateToken({ id: token.id, darkvisionRange: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-100"
              />
            </label>
            <label className="text-slate-400">
              Яркий свет
              <input
                type="number"
                min={0}
                value={token.lightBrightRange}
                onChange={(e) =>
                  void updateToken({ id: token.id, lightBrightRange: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-amber-200"
              />
            </label>
            <label className="text-slate-400">
              Тусклый свет
              <input
                type="number"
                min={0}
                value={token.lightDimRange}
                onChange={(e) =>
                  void updateToken({ id: token.id, lightDimRange: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-amber-200"
              />
            </label>
            <label className="col-span-2 flex items-center justify-between text-slate-400">
              <span>Цвет света / токена</span>
              <input
                type="color"
                value={token.lightColor}
                onChange={(e) => void updateToken({ id: token.id, lightColor: e.target.value })}
                className="h-5 w-10 cursor-pointer rounded border border-slate-700 bg-slate-900"
              />
            </label>
          </div>

          {/* Bar mode & ownership */}
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-950/50 p-2 text-[10px]">
            <label className="block text-slate-400">
              Видимость HP для игроков
              <select
                value={token.barMode}
                onChange={(e) =>
                  void updateToken({
                    id: token.id,
                    barMode: e.target.value as typeof token.barMode,
                  })
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-xs text-slate-100"
              >
                <option value="none">Скрыто</option>
                <option value="public_bar">Статус (здоров/ранен)</option>
                <option value="public_exact">Точные цифры</option>
                <option value="owner">Только владелец</option>
              </select>
            </label>
            {users.filter((u) => u.role === "player").length > 0 && (
              <div>
                <div className="text-slate-400 mb-1">Кто может двигать (пусто = все)</div>
                <div className="flex flex-wrap gap-1">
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
                          className={`rounded border px-1.5 py-0.5 text-[10px] ${
                            checked
                              ? "border-sky-400 bg-sky-500/20 text-sky-200"
                              : "border-slate-700 bg-slate-900 text-slate-400"
                          }`}
                        >
                          {u.name}
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-1.5 pt-1 border-t border-slate-800">
            <button
              type="button"
              onClick={() => void updateToken({ id: token.id, hidden: !token.hidden })}
              className={`flex flex-1 items-center justify-center gap-1 rounded-lg border py-1.5 text-xs transition ${
                token.hidden
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {token.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              {token.hidden ? "Показать" : "Скрыть"}
            </button>
            <button
              type="button"
              onClick={() => void deleteToken(token.id)}
              className="flex items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-red-300 hover:bg-red-500/20"
              title="Удалить токен"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
