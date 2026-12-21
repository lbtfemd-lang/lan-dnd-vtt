import { integer, real, sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";

export const campaigns = sqliteTable("campaigns", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  system: text("system").notNull().default("dnd5e"),
  dmPinHash: text("dm_pin_hash").notNull(),
  activeSceneId: text("active_scene_id"),
  settingsJson: text("settings_json").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  role: text("role").notNull().default("player"),
  color: text("color").notNull().default("#4f8cff"),
  avatarAssetId: text("avatar_asset_id"),
  activeSceneId: text("active_scene_id"),
  sessionTokenHash: text("session_token_hash"),
  lastSeenAt: integer("last_seen_at").notNull(),
});

export const assets = sqliteTable("assets", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  hash: text("hash").notNull(),
  storagePath: text("storage_path").notNull(),
  thumbPath: text("thumb_path"),
  width: integer("width"),
  height: integer("height"),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const scenes = sqliteTable("scenes", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  backgroundAssetId: text("background_asset_id"),
  width: integer("width").notNull().default(2100),
  height: integer("height").notNull().default(1400),
  gridSize: real("grid_size").notNull().default(70),
  gridOffsetX: real("grid_offset_x").notNull().default(0),
  gridOffsetY: real("grid_offset_y").notNull().default(0),
  gridColor: text("grid_color").notNull().default("#ffffff"),
  gridOpacity: real("grid_opacity").notNull().default(0.2),
  cellDistance: real("cell_distance").notNull().default(5),
  gridUnit: text("grid_unit").notNull().default("ft"),
  fogEnabled: integer("fog_enabled", { mode: "boolean" }).notNull().default(false),
  lightingEnabled: integer("lighting_enabled", { mode: "boolean" }).notNull().default(false),
  globalLight: integer("global_light", { mode: "boolean" }).notNull().default(true),
  ambientColor: text("ambient_color").notNull().default("#0b0f1a"),
  ambientDarkness: real("ambient_darkness").notNull().default(0.65),
  weather: text("weather").notNull().default("none"),
  ambientAudioAssetId: text("ambient_audio_asset_id"),
  ambientVolume: real("ambient_volume").notNull().default(0.4),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const actors = sqliteTable("actors", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("pc"),
  isTemplate: integer("is_template", { mode: "boolean" }).notNull().default(false),
  name: text("name").notNull(),
  ownerUserId: text("owner_user_id"),
  defaultTokenAssetId: text("default_token_asset_id"),
  visibility: text("visibility").notNull().default("public"),
  statsJson: text("stats_json").notNull().default("{}"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const tokens = sqliteTable("tokens", {
  id: text("id").primaryKey(),
  sceneId: text("scene_id")
    .notNull()
    .references(() => scenes.id, { onDelete: "cascade" }),
  actorId: text("actor_id"),
  layer: text("layer").notNull().default("tokens"),
  name: text("name").notNull(),
  assetId: text("asset_id"),
  color: text("color").notNull().default("#4f8cff"),
  x: real("x").notNull(),
  y: real("y").notNull(),
  widthCells: real("width_cells").notNull().default(1),
  heightCells: real("height_cells").notNull().default(1),
  rotation: real("rotation").notNull().default(0),
  hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
  locked: integer("locked", { mode: "boolean" }).notNull().default(false),
  linkActorHp: integer("link_actor_hp", { mode: "boolean" }).notNull().default(false),
  hpCurrent: integer("hp_current"),
  hpMax: integer("hp_max"),
  hpTemp: integer("hp_temp"),
  conditionsJson: text("conditions_json").notNull().default("[]"),
  visionRange: real("vision_range").notNull().default(0),
  darkvisionRange: real("darkvision_range").notNull().default(0),
  lightBrightRange: real("light_bright_range").notNull().default(0),
  lightDimRange: real("light_dim_range").notNull().default(0),
  lightColor: text("light_color").notNull().default("#ffd28a"),
  moveUsedCells: real("move_used_cells").notNull().default(0),
  barMode: text("bar_mode").notNull().default("public_bar"),
  controlledByUserIdsJson: text("controlled_by_user_ids_json").notNull().default("[]"),
  createdAt: integer("created_at").notNull(),
});

export const walls = sqliteTable("walls", {
  id: text("id").primaryKey(),
  sceneId: text("scene_id")
    .notNull()
    .references(() => scenes.id, { onDelete: "cascade" }),
  x1: real("x1").notNull(),
  y1: real("y1").notNull(),
  x2: real("x2").notNull(),
  y2: real("y2").notNull(),
  kind: text("kind").notNull().default("wall"),
  doorState: text("door_state"),
  blocksLight: integer("blocks_light", { mode: "boolean" }).notNull().default(true),
  blocksSight: integer("blocks_sight", { mode: "boolean" }).notNull().default(true),
  blocksMovement: integer("blocks_movement", { mode: "boolean" }).notNull().default(true),
});

export const drawings = sqliteTable("drawings", {
  id: text("id").primaryKey(),
  sceneId: text("scene_id")
    .notNull()
    .references(() => scenes.id, { onDelete: "cascade" }),
  authorUserId: text("author_user_id").notNull(),
  layer: text("layer").notNull().default("drawings"),
  kind: text("kind").notNull(),
  dataJson: text("data_json").notNull(),
  color: text("color").notNull().default("#fbbf24"),
  fillAlpha: real("fill_alpha").notNull().default(0.25),
  hidden: integer("hidden", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
});

export const encounters = sqliteTable("encounters", {
  id: text("id").primaryKey(),
  sceneId: text("scene_id")
    .notNull()
    .unique()
    .references(() => scenes.id, { onDelete: "cascade" }),
  active: integer("active", { mode: "boolean" }).notNull().default(false),
  round: integer("round").notNull().default(1),
  turnIndex: integer("turn_index").notNull().default(0),
  entriesJson: text("entries_json").notNull().default("[]"),
});

export const chatMessages = sqliteTable("chat_messages", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  authorUserId: text("author_user_id").notNull(),
  kind: text("kind").notNull(),
  visibility: text("visibility").notNull().default("public"),
  recipientUserId: text("recipient_user_id"),
  content: text("content").notNull(),
  rollDataJson: text("roll_data_json"),
  createdAt: integer("created_at").notNull(),
});

export const fogStrokes = sqliteTable("fog_strokes", {
  id: text("id").primaryKey(),
  sceneId: text("scene_id")
    .notNull()
    .references(() => scenes.id, { onDelete: "cascade" }),
  mode: text("mode").notNull().default("reveal"),
  x: real("x").notNull(),
  y: real("y").notNull(),
  width: real("width").notNull(),
  height: real("height").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const journalEntries = sqliteTable("journal_entries", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().default("note"),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  imageAssetId: text("image_asset_id"),
  sceneId: text("scene_id"),
  x: real("x"),
  y: real("y"),
  sharedWithPlayers: integer("shared_with_players", { mode: "boolean" }).notNull().default(false),
  itemsJson: text("items_json").notNull().default("[]"),
  coinsJson: text("coins_json").notNull().default('{"cp":0,"sp":0,"ep":0,"gp":0,"pp":0}'),
  updatedAt: integer("updated_at").notNull(),
});

export const compendiumEntries = sqliteTable("compendium_entries", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  subtitle: text("subtitle").notNull().default(""),
  dataJson: text("data_json").notNull().default("{}"),
});

export const audioSfx = sqliteTable("audio_sfx", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  assetId: text("asset_id").notNull(),
  volume: real("volume").notNull().default(0.7),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const fogExplored = sqliteTable(
  "fog_explored",
  {
    sceneId: text("scene_id")
      .notNull()
      .references(() => scenes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    maskJson: text("mask_json").notNull().default("[]"),
  },
  (table) => [primaryKey({ columns: [table.sceneId, table.userId] })]
);
