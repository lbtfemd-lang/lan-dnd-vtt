import { z } from "zod";
import {
  ActorKindSchema,
  ActorStatsSchema,
  ActorVisibilitySchema,
  type Actor,
  type ActorStats,
} from "./dnd.js";
import {
  BarModeSchema,
  CampaignPublicSchema,
  ChatMessageSchema,
  ChatVisibilitySchema,
  CoinsSchema,
  CompendiumEntrySchema,
  DoorStateSchema,
  DrawingKindSchema,
  DrawingSchema,
  EncounterEntrySchema,
  EncounterSchema,
  FogStrokeSchema,
  GridUnitSchema,
  JournalKindSchema,
  LootItemSchema,
  SceneSchema,
  SceneWeatherSchema,
  TokenLayerSchema,
  TokenSchema,
  UserPublicSchema,
  UserRoleSchema,
  WallKindSchema,
  WallSchema,
  type AudioAmbientState,
  type AudioSfx,
  type CampaignPublic,
  type ChatMessage,
  type CompendiumEntry,
  type Drawing,
  type Encounter,
  type EncounterEntry,
  type FogStroke,
  type JournalEntry,
  type Scene,
  type Token,
  type UserPublic,
  type Wall,
} from "./schemas.js";

export type AckResponse<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const AuthJoinPayloadSchema = z.object({
  name: z.string().trim().min(1).max(32),
  role: UserRoleSchema.default("player"),
  pin: z.string().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  sessionToken: z.string().optional(),
});
export type AuthJoinPayload = z.infer<typeof AuthJoinPayloadSchema>;

export const SceneCreatePayloadSchema = z.object({
  name: z.string().trim().min(1).max(64),
  backgroundAssetId: z.string().nullable().optional(),
  width: z.number().positive().max(16384).default(2100),
  height: z.number().positive().max(16384).default(1400),
  gridSize: z.number().min(16).max(512).default(70),
  cellDistance: z.number().positive().default(5),
  gridUnit: GridUnitSchema.default("ft"),
});

export const SceneUpdatePayloadSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(64).optional(),
  backgroundAssetId: z.string().nullable().optional(),
  width: z.number().positive().max(16384).optional(),
  height: z.number().positive().max(16384).optional(),
  gridSize: z.number().min(16).max(512).optional(),
  gridOffsetX: z.number().optional(),
  gridOffsetY: z.number().optional(),
  gridColor: z.string().optional(),
  gridOpacity: z.number().min(0).max(1).optional(),
  cellDistance: z.number().positive().optional(),
  gridUnit: GridUnitSchema.optional(),
  fogEnabled: z.boolean().optional(),
  lightingEnabled: z.boolean().optional(),
  globalLight: z.boolean().optional(),
  ambientColor: z.string().optional(),
  ambientDarkness: z.number().min(0).max(1).optional(),
  weather: SceneWeatherSchema.optional(),
  ambientAudioAssetId: z.string().nullable().optional(),
  ambientVolume: z.number().min(0).max(1).optional(),
});

export const TokenCreatePayloadSchema = z.object({
  sceneId: z.string(),
  name: z.string().trim().min(1).max(64),
  assetId: z.string().nullable().optional(),
  layer: TokenLayerSchema.default("tokens"),
  color: z.string().default("#4f8cff"),
  x: z.number(),
  y: z.number(),
  widthCells: z.number().min(0.5).max(8).default(1),
  heightCells: z.number().min(0.5).max(8).default(1),
  hidden: z.boolean().default(false),
  hpCurrent: z.number().int().nullable().optional(),
  hpMax: z.number().int().nullable().optional(),
  barMode: BarModeSchema.optional(),
  controlledByUserIds: z.array(z.string()).default([]),
});

export const TokenMovePayloadSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  snap: z.boolean().default(true),
});

export const TokenPreviewMovePayloadSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
});

export const TokenUpdatePayloadSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(64).optional(),
  layer: TokenLayerSchema.optional(),
  color: z.string().optional(),
  hidden: z.boolean().optional(),
  locked: z.boolean().optional(),
  rotation: z.number().optional(),
  widthCells: z.number().min(0.5).max(8).optional(),
  heightCells: z.number().min(0.5).max(8).optional(),
  hpCurrent: z.number().int().nullable().optional(),
  hpMax: z.number().int().nullable().optional(),
  hpTemp: z.number().int().nullable().optional(),
  conditions: z.array(z.string()).optional(),
  moveUsedCells: z.number().min(0).optional(),
  visionRange: z.number().min(0).optional(),
  darkvisionRange: z.number().min(0).optional(),
  lightBrightRange: z.number().min(0).optional(),
  lightDimRange: z.number().min(0).optional(),
  lightColor: z.string().optional(),
  barMode: BarModeSchema.optional(),
  controlledByUserIds: z.array(z.string()).optional(),
});

