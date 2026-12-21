import { useEffect, useState } from "react";
import { Dices, FileDown, Plus, Trash2, X } from "lucide-react";
import {
  ABILITY_LABELS,
  DND_SKILLS,
  abilityModifier,
  actorInitiativeModifier,
  formatSigned,
  saveModifier,
  skillModifier,
  type AbilityKey,
  type Actor,
  type ActorStats,
  type SkillProfLevel,
} from "@vtt/shared";
import { useVttStore } from "../store";

type SheetTab = "main" | "actions" | "spells" | "inventory";

const ABILITIES: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];

function rollFormula(baseLabel: string, mod: number) {
  return mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
}

export function CharacterSheetModal() {
  const {
    me,
    users,
    actors,
    tokens,
    selectedTokenId,
    openActorId,
    setOpenActorId,
    updateActor,
    rollDice,
    restActor,
    attackTarget,
    setRightTab,
  } = useVttStore();

  const actor = actors.find((a) => a.id === openActorId) ?? null;
  const targetToken = tokens.find((t) => t.id === selectedTokenId) ?? null;
  const [tab, setTab] = useState<SheetTab>("main");
  const [atkMode, setAtkMode] = useState<"normal" | "adv" | "dis">("normal");
  const [draftName, setDraftName] = useState("");
  const [draftStats, setDraftStats] = useState<ActorStats | null>(null);

  useEffect(() => {
    if (actor) {
      setDraftName(actor.name);
      setDraftStats(actor.stats);
    } else {
      setDraftStats(null);
    }
  }, [actor?.id, actor?.updatedAt]);

  if (!actor || !draftStats) return null;

  const isDm = me?.role === "dm";
  const canEdit = isDm || (!actor.isTemplate && actor.ownerUserId === me?.id);

  const commit = (nextStats: ActorStats, nextName = draftName) => {
    setDraftStats(nextStats);
    void updateActor({ id: actor.id, name: nextName.trim() || actor.name, stats: nextStats });
  };

  const quickRoll = (formula: string, label: string) => {
    void rollDice(formula, `${actor.name}: ${label}`);
    setRightTab("chat");
  };

  const cycleSkillProf = (key: string) => {
    if (!canEdit) return;
    const cur = draftStats.skills[key] ?? "none";
    const next: SkillProfLevel = cur === "none" ? "prof" : cur === "prof" ? "expertise" : "none";
    commit({ ...draftStats, skills: { ...draftStats.skills, [key]: next } });
  };

  const handleExport = () => {
    const blob = new Blob(
      [JSON.stringify({ name: draftName, kind: actor.kind, isTemplate: actor.isTemplate, stats: draftStats }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draftName.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const initMod = actorInitiativeModifier(draftStats);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={() => setOpenActorId(null)}
    >
      <div
        className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950/60 px-5 py-3.5">
          <div className="min-w-52 flex-1">
            <input
              type="text"
              value={draftName}
              disabled={!canEdit}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => commit(draftStats, draftName)}
              className="w-full bg-transparent text-lg font-bold text-slate-50 focus:outline-none disabled:opacity-90"
            />
            <input
              type="text"
              value={draftStats.subtitle}
              disabled={!canEdit}
              placeholder="Раса, класс, уровень / тип монстра"
              onChange={(e) => setDraftStats({ ...draftStats, subtitle: e.target.value })}
              onBlur={() => commit(draftStats)}
              className="w-full bg-transparent text-xs text-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {canEdit && !actor.isTemplate && (
              <>
                <button
                  type="button"
                  onClick={() => void restActor(actor.id, "short", 1)}
                  className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                  title="Короткий отдых (тратит 1 кость хитов)"
                >
                  Кор. отдых
                </button>
                <button
                  type="button"
                  onClick={() => void restActor(actor.id, "long")}
                  className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20"
                  title="Длинный отдых (восстанавливает HP, ячейки и ½ костей хитов)"
                >
                  Дл. отдых
                </button>
              </>
            )}
            {isDm && !actor.isTemplate && (
              <select
                value={actor.ownerUserId ?? ""}
                onChange={(e) =>
                  void updateActor({
                    id: actor.id,
                    ownerUserId: e.target.value || null,
                  })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                title="Владелец листа"
              >
                <option value="">Без владельца</option>
                {users
                  .filter((u) => u.role === "player")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleExport}
              className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
              title="Экспорт в JSON"
            >
              <FileDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setOpenActorId(null)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Core combat strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 border-b border-slate-800 bg-slate-900/80 px-5 py-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500">
              КД {draftStats.acBonus !== 0 ? `(${draftStats.ac + draftStats.acBonus})` : ""}
            </div>
            <div className="flex items-center justify-center gap-1">
              <input
                type="number"
                disabled={!canEdit}
                value={draftStats.ac}
                onChange={(e) =>
                  commit({ ...draftStats, ac: Number.parseInt(e.target.value, 10) || 0 })
                }
                className="w-11 bg-transparent text-right text-lg font-bold text-slate-100 focus:outline-none"
              />
              <input
                type="number"
                disabled={!canEdit}
                value={draftStats.acBonus}
                title="Бонус КД (эффекты/предметы)"
                onChange={(e) =>
                  commit({ ...draftStats, acBonus: Number.parseInt(e.target.value, 10) || 0 })
                }
                className="w-9 rounded bg-slate-900 text-center text-[11px] text-amber-300 focus:outline-none"
              />
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500">Скорость</div>
            <input
              type="number"
              disabled={!canEdit}
              value={draftStats.speed}
              onChange={(e) =>
                commit({ ...draftStats, speed: Number.parseInt(e.target.value, 10) || 0 })
              }
              className="w-full bg-transparent text-center text-lg font-bold text-slate-100 focus:outline-none"
            />
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-center">
            <div className="text-[10px] uppercase text-slate-500">БМ (Prof)</div>
            <input
              type="number"
              disabled={!canEdit}
              value={draftStats.proficiencyBonus}
              onChange={(e) =>
                commit({
                  ...draftStats,
                  proficiencyBonus: Number.parseInt(e.target.value, 10) || 0,
                })
              }
              className="w-full bg-transparent text-center text-lg font-bold text-amber-300 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => quickRoll(rollFormula("Инициатива", initMod), "Инициатива")}
            className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-center hover:border-amber-500/60 transition"
            title="Бросить инициативу"
          >
            <div className="text-[10px] uppercase text-slate-500 flex items-center justify-center gap-1">
              <Dices className="h-3 w-3 text-amber-400" />
              Инициатива
            </div>
            <div className="text-lg font-bold text-slate-100">{formatSigned(initMod)}</div>
          </button>
          <div className="col-span-2 rounded-xl border border-slate-800 bg-slate-950/60 p-2 flex items-center justify-around">
            <div className="text-center">
              <div className="text-[10px] uppercase text-slate-500">HP</div>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  disabled={!canEdit}
                  value={draftStats.hp.current}
                  onChange={(e) =>
                    commit({
                      ...draftStats,
                      hp: { ...draftStats.hp, current: Number.parseInt(e.target.value, 10) || 0 },
                    })
                  }
                  className="w-12 bg-transparent text-right text-lg font-bold text-emerald-300 focus:outline-none"
                />
                <span className="text-slate-500">/</span>
                <input
                  type="number"
                  disabled={!canEdit}
                  value={draftStats.hp.max}
                  onChange={(e) =>
                    commit({
                      ...draftStats,
                      hp: {
                        ...draftStats.hp,
                        max: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                      },
                    })
                  }
                  className="w-12 bg-transparent text-left text-lg font-bold text-slate-200 focus:outline-none"
                />
              </div>
            </div>
            <div className="text-center border-l border-slate-800 pl-3">
              <div className="text-[10px] uppercase text-slate-500">Врем.</div>
              <input
                type="number"
                disabled={!canEdit}
                value={draftStats.hp.temp}
                onChange={(e) =>
                  commit({
                    ...draftStats,
                    hp: { ...draftStats.hp, temp: Math.max(0, Number.parseInt(e.target.value, 10) || 0) },
                  })
                }
                className="w-10 bg-transparent text-center text-lg font-bold text-sky-300 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex gap-1 border-b border-slate-800 px-5 pt-2">
          {(
            [
              ["main", "Характеристики и навыки"],
              ["actions", "Атаки и действия"],
              ["spells", "Заклинания и ячейки"],
              ["inventory", "Инвентарь и заметки"],
            ] as [SheetTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-t-lg px-3.5 py-2 text-xs font-medium transition border-b-2 ${
                tab === id
                  ? "border-amber-400 text-amber-300 bg-slate-800/40"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "main" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Abilities + Saving throws + Death saves */}
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {ABILITIES.map((ab) => {
                    const score = draftStats.abilities[ab];
                    const mod = abilityModifier(score);
                    return (
                      <div
                        key={ab}
                        className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5 text-center"
                      >
                        <div className="text-[10px] font-semibold uppercase text-slate-400">
                          {ABILITY_LABELS[ab].short}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            quickRoll(rollFormula(ab, mod), `Проверка (${ABILITY_LABELS[ab].full})`)
                          }
                          className="my-0.5 w-full rounded-lg py-0.5 text-xl font-bold text-slate-50 hover:bg-amber-500/20 hover:text-amber-300 transition"
                        >
                          {formatSigned(mod)}
                        </button>
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={score}
                          onChange={(e) =>
                            commit({
                              ...draftStats,
                              abilities: {
                                ...draftStats.abilities,
                                [ab]: Math.min(30, Math.max(1, Number.parseInt(e.target.value, 10) || 10)),
                              },
                            })
                          }
                          className="w-12 rounded bg-slate-900 py-0.5 text-center text-xs text-slate-300 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Saving throws */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                    Спасброски
                  </div>
                  {ABILITIES.map((ab) => {
                    const prof = Boolean(draftStats.savingThrows[ab]);
                    const mod = saveModifier(draftStats, ab);
                    return (
                      <div key={ab} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={prof}
                          onChange={() =>
                            commit({
                              ...draftStats,
                              savingThrows: { ...draftStats.savingThrows, [ab]: !prof },
                            })
                          }
                          className="accent-amber-500"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            quickRoll(rollFormula(ab, mod), `Спасбросок (${ABILITY_LABELS[ab].full})`)
                          }
                          className="flex flex-1 items-center justify-between rounded px-1.5 py-0.5 hover:bg-slate-800 text-left"
                        >
                          <span className="text-slate-300">{ABILITY_LABELS[ab].full}</span>
                          <span className="font-mono font-semibold text-amber-300">
                            {formatSigned(mod)}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Death saves */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2 text-xs">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Спасброски от смерти
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-300">Успехи</span>
                    <div className="flex gap-1.5">
                      {[1, 2, 3].map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={!canEdit}
                          onClick={() =>
                            commit({
                              ...draftStats,
                              deathSaves: {
                                ...draftStats.deathSaves,
                                successes: draftStats.deathSaves.successes === n ? n - 1 : n,
                              },
                            })
                          }
                          className={`h-4 w-4 rounded-full border ${
                            draftStats.deathSaves.successes >= n
                              ? "border-emerald-400 bg-emerald-500"
                              : "border-slate-600 bg-slate-900"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-red-300">Провалы</span>
                    <div className="flex gap-1.5">
                      {[1, 2, 3].map((n) => (
                        <button
                          key={n}
                          type="button"
                          disabled={!canEdit}
                          onClick={() =>
                            commit({
                              ...draftStats,
                              deathSaves: {
                                ...draftStats.deathSaves,
                                failures: draftStats.deathSaves.failures === n ? n - 1 : n,
                              },
                            })
                          }
                          className={`h-4 w-4 rounded-full border ${
                            draftStats.deathSaves.failures >= n
                              ? "border-red-400 bg-red-500"
                              : "border-slate-600 bg-slate-900"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 18 D&D 5e Skills */}
              <div className="md:col-span-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Навыки (клик по кружку: нет → владение → компетентность)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                  {DND_SKILLS.map((sk) => {
                    const prof = draftStats.skills[sk.key] ?? "none";
                    const mod = skillModifier(draftStats, sk.key);
                    return (
                      <div key={sk.key} className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => cycleSkillProf(sk.key)}
                          className={`h-3.5 w-3.5 shrink-0 rounded-full border transition ${
                            prof === "expertise"
                              ? "border-amber-300 bg-amber-400 ring-2 ring-amber-500/40"
                              : prof === "prof"
                              ? "border-amber-400 bg-amber-500/70"
                              : "border-slate-600 bg-slate-900"
                          }`}
                          title={prof}
                        />
                        <button
                          type="button"
                          onClick={() => quickRoll(rollFormula(sk.key, mod), sk.label)}
                          className="flex flex-1 items-center justify-between rounded px-1.5 py-0.5 hover:bg-slate-800 text-left"
                        >
                          <span className="text-slate-200">
                            {sk.label}{" "}
                            <span className="text-[10px] text-slate-500">
                              ({ABILITY_LABELS[sk.ability].short})
                            </span>
                          </span>
                          <span className="font-mono font-semibold text-amber-300">
                            {formatSigned(mod)}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "actions" && (
            <div className="space-y-3">
              {canEdit && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      commit({
                        ...draftStats,
                        actions: [
                          ...draftStats.actions,
                          {
                            id: `act_${Date.now()}`,
                            name: "Новая атака",
                            attackBonus: 4,
                            damageFormula: "1d6+2",
                            damageType: "колющий",
                            range: "5 фт.",
                            description: "",
                          },
                        ],
                      })
                    }
                    className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Добавить атаку / действие
                  </button>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400">
                      Цель:{" "}
                      <span className={targetToken ? "font-semibold text-sky-300" : "text-slate-500"}>
                        {targetToken ? targetToken.name : "выбери токен на карте"}
                      </span>
                    </span>
                    <select
                      value={atkMode}
                      onChange={(e) => setAtkMode(e.target.value as typeof atkMode)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="normal">Обычно</option>
                      <option value="adv">Преимущество</option>
                      <option value="dis">Помеха</option>
                    </select>
                  </div>
                </div>
              )}

              {draftStats.actions.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                  Действий пока нет.
                </div>
              )}

              <div className="space-y-2.5">
                {draftStats.actions.map((act, idx) => {
                  const updateAction = (patch: Partial<typeof act>) => {
                    const next = draftStats.actions.map((a, i) => (i === idx ? { ...a, ...patch } : a));
                    commit({ ...draftStats, actions: next });
                  };
                  return (
                    <div
                      key={act.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.name}
                          onChange={(e) => updateAction({ name: e.target.value })}
                          className="min-w-36 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-100"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.range}
                          placeholder="Дистанция"
                          onChange={(e) => updateAction({ range: e.target.value })}
                          className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-300"
                        />
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-slate-500">Атака</span>
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={act.attackBonus ?? ""}
                            placeholder="—"
                            onChange={(e) =>
                              updateAction({
                                attackBonus: e.target.value === "" ? null : Number.parseInt(e.target.value, 10) || 0,
                              })
                            }
                            className="w-14 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-amber-300"
                          />
                        </div>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.damageFormula}
                          placeholder="1d8+3"
                          onChange={(e) => updateAction({ damageFormula: e.target.value })}
                          className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-mono text-red-300"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.damageType}
                          placeholder="Тип урона"
                          onChange={(e) => updateAction({ damageType: e.target.value })}
                          className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-300"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              commit({
                                ...draftStats,
                                actions: draftStats.actions.filter((_, i) => i !== idx),
                              })
                            }
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {act.attackBonus !== null && (
                          <button
                            type="button"
                            onClick={() =>
                              quickRoll(
                                rollFormula(act.name, act.attackBonus!),
                                `${act.name} (попадание)`
                              )
                            }
                            className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
                          >
                            <Dices className="h-3.5 w-3.5" />
                            Попадание {formatSigned(act.attackBonus)}
                          </button>
                        )}
                        {act.attackBonus !== null && targetToken && canEdit && (
                          <button
                            type="button"
                            onClick={() => void attackTarget(actor.id, act.id, targetToken.id, atkMode)}
                            className="flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                          >
                            ⚔ Атаковать {targetToken.name}
                          </button>
                        )}
                        {act.damageFormula.trim() && (
                          <button
                            type="button"
                            onClick={() =>
                              quickRoll(
                                act.damageFormula,
                                `${act.name} (урон${act.damageType ? `: ${act.damageType}` : ""})`
                              )
                            }
                            className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-xs font-medium text-red-300 hover:bg-red-500/25"
                          >
                            <Dices className="h-3.5 w-3.5" />
                            Урон {act.damageFormula}
                          </button>
                        )}
                      </div>

                      <textarea
                        disabled={!canEdit}
                        rows={2}
                        value={act.description}
                        placeholder="Описание / свойства..."
                        onChange={(e) => setDraftStats({
                          ...draftStats,
                          actions: draftStats.actions.map((a, i) =>
                            i === idx ? { ...a, description: e.target.value } : a
                          ),
                        })}
                        onBlur={() => commit(draftStats)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "spells" && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
                {Array.from({ length: 9 }, (_, i) => String(i + 1)).map((lvl) => {
                  const slot = draftStats.spellSlots[lvl] ?? { current: 0, max: 0 };
                  return (
                    <div
                      key={lvl}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-center"
                    >
                      <div className="text-[10px] text-slate-500 mb-1">{lvl} ур.</div>
                      <div className="flex items-center justify-center gap-0.5 text-xs font-mono">
                        <input
                          type="number"
                          min={0}
                          disabled={!canEdit}
                          value={slot.current}
                          onChange={(e) =>
                            commit({
                              ...draftStats,
                              spellSlots: {
                                ...draftStats.spellSlots,
                                [lvl]: { ...slot, current: Math.max(0, Number.parseInt(e.target.value, 10) || 0) },
                              },
                            })
                          }
                          className="w-7 bg-transparent text-right text-sky-300 font-bold focus:outline-none"
                        />
                        <span className="text-slate-600">/</span>
                        <input
                          type="number"
                          min={0}
                          disabled={!canEdit}
                          value={slot.max}
                          onChange={(e) =>
                            commit({
                              ...draftStats,
                              spellSlots: {
                                ...draftStats.spellSlots,
                                [lvl]: { ...slot, max: Math.max(0, Number.parseInt(e.target.value, 10) || 0) },
                              },
                            })
                          }
                          className="w-7 bg-transparent text-left text-slate-300 focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Список заклинаний и заметки по магии
                </div>
                <textarea
                  disabled={!canEdit}
                  rows={12}
                  value={draftStats.spellsText}
                  onChange={(e) => setDraftStats({ ...draftStats, spellsText: e.target.value })}
                  onBlur={() => commit(draftStats)}
                  placeholder="Заговоры, 1 круг, 2 круг..."
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {tab === "inventory" && (
            <div className="space-y-4">
              {/* Coins */}
              <div className="grid grid-cols-5 gap-2">
                {(
                  [
                    ["cp", "ММ"],
                    ["sp", "СМ"],
                    ["ep", "ЭМ"],
                    ["gp", "ЗМ"],
                    ["pp", "ПМ"],
                  ] as [keyof ActorStats["coins"], string][]
                ).map(([k, lbl]) => (
                  <div
                    key={k}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 text-center"
                  >
                    <div className="text-[10px] text-slate-500">{lbl}</div>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={draftStats.coins[k]}
                      onChange={(e) =>
                        commit({
                          ...draftStats,
                          coins: { ...draftStats.coins, [k]: Math.max(0, Number.parseInt(e.target.value, 10) || 0) },
                        })
                      }
                      className="w-full bg-transparent text-center font-mono text-sm font-bold text-amber-300 focus:outline-none"
                    />
                  </div>
                ))}
              </div>

              {/* Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Снаряжение
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        commit({
                          ...draftStats,
                          inventory: [
                            ...draftStats.inventory,
                            { id: `it_${Date.now()}`, name: "Предмет", quantity: 1, weight: 0, notes: "" },
                          ],
                        })
                      }
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                    >
                      <Plus className="h-3 w-3" />
                      Добавить
                    </button>
                  )}
                </div>
                {draftStats.inventory.map((it, idx) => {
                  const updateItem = (patch: Partial<typeof it>) =>
                    commit({
                      ...draftStats,
                      inventory: draftStats.inventory.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                    });
                  return (
                    <div key={it.id} className="flex items-center gap-1.5 text-xs">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={it.name}
                        onChange={(e) => updateItem({ name: e.target.value })}
                        className="flex-1 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-slate-100"
                      />
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        value={it.quantity}
                        onChange={(e) => updateItem({ quantity: Number.parseInt(e.target.value, 10) || 0 })}
                        className="w-14 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1 text-center font-mono text-slate-200"
                        title="Кол-во"
                      />
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        disabled={!canEdit}
                        value={it.weight}
                        onChange={(e) => updateItem({ weight: Number.parseFloat(e.target.value) || 0 })}
                        className="w-14 rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-1 text-center font-mono text-slate-400"
                        title="Вес (фнт.)"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            commit({
                              ...draftStats,
                              inventory: draftStats.inventory.filter((_, i) => i !== idx),
                            })
                          }
                          className="rounded p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Hit dice & Damage defenses */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
                <div>
                  <div className="text-[10px] uppercase text-slate-500 mb-1">Кости хитов</div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={draftStats.hitDice.current}
                      onChange={(e) =>
                        commit({
                          ...draftStats,
                          hitDice: { ...draftStats.hitDice, current: Math.max(0, Number.parseInt(e.target.value, 10) || 0) },
                        })
                      }
                      className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-center font-mono text-slate-100"
                    />
                    <span className="text-slate-500">/</span>
                    <input
                      type="number"
                      min={1}
                      disabled={!canEdit}
                      value={draftStats.hitDice.max}
                      onChange={(e) =>
                        commit({
                          ...draftStats,
                          hitDice: { ...draftStats.hitDice, max: Math.max(1, Number.parseInt(e.target.value, 10) || 1) },
                        })
                      }
                      className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-center font-mono text-slate-100"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draftStats.hitDice.die}
                      onChange={(e) =>
                        commit({
                          ...draftStats,
                          hitDice: { ...draftStats.hitDice, die: e.target.value },
                        })
                      }
                      className="w-14 rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-center font-mono text-amber-300"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    disabled={!canEdit}
                    defaultValue={draftStats.damageResistances.join(", ")}
                    placeholder="Сопротивления (напр. огненный, холод)"
                    onBlur={(e) =>
                      commit({
                        ...draftStats,
                        damageResistances: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    defaultValue={draftStats.damageImmunities.join(", ")}
                    placeholder="Иммунитеты (напр. яд, психический)"
                    onBlur={(e) =>
                      commit({
                        ...draftStats,
                        damageImmunities: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    defaultValue={draftStats.damageVulnerabilities.join(", ")}
                    placeholder="Уязвимости (напр. дробящий)"
                    onBlur={(e) =>
                      commit({
                        ...draftStats,
                        damageVulnerabilities: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                  />
                </div>
              </div>

              {/* Notes */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                  Заметки персонажа
                </div>
                <textarea
                  disabled={!canEdit}
                  rows={5}
                  value={draftStats.notes}
                  onChange={(e) => setDraftStats({ ...draftStats, notes: e.target.value })}
                  onBlur={() => commit(draftStats)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {isDm && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 mb-1">
                    Секретные заметки ДМа (не видны игрокам)
                  </div>
                  <textarea
                    rows={4}
                    value={draftStats.gmNotes}
                    onChange={(e) => setDraftStats({ ...draftStats, gmNotes: e.target.value })}
                    onBlur={() => commit(draftStats)}
                    className="w-full rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-100 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Re-export type guard helper if needed later
export type { Actor };
