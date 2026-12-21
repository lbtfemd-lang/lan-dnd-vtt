import { z } from "zod";

export const UserRoleSchema = z.enum(["dm", "player"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const GridUnitSchema = z.enum(["ft", "m", "sq"]);
export type GridUnit = z.infer<typeof GridUnitSchema>;

export const DiagonalRuleSchema = z.enum(["5-5-5", "5-10-5"]);
export type DiagonalRule = z.infer<typeof DiagonalRuleSchema>;

export const TokenLayerSchema = z.enum(["props", "tokens", "gm"]);
export type TokenLayer = z.infer<typeof TokenLayerSchema>;

export const BarModeSchema = z.enum(["none", "owner", "public_bar", "public_exact"]);
export type BarMode = z.infer<typeof BarModeSchema>;

export const HealthStatusSchema = z.enum(["healthy", "wounded", "critical", "down"]);
export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export const AssetKindSchema = z.enum(["map", "token", "prop", "audio", "handout"]);
export type AssetKind = z.infer<typeof AssetKindSchema>;

export const WallKindSchema = z.enum(["wall", "door", "secret_door", "window", "one_way"]);
export type WallKind = z.infer<typeof WallKindSchema>;

export const DoorStateSchema = z.enum(["open", "closed", "locked"]);
export type DoorState = z.infer<typeof DoorStateSchema>;

export const DrawingKindSchema = z.enum(["freehand", "rect", "circle", "cone", "line", "cube"]);
export type DrawingKind = z.infer<typeof DrawingKindSchema>;

export const ChatKindSchema = z.enum(["text", "roll", "system"]);
export type ChatKind = z.infer<typeof ChatKindSchema>;

export const ChatVisibilitySchema = z.enum(["public", "dm", "whisper"]);
export type ChatVisibility = z.infer<typeof ChatVisibilitySchema>;

export const CampaignSettingsSchema = z.object({
  diagonalRule: DiagonalRuleSchema.default("5-5-5"),
  playersCanOpenUnlockedDoors: z.boolean().default(true),
  defaultEnemyBarMode: BarModeSchema.default("public_bar"),
  snapToGrid: z.boolean().default(true),
});
export type CampaignSettings = z.infer<typeof CampaignSettingsSchema>;

export const CampaignPublicSchema = z.object({
  id: z.string(),
  name: z.string(),
  system: z.string(),
  activeSceneId: z.string().nullable(),
  settings: CampaignSettingsSchema,
});
export type CampaignPublic = z.infer<typeof CampaignPublicSchema>;

export const UserPublicSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  name: z.string(),
  role: UserRoleSchema,
  color: z.string(),
  avatarAssetId: z.string().nullable(),
  activeSceneId: z.string().nullable(),
  online: z.boolean().default(false),
});
export type UserPublic = z.infer<typeof UserPublicSchema>;

export const AssetPublicSchema = z.object({
  id: z.string(),
  kind: AssetKindSchema,
  originalName: z.string(),
  mimeType: z.string(),
  url: z.string(),
  thumbUrl: z.string().nullable(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  sizeBytes: z.number(),
});
export type AssetPublic = z.infer<typeof AssetPublicSchema>;

export const SceneWeatherSchema = z.enum(["none", "rain", "snow", "fog", "embers"]);
export type SceneWeather = z.infer<typeof SceneWeatherSchema>;

export const SceneSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  name: z.string(),
  sortOrder: z.number(),
  backgroundAssetId: z.string().nullable(),
  backgroundUrl: z.string().nullable(),
  backgroundMimeType: z.string().nullable().default(null),
  width: z.number(),
  height: z.number(),
  gridSize: z.number(),
  gridOffsetX: z.number(),
  gridOffsetY: z.number(),
  gridColor: z.string(),
  gridOpacity: z.number(),
  cellDistance: z.number(),
  gridUnit: GridUnitSchema,
  fogEnabled: z.boolean(),
  lightingEnabled: z.boolean(),
  globalLight: z.boolean(),
  ambientColor: z.string(),
  ambientDarkness: z.number(),
  weather: SceneWeatherSchema.default("none"),
  ambientAudioAssetId: z.string().nullable().default(null),
  ambientVolume: z.number().default(0.4),
});
export type Scene = z.infer<typeof SceneSchema>;

export const TokenSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  actorId: z.string().nullable(),
  layer: TokenLayerSchema,
  name: z.string(),
  assetId: z.string().nullable(),
  imageUrl: z.string().nullable(),
  color: z.string(),
  x: z.number(),
  y: z.number(),
  widthCells: z.number(),
  heightCells: z.number(),
  rotation: z.number(),
  hidden: z.boolean(),
  locked: z.boolean(),
  linkActorHp: z.boolean(),
  hpCurrent: z.number().nullable(),
  hpMax: z.number().nullable(),
  hpTemp: z.number().nullable(),
  healthStatus: HealthStatusSchema.nullable(),
  conditions: z.array(z.string()),
  visionRange: z.number(),
  darkvisionRange: z.number(),
  lightBrightRange: z.number(),
  lightDimRange: z.number(),
  lightColor: z.string(),
  moveUsedCells: z.number(),
  barMode: BarModeSchema,
  controlledByUserIds: z.array(z.string()),
});
export type Token = z.infer<typeof TokenSchema>;