export const WallUpsertPayloadSchema = z.object({
  id: z.string().optional(),
  sceneId: z.string(),
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
  kind: WallKindSchema.default("wall"),
  doorState: DoorStateSchema.nullable().default(null),
  blocksLight: z.boolean().default(true),
  blocksSight: z.boolean().default(true),
  blocksMovement: z.boolean().default(true),
});

export const DoorTogglePayloadSchema = z.object({
  id: z.string(),
  state: DoorStateSchema.optional(),
});

export const DrawingCreatePayloadSchema = z.object({
  sceneId: z.string(),
  layer: z.enum(["drawings", "templates", "gm"]).default("templates"),
  kind: DrawingKindSchema,
  data: z.record(z.unknown()),
  color: z.string().default("#f97316"),
  fillAlpha: z.number().min(0).max(1).default(0.28),
  hidden: z.boolean().default(false),
});

export const FogStrokeCreatePayloadSchema = z.object({
  sceneId: z.string(),
  mode: z.enum(["reveal", "hide"]),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const ActorCreatePayloadSchema = z.object({
  name: z.string().trim().min(1).max(64),
  kind: ActorKindSchema.default("pc"),
  isTemplate: z.boolean().default(false),
  ownerUserId: z.string().nullable().optional(),
  visibility: ActorVisibilitySchema.optional(),
  defaultTokenAssetId: z.string().nullable().optional(),
  stats: ActorStatsSchema.optional(),
});

export const ActorUpdatePayloadSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(64).optional(),
  kind: ActorKindSchema.optional(),
  isTemplate: z.boolean().optional(),
  ownerUserId: z.string().nullable().optional(),
  visibility: ActorVisibilitySchema.optional(),
  defaultTokenAssetId: z.string().nullable().optional(),
  stats: ActorStatsSchema.optional(),
});

export const ActorSpawnTokenPayloadSchema = z.object({
  actorId: z.string(),
  sceneId: z.string(),
  x: z.number(),
  y: z.number(),
  hidden: z.boolean().default(false),
  name: z.string().trim().min(1).max(64).optional(),
});

export const EncounterUpsertEntryPayloadSchema = z.object({
  sceneId: z.string(),
  entry: EncounterEntrySchema,
});

export const EncounterRollInitiativePayloadSchema = z.object({
  sceneId: z.string(),
  entryIds: z.array(z.string()).optional(),
});

export const TokenDamagePayloadSchema = z.object({
  id: z.string(),
  delta: z.number().int(), // negative = damage, positive = heal
});

export const ChatSendPayloadSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  visibility: ChatVisibilitySchema.default("public"),
  recipientUserId: z.string().nullable().optional(),
});

export const DiceRollPayloadSchema = z.object({
  formula: z.string().trim().min(1).max(200),
  label: z.string().max(100).optional(),
  visibility: ChatVisibilitySchema.default("public"),
  recipientUserId: z.string().nullable().optional(),
});

export const CameraPingPayloadSchema = z.object({
  sceneId: z.string(),
  x: z.number(),
  y: z.number(),
});

export const SessionSnapshotSchema = z.object({
  me: UserPublicSchema,
  sessionToken: z.string(),
  campaign: CampaignPublicSchema,
  users: z.array(UserPublicSchema),
  scenes: z.array(SceneSchema),
  activeScene: SceneSchema.nullable(),
  tokens: z.array(TokenSchema),
  walls: z.array(WallSchema),
  drawings: z.array(DrawingSchema),
  encounter: EncounterSchema.nullable(),
  messages: z.array(ChatMessageSchema),
});
export type SessionSnapshot = {
  me: UserPublic;
  sessionToken: string;
  campaign: CampaignPublic;
  users: UserPublic[];
  scenes: Scene[];
  activeScene: Scene | null;
  tokens: Token[];
  actors: Actor[];
  walls: Wall[];
  drawings: Drawing[];
  fogStrokes: FogStroke[];
  encounter: Encounter | null;
  messages: ChatMessage[];
  audioSfx: AudioSfx[];
  ambient: AudioAmbientState;
  journal: JournalEntry[];
  compendium: CompendiumEntry[];
};

