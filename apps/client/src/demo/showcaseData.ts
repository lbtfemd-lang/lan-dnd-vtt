import {
  ActorStatsSchema,
  type Actor,
  type CampaignPublic,
  type ChatMessage,
  type Encounter,
  type FogStroke,
  type JournalEntry,
  type Scene,
  type Token,
  type UserPublic,
  type Wall,
} from "@vtt/shared";

export type DemoScenarioId = "explore" | "combat" | "dm" | "opening";
export type DemoCombatSubMode = "normal" | "reaction" | "hiddenTurn" | "groupRoute";
export type DemoSquadPreset = "duo" | "solo" | "squad4";

export interface DemoHazardZone {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  penaltyLabel: string;
}

export interface DemoReactionPrompt {
  id: string;
  actorName: string;
  trigger: string;
  cost: string;
  options: { id: string; label: string; effect: string }[];
}

export interface DemoDialoguePreview {
  speaker: string;
  text: string;
  checks: { id: string; label: string; skill: string; dc: number; alliesHelp?: string }[];
}

export interface DemoRoutePreview {
  title: string;
  members: { name: string; cellX: number; cellY: number; costFeet: number }[];
}

export interface DemoWorldObject {
  id: string;
  name: string;
  kind: "npc" | "chest" | "board";
  x: number;
  y: number;
  stateLabel: string;
  locked: boolean;
  opened: boolean;
  actionLabel: string;
  description: string;
  blockedReason?: string;
  feedbackText: string;
  dialogue?: DemoDialoguePreview;
}

const ELIRA_PORTRAIT = "/portraits/elira.png";
const TORIN_PORTRAIT = "/portraits/torin.png";
const VASILISA_PORTRAIT = "/portraits/vasilisa.png";
const BRONESLAV_PORTRAIT = "/portraits/broneslav.png";
const WOLF_PORTRAIT = "/portraits/wolf.png";
const BANDIT_PORTRAIT = "/portraits/bandit.png";

export interface DemoBundle {
  me: UserPublic;
  campaign: CampaignPublic;
  users: UserPublic[];
  scenes: Scene[];
  activeScene: Scene;
  tokens: Token[];
  actors: Actor[];
  walls: Wall[];
  fogStrokes: FogStroke[];
  encounter: Encounter | null;
  messages: ChatMessage[];
  journal: JournalEntry[];
  shownHandout: JournalEntry | null;
  activeHeroTokenId: string | null;
  targetTokenId: string | null;
  inspectedDoorId: string | null;
  hazards: DemoHazardZone[];
  worldObjects: DemoWorldObject[];
  reactionPrompt: DemoReactionPrompt | null;
  groupRoute: DemoRoutePreview | null;
  dialoguePreview: DemoDialoguePreview | null;
  heroMovementRemaining: number;
}

const DEMO_CAMPAIGN_ID = "demo_camp_1";
const DEMO_SCENE_OUTPOST_ID = "demo_scene_outpost";
const DEMO_SCENE_WORLD_ID = "demo_scene_road";
const DEMO_PLAYER_ID = "demo_user_player";
const DEMO_DM_ID = "demo_user_dm";

export function buildDemoUsers(scenario: DemoScenarioId): UserPublic[] {
  const player: UserPublic = {
    id: DEMO_PLAYER_ID,
    campaignId: DEMO_CAMPAIGN_ID,
    name: "Алексей (Игрок)",
    role: "player",
    color: "#38bdf8",
    avatarAssetId: null,
    activeSceneId: DEMO_SCENE_OUTPOST_ID,
    online: true,
  };
  const ally: UserPublic = {
    id: "demo_user_ally",
    campaignId: DEMO_CAMPAIGN_ID,
    name: "Мария (Следопыт)",
    role: "player",
    color: "#34d399",
    avatarAssetId: null,
    activeSceneId: DEMO_SCENE_OUTPOST_ID,
    online: true,
  };
  const dm: UserPublic = {
    id: DEMO_DM_ID,
    campaignId: DEMO_CAMPAIGN_ID,
    name: "Мастер",
    role: "dm",
    color: "#d9a441",
    avatarAssetId: null,
    activeSceneId: DEMO_SCENE_OUTPOST_ID,
    online: scenario === "dm",
  };
  return scenario === "explore" ? [player, ally] : [player, ally, dm];
}