export const WallSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
  kind: WallKindSchema,
  doorState: DoorStateSchema.nullable(),
  blocksLight: z.boolean(),
  blocksSight: z.boolean(),
  blocksMovement: z.boolean(),
});
export type Wall = z.infer<typeof WallSchema>;

export const DrawingSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  authorUserId: z.string(),
  layer: z.enum(["drawings", "templates", "gm"]),
  kind: DrawingKindSchema,
  data: z.record(z.unknown()),
  color: z.string(),
  fillAlpha: z.number(),
  hidden: z.boolean(),
});
export type Drawing = z.infer<typeof DrawingSchema>;

export const FogStrokeSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  mode: z.enum(["reveal", "hide"]),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  createdAt: z.number(),
});
export type FogStroke = z.infer<typeof FogStrokeSchema>;

export const AudioSfxSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  name: z.string(),
  assetId: z.string(),
  url: z.string(),
  volume: z.number().min(0).max(1),
  sortOrder: z.number(),
});
export type AudioSfx = z.infer<typeof AudioSfxSchema>;

export const AudioAmbientStateSchema = z.object({
  assetId: z.string().nullable(),
  url: z.string().nullable(),
  title: z.string().nullable(),
  volume: z.number().min(0).max(1),
  playing: z.boolean(),
});
export type AudioAmbientState = z.infer<typeof AudioAmbientStateSchema>;

export const JournalKindSchema = z.enum(["note", "handout", "pin", "loot"]);
export type JournalKind = z.infer<typeof JournalKindSchema>;

export const LootItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  quantity: z.number().int().min(1),
  weight: z.number().min(0).default(0),
  notes: z.string().default(""),
});

export const CoinsSchema = z.object({
  cp: z.number().int().min(0).default(0),
  sp: z.number().int().min(0).default(0),
  ep: z.number().int().min(0).default(0),
  gp: z.number().int().min(0).default(0),
  pp: z.number().int().min(0).default(0),
});

export const JournalEntrySchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  kind: JournalKindSchema,
  title: z.string(),
  content: z.string(),
  imageAssetId: z.string().nullable(),
  imageUrl: z.string().nullable(),
  sceneId: z.string().nullable(),
  x: z.number().nullable(),
  y: z.number().nullable(),
  sharedWithPlayers: z.boolean(),
  items: z.array(LootItemSchema).default([]),
  coins: CoinsSchema.default({ cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }),
  updatedAt: z.number(),
});
export type JournalEntry = z.infer<typeof JournalEntrySchema>;

export const CompendiumKindSchema = z.enum(["monster", "spell", "item"]);
export type CompendiumKind = z.infer<typeof CompendiumKindSchema>;

export const CompendiumEntrySchema = z.object({
  id: z.string(),
  kind: CompendiumKindSchema,
  name: z.string(),
  subtitle: z.string(),
  data: z.record(z.unknown()),
});
export type CompendiumEntry = z.infer<typeof CompendiumEntrySchema>;

export const EncounterEntrySchema = z.object({
  id: z.string(),
  tokenId: z.string().nullable(),
  actorId: z.string().nullable(),
  name: z.string(),
  initiative: z.number(),
  tieBreaker: z.number().default(0),
  groupKey: z.string().nullable().default(null),
  hidden: z.boolean().default(false),
  defeated: z.boolean().default(false),
});
export type EncounterEntry = z.infer<typeof EncounterEntrySchema>;

export const EncounterSchema = z.object({
  id: z.string(),
  sceneId: z.string(),
  active: z.boolean(),
  round: z.number(),
  turnIndex: z.number(),
  entries: z.array(EncounterEntrySchema),
});
export type Encounter = z.infer<typeof EncounterSchema>;

export const RollResultGroupSchema = z.object({
  notation: z.string(),
  rolls: z.array(
    z.object({
      value: z.number(),
      sides: z.number().nullable(),
      discarded: z.boolean(),
      modifierFlags: z.string().optional(),
    })
  ),
});

export const RollDataSchema = z.object({
  formula: z.string(),
  total: z.number(),
  output: z.string(),
  label: z.string().optional(),
  isCritSuccess: z.boolean().default(false),
  isCritFail: z.boolean().default(false),
  groups: z.array(RollResultGroupSchema).default([]),
});
export type RollData = z.infer<typeof RollDataSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  campaignId: z.string(),
  authorUserId: z.string(),
  authorName: z.string(),
  authorColor: z.string(),
  kind: ChatKindSchema,
  visibility: ChatVisibilitySchema,
  recipientUserId: z.string().nullable(),
  content: z.string(),
  rollData: RollDataSchema.nullable(),
  createdAt: z.number(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export function computeHealthStatus(
  current: number | null,
  max: number | null
): HealthStatus | null {
  if (current === null || max === null || max <= 0) return null;
  if (current <= 0) return "down";
  const ratio = current / max;
  if (ratio > 0.75) return "healthy";
  if (ratio > 0.25) return "wounded";
  return "critical";
}
