import { z } from "zod";

export const AbilityKeySchema = z.enum(["str", "dex", "con", "int", "wis", "cha"]);
export type AbilityKey = z.infer<typeof AbilityKeySchema>;

export const ABILITY_LABELS: Record<AbilityKey, { short: string; full: string }> = {
  str: { short: "СИЛ", full: "Сила" },
  dex: { short: "ЛОВ", full: "Ловкость" },
  con: { short: "ТЕЛ", full: "Телосложение" },
  int: { short: "ИНТ", full: "Интеллект" },
  wis: { short: "МДР", full: "Мудрость" },
  cha: { short: "ХАР", full: "Харизма" },
};

export interface SkillDefinition {
  key: string;
  label: string;
  ability: AbilityKey;
}

export const DND_SKILLS: SkillDefinition[] = [
  { key: "acrobatics", label: "Акробатика", ability: "dex" },
  { key: "animal_handling", label: "Уход за животными", ability: "wis" },
  { key: "arcana", label: "Магия", ability: "int" },
  { key: "athletics", label: "Атлетика", ability: "str" },
  { key: "deception", label: "Обман", ability: "cha" },
  { key: "history", label: "История", ability: "int" },
  { key: "insight", label: "Проницательность", ability: "wis" },
  { key: "intimidation", label: "Запугивание", ability: "cha" },
  { key: "investigation", label: "Анализ", ability: "int" },
  { key: "medicine", label: "Медицина", ability: "wis" },
  { key: "nature", label: "Природа", ability: "int" },
  { key: "perception", label: "Внимательность", ability: "wis" },
  { key: "performance", label: "Выступление", ability: "cha" },
  { key: "persuasion", label: "Убеждение", ability: "cha" },
  { key: "religion", label: "Религия", ability: "int" },
  { key: "sleight_of_hand", label: "Ловкость рук", ability: "dex" },
  { key: "stealth", label: "Скрытность", ability: "dex" },
  { key: "survival", label: "Выживание", ability: "wis" },
];

export interface ConditionDefinition {
  id: string;
  label: string;
  short: string;
  color: string;
}

export const DND_CONDITIONS: ConditionDefinition[] = [
  { id: "concentration", label: "Концентрация", short: "КОН", color: "#38bdf8" },
  { id: "poisoned", label: "Отравлен", short: "ОТР", color: "#84cc16" },
  { id: "prone", label: "Сбит с ног", short: "СБТ", color: "#f59e0b" },
  { id: "blinded", label: "Ослеплён", short: "ОСЛ", color: "#64748b" },
  { id: "stunned", label: "Оглушён", short: "ОГЛ", color: "#eab308" },
  { id: "paralyzed", label: "Парализован", short: "ПАР", color: "#a855f7" },
  { id: "frightened", label: "Испуган", short: "ИСП", color: "#f97316" },
  { id: "charmed", label: "Очарован", short: "ОЧА", color: "#ec4899" },
  { id: "invisible", label: "Невидим", short: "НЕВ", color: "#94a3b8" },
  { id: "grappled", label: "Схвачен", short: "СХВ", color: "#14b8a6" },
  { id: "restrained", label: "Опутан", short: "ОПУ", color: "#0d9488" },
  { id: "unconscious", label: "Без сознания", short: "Б/С", color: "#ef4444" },
];

export const ActorKindSchema = z.enum(["pc", "npc", "monster"]);
export type ActorKind = z.infer<typeof ActorKindSchema>;

export const ActorVisibilitySchema = z.enum(["public", "summary", "hidden"]);
export type ActorVisibility = z.infer<typeof ActorVisibilitySchema>;

export const SkillProfLevelSchema = z.enum(["none", "prof", "expertise"]);
export type SkillProfLevel = z.infer<typeof SkillProfLevelSchema>;

export const ActorActionSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  attackBonus: z.number().int().nullable().default(null),
  damageFormula: z.string().max(60).default(""),
  damageType: z.string().max(40).default(""),
  range: z.string().max(40).default("5 фт."),
  description: z.string().max(500).default(""),
});
export type ActorAction = z.infer<typeof ActorActionSchema>;

export const ActorItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  quantity: z.number().int().min(0).default(1),
  weight: z.number().min(0).default(0),
  notes: z.string().max(300).default(""),
});
export type ActorItem = z.infer<typeof ActorItemSchema>;

export const SpellSlotSchema = z.object({
  current: z.number().int().min(0).default(0),
  max: z.number().int().min(0).default(0),
});

