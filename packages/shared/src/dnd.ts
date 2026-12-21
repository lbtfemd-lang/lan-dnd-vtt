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

export const ItemCategorySchema = z.enum(["weapon", "armor", "potion", "gear", "magic"]);
export type ItemCategory = z.infer<typeof ItemCategorySchema>;

export const ActorItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  quantity: z.number().int().min(0).default(1),
  weight: z.number().min(0).default(0),
  notes: z.string().max(300).default(""),
  category: ItemCategorySchema.default("gear"),
  equipped: z.boolean().default(false),
  attuned: z.boolean().default(false),
});
export type ActorItem = z.infer<typeof ActorItemSchema>;

export const FeatureRechargeSchema = z.enum(["none", "short", "long"]);
export type FeatureRecharge = z.infer<typeof FeatureRechargeSchema>;

export const ActorFeatureSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  source: z.string().max(60).default("Класс"),
  usesCurrent: z.number().int().min(0).default(0),
  usesMax: z.number().int().min(0).default(0),
  recharge: FeatureRechargeSchema.default("none"),
  description: z.string().max(1200).default(""),
});
export type ActorFeature = z.infer<typeof ActorFeatureSchema>;

export const SpellSlotSchema = z.object({
  current: z.number().int().min(0).default(0),
  max: z.number().int().min(0).default(0),
});