export interface ClientToServerEvents {
  "auth:join": (
    payload: AuthJoinPayload,
    ack: (res: AckResponse<SessionSnapshot>) => void
  ) => void;
  "scene:create": (
    payload: z.infer<typeof SceneCreatePayloadSchema>,
    ack: (res: AckResponse<Scene>) => void
  ) => void;
  "scene:update": (
    payload: z.infer<typeof SceneUpdatePayloadSchema>,
    ack: (res: AckResponse<Scene>) => void
  ) => void;
  "scene:setActive": (
    payload: { sceneId: string; userIds?: string[] },
    ack: (res: AckResponse<{ sceneId: string }>) => void
  ) => void;
  "token:create": (
    payload: z.infer<typeof TokenCreatePayloadSchema>,
    ack: (res: AckResponse<Token>) => void
  ) => void;
  "token:previewMove": (payload: z.infer<typeof TokenPreviewMovePayloadSchema>) => void;
  "token:move": (
    payload: z.infer<typeof TokenMovePayloadSchema>,
    ack: (res: AckResponse<Token>) => void
  ) => void;
  "token:update": (
    payload: z.infer<typeof TokenUpdatePayloadSchema>,
    ack: (res: AckResponse<Token>) => void
  ) => void;
  "token:damage": (
    payload: z.infer<typeof TokenDamagePayloadSchema>,
    ack: (res: AckResponse<Token>) => void
  ) => void;
  "token:delete": (
    payload: { id: string },
    ack: (res: AckResponse<{ id: string }>) => void
  ) => void;
  "actor:create": (
    payload: z.infer<typeof ActorCreatePayloadSchema>,
    ack: (res: AckResponse<Actor>) => void
  ) => void;
  "actor:update": (
    payload: z.infer<typeof ActorUpdatePayloadSchema>,
    ack: (res: AckResponse<Actor>) => void
  ) => void;
  "actor:duplicate": (
    payload: { id: string; asInstance?: boolean },
    ack: (res: AckResponse<Actor>) => void
  ) => void;
  "actor:delete": (
    payload: { id: string },
    ack: (res: AckResponse<{ id: string }>) => void
  ) => void;
  "actor:spawnToken": (
    payload: z.infer<typeof ActorSpawnTokenPayloadSchema>,
    ack: (res: AckResponse<Token>) => void
  ) => void;
  "actor:rest": (
    payload: { actorId: string; type: "short" | "long"; spendHitDice?: number },
    ack: (res: AckResponse<Actor>) => void
  ) => void;
  "combat:attack": (
    payload: {
      attackerActorId: string;
      actionId: string;
      targetTokenId: string;
      mode?: "normal" | "adv" | "dis";
    },
    ack: (
      res: AckResponse<{
        hit: boolean;
        crit: boolean;
        fumble: boolean;
        attackTotal: number;
        targetAc: number;
        damageApplied: number;
        concentrationDc: number | null;
      }>
    ) => void
  ) => void;
  "encounter:start": (
    payload: { sceneId: string },
    ack: (res: AckResponse<Encounter>) => void
  ) => void;
  "encounter:end": (
    payload: { sceneId: string },
    ack: (res: AckResponse<{ sceneId: string }>) => void
  ) => void;
  "encounter:nextTurn": (
    payload: { sceneId: string },
    ack: (res: AckResponse<Encounter>) => void
  ) => void;
  "encounter:prevTurn": (
    payload: { sceneId: string },
    ack: (res: AckResponse<Encounter>) => void
  ) => void;
  "encounter:upsertEntry": (
    payload: { sceneId: string; entry: EncounterEntry },
    ack: (res: AckResponse<Encounter>) => void
  ) => void;
  "encounter:removeEntry": (
    payload: { sceneId: string; entryId: string },
    ack: (res: AckResponse<Encounter>) => void
  ) => void;
  "encounter:rollInitiative": (
    payload: { sceneId: string; entryIds?: string[] },
    ack: (res: AckResponse<Encounter>) => void
  ) => void;
  "wall:upsert": (
    payload: z.infer<typeof WallUpsertPayloadSchema>,
    ack: (res: AckResponse<Wall>) => void
  ) => void;
  "wall:delete": (
    payload: { id: string },
    ack: (res: AckResponse<{ id: string }>) => void
  ) => void;
  "door:toggle": (
    payload: z.infer<typeof DoorTogglePayloadSchema>,
    ack: (res: AckResponse<Wall>) => void
  ) => void;
  "drawing:create": (
    payload: z.infer<typeof DrawingCreatePayloadSchema>,
    ack: (res: AckResponse<Drawing>) => void
  ) => void;
  "drawing:delete": (
    payload: { id: string },
    ack: (res: AckResponse<{ id: string }>) => void
  ) => void;
  "drawing:clear": (
    payload: { sceneId: string; layer?: "drawings" | "templates" | "gm" },
    ack: (res: AckResponse<{ sceneId: string }>) => void
  ) => void;
  "fog:stroke": (
    payload: z.infer<typeof FogStrokeCreatePayloadSchema>,
    ack: (res: AckResponse<FogStroke>) => void
  ) => void;
  "fog:reset": (
    payload: { sceneId: string },
    ack: (res: AckResponse<{ sceneId: string }>) => void
  ) => void;
  "history:undo": (
    payload: { sceneId: string },
    ack: (res: AckResponse<{ label: string }>) => void
  ) => void;
  "audio:ambient": (
    payload: { assetId: string | null; title?: string | null; volume: number; playing: boolean },
    ack: (res: AckResponse<AudioAmbientState>) => void
  ) => void;
  "audio:sfxCreate": (
    payload: { name: string; assetId: string; volume?: number },
    ack: (res: AckResponse<AudioSfx>) => void
  ) => void;
  "audio:sfxDelete": (
    payload: { id: string },
    ack: (res: AckResponse<{ id: string }>) => void
  ) => void;
  "audio:sfxPlay": (payload: { id: string }) => void;
  "journal:upsert": (
    payload: {
      id?: string;
      kind: z.infer<typeof JournalKindSchema>;
      title: string;
      content: string;
      imageAssetId?: string | null;
      sceneId?: string | null;
      x?: number | null;
      y?: number | null;
      sharedWithPlayers?: boolean;
      items?: z.infer<typeof LootItemSchema>[];
      coins?: z.infer<typeof CoinsSchema>;
    },
    ack: (res: AckResponse<JournalEntry>) => void
  ) => void;
  "journal:delete": (
    payload: { id: string },
    ack: (res: AckResponse<{ id: string }>) => void
  ) => void;
  "journal:showHandout": (payload: { id: string }) => void;
  "journal:takeLoot": (
    payload: { journalId: string; itemId?: string; targetActorId: string; takeCoins?: boolean },
    ack: (res: AckResponse<{ ok: true }>) => void
  ) => void;
  "actor:transferItem": (
    payload: { fromActorId: string; toActorId: string; itemId: string },
    ack: (res: AckResponse<{ ok: true }>) => void
  ) => void;
  "compendium:import": (
    payload: { entries: CompendiumEntry[] },
    ack: (res: AckResponse<{ imported: number }>) => void
  ) => void;
  "compendium:addToCampaign": (
    payload: { entryId: string; targetActorId?: string },
    ack: (res: AckResponse<{ message: string }>) => void
  ) => void;
  "chat:send": (
    payload: z.infer<typeof ChatSendPayloadSchema>,
    ack: (res: AckResponse<ChatMessage>) => void
  ) => void;
  "dice:roll": (
    payload: z.infer<typeof DiceRollPayloadSchema>,
    ack: (res: AckResponse<ChatMessage>) => void
  ) => void;
  "camera:ping": (payload: z.infer<typeof CameraPingPayloadSchema>) => void;
  "camera:pull": (payload: z.infer<typeof CameraPingPayloadSchema>) => void;
}