export function buildDemoScenes(scenario: DemoScenarioId): Scene[] {
  const outpost: Scene = {
    id: DEMO_SCENE_OUTPOST_ID,
    campaignId: DEMO_CAMPAIGN_ID,
    name: "Старая застава",
    sortOrder: 0,
    backgroundAssetId: null,
    backgroundUrl: null,
    backgroundMimeType: null,
    width: 1400,
    height: 700,
    gridSize: 70,
    gridOffsetX: 0,
    gridOffsetY: 0,
    gridColor: "#94b8c8",
    gridOpacity: 0.24,
    cellDistance: 5,
    gridUnit: "ft",
    fogEnabled: true,
    lightingEnabled: true,
    globalLight: scenario === "dm",
    ambientColor: "#0c1b24",
    ambientDarkness: 0.6,
    weather: "none",
    ambientAudioAssetId: null,
    ambientVolume: 0.4,
  };

  const road: Scene = {
    id: DEMO_SCENE_WORLD_ID,
    campaignId: DEMO_CAMPAIGN_ID,
    name: "Лесная дорога (Тракт)",
    sortOrder: 1,
    backgroundAssetId: null,
    backgroundUrl: null,
    backgroundMimeType: null,
    width: 2100,
    height: 1400,
    gridSize: 70,
    gridOffsetX: 0,
    gridOffsetY: 0,
    gridColor: "#94b8c8",
    gridOpacity: 0.22,
    cellDistance: 5,
    gridUnit: "ft",
    fogEnabled: false,
    lightingEnabled: false,
    globalLight: true,
    ambientColor: "#0c1b24",
    ambientDarkness: 0.2,
    weather: "none",
    ambientAudioAssetId: null,
    ambientVolume: 0.4,
  };

  return [outpost, road];
}

export function buildOutpostWalls(doorState: "closed" | "open" | "locked"): Wall[] {
  const s = DEMO_SCENE_OUTPOST_ID;
  const blocksDoor = doorState !== "open";
  const w = (
    id: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    kind: Wall["kind"] = "wall",
    dState: Wall["doorState"] = null,
    blocks = true
  ): Wall => ({
    id,
    sceneId: s,
    x1,
    y1,
    x2,
    y2,
    kind,
    doorState: dState,
    blocksLight: blocks,
    blocksSight: blocks,
    blocksMovement: blocks,
  });

  return [
    // West chamber
    w("w_1", 140, 70, 630, 70),
    w("w_2", 140, 70, 140, 560),
    w("w_3", 140, 560, 630, 560),
    w("w_4", 630, 70, 630, 280),
    // Interactive door at doorway (x=630, y=280..420)
    w("door_main", 630, 280, 630, 420, "door", doorState, blocksDoor),
    w("w_5", 630, 420, 630, 560),
    // Threshold corridor into East room
    w("w_6", 630, 280, 770, 280),
    w("w_7", 630, 420, 770, 420),
    // East room
    w("w_8", 770, 140, 770, 280),
    w("w_9", 770, 420, 770, 560),
    w("w_10", 770, 140, 1190, 140),
    w("w_11", 1190, 140, 1190, 560),
    w("w_12", 770, 560, 1190, 560),
    // Pillars (full 4-wall stone columns for symmetric shadow rays)
    w("pil_1n", 280, 140, 350, 140),
    w("pil_1e", 350, 140, 350, 210),
    w("pil_1s", 350, 210, 280, 210),
    w("pil_1w", 280, 210, 280, 140),
    w("pil_2n", 280, 420, 350, 420),
    w("pil_2e", 350, 420, 350, 490),
    w("pil_2s", 350, 490, 280, 490),
    w("pil_2w", 280, 490, 280, 420),
  ];
}

