import { useEffect, useState } from "react";
import {
  Backpack,
  BookOpen,
  Dices,
  Eye,
  FileDown,
  Flame,
  Plus,
  Shield,
  Sparkles,
  Star,
  Swords,
  Trash2,
  X,
} from "lucide-react";
import {
  ABILITY_LABELS,
  ActorStatsSchema,
  DND_CLASS_PRESETS,
  DND_SKILLS,
  abilityModifier,
  actorInitiativeModifier,
  effectiveAc,
  formatSigned,
  saveModifier,
  skillModifier,
  type AbilityKey,
  type Actor,
  type ActorStats,
  type DndClassPreset,
  type FeatureRecharge,
  type ItemCategory,
  type SkillProfLevel,
} from "@vtt/shared";
import { useVttStore } from "../store";

type SheetTab = "main" | "actions" | "features" | "spells" | "inventory";

const ABILITIES: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];

const CATEGORY_META: Record<ItemCategory, { label: string; color: string }> = {
  weapon: { label: "Оружие", color: "bg-red-500/15 text-red-300 border-red-500/30" },
  armor: { label: "Доспех", color: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  potion: { label: "Зелье", color: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  gear: { label: "Снаряжение", color: "bg-slate-500/15 text-slate-300 border-slate-500/30" },
  magic: { label: "Магия", color: "bg-purple-500/15 text-purple-300 border-purple-500/30" },
};

const RECHARGE_META: Record<FeatureRecharge, string> = {
  none: "Пассивное",
  short: "Кор. отдых",
  long: "Дл. отдых",
};

function rollFormula(mod: number) {
  return mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
}

function normalizeStats(raw: unknown): ActorStats {
  const res = ActorStatsSchema.safeParse(raw ?? {});
  if (res.success) return res.data;
  return ActorStatsSchema.parse({});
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
    showToast,
  } = useVttStore();

  const actor = actors.find((a) => a.id === openActorId) ?? null;
  const targetToken = tokens.find((t) => t.id === selectedTokenId) ?? null;
  const [tab, setTab] = useState<SheetTab>("main");
  const [atkMode, setAtkMode] = useState<"normal" | "adv" | "dis">("normal");
  const [invFilter, setInvFilter] = useState<"all" | ItemCategory>("all");
  const [draftName, setDraftName] = useState("");
  const [draftStats, setDraftStats] = useState<ActorStats | null>(null);

  useEffect(() => {
    if (actor) {
      setDraftName(actor.name);
      setDraftStats(normalizeStats(actor.stats));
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

  const applyClassPreset = (preset: DndClassPreset) => {
    if (!canEdit) return;
    const nextSaves = { ...draftStats.savingThrows };
    for (const ab of preset.saves) nextSaves[ab] = true;

    const existingFeatureNames = new Set(draftStats.features.map((f) => f.name.toLowerCase()));
    const addedFeatures = preset.features
      .filter((f) => !existingFeatureNames.has(f.name.toLowerCase()))
      .map((f, i) => ({ ...f, id: `feat_${Date.now()}_${i}` }));

    const existingItemNames = new Set(draftStats.inventory.map((it) => it.name.toLowerCase()));
    const addedItems = preset.items
      .filter((it) => !existingItemNames.has(it.name.toLowerCase()))
      .map((it, i) => ({ ...it, id: `it_${Date.now()}_${i}` }));

    const nextSubtitle = [draftStats.race || "Герой", `${preset.name} ${draftStats.level} ур.`]
      .filter(Boolean)
      .join(", ");

    commit({
      ...draftStats,
      charClass: preset.name,
      subtitle: nextSubtitle,
      savingThrows: nextSaves,
      hitDice: {
        current: Math.max(draftStats.hitDice.current, draftStats.level),
        max: Math.max(draftStats.hitDice.max, draftStats.level),
        die: preset.hitDie,
      },
      features: [...draftStats.features, ...addedFeatures],
      inventory: [...draftStats.inventory, ...addedItems],
    });
    showToast("info", `Применён класс «${preset.name}»: +${addedFeatures.length} умений, +${addedItems.length} предм.`);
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
  const totalAc = effectiveAc(draftStats);
  const passivePerception = 10 + skillModifier(draftStats, "perception");
  const hpRatio = Math.max(0, Math.min(100, (draftStats.hp.current / Math.max(1, draftStats.hp.max)) * 100));
  const totalWeight = Number(
    draftStats.inventory.reduce((acc, it) => acc + it.weight * Math.max(1, it.quantity), 0).toFixed(1)
  );
  const carryCapacity = draftStats.abilities.str * 15;
  const attunedCount = draftStats.inventory.filter((it) => it.attuned).length;
  const filteredInventory =
    invFilter === "all"
      ? draftStats.inventory
      : draftStats.inventory.filter((it) => (it.category ?? "gear") === invFilter);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs"
      onClick={() => setOpenActorId(null)}
    >
      <div
        className="vtt-glass vtt-pop flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Elegant Header */}
        <div className="relative border-b border-white/10 bg-gradient-to-r from-[#1a1610] via-[#12141c] to-[#101219] px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 text-xl font-black text-amber-200 shadow-inner">
                {draftName.slice(0, 2).toUpperCase() || "?"}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftName}
                    disabled={!canEdit}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => commit(draftStats, draftName)}
                    className="min-w-0 flex-1 bg-transparent text-xl font-bold tracking-tight text-slate-50 focus:outline-none"
                  />
                  {canEdit && !actor.isTemplate && (
                    <button
                      type="button"
                      onClick={() => commit({ ...draftStats, inspiration: !draftStats.inspiration })}
                      className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        draftStats.inspiration
                          ? "border-amber-400 bg-amber-500/25 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.3)]"
                          : "border-white/10 bg-white/5 text-slate-400 hover:text-amber-200"
                      }`}
                      title="Вдохновение (Inspiration)"
                    >
                      <Star className={`h-3 w-3 ${draftStats.inspiration ? "fill-amber-300 text-amber-300" : ""}`} />
                      Вдохновение
                    </button>
                  )}
                </div>

                {/* Compact biographical chips */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <input
                    disabled={!canEdit}
                    value={draftStats.charClass}
                    placeholder="Класс"
                    onChange={(e) => setDraftStats({ ...draftStats, charClass: e.target.value })}
                    onBlur={() => commit(draftStats)}
                    className="w-24 rounded-md border border-white/10 bg-black/25 px-2 py-0.5 text-amber-200 placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                  <input
                    disabled={!canEdit}
                    value={draftStats.subclass}
                    placeholder="Архетип"
                    onChange={(e) => setDraftStats({ ...draftStats, subclass: e.target.value })}
                    onBlur={() => commit(draftStats)}
                    className="w-28 rounded-md border border-white/10 bg-black/25 px-2 py-0.5 text-slate-300 placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                  <input
                    disabled={!canEdit}
                    value={draftStats.race}
                    placeholder="Раса"
                    onChange={(e) => setDraftStats({ ...draftStats, race: e.target.value })}
                    onBlur={() => commit(draftStats)}
                    className="w-24 rounded-md border border-white/10 bg-black/25 px-2 py-0.5 text-slate-300 placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                  <input
                    disabled={!canEdit}
                    value={draftStats.background}
                    placeholder="Предыстория"
                    onChange={(e) => setDraftStats({ ...draftStats, background: e.target.value })}
                    onBlur={() => commit(draftStats)}
                    className="w-28 rounded-md border border-white/10 bg-black/25 px-2 py-0.5 text-slate-300 placeholder:text-slate-600 focus:border-amber-400/50 focus:outline-none"
                  />
                  <div className="flex items-center gap-1 rounded-md border border-white/10 bg-black/25 px-2 py-0.5">
                    <span className="text-slate-500">Ур.</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      disabled={!canEdit}
                      value={draftStats.level}
                      onChange={(e) =>
                        commit({ ...draftStats, level: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })
                      }
                      className="w-8 bg-transparent font-mono font-bold text-amber-200 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right controls */}
            <div className="flex items-center gap-1.5">
              {canEdit && !actor.isTemplate && (
                <>
                  <button
                    type="button"
                    onClick={() => void restActor(actor.id, "short", 1)}
                    className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25"
                    title="Короткий отдых (тратит 1 кость хитов + восстанавливает умения)"
                  >
                    Кор. отдых
                  </button>
                  <button
                    type="button"
                    onClick={() => void restActor(actor.id, "long")}
                    className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                    title="Длинный отдых (восстанавливает HP, ячейки, умения и ½ костей хитов)"
                  >
                    Дл. отдых
                  </button>
                </>
              )}
              {isDm && !actor.isTemplate && (
                <select
                  value={actor.ownerUserId ?? ""}
                  onChange={(e) => void updateActor({ id: actor.id, ownerUserId: e.target.value || null })}
                  className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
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
                className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10"
                title="Экспорт JSON"
              >
                <FileDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpenActorId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Stat Strip */}
          <div className="mt-3.5 grid grid-cols-3 sm:grid-cols-7 gap-2">
            <div className="rounded-xl border border-amber-400/25 bg-black/30 p-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] uppercase text-slate-400">
                <Shield className="h-3 w-3 text-amber-400" />
                КД ({totalAc})
              </div>
              <div className="flex items-center justify-center gap-1">
                <input
                  type="number"
                  disabled={!canEdit}
                  value={draftStats.ac}
                  onChange={(e) => commit({ ...draftStats, ac: Number.parseInt(e.target.value, 10) || 0 })}
                  className="w-10 bg-transparent text-right text-lg font-black text-slate-50 focus:outline-none"
                />
                <input
                  type="number"
                  disabled={!canEdit}
                  value={draftStats.acBonus}
                  title="Бонус КД (предметы/эффекты)"
                  onChange={(e) => commit({ ...draftStats, acBonus: Number.parseInt(e.target.value, 10) || 0 })}
                  className="w-8 rounded bg-white/5 text-center text-[11px] font-mono text-amber-300 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => quickRoll(rollFormula(initMod), "Инициатива")}
              className="rounded-xl border border-white/10 bg-black/30 p-2 text-center hover:border-amber-400/50 transition"
            >
              <div className="flex items-center justify-center gap-1 text-[10px] uppercase text-slate-400">
                <Dices className="h-3 w-3 text-amber-400" />
                Иниц.
              </div>
              <div className="text-lg font-black text-slate-50">{formatSigned(initMod)}</div>
            </button>

            <div className="rounded-xl border border-white/10 bg-black/30 p-2 text-center">
              <div className="text-[10px] uppercase text-slate-400">Скорость</div>
              <input
                type="number"
                disabled={!canEdit}
                value={draftStats.speed}
                onChange={(e) => commit({ ...draftStats, speed: Number.parseInt(e.target.value, 10) || 0 })}
                className="w-full bg-transparent text-center text-lg font-black text-slate-50 focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-2 text-center">
              <div className="text-[10px] uppercase text-slate-400">БМ (Prof)</div>
              <input
                type="number"
                disabled={!canEdit}
                value={draftStats.proficiencyBonus}
                onChange={(e) =>
                  commit({ ...draftStats, proficiencyBonus: Number.parseInt(e.target.value, 10) || 0 })
                }
                className="w-full bg-transparent text-center text-lg font-black text-amber-300 focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-white/10 bg-black/30 p-2 text-center">
              <div className="flex items-center justify-center gap-1 text-[10px] uppercase text-slate-400">
                <Eye className="h-3 w-3 text-slate-400" />
                Пасс. вним.
              </div>
              <div className="text-lg font-black text-slate-100">{passivePerception}</div>
            </div>

            <div className="col-span-2 sm:col-span-2 rounded-xl border border-emerald-500/25 bg-black/30 p-2 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-[10px] uppercase text-slate-400">Здоровье (HP)</span>
                <div className="flex items-center gap-1 font-mono font-bold">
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
                    className="w-10 bg-transparent text-right text-emerald-300 focus:outline-none"
                  />
                  <span className="text-slate-600">/</span>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={draftStats.hp.max}
                    onChange={(e) =>
                      commit({
                        ...draftStats,
                        hp: { ...draftStats.hp, max: Math.max(1, Number.parseInt(e.target.value, 10) || 1) },
                      })
                    }
                    className="w-10 bg-transparent text-left text-slate-200 focus:outline-none"
                  />
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={draftStats.hp.temp}
                    title="Временные HP"
                    onChange={(e) =>
                      commit({
                        ...draftStats,
                        hp: { ...draftStats.hp, temp: Math.max(0, Number.parseInt(e.target.value, 10) || 0) },
                      })
                    }
                    className="ml-1 w-8 rounded bg-sky-500/15 text-center text-[10px] text-sky-300 focus:outline-none"
                  />
                </div>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                <div
                  className={`h-full transition-all duration-300 ${
                    hpRatio > 60 ? "bg-emerald-500" : hpRatio > 25 ? "bg-amber-500" : "bg-red-500"
                  }`}
                  style={{ width: `${hpRatio}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 border-b border-white/10 bg-black/25 px-5 pt-2 overflow-x-auto">
          {(
            [
              ["main", "Основное", Shield],
              ["actions", `Атаки (${draftStats.actions.length})`, Swords],
              ["features", `Классы и умения (${draftStats.features.length})`, Sparkles],
              ["spells", "Заклинания", Flame],
              ["inventory", `Инвентарь (${draftStats.inventory.length})`, Backpack],
            ] as [SheetTab, string, typeof Shield][]
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-t-xl px-3.5 py-2 text-xs font-medium border-b-2 transition ${
                tab === id
                  ? "border-amber-400 bg-white/[0.06] text-amber-200"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === "main" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Left: Abilities + Saves + Death saves */}
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2.5">
                  {ABILITIES.map((ab) => {
                    const score = draftStats.abilities[ab];
                    const mod = abilityModifier(score);
                    return (
                      <div
                        key={ab}
                        className="rounded-2xl border border-white/10 bg-black/30 p-3 text-center hover:border-amber-400/30 transition"
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {ABILITY_LABELS[ab].full}
                        </div>
                        <button
                          type="button"
                          onClick={() => quickRoll(rollFormula(mod), `Проверка (${ABILITY_LABELS[ab].full})`)}
                          className="my-1 w-full rounded-xl py-0.5 text-2xl font-black text-amber-200 hover:bg-amber-500/15 transition"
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
                          className="w-12 rounded-lg border border-white/10 bg-slate-900 py-0.5 text-center font-mono text-xs text-slate-200 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Saving throws */}
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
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
                          onClick={() => quickRoll(rollFormula(mod), `Спасбросок (${ABILITY_LABELS[ab].full})`)}
                          className="flex flex-1 items-center justify-between rounded-lg px-2 py-1 hover:bg-white/5 text-left"
                        >
                          <span className={prof ? "text-slate-100 font-medium" : "text-slate-400"}>
                            {ABILITY_LABELS[ab].full}
                          </span>
                          <span className="font-mono font-bold text-amber-300">{formatSigned(mod)}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Hit dice & Death saves */}
                <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-3 text-xs">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                      Кости хитов
                    </div>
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
                        className="w-12 rounded-lg border border-white/10 bg-slate-900 py-1 text-center font-mono text-slate-100"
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
                        className="w-12 rounded-lg border border-white/10 bg-slate-900 py-1 text-center font-mono text-slate-100"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draftStats.hitDice.die}
                        onChange={(e) => commit({ ...draftStats, hitDice: { ...draftStats.hitDice, die: e.target.value } })}
                        className="w-16 rounded-lg border border-white/10 bg-slate-900 py-1 text-center font-mono font-bold text-amber-300"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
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
              </div>

              {/* Right: 18 Skills + Languages & Alignment */}
              <div className="lg:col-span-2 space-y-4">
                <div className="rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Навыки D&amp;D 5e (клик по точке: нет → владение → компетентность)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1">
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
                                ? "border-amber-200 bg-amber-400 ring-2 ring-amber-400/40"
                                : prof === "prof"
                                ? "border-amber-400 bg-amber-500/75"
                                : "border-slate-600 bg-slate-900"
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => quickRoll(rollFormula(mod), sk.label)}
                            className="flex flex-1 items-center justify-between rounded-lg px-2 py-1 hover:bg-white/5 text-left"
                          >
                            <span className={prof !== "none" ? "text-slate-100 font-medium" : "text-slate-400"}>
                              {sk.label}{" "}
                              <span className="text-[10px] text-slate-600">
                                ({ABILITY_LABELS[sk.ability].short})
                              </span>
                            </span>
                            <span className="font-mono font-bold text-amber-300">{formatSigned(mod)}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs">
                  <label className="text-slate-400">
                    Мировоззрение
                    <input
                      disabled={!canEdit}
                      value={draftStats.alignment}
                      placeholder="Напр. Хаотично-добрый"
                      onChange={(e) => setDraftStats({ ...draftStats, alignment: e.target.value })}
                      onBlur={() => commit(draftStats)}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-slate-200"
                    />
                  </label>
                  <label className="text-slate-400">
                    Языки и владения
                    <input
                      disabled={!canEdit}
                      value={draftStats.languages}
                      placeholder="Общий, Эльфийский"
                      onChange={(e) => setDraftStats({ ...draftStats, languages: e.target.value })}
                      onBlur={() => commit(draftStats)}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-slate-200"
                    />
                  </label>
                  <label className="text-slate-400">
                    Опыт (XP)
                    <input
                      type="number"
                      min={0}
                      disabled={!canEdit}
                      value={draftStats.xp}
                      onChange={(e) => commit({ ...draftStats, xp: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 font-mono text-amber-200"
                    />
                  </label>
                </div>

                {/* Resistances & Immunities */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs">
                  <label className="text-slate-400">
                    Сопротивления
                    <input
                      disabled={!canEdit}
                      defaultValue={draftStats.damageResistances.join(", ")}
                      placeholder="огненный, холод"
                      onBlur={(e) =>
                        commit({
                          ...draftStats,
                          damageResistances: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-200"
                    />
                  </label>
                  <label className="text-slate-400">
                    Иммунитеты
                    <input
                      disabled={!canEdit}
                      defaultValue={draftStats.damageImmunities.join(", ")}
                      placeholder="яд, психический"
                      onBlur={(e) =>
                        commit({
                          ...draftStats,
                          damageImmunities: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-200"
                    />
                  </label>
                  <label className="text-slate-400">
                    Уязвимости
                    <input
                      disabled={!canEdit}
                      defaultValue={draftStats.damageVulnerabilities.join(", ")}
                      placeholder="дробящий"
                      onBlur={(e) =>
                        commit({
                          ...draftStats,
                          damageVulnerabilities: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-[11px] text-slate-200"
                    />
                  </label>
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
                    className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Добавить атаку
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
                      className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="normal">Обычно</option>
                      <option value="adv">Преимущество</option>
                      <option value="dis">Помеха</option>
                    </select>
                  </div>
                </div>
              )}

              {draftStats.actions.length === 0 && (
                <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-500">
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
                    <div key={act.id} className="rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.name}
                          onChange={(e) => updateAction({ name: e.target.value })}
                          className="min-w-36 flex-1 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs font-bold text-slate-100"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.range}
                          placeholder="Дистанция"
                          onChange={(e) => updateAction({ range: e.target.value })}
                          className="w-24 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs text-slate-300"
                        />
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={act.attackBonus ?? ""}
                          placeholder="Б.атаки"
                          onChange={(e) =>
                            updateAction({
                              attackBonus: e.target.value === "" ? null : Number.parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className="w-16 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs font-mono text-amber-300"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.damageFormula}
                          placeholder="1d8+3"
                          onChange={(e) => updateAction({ damageFormula: e.target.value })}
                          className="w-24 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs font-mono text-red-300"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={act.damageType}
                          placeholder="Тип урона"
                          onChange={(e) => updateAction({ damageType: e.target.value })}
                          className="w-28 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-xs text-slate-300"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              commit({ ...draftStats, actions: draftStats.actions.filter((_, i) => i !== idx) })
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
                            onClick={() => quickRoll(rollFormula(act.attackBonus!), `${act.name} (попадание)`)}
                            className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/25"
                          >
                            <Dices className="h-3.5 w-3.5" />
                            Попадание {formatSigned(act.attackBonus)}
                          </button>
                        )}
                        {act.attackBonus !== null && targetToken && canEdit && (
                          <button
                            type="button"
                            onClick={() => void attackTarget(actor.id, act.id, targetToken.id, atkMode)}
                            className="flex items-center gap-1 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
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
                            className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1 text-xs font-medium text-red-200 hover:bg-red-500/25"
                          >
                            <Dices className="h-3.5 w-3.5" />
                            Урон {act.damageFormula}
                          </button>
                        )}
                      </div>

                      <textarea
                        disabled={!canEdit}
                        rows={1}
                        value={act.description}
                        placeholder="Свойства оружия / описание..."
                        onChange={(e) =>
                          setDraftStats({
                            ...draftStats,
                            actions: draftStats.actions.map((a, i) =>
                              i === idx ? { ...a, description: e.target.value } : a
                            ),
                          })
                        }
                        onBlur={() => commit(draftStats)}
                        className="w-full rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "features" && (
            <div className="space-y-5">
              {/* 12 Official SRD 5e Classes Preset Picker */}
              {canEdit && (
                <div className="rounded-2xl border border-amber-400/20 bg-amber-500/[0.04] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                    <BookOpen className="h-4 w-4" />
                    Быстрый выбор класса D&amp;D 5e (SRD)
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Клик добавит спасброски класса, кость хитов, базовые способности и стартовое снаряжение (без удаления существующего).
                  </p>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {DND_CLASS_PRESETS.map((p) => {
                      const active = draftStats.charClass.toLowerCase() === p.name.toLowerCase();
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => applyClassPreset(p)}
                          className={`rounded-xl border px-2 py-2 text-center transition ${
                            active
                              ? "border-amber-400 bg-amber-500/25 text-amber-100"
                              : "border-white/10 bg-black/30 text-slate-200 hover:border-amber-400/50 hover:bg-amber-500/10"
                          }`}
                        >
                          <div className="text-xs font-semibold">{p.name}</div>
                          <div className="font-mono text-[10px] text-slate-400">{p.hitDie}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Class / Racial Features List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Способности, черты и умения
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        commit({
                          ...draftStats,
                          features: [
                            ...draftStats.features,
                            {
                              id: `feat_${Date.now()}`,
                              name: "Новое умение",
                              source: draftStats.charClass || "Класс",
                              usesCurrent: 1,
                              usesMax: 1,
                              recharge: "short",
                              description: "",
                            },
                          ],
                        })
                      }
                      className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Добавить умение
                    </button>
                  )}
                </div>

                {draftStats.features.length === 0 && (
                  <div className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                    Выберите класс выше или добавьте умение вручную.
                  </div>
                )}

                {draftStats.features.map((feat, idx) => {
                  const updateFeat = (patch: Partial<typeof feat>) =>
                    commit({
                      ...draftStats,
                      features: draftStats.features.map((f, i) => (i === idx ? { ...f, ...patch } : f)),
                    });
                  return (
                    <div key={feat.id} className="rounded-2xl border border-white/10 bg-black/30 p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          disabled={!canEdit}
                          value={feat.name}
                          onChange={(e) => updateFeat({ name: e.target.value })}
                          className="min-w-36 flex-1 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-xs font-bold text-amber-100"
                        />
                        <input
                          disabled={!canEdit}
                          value={feat.source}
                          placeholder="Источник"
                          onChange={(e) => updateFeat({ source: e.target.value })}
                          className="w-24 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
                        />
                        <select
                          disabled={!canEdit}
                          value={feat.recharge}
                          onChange={(e) => updateFeat({ recharge: e.target.value as FeatureRecharge })}
                          className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] text-slate-300"
                        >
                          <option value="none">{RECHARGE_META.none}</option>
                          <option value="short">{RECHARGE_META.short}</option>
                          <option value="long">{RECHARGE_META.long}</option>
                        </select>
                        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] font-mono">
                          <span className="text-slate-500">Заряды:</span>
                          <input
                            type="number"
                            min={0}
                            disabled={!canEdit}
                            value={feat.usesCurrent}
                            onChange={(e) => updateFeat({ usesCurrent: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-8 bg-transparent text-right font-bold text-amber-300 focus:outline-none"
                          />
                          <span className="text-slate-600">/</span>
                          <input
                            type="number"
                            min={0}
                            disabled={!canEdit}
                            value={feat.usesMax}
                            onChange={(e) => updateFeat({ usesMax: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-8 bg-transparent text-slate-300 focus:outline-none"
                          />
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              commit({ ...draftStats, features: draftStats.features.filter((_, i) => i !== idx) })
                            }
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Clickable charge pips for quick play */}
                      {feat.usesMax > 0 && feat.usesMax <= 10 && (
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: feat.usesMax }, (_, i) => {
                            const filled = i < feat.usesCurrent;
                            return (
                              <button
                                key={i}
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                  updateFeat({
                                    usesCurrent: filled ? i : i + 1,
                                  })
                                }
                                className={`h-4 w-4 rounded-full border transition ${
                                  filled
                                    ? "border-amber-300 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.4)]"
                                    : "border-slate-600 bg-slate-900 hover:border-amber-400/50"
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}

                      <textarea
                        disabled={!canEdit}
                        rows={2}
                        value={feat.description}
                        placeholder="Описание способности..."
                        onChange={(e) =>
                          setDraftStats({
                            ...draftStats,
                            features: draftStats.features.map((f, i) =>
                              i === idx ? { ...f, description: e.target.value } : f
                            ),
                          })
                        }
                        onBlur={() => commit(draftStats)}
                        className="w-full rounded-lg border border-white/5 bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none"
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
                    <div key={lvl} className="rounded-2xl border border-white/10 bg-black/30 p-2.5 text-center space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">{lvl} круг</div>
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
                      {slot.max > 0 && slot.max <= 6 && (
                        <div className="flex flex-wrap justify-center gap-1 pt-0.5">
                          {Array.from({ length: slot.max }, (_, idx) => {
                            const active = idx < slot.current;
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={!canEdit}
                                onClick={() =>
                                  commit({
                                    ...draftStats,
                                    spellSlots: {
                                      ...draftStats.spellSlots,
                                      [lvl]: { ...slot, current: active ? idx : idx + 1 },
                                    },
                                  })
                                }
                                className={`h-3 w-3 rounded-full border transition ${
                                  active
                                    ? "border-sky-300 bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.5)]"
                                    : "border-slate-600 bg-slate-900"
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Книга заклинаний и заметки по магии
                </div>
                <textarea
                  disabled={!canEdit}
                  rows={12}
                  value={draftStats.spellsText}
                  onChange={(e) => setDraftStats({ ...draftStats, spellsText: e.target.value })}
                  onBlur={() => commit(draftStats)}
                  placeholder="Заговоры, 1 круг, 2 круг... (можно добавлять прямо из вкладки Мир → SRD 5.1)"
                  className="w-full rounded-2xl border border-white/10 bg-black/30 p-3.5 text-xs leading-relaxed text-slate-200 focus:border-amber-400/50 focus:outline-none"
                />
              </div>
            </div>
          )}

          {tab === "inventory" && (
            <div className="space-y-4">
              {/* Coins & Weight / Attunement summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="grid grid-cols-5 gap-1.5 rounded-2xl border border-white/10 bg-black/30 p-2.5">
                  {(
                    [
                      ["cp", "ММ"],
                      ["sp", "СМ"],
                      ["ep", "ЭМ"],
                      ["gp", "ЗМ"],
                      ["pp", "ПМ"],
                    ] as [keyof ActorStats["coins"], string][]
                  ).map(([k, lbl]) => (
                    <div key={k} className="text-center">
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

                <div className="flex items-center justify-around rounded-2xl border border-white/10 bg-black/30 p-2.5 text-center">
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Общий вес</div>
                    <div
                      className={`font-mono text-sm font-bold ${
                        totalWeight > carryCapacity ? "text-red-400" : "text-slate-100"
                      }`}
                    >
                      {totalWeight} / {carryCapacity} фнт.
                    </div>
                  </div>
                  <div className="h-7 w-px bg-white/10" />
                  <div>
                    <div className="text-[10px] uppercase text-slate-500">Настройка</div>
                    <div className={`font-mono text-sm font-bold ${attunedCount > 3 ? "text-red-400" : "text-purple-300"}`}>
                      {attunedCount} / 3
                    </div>
                  </div>
                </div>
              </div>

              {/* Filter + Add */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setInvFilter("all")}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                      invFilter === "all"
                        ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                        : "border-white/10 bg-white/5 text-slate-400"
                    }`}
                  >
                    Всё
                  </button>
                  {(Object.keys(CATEGORY_META) as ItemCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setInvFilter(cat)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] ${
                        invFilter === cat
                          ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                          : "border-white/10 bg-white/5 text-slate-400"
                      }`}
                    >
                      {CATEGORY_META[cat].label}
                    </button>
                  ))}
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      commit({
                        ...draftStats,
                        inventory: [
                          ...draftStats.inventory,
                          {
                            id: `it_${Date.now()}`,
                            name: "Предмет",
                            quantity: 1,
                            weight: 1,
                            notes: "",
                            category: invFilter === "all" ? "gear" : invFilter,
                            equipped: false,
                            attuned: false,
                          },
                        ],
                      })
                    }
                    className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Добавить предмет
                  </button>
                )}
              </div>

              {/* Items list */}
              <div className="space-y-1.5">
                {filteredInventory.map((it) => {
                  const idx = draftStats.inventory.findIndex((x) => x.id === it.id);
                  const cat = it.category ?? "gear";
                  const updateItem = (patch: Partial<typeof it>) =>
                    commit({
                      ...draftStats,
                      inventory: draftStats.inventory.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                    });
                  return (
                    <div
                      key={it.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs"
                    >
                      <select
                        disabled={!canEdit}
                        value={cat}
                        onChange={(e) => updateItem({ category: e.target.value as ItemCategory })}
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${CATEGORY_META[cat].color}`}
                      >
                        {(Object.keys(CATEGORY_META) as ItemCategory[]).map((c) => (
                          <option key={c} value={c} className="bg-slate-900 text-slate-100">
                            {CATEGORY_META[c].label}
                          </option>
                        ))}
                      </select>

                      <input
                        disabled={!canEdit}
                        value={it.name}
                        onChange={(e) => updateItem({ name: e.target.value })}
                        className="min-w-32 flex-1 bg-transparent font-semibold text-slate-100 focus:outline-none"
                      />

                      <input
                        disabled={!canEdit}
                        value={it.notes}
                        placeholder="Свойства..."
                        onChange={(e) => updateItem({ notes: e.target.value })}
                        className="w-36 rounded bg-slate-950/60 px-2 py-0.5 text-[11px] text-slate-400 focus:outline-none"
                      />

                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        value={it.quantity}
                        onChange={(e) => updateItem({ quantity: Number.parseInt(e.target.value, 10) || 0 })}
                        className="w-12 rounded border border-white/10 bg-slate-950 px-1 py-0.5 text-center font-mono text-slate-200"
                        title="Количество"
                      />

                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        disabled={!canEdit}
                        value={it.weight}
                        onChange={(e) => updateItem({ weight: Number.parseFloat(e.target.value) || 0 })}
                        className="w-12 rounded border border-white/10 bg-slate-950 px-1 py-0.5 text-center font-mono text-slate-400"
                        title="Вес (фнт.)"
                      />

                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateItem({ equipped: !it.equipped })}
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] ${
                          it.equipped
                            ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                            : "border-white/10 bg-white/5 text-slate-500"
                        }`}
                        title="Надето / экипировано"
                      >
                        Над.
                      </button>

                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => updateItem({ attuned: !it.attuned })}
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] ${
                          it.attuned
                            ? "border-purple-400/50 bg-purple-500/20 text-purple-200"
                            : "border-white/10 bg-white/5 text-slate-500"
                        }`}
                        title="Настроено (Attuned)"
                      >
                        Наст.
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            commit({ ...draftStats, inventory: draftStats.inventory.filter((_, i) => i !== idx) })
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

              {/* Notes */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Заметки персонажа
                </div>
                <textarea
                  disabled={!canEdit}
                  rows={4}
                  value={draftStats.notes}
                  onChange={(e) => setDraftStats({ ...draftStats, notes: e.target.value })}
                  onBlur={() => commit(draftStats)}
                  className="w-full rounded-2xl border border-white/10 bg-black/30 p-3 text-xs text-slate-200 focus:outline-none"
                />
              </div>

              {isDm && (
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-1">
                    Секретные заметки ДМа (не видны игрокам)
                  </div>
                  <textarea
                    rows={3}
                    value={draftStats.gmNotes}
                    onChange={(e) => setDraftStats({ ...draftStats, gmNotes: e.target.value })}
                    onBlur={() => commit(draftStats)}
                    className="w-full rounded-2xl border border-amber-500/30 bg-amber-950/20 p-3 text-xs text-amber-100 focus:outline-none"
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

export type { Actor };