export const ActorStatsSchema = z.object({
  subtitle: z.string().max(120).default(""), // e.g. "Человек, Воин 3 ур." or "Гуманоид (гоблиноид), ПО 1/4"
  charClass: z.string().max(40).default(""),
  subclass: z.string().max(60).default(""),
  race: z.string().max(40).default(""),
  background: z.string().max(50).default(""),
  alignment: z.string().max(50).default(""),
  xp: z.number().int().min(0).default(0),
  inspiration: z.boolean().default(false),
  languages: z.string().max(400).default("Общий"),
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
  features: z.array(ActorFeatureSchema).default([]),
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

export interface DndClassPreset {
  id: string;
  name: string;
  hitDie: string;
  saves: AbilityKey[];
  caster: boolean;
  features: Omit<ActorFeature, "id">[];
  items: Omit<ActorItem, "id">[];
}

export const DND_CLASS_PRESETS: DndClassPreset[] = [
  {
    id: "barbarian",
    name: "Варвар",
    hitDie: "d12",
    saves: ["str", "con"],
    caster: false,
    features: [
      { name: "Ярость", source: "Варвар 1", usesCurrent: 2, usesMax: 2, recharge: "long", description: "Преимущество на проверки/спасброски СИЛ, бонус урона в ближнем бою, сопротивление дробящему/колющему/рубящему." },
      { name: "Защита без доспехов", source: "Варвар 1", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Без доспехов КД = 10 + мод. ЛОВ + мод. ТЕЛ." },
      { name: "Безрассудная атака", source: "Варвар 2", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Преимущество на атаки СИЛ в этот ход, но атаки по вам тоже с преимуществом." },
    ],
    items: [
      { name: "Секира", quantity: 1, weight: 7, notes: "1d12 рубящий", category: "weapon", equipped: true, attuned: false },
      { name: "Ручной топор", quantity: 2, weight: 2, notes: "1d6 рубящий, метат.", category: "weapon", equipped: false, attuned: false },
    ],
  },
  {
    id: "bard",
    name: "Бард",
    hitDie: "d8",
    saves: ["dex", "cha"],
    caster: true,
    features: [
      { name: "Вдохновение барда", source: "Бард 1", usesCurrent: 3, usesMax: 3, recharge: "long", description: "Бонусным действием дайте союзнику кость 1d6 к атаке, проверке или спасброску." },
      { name: "Мастер на все руки", source: "Бард 2", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Добавляйте половину БМ к проверкам без владения." },
    ],
    items: [
      { name: "Рапира", quantity: 1, weight: 2, notes: "1d8 колющий, фехт.", category: "weapon", equipped: true, attuned: false },
      { name: "Кожаный доспех", quantity: 1, weight: 10, notes: "КД 11 + ЛОВ", category: "armor", equipped: true, attuned: false },
      { name: "Лютня", quantity: 1, weight: 2, notes: "Фокусировка", category: "gear", equipped: false, attuned: false },
    ],
  },
  {
    id: "cleric",
    name: "Жрец",
    hitDie: "d8",
    saves: ["wis", "cha"],
    caster: true,
    features: [
      { name: "Божественный канал", source: "Жрец 2", usesCurrent: 1, usesMax: 1, recharge: "short", description: "Изгнание нежити или умение вашего домена." },
    ],
    items: [
      { name: "Булава", quantity: 1, weight: 4, notes: "1d6 дробящий", category: "weapon", equipped: true, attuned: false },
      { name: "Кольчужная рубаха", quantity: 1, weight: 20, notes: "КД 13 + ЛОВ (макс 2)", category: "armor", equipped: true, attuned: false },
      { name: "Щит", quantity: 1, weight: 6, notes: "+2 к КД", category: "armor", equipped: true, attuned: false },
      { name: "Священный символ", quantity: 1, weight: 1, notes: "Фокусировка", category: "gear", equipped: false, attuned: false },
    ],
  },
  {
    id: "druid",
    name: "Друид",
    hitDie: "d8",
    saves: ["int", "wis"],
    caster: true,
    features: [
      { name: "Дикий облик", source: "Друид 2", usesCurrent: 2, usesMax: 2, recharge: "short", description: "Действием примите облик зверя, которого видели ранее." },
    ],
    items: [
      { name: "Скимитар", quantity: 1, weight: 3, notes: "1d6 рубящий, фехт.", category: "weapon", equipped: true, attuned: false },
      { name: "Кожаный доспех", quantity: 1, weight: 10, notes: "КД 11 + ЛОВ", category: "armor", equipped: true, attuned: false },
      { name: "Деревянный щит", quantity: 1, weight: 6, notes: "+2 к КД", category: "armor", equipped: true, attuned: false },
    ],
  },
  {
    id: "fighter",
    name: "Воин",
    hitDie: "d10",
    saves: ["str", "con"],
    caster: false,
    features: [
      { name: "Второе дыхание", source: "Воин 1", usesCurrent: 1, usesMax: 1, recharge: "short", description: "Бонусным действием восстановите 1d10 + уровень Воина HP." },
      { name: "Всплеск действий", source: "Воин 2", usesCurrent: 1, usesMax: 1, recharge: "short", description: "Получите одно дополнительное действие в свой ход." },
      { name: "Боевой стиль", source: "Воин 1", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Например: Оборона (+1 к КД в доспехе) или Дуэлянт (+2 к урону)." },
    ],
    items: [
      { name: "Кольчуга", quantity: 1, weight: 55, notes: "КД 16", category: "armor", equipped: true, attuned: false },
      { name: "Длинный меч", quantity: 1, weight: 3, notes: "1d8/1d10 рубящий", category: "weapon", equipped: true, attuned: false },
      { name: "Щит", quantity: 1, weight: 6, notes: "+2 к КД", category: "armor", equipped: true, attuned: false },
    ],
  },
  {
    id: "monk",
    name: "Монах",
    hitDie: "d8",
    saves: ["str", "dex"],
    caster: false,
    features: [
      { name: "Ци (очки энергии)", source: "Монах 2", usesCurrent: 2, usesMax: 2, recharge: "short", description: "Шквал ударов, Терпеливая оборона, Поступь ветра." },
      { name: "Боевые искусства", source: "Монах 1", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Используйте ЛОВ для безоружных ударов и монашеского оружия; бонусный удар." },
    ],
    items: [
      { name: "Короткий меч", quantity: 1, weight: 2, notes: "1d6 колющий", category: "weapon", equipped: true, attuned: false },
      { name: "Дротики", quantity: 10, weight: 0.25, notes: "1d4 колющий, метат.", category: "weapon", equipped: false, attuned: false },
    ],
  },
  {
    id: "paladin",
    name: "Паладин",
    hitDie: "d10",
    saves: ["wis", "cha"],
    caster: true,
    features: [
      { name: "Наложение рук", source: "Паладин 1", usesCurrent: 10, usesMax: 10, recharge: "long", description: "Пул лечения = 5 × уровень Паладина. Можно потратить 5 очков на снятие болезни/яда." },
      { name: "Божественная кара", source: "Паладин 2", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Потратьте ячейку заклинаний при попадании: +2d8 урона излучением (+1d8 за круг)." },
    ],
    items: [
      { name: "Кольчуга", quantity: 1, weight: 55, notes: "КД 16", category: "armor", equipped: true, attuned: false },
      { name: "Боевой молот", quantity: 1, weight: 2, notes: "1d8/1d10 дробящий", category: "weapon", equipped: true, attuned: false },
      { name: "Щит", quantity: 1, weight: 6, notes: "+2 к КД", category: "armor", equipped: true, attuned: false },
    ],
  },
  {
    id: "ranger",
    name: "Следопыт",
    hitDie: "d10",
    saves: ["str", "dex"],
    caster: true,
    features: [
      { name: "Избранный враг", source: "Следопыт 1", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Преимущество при выслеживании и проверках ИНТ об избранных врагах." },
      { name: "Исследователь природы", source: "Следопыт 1", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Удвоенный БМ для проверок на избранной местности." },
    ],
    items: [
      { name: "Длинный лук", quantity: 1, weight: 2, notes: "1d8 колющий, 150/600", category: "weapon", equipped: true, attuned: false },
      { name: "Короткий меч", quantity: 2, weight: 2, notes: "1d6 колющий, фехт.", category: "weapon", equipped: false, attuned: false },
      { name: "Клёпаный кожаный", quantity: 1, weight: 13, notes: "КД 12 + ЛОВ", category: "armor", equipped: true, attuned: false },
    ],
  },
  {
    id: "rogue",
    name: "Плут",
    hitDie: "d8",
    saves: ["dex", "int"],
    caster: false,
    features: [
      { name: "Скрытая атака", source: "Плут 1", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Раз в ход +1d6 урона (растёт с уровнем) при преимуществе или союзнике рядом с целью." },
      { name: "Хитрое действие", source: "Плут 2", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Рывок, Отход или Засада бонусным действием." },
    ],
    items: [
      { name: "Рапира", quantity: 1, weight: 2, notes: "1d8 колющий, фехт.", category: "weapon", equipped: true, attuned: false },
      { name: "Кинжал", quantity: 2, weight: 1, notes: "1d4 колющий, метат.", category: "weapon", equipped: false, attuned: false },
      { name: "Инструменты вора", quantity: 1, weight: 1, notes: "Взлом и ловушки", category: "gear", equipped: false, attuned: false },
    ],
  },
  {
    id: "sorcerer",
    name: "Чародей",
    hitDie: "d6",
    saves: ["con", "cha"],
    caster: true,
    features: [
      { name: "Очки чародейства", source: "Чародей 2", usesCurrent: 2, usesMax: 2, recharge: "long", description: "Гибкая магия и Метамагия." },
    ],
    items: [
      { name: "Лёгкий арбалет", quantity: 1, weight: 5, notes: "1d8 колющий, 80/320", category: "weapon", equipped: true, attuned: false },
      { name: "Магическая фокусировка", quantity: 1, weight: 1, notes: "Кристалл / жезл", category: "gear", equipped: true, attuned: false },
    ],
  },
  {
    id: "warlock",
    name: "Колдун",
    hitDie: "d8",
    saves: ["wis", "cha"],
    caster: true,
    features: [
      { name: "Магия договора", source: "Колдун 1", usesCurrent: 1, usesMax: 1, recharge: "short", description: "Ячейки колдуна восстанавливаются на коротком отдыхе." },
      { name: "Таинственные воззвания", source: "Колдун 2", usesCurrent: 0, usesMax: 0, recharge: "none", description: "Постоянные дары от Покровителя." },
    ],
    items: [
      { name: "Кинжал", quantity: 2, weight: 1, notes: "1d4 колющий", category: "weapon", equipped: true, attuned: false },
      { name: "Кожаный доспех", quantity: 1, weight: 10, notes: "КД 11 + ЛОВ", category: "armor", equipped: true, attuned: false },
    ],
  },
  {
    id: "wizard",
    name: "Волшебник",
    hitDie: "d6",
    saves: ["int", "wis"],
    caster: true,
    features: [
      { name: "Магическое восстановление", source: "Волшебник 1", usesCurrent: 1, usesMax: 1, recharge: "long", description: "Раз в день на коротком отдыхе восстановите ячейки суммой кругов ≤ ½ уровня." },
    ],
    items: [
      { name: "Боевой посох", quantity: 1, weight: 4, notes: "1d6/1d8 дробящий", category: "weapon", equipped: true, attuned: false },
      { name: "Книга заклинаний", quantity: 1, weight: 3, notes: "Гримуар", category: "gear", equipped: true, attuned: false },
    ],
  },
];