function makeDemoActors(isDm: boolean, squad: DemoSquadPreset): Actor[] {
  const now = Date.now();
  const elira: Actor = {
    id: "actor_elira",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "pc",
    isTemplate: false,
    name: "Элира",
    ownerUserId: DEMO_PLAYER_ID,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: "public",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Эльф, Следопыт 3 ур.",
      charClass: "Следопыт",
      race: "Лесной эльф",
      level: 3,
      proficiencyBonus: 2,
      ac: 15,
      speed: 30,
      hp: { current: 17, max: 21, temp: 0 },
      abilities: { str: 10, dex: 17, con: 14, int: 11, wis: 15, cha: 10 },
      savingThrows: { str: true, dex: true },
      skills: { perception: "prof", stealth: "expertise", survival: "prof" },
      spellSlots: { "1": { current: 2, max: 3 } },
      spellsText: "Метка охотника (1 ур., бонусное действие), Опутывающий удар",
      actions: [
        {
          id: "act_bow",
          name: "Короткий лук",
          attackBonus: 6,
          damageFormula: "1d6+4",
          damageType: "колющий",
          range: "24 м",
          description: "Дальнобойная атака оружием (Действие). Выстрел без помехи до 24 м.",
        },
        {
          id: "act_sword",
          name: "Короткий меч",
          attackBonus: 6,
          damageFormula: "1d6+4",
          damageType: "колющий",
          range: "1,5 м",
          description: "Рукопашная атака (Действие).",
        },
        {
          id: "act_mark",
          name: "Метка охотника",
          attackBonus: null,
          damageFormula: "1d6",
          damageType: "доп. урон",
          range: "27 м",
          description: "Бонусное действие: +1d6 урона по отмеченной цели.",
        },
      ],
      features: [
        {
          id: "f_step",
          name: "Отражение угрозы",
          source: "Следопыт (Реакция)",
          usesCurrent: 1,
          usesMax: 1,
          recharge: "short",
          description: "Реакция: ответный выстрел или отход на 1,5 м, когда враг подходит.",
        },
      ],
      inventory: [
        { id: "i_bow", name: "Короткий лук", quantity: 1, weight: 2, notes: "1d6+4 кол., 24/96 м", category: "weapon", equipped: true, attuned: false },
        { id: "i_potion", name: "Зелье лечения", quantity: 2, weight: 0.5, notes: "Действие/Бонус: 2d4+2 HP", category: "potion", equipped: false, attuned: false },
      ],
      vision: { range: 60, darkvision: 60, lightBright: 0, lightDim: 0 },
    }),
  };

  const torin: Actor = {
    id: "actor_torin",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "pc",
    isTemplate: false,
    name: "Торин",
    ownerUserId: DEMO_PLAYER_ID,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: "public",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Дварф, Воин 3 ур.",
      charClass: "Воин",
      race: "Горный дварф",
      level: 3,
      proficiencyBonus: 2,
      ac: 18,
      speed: 25,
      hp: { current: 26, max: 28, temp: 0 },
      abilities: { str: 16, dex: 12, con: 16, int: 10, wis: 12, cha: 9 },
      savingThrows: { str: true, con: true },
      skills: { athletics: "prof", intimidation: "prof" },
      actions: [
        {
          id: "act_axe",
          name: "Боевой топор",
          attackBonus: 5,
          damageFormula: "1d8+3",
          damageType: "рубящий",
          range: "1,5 м",
          description: "Рукопашная атака оружием (Действие).",
        },
        {
          id: "act_wind",
          name: "Второе дыхание",
          attackBonus: null,
          damageFormula: "1d10+3",
          damageType: "лечение",
          range: "На себя",
          description: "Бонусное действие: восстановить 1d10+3 HP.",
        },
      ],
      vision: { range: 60, darkvision: 60, lightBright: 20, lightDim: 40 },
    }),
  };

  const vasilisa: Actor = {
    id: "actor_vasilisa",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "pc",
    isTemplate: false,
    name: "Василиса Премудрая-Светозарная",
    ownerUserId: DEMO_PLAYER_ID,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: "public",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Человек, Жрец Света 3 ур.",
      charClass: "Жрец",
      level: 3,
      ac: 16,
      speed: 30,
      hp: { current: 20, max: 22, temp: 0 },
      actions: [
        {
          id: "act_flame",
          name: "Священное пламя",
          attackBonus: null,
          damageFormula: "1d8",
          damageType: "излучение",
          range: "18 м",
          description: "Действие: спасбросок ЛОВ СЛ 13.",
        },
      ],
      vision: { range: 60, darkvision: 0, lightBright: 20, lightDim: 40 },
    }),
  };

  const broneslav: Actor = {
    id: "actor_broneslav",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "pc",
    isTemplate: false,
    name: "Бронеслав Железнобород",
    ownerUserId: DEMO_PLAYER_ID,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: "public",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Голиаф, Варвар 3 ур.",
      charClass: "Варвар",
      level: 3,
      ac: 15,
      speed: 40,
      hp: { current: 32, max: 35, temp: 0 },
      actions: [
        {
          id: "act_maul",
          name: "Молот",
          attackBonus: 5,
          damageFormula: "2d6+3",
          damageType: "дробящий",
          range: "1,5 м",
          description: "Действие: тяжёлый удар.",
        },
      ],
      vision: { range: 45, darkvision: 0, lightBright: 0, lightDim: 0 },
    }),
  };

  const wolfSummon: Actor = {
    id: "actor_wolf",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "npc",
    isTemplate: false,
    name: "Дух волка (призыв)",
    ownerUserId: DEMO_PLAYER_ID,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: "public",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Призванный зверь Элиры",
      level: 1,
      ac: 13,
      speed: 40,
      hp: { current: 11, max: 11, temp: 0 },
      actions: [
        {
          id: "act_bite",
          name: "Укус",
          attackBonus: 4,
          damageFormula: "1d6+2",
          damageType: "колющий",
          range: "1,5 м",
          description: "Действие: при попадании цель может быть сбита с ног.",
        },
      ],
      vision: { range: 45, darkvision: 45, lightBright: 0, lightDim: 0 },
    }),
  };

  const bandit: Actor = {
    id: "actor_bandit",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "monster",
    isTemplate: false,
    name: "Разбойник",
    ownerUserId: null,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: isDm ? "public" : "summary",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Гуманоид, ПО 1/4",
      ac: 13,
      speed: 30,
      hp: { current: isDm ? 9 : 1, max: isDm ? 18 : 1, temp: 0 },
      gmNotes: isDm ? "Скрытый пароль от сундука: «Пепел у моста». Зовёт лучника на 2 раунде." : "",
    }),
  };

  const archer: Actor = {
    id: "actor_archer",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "monster",
    isTemplate: false,
    name: "Скрытый лучник",
    ownerUserId: null,
    defaultTokenAssetId: null,
    defaultTokenUrl: null,
    visibility: "hidden",
    createdAt: now,
    updatedAt: now,
    stats: ActorStatsSchema.parse({
      subtitle: "Засада (Скрытый)",
      ac: 14,
      speed: 30,
      hp: { current: 14, max: 14, temp: 0 },
      gmNotes: "Готов атаковать из укрытия со скрытностью +5.",
    }),
  };

  const list = [elira];
  if (squad !== "solo") list.push(torin);
  if (squad === "squad4") list.push(vasilisa, broneslav, wolfSummon);
  list.push(bandit);
  if (isDm) list.push(archer);
  return list;
}