export interface ServerToClientEvents {
  "users:updated": (users: UserPublic[]) => void;
  "scene:listUpdated": (scenes: Scene[]) => void;
  "scene:updated": (scene: Scene) => void;
  "scene:switched": (payload: {
    scene: Scene;
    tokens: Token[];
    walls: Wall[];
    drawings: Drawing[];
    fogStrokes: FogStroke[];
    encounter: Encounter | null;
  }) => void;
  "token:created": (token: Token) => void;
  "token:previewMoved": (payload: { id: string; x: number; y: number; userId: string }) => void;
  "token:updated": (token: Token) => void;
  "token:deleted": (payload: { id: string }) => void;
  "actor:created": (actor: Actor) => void;
  "actor:updated": (actor: Actor) => void;
  "actor:deleted": (payload: { id: string }) => void;
  "wall:upserted": (wall: Wall) => void;
  "wall:deleted": (payload: { id: string }) => void;
  "drawing:created": (drawing: Drawing) => void;
  "drawing:deleted": (payload: { id: string }) => void;
  "drawing:cleared": (payload: { sceneId: string; layer?: "drawings" | "templates" | "gm" }) => void;
  "fog:stroked": (stroke: FogStroke) => void;
  "fog:reset": (payload: { sceneId: string }) => void;
  "encounter:updated": (encounter: Encounter | null) => void;
  "chat:message": (message: ChatMessage) => void;
  "camera:pinged": (payload: { sceneId: string; x: number; y: number; color: string; name: string }) => void;
  "camera:pulled": (payload: { sceneId: string; x: number; y: number }) => void;
  "audio:ambientChanged": (state: AudioAmbientState) => void;
  "audio:sfxUpdated": (items: AudioSfx[]) => void;
  "audio:sfxPlayed": (payload: { url: string; name: string; volume: number }) => void;
  "journal:upserted": (entry: JournalEntry) => void;
  "journal:deleted": (payload: { id: string }) => void;
  "journal:handoutShown": (entry: JournalEntry) => void;
  "compendium:updated": (entries: CompendiumEntry[]) => void;
  "toast:error": (message: string) => void;
  "toast:info": (message: string) => void;
}

export type { ActorStats };