export const ActorStatsSchema = z.object({
  subtitle: z.string().max(120).default(""), // e.g. "Человек, Воин 3 ур." or "Гуманоид (гоблиноид), ПО 1/4"
  level: z.number().int().min(0).max(30).default(1),
  proficiencyBonus: z.number().int().min(0).max(10).default(2),
  ac: z.number().int().min(0).max(40).default(10),
  acBonus: z.number().int().min(-10).max(20).default(0),
  speed: z.number().int().min(0).max(300).default(30),
  initiativeBonus: z.number().int().nullable().default(null), // null => auto DEX mod
  hitDice: z.object({
    current: z.number().int().min(0).default(1),
    max: z.number().int().min(0).default(1),
    die: z.string().max(10).default("d8"),
  }).default({ current: 1, max: 1, die: "d8" }),
  damageResistances: z.array(z.string()).default([]),
  damageImmunities: z.array(z.string()).default([]),
  damageVulnerabilities: z.array(z.string()).default([]),
  hp: z.object({
    current: z.number().int().default(10),
    max: z.number().int().min(1).default(10),
    temp: z.number().int().min(0).default(0),
  }).default({ current: 10, max: 10, temp: 0 }),
  deathSaves: z.object({
    successes: z.number().int().min(0).max(3).default(0),
    failures: z.number().int().min(0).max(3).default(0),
  }).default({ successes: 0, failures: 0 }),
  abilities: z.object({
    str: z.number().int().min(1).max(30).default(10),
    dex: z.number().int().min(1).max(30).default(10),
    con: z.number().int().min(1).max(30).default(10),
    int: z.number().int().min(1).max(30).default(10),
    wis: z.number().int().min(1).max(30).default(10),
    cha: z.number().int().min(1).max(30).default(10),
  }).default({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }),
  savingThrows: z.record(z.string(), z.boolean()).default({}),
  skills: z.record(z.string(), SkillProfLevelSchema).default({}),
  spellSlots: z.record(z.string(), SpellSlotSchema).default({}),
  spellsText: z.string().max(4000).default(""),
  actions: z.array(ActorActionSchema).default([]),
  inventory: z.array(ActorItemSchema).default([]),
  coins: z.object({
    cp: z.number().int().min(0).default(0),
    sp: z.number().int().min(0).default(0),
    ep: z.number().int().min(0).default(0),
    gp: z.number().int().min(0).default(0),
    pp: z.number().int().min(0).default(0),
  }).default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
  notes: z.string().max(5000).default(""),
  gmNotes: z.string().max(5000).default(""),
  vision: z.object({
    range: z.number().min(0).default(0),
    darkvision: z.number().min(0).default(0),
    lightBright: z.number().min(0).default(0),
    lightDim: z.number().min(0).default(0),
  }).default({ range: 0, darkvision: 0, lightBright: 0, lightDim: 0 }),
});
export type ActorStats = z.infer<typeof ActorStatsSchema>;

export const ActorSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  kind: ActorKindSchema,
  isTemplate: z.boolean(),
  name: z.string(),
  ownerUserId: z.string().nullable(),
  defaultTokenAssetId: z.string().nullable(),
  defaultTokenUrl: z.string().nullable(),
  visibility: ActorVisibilitySchema,
  stats: ActorStatsSchema,
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type Actor = z.infer<typeof ActorSchema>;

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function formatSigned(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

export function saveModifier(stats: ActorStats, ability: AbilityKey): number {
  const base = abilityModifier(stats.abilities[ability]);
  return base + (stats.savingThrows[ability] ? stats.proficiencyBonus : 0);
}

export function skillModifier(stats: ActorStats, skillKey: string): number {
  const def = DND_SKILLS.find((s) => s.key === skillKey);
  if (!def) return 0;
  const base = abilityModifier(stats.abilities[def.ability]);
  const level = stats.skills[skillKey] ?? "none";
  if (level === "expertise") return base + stats.proficiencyBonus * 2;
  if (level === "prof") return base + stats.proficiencyBonus;
  return base;
}

export function actorInitiativeModifier(stats: ActorStats): number {
  return stats.initiativeBonus ?? abilityModifier(stats.abilities.dex);
}

export function effectiveAc(stats: ActorStats): number {
  return stats.ac + (stats.acBonus ?? 0);
}

export function concentrationSaveDc(damageTaken: number): number {
  return Math.max(10, Math.floor(damageTaken / 2));
}

export function applyDamageWithDefenses(
  rawDamage: number,
  damageType: string,
  stats: Pick<ActorStats, "damageResistances" | "damageImmunities" | "damageVulnerabilities">
): { finalAmount: number; defense: "normal" | "resistant" | "immune" | "vulnerable" } {
  const norm = damageType.trim().toLowerCase();
  if (!norm || rawDamage <= 0) return { finalAmount: Math.max(0, rawDamage), defense: "normal" };
  const has = (list: string[]) => list.some((x) => x.trim().toLowerCase() === norm);
  if (has(stats.damageImmunities)) return { finalAmount: 0, defense: "immune" };
  if (has(stats.damageVulnerabilities)) return { finalAmount: rawDamage * 2, defense: "vulnerable" };
  if (has(stats.damageResistances)) return { finalAmount: Math.floor(rawDamage / 2), defense: "resistant" };
  return { finalAmount: rawDamage, defense: "normal" };
}

/**
 * Doubles all dice counts in a simple damage formula for D&D 5e critical hits (e.g. "1d8+3" -> "2d8+3").
 */
export function critDamageFormula(formula: string): string {
  return formula.replace(/(\d+)d(\d+)/gi, (_, count, sides) => `${Number(count) * 2}d${sides}`);
}

export function createDefaultActorStats(kind: ActorKind): ActorStats {
  return ActorStatsSchema.parse({
    subtitle: kind === "pc" ? "Герой 1 ур." : kind === "monster" ? "Монстр" : "NPC",
    hp: { current: kind === "pc" ? 12 : 10, max: kind === "pc" ? 12 : 10, temp: 0 },
    actions:
      kind === "pc"
        ? [
            {
              id: "act_1",
              name: "Рукопашная атака",
              attackBonus: 4,
              damageFormula: "1d8+2",
              damageType: "рубящий",
              range: "5 фт.",
              description: "",
            },
          ]
        : [],
  });
}