export function buildDemoBundle(
  scenario: DemoScenarioId,
  subMode: DemoCombatSubMode = "normal",
  squad: DemoSquadPreset = "duo"
): DemoBundle {
  const isDm = scenario === "dm";
  const users = buildDemoUsers(scenario);
  const me = isDm ? users.find((u) => u.role === "dm")! : users[0]!;
  const scenes = buildDemoScenes(scenario);
  const activeScene = scenes[0]!;

  // Coordinates: cell = 70px (center at 35 + col*70).
  // Door is at x=630, y=280..420 (col 9 edge).
  // Elira at col 6, row 4 => (455, 315) (10 ft from door at col 8/9; 25 ft from Bandit at col 11!)
  // Bandit at col 11, row 4 => (805, 315): (805 - 455)/70 = 5 cells = 25 ft!
  const eliraToken: Token = {
    id: "tok_elira",
    sceneId: activeScene.id,
    actorId: "actor_elira",
    layer: "tokens",
    name: "Элира",
    assetId: null,
    imageUrl: ELIRA_PORTRAIT,
    color: "#2b7a78",
    x: 455,
    y: 315,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: false,
    locked: false,
    linkActorHp: true,
    hpCurrent: 17,
    hpMax: 21,
    hpTemp: 0,
    healthStatus: "healthy",
    conditions: scenario === "combat" ? ["concentration"] : [],
    visionRange: 60,
    darkvisionRange: 60,
    lightBrightRange: 0,
    lightDimRange: 0,
    lightColor: "#ffd28a",
    moveUsedCells: scenario === "combat" ? 3 : 0, // 15 ft used out of 30 ft => 15 ft left
    barMode: "public_exact",
    controlledByUserIds: [DEMO_PLAYER_ID],
  };

  const torinToken: Token = {
    id: "tok_torin",
    sceneId: activeScene.id,
    actorId: "actor_torin",
    layer: "tokens",
    name: "Торин",
    assetId: null,
    imageUrl: TORIN_PORTRAIT,
    color: "#3b82f6",
    x: 385,
    y: 385,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: false,
    locked: false,
    linkActorHp: true,
    hpCurrent: 26,
    hpMax: 28,
    hpTemp: 0,
    healthStatus: "healthy",
    conditions: [],
    visionRange: 60,
    darkvisionRange: 60,
    lightBrightRange: 20,
    lightDimRange: 40,
    lightColor: "#ffd28a",
    moveUsedCells: 0,
    barMode: "public_exact",
    controlledByUserIds: [DEMO_PLAYER_ID],
  };

  const vasilisaToken: Token = {
    id: "tok_vasilisa",
    sceneId: activeScene.id,
    actorId: "actor_vasilisa",
    layer: "tokens",
    name: "Василиса Премудрая-Светозарная",
    assetId: null,
    imageUrl: VASILISA_PORTRAIT,
    color: "#8b5cf6",
    x: 245,
    y: 245,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: false,
    locked: false,
    linkActorHp: true,
    hpCurrent: 20,
    hpMax: 22,
    hpTemp: 0,
    healthStatus: "healthy",
    conditions: [],
    visionRange: 60,
    darkvisionRange: 0,
    lightBrightRange: 20,
    lightDimRange: 40,
    lightColor: "#fef08a",
    moveUsedCells: 0,
    barMode: "public_exact",
    controlledByUserIds: [DEMO_PLAYER_ID],
  };

  const broneslavToken: Token = {
    id: "tok_broneslav",
    sceneId: activeScene.id,
    actorId: "actor_broneslav",
    layer: "tokens",
    name: "Бронеслав Железнобород",
    assetId: null,
    imageUrl: BRONESLAV_PORTRAIT,
    color: "#d97706",
    x: 455,
    y: 175,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: false,
    locked: false,
    linkActorHp: true,
    hpCurrent: 32,
    hpMax: 35,
    hpTemp: 0,
    healthStatus: "healthy",
    conditions: [],
    visionRange: 45,
    darkvisionRange: 0,
    lightBrightRange: 0,
    lightDimRange: 0,
    lightColor: "#ffd28a",
    moveUsedCells: 0,
    barMode: "public_exact",
    controlledByUserIds: [DEMO_PLAYER_ID],
  };

  const wolfToken: Token = {
    id: "tok_wolf",
    sceneId: activeScene.id,
    actorId: "actor_wolf",
    layer: "tokens",
    name: "Дух волка (призыв)",
    assetId: null,
    imageUrl: WOLF_PORTRAIT,
    color: "#10b981",
    x: 245,
    y: 455,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: false,
    locked: false,
    linkActorHp: true,
    hpCurrent: 11,
    hpMax: 11,
    hpTemp: 0,
    healthStatus: "healthy",
    conditions: [],
    visionRange: 45,
    darkvisionRange: 45,
    lightBrightRange: 0,
    lightDimRange: 0,
    lightColor: "#6ee7b7",
    moveUsedCells: 0,
    barMode: "public_exact",
    controlledByUserIds: [DEMO_PLAYER_ID],
  };

  const banditToken: Token = {
    id: "tok_bandit",
    sceneId: activeScene.id,
    actorId: "actor_bandit",
    layer: "tokens",
    name: "Разбойник",
    assetId: null,
    imageUrl: BANDIT_PORTRAIT,
    color: "#991b1b",
    x: 805,
    y: 315,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: false,
    locked: false,
    linkActorHp: false,
    // Player sees null exact HP & only healthStatus ("wounded"), DM sees 9/18
    hpCurrent: isDm ? 9 : null,
    hpMax: isDm ? 18 : null,
    hpTemp: isDm ? 0 : null,
    healthStatus: "wounded",
    conditions: [],
    visionRange: 0,
    darkvisionRange: 0,
    lightBrightRange: 0,
    lightDimRange: 0,
    lightColor: "#ffd28a",
    moveUsedCells: 0,
    barMode: "public_bar",
    controlledByUserIds: [],
  };

  const archerToken: Token = {
    id: "tok_archer",
    sceneId: activeScene.id,
    actorId: "actor_archer",
    layer: "tokens",
    name: "Скрытый лучник",
    assetId: null,
    imageUrl: null,
    color: "#7f1d1d",
    x: 945,
    y: 455,
    widthCells: 1,
    heightCells: 1,
    rotation: 0,
    hidden: true,
    locked: false,
    linkActorHp: false,
    hpCurrent: 14,
    hpMax: 14,
    hpTemp: 0,
    healthStatus: "healthy",
    conditions: ["invisible"],
    visionRange: 60,
    darkvisionRange: 0,
    lightBrightRange: 0,
    lightDimRange: 0,
    lightColor: "#ffd28a",
    moveUsedCells: 0,
    barMode: "none",
    controlledByUserIds: [],
  };

  const tokens: Token[] = [eliraToken];
  if (squad !== "solo") tokens.push(torinToken);
  if (squad === "squad4") tokens.push(vasilisaToken, broneslavToken, wolfToken);
  if (scenario !== "explore") tokens.push(banditToken);
  if (isDm) tokens.push(archerToken);

  const doorState = scenario === "explore" ? "closed" : "open";
  const walls = buildOutpostWalls(doorState);

  const encounterEntries = [
    {
      id: "enc_elira",
      tokenId: "tok_elira",
      actorId: "actor_elira",
      name: "Элира",
      initiative: 19,
      tieBreaker: 3,
      groupKey: null,
      hidden: false,
      defeated: false,
    },
    ...(isDm
      ? [
          {
            id: "enc_archer",
            tokenId: "tok_archer",
            actorId: "actor_archer",
            name: "Скрытый лучник",
            initiative: 16,
            tieBreaker: 2,
            groupKey: null,
            hidden: true,
            defeated: false,
          },
        ]
      : []),
    {
      id: "enc_bandit",
      tokenId: "tok_bandit",
      actorId: "actor_bandit",
      name: "Разбойник",
      initiative: 13,
      tieBreaker: 1,
      groupKey: null,
      hidden: false,
      defeated: false,
    },
    ...(squad !== "solo"
      ? [
          {
            id: "enc_torin",
            tokenId: "tok_torin",
            actorId: "actor_torin",
            name: "Торин",
            initiative: 10,
            tieBreaker: 0,
            groupKey: null,
            hidden: false,
            defeated: false,
          },
        ]
      : []),
  ];

  const encounter: Encounter | null =
    scenario === "explore"
      ? null
      : {
          id: "enc_outpost",
          sceneId: activeScene.id,
          active: scenario !== "opening",
          round: scenario === "opening" ? 1 : 2,
          // In hiddenTurn subMode, server sends turnIndex: -1 (hidden entity is acting!)
          turnIndex: scenario === "combat" && subMode === "hiddenTurn" ? -1 : 0,
          entries: encounterEntries,
        };

  const handoutEntry: JournalEntry = {
    id: "jour_handout_1",
    campaignId: DEMO_CAMPAIGN_ID,
    kind: "handout",
    title: "Сорванное донесение разведчика",
    content:
      "«Восточный зал держат двое. Главная дверь не заперта, но у порога разлито горючее масло. Если услышите свист — лучник уже снял тетиву из-за южной колонны».",
    imageAssetId: null,
    imageUrl: null,
    sceneId: activeScene.id,
    x: null,
    y: null,
    sharedWithPlayers: true,
    items: [],
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    updatedAt: Date.now(),
  };

  const messages: ChatMessage[] = [
    {
      id: "msg_1",
      campaignId: DEMO_CAMPAIGN_ID,
      authorUserId: "system",
      authorName: "Система",
      authorColor: "#d9a441",
      kind: "system",
      visibility: "public",
      recipientUserId: null,
      content:
        scenario === "opening" ? "Отряд вошёл в Старую заставу." : scenario === "explore"
          ? "Группа вошла в Старую заставу. Впереди закрытая дубовая дверь, рядом кузнец Борис, доска заказов и запертый сундук."
          : "Раунд 2. Элира заметила разбойника в проёме восточного зала (7,5 м).",
      rollData: null,
      createdAt: Date.now() - 90_000,
    },
    ...(scenario !== "explore" && scenario !== "opening"
      ? [
          {
            id: "msg_2",
            campaignId: DEMO_CAMPAIGN_ID,
            authorUserId: DEMO_PLAYER_ID,
            authorName: "Элира",
            authorColor: "#2b7a78",
            kind: "roll" as const,
            visibility: "public" as const,
            recipientUserId: null,
            content: "Короткий лук: 1d20+6 = 18",
            rollData: {
              formula: "1d20+6",
              total: 18,
              output: "1d20+6: [12]+6 = 18",
              label: "Элира: Внимательность (проём)",
              isCritSuccess: false,
              isCritFail: false,
              groups: [],
            },
            createdAt: Date.now() - 35_000,
          },
        ]
      : []),
  ];

  const hazards: DemoHazardZone[] = [
    {
      id: "haz_oil",
      label: "Разлитое масло / шипы",
      x: 700,
      y: 280,
      width: 70,
      height: 140,
      penaltyLabel: "Опасная зона · труднопроходимая",
    },
  ];

  const worldObjects: DemoWorldObject[] =
    scenario === "explore"
      ? [
          {
            id: "obj_smith",
            name: "Кузнец Борис",
            kind: "npc",
            x: 245,
            y: 315,
            stateLabel: "Торговля и ремонт",
            locked: false,
            opened: false,
            actionLabel: "Поговорить с кузнецом",
            description: "Старый кузнец греет клещи у горна. Может починить щит или подсказать про замок.",
            feedbackText: "Кузнец: «Ключ забрал главарь разбойников»",
            dialogue: {
              speaker: "Кузнец Борис",
              text: "«За восточной дверью засели головорезы. Поможете прогнать — отдам отмычки и поправлю броню!»",
              checks: [
                { id: "chk_smith_pers", label: "Уговорить на аванс (отмычки)", skill: "ХАР +2", dc: 12 },
                { id: "chk_smith_craft", label: "Помочь у горна", skill: "СИЛ +3", dc: 11 },
              ],
            },
          },
          {
            id: "obj_chest",
            name: "Кованый сундук",
            kind: "chest",
            x: 525,
            y: 490,
            stateLabel: "Заперт (СЛ 13)",
            locked: true,
            opened: false,
            actionLabel: "Осмотреть замок сундука",
            description: "Тяжёлый дорожный сундук с железной оковкой. Без ключа или отмычек не откроется.",
            blockedReason: "Сундук заперт — требуется ключ или проверка Ловкости рук",
            feedbackText: "Сундук заперт (нужен ответ сервера на взлом)",
          },
          {
            id: "obj_board",
            name: "Доска заказов",
            kind: "board",
            x: 455,
            y: 105,
            stateLabel: "3 объявления",
            locked: false,
            opened: false,
            actionLabel: "Прочитать объявления",
            description: "Листы с наградой за зачистку тракта и картой подходов к заставе.",
            feedbackText: "Изучен контракт на восточный зал (+50 зм)",
            dialogue: {
              speaker: "Доска заказов заставы",
              text: "«Награда 50 зм: очистить восточное крыло от шайки Красного Клыка и вернуть сундук старосты.»",
              checks: [
                { id: "chk_board_inv", label: "Изучить пометки разведчиков", skill: "ИНТ +1", dc: 10 },
              ],
            },
          },
        ]
      : [];

  const reactionPrompt: DemoReactionPrompt | null =
    scenario === "combat" && subMode === "reaction"
      ? {
          id: "react_1",
          actorName: "Элира",
          trigger: "Разбойник пытается отойти из зоны обстрела за колонну.",
          cost: "1 Реакция",
          options: [
            { id: "opt_shot", label: "Отражение угрозы (выстрел)", effect: "Атака коротким луком · 1d6+4" },
            { id: "opt_skip", label: "Сохранить реакцию", effect: "Пропустить возможность" },
          ],
        }
      : null;

  const groupRoute: DemoRoutePreview | null =
    scenario === "combat" && subMode === "groupRoute"
      ? {
          title: "Групповой маршрут отряда (демо ядра)",
          members: [
            { name: "Элира", cellX: 6, cellY: 4, costFeet: 10 },
            { name: "Торин", cellX: 7, cellY: 4, costFeet: 15 },
          ],
        }
      : null;

  const dialoguePreview: DemoDialoguePreview | null =
    scenario === "combat" && subMode === "groupRoute"
      ? {
          speaker: "Разбойник у проёма",
          text: "«Стойте там! Ещё шаг за порог — и я поджигаю масло!»",
          checks: [
            { id: "chk_pers", label: "Убеждение", skill: "ХАР +2", dc: 13, alliesHelp: "Торин может помочь (преим.)" },
            { id: "chk_intim", label: "Запугивание", skill: "СИЛ +3", dc: 14 },
          ],
        }
      : null;

  return {
    me,
    campaign: {
      id: DEMO_CAMPAIGN_ID,
      name: "Забытый тракт (D&D 2024)",
      system: "dnd2024",
      activeSceneId: activeScene.id,
      settings: {
        diagonalRule: "5-5-5",
        playersCanOpenUnlockedDoors: true,
        defaultEnemyBarMode: "public_bar",
        snapToGrid: true,
      },
    },
    users,
    scenes,
    activeScene,
    tokens,
    actors: makeDemoActors(isDm, squad),
    walls,
    fogStrokes: [],
    encounter,
    messages,
    journal: [
      handoutEntry,
      ...(isDm
        ? [
            {
              id: "jour_dm_note",
              campaignId: DEMO_CAMPAIGN_ID,
              kind: "note" as const,
              title: "Заметка мастера: засада",
              content: "Скрытый лучник на [13, 6] вступает на 2-м раунде, если дверь взломана с шумом.",
              imageAssetId: null,
              imageUrl: null,
              sceneId: activeScene.id,
              x: null,
              y: null,
              sharedWithPlayers: false,
              items: [],
              coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
              updatedAt: Date.now(),
            },
          ]
        : []),
    ],
    shownHandout: scenario === "dm" ? handoutEntry : null,
    activeHeroTokenId: "tok_elira",
    targetTokenId: scenario === "combat" ? "tok_bandit" : null,
    inspectedDoorId: scenario === "explore" ? "door_main" : null,
    hazards,
    worldObjects,
    reactionPrompt,
    groupRoute,
    dialoguePreview,
    heroMovementRemaining: scenario === "combat" ? 15 : 30,
  };
}
