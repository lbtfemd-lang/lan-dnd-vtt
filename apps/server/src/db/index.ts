import crypto from "node:crypto";
import fs from "node:fs";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { ActorStatsSchema } from "@vtt/shared";
import { config } from "../env.js";
import * as schema from "./schema.js";

fs.mkdirSync(config.dataDir, { recursive: true });
fs.mkdirSync(config.uploadsDir, { recursive: true });

export const sqlite: Database.Database = new Database(config.dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });

export function hashSecret(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function initDatabase(): { campaignId: string } {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS campaigns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      system TEXT NOT NULL DEFAULT 'dnd5e',
      dm_pin_hash TEXT NOT NULL,
      active_scene_id TEXT,
      settings_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'player',
      color TEXT NOT NULL DEFAULT '#4f8cff',
      avatar_asset_id TEXT,
      active_scene_id TEXT,
      session_token_hash TEXT,
      last_seen_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      hash TEXT NOT NULL,
      storage_path TEXT NOT NULL,
      thumb_path TEXT,
      width INTEGER,
      height INTEGER,
      size_bytes INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      UNIQUE(campaign_id, hash)
    );

    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      background_asset_id TEXT,
      width INTEGER NOT NULL DEFAULT 2100,
      height INTEGER NOT NULL DEFAULT 1400,
      grid_size REAL NOT NULL DEFAULT 70,
      grid_offset_x REAL NOT NULL DEFAULT 0,
      grid_offset_y REAL NOT NULL DEFAULT 0,
      grid_color TEXT NOT NULL DEFAULT '#ffffff',
      grid_opacity REAL NOT NULL DEFAULT 0.2,
      cell_distance REAL NOT NULL DEFAULT 5,
      grid_unit TEXT NOT NULL DEFAULT 'ft',
      fog_enabled INTEGER NOT NULL DEFAULT 0,
      lighting_enabled INTEGER NOT NULL DEFAULT 0,
      global_light INTEGER NOT NULL DEFAULT 1,
      ambient_color TEXT NOT NULL DEFAULT '#0b0f1a',
      ambient_darkness REAL NOT NULL DEFAULT 0.65,
      ambient_audio_asset_id TEXT,
      ambient_volume REAL NOT NULL DEFAULT 0.4,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS actors (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'pc',
      is_template INTEGER NOT NULL DEFAULT 0,
      name TEXT NOT NULL,
      owner_user_id TEXT,
      default_token_asset_id TEXT,
      visibility TEXT NOT NULL DEFAULT 'public',
      stats_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tokens (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      actor_id TEXT,
      layer TEXT NOT NULL DEFAULT 'tokens',
      name TEXT NOT NULL,
      asset_id TEXT,
      color TEXT NOT NULL DEFAULT '#4f8cff',
      x REAL NOT NULL,
      y REAL NOT NULL,
      width_cells REAL NOT NULL DEFAULT 1,
      height_cells REAL NOT NULL DEFAULT 1,
      rotation REAL NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0,
      locked INTEGER NOT NULL DEFAULT 0,
      link_actor_hp INTEGER NOT NULL DEFAULT 0,
      hp_current INTEGER,
      hp_max INTEGER,
      hp_temp INTEGER,
      conditions_json TEXT NOT NULL DEFAULT '[]',
      vision_range REAL NOT NULL DEFAULT 0,
      darkvision_range REAL NOT NULL DEFAULT 0,
      light_bright_range REAL NOT NULL DEFAULT 0,
      light_dim_range REAL NOT NULL DEFAULT 0,
      light_color TEXT NOT NULL DEFAULT '#ffd28a',
      move_used_cells REAL NOT NULL DEFAULT 0,
      bar_mode TEXT NOT NULL DEFAULT 'public_bar',
      controlled_by_user_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS walls (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      x1 REAL NOT NULL,
      y1 REAL NOT NULL,
      x2 REAL NOT NULL,
      y2 REAL NOT NULL,
      kind TEXT NOT NULL DEFAULT 'wall',
      door_state TEXT,
      blocks_light INTEGER NOT NULL DEFAULT 1,
      blocks_sight INTEGER NOT NULL DEFAULT 1,
      blocks_movement INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS drawings (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL,
      layer TEXT NOT NULL DEFAULT 'drawings',
      kind TEXT NOT NULL,
      data_json TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#fbbf24',
      fill_alpha REAL NOT NULL DEFAULT 0.25,
      hidden INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS encounters (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL UNIQUE REFERENCES scenes(id) ON DELETE CASCADE,
      active INTEGER NOT NULL DEFAULT 0,
      round INTEGER NOT NULL DEFAULT 1,
      turn_index INTEGER NOT NULL DEFAULT 0,
      entries_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'public',
      recipient_user_id TEXT,
      content TEXT NOT NULL,
      roll_data_json TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fog_strokes (
      id TEXT PRIMARY KEY,
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      mode TEXT NOT NULL DEFAULT 'reveal',
      x REAL NOT NULL,
      y REAL NOT NULL,
      width REAL NOT NULL,
      height REAL NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audio_sfx (
      id TEXT PRIMARY KEY,
      campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      asset_id TEXT NOT NULL,
      volume REAL NOT NULL DEFAULT 0.7,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS fog_explored (
      scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mask_json TEXT NOT NULL DEFAULT '[]',
      PRIMARY KEY (scene_id, user_id)
    );
  `);

  // Safe additive migrations for existing DB files
  const sceneCols = sqlite.pragma("table_info(scenes)") as { name: string }[];
  if (!sceneCols.some((c) => c.name === "ambient_audio_asset_id")) {
    sqlite.exec("ALTER TABLE scenes ADD COLUMN ambient_audio_asset_id TEXT");
  }
  if (!sceneCols.some((c) => c.name === "ambient_volume")) {
    sqlite.exec("ALTER TABLE scenes ADD COLUMN ambient_volume REAL NOT NULL DEFAULT 0.4");
  }

  const existing = db.select().from(schema.campaigns).limit(1).get();
  if (existing) {
    // Keep DM PIN synced with env override if explicitly set
    if (process.env.DM_PIN) {
      db.update(schema.campaigns)
        .set({ dmPinHash: hashSecret(config.dmPin) })
        .where(eq(schema.campaigns.id, existing.id))
        .run();
    }
    return { campaignId: existing.id };
  }

  const now = Date.now();
  const campaignId = nanoid(10);
  const sceneId = nanoid(10);

  db.insert(schema.campaigns)
    .values({
      id: campaignId,
      name: "Локальная кампания D&D",
      system: "dnd5e",
      dmPinHash: hashSecret(config.dmPin),
      activeSceneId: sceneId,
      settingsJson: JSON.stringify({
        diagonalRule: "5-5-5",
        playersCanOpenUnlockedDoors: true,
        defaultEnemyBarMode: "public_bar",
        snapToGrid: true,
      }),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.scenes)
    .values({
      id: sceneId,
      campaignId,
      name: "Таверна (стартовая сетка)",
      sortOrder: 0,
      backgroundAssetId: null,
      width: 2100,
      height: 1400,
      gridSize: 70,
      gridOffsetX: 0,
      gridOffsetY: 0,
      gridColor: "#cbd5e1",
      gridOpacity: 0.22,
      cellDistance: 5,
      gridUnit: "ft",
      fogEnabled: false,
      lightingEnabled: false,
      globalLight: true,
      ambientColor: "#0b0f1a",
      ambientDarkness: 0.65,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  // Seed a starter PC sheet and a Goblin monster template so Step 2 works out of the box
  const warriorActorId = nanoid(10);
  const goblinTemplateId = nanoid(10);

  db.insert(schema.actors)
    .values({
      id: warriorActorId,
      campaignId,
      kind: "pc",
      isTemplate: false,
      name: "Воин",
      ownerUserId: null,
      visibility: "public",
      statsJson: JSON.stringify(
        ActorStatsSchema.parse({
          subtitle: "Человек, Воин 3 ур.",
          level: 3,
          proficiencyBonus: 2,
          ac: 16,
          speed: 30,
          hp: { current: 34, max: 34, temp: 0 },
          abilities: { str: 16, dex: 12, con: 15, int: 10, wis: 11, cha: 9 },
          savingThrows: { str: true, con: true },
          skills: { athletics: "prof", intimidation: "prof", perception: "prof" },
          actions: [
            {
              id: "act_sword",
              name: "Длинный меч",
              attackBonus: 5,
              damageFormula: "1d8+3",
              damageType: "рубящий",
              range: "5 фт.",
              description: "Универсальное (1d10).",
            },
            {
              id: "act_javelin",
              name: "Метательное копьё",
              attackBonus: 5,
              damageFormula: "1d6+3",
              damageType: "колющий",
              range: "30/120 фт.",
              description: "",
            },
          ],
          inventory: [
            { id: "it_1", name: "Кольчуга", quantity: 1, weight: 55, notes: "КД 16" },
            { id: "it_2", name: "Длинный меч", quantity: 1, weight: 3, notes: "" },
            { id: "it_3", name: "Зелье лечения", quantity: 2, weight: 0.5, notes: "2d4+2 HP" },
          ],
          coins: { cp: 0, sp: 15, ep: 0, gp: 42, pp: 0 },
          notes: "Демонстрационный лист героя. Можно редактировать или дублировать.",
          gmNotes: "",
        })
      ),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.actors)
    .values({
      id: goblinTemplateId,
      campaignId,
      kind: "monster",
      isTemplate: true,
      name: "Гоблин",
      ownerUserId: null,
      visibility: "hidden",
      statsJson: JSON.stringify(
        ActorStatsSchema.parse({
          subtitle: "Маленький гуманоид (гоблиноид), ПО 1/4",
          level: 0,
          proficiencyBonus: 2,
          ac: 15,
          speed: 30,
          hp: { current: 7, max: 7, temp: 0 },
          abilities: { str: 8, dex: 14, con: 10, int: 10, wis: 8, cha: 8 },
          skills: { stealth: "expertise" },
          actions: [
            {
              id: "gob_scim",
              name: "Скимитар",
              attackBonus: 4,
              damageFormula: "1d6+2",
              damageType: "рубящий",
              range: "5 фт.",
              description: "",
            },
            {
              id: "gob_bow",
              name: "Короткий лук",
              attackBonus: 4,
              damageFormula: "1d6+2",
              damageType: "колющий",
              range: "80/320 фт.",
              description: "",
            },
          ],
          gmNotes: "Ловкий побег: может совершать Отход или Засаду бонусным действием.",
        })
      ),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  // Seed a couple of starter tokens so the map feels alive immediately
  const starterTokens = [
    {
      name: "Воин",
      actorId: warriorActorId,
      linkActorHp: true,
      color: "#3b82f6",
      x: 525,
      y: 665,
      hpCurrent: 34,
      hpMax: 34,
      hidden: false,
      barMode: "public_exact",
    },
    {
      name: "Маг",
      actorId: null,
      linkActorHp: false,
      color: "#a855f7",
      x: 455,
      y: 735,
      hpCurrent: 22,
      hpMax: 22,
      hidden: false,
      barMode: "public_exact",
    },
    {
      name: "Гоблин 1",
      actorId: goblinTemplateId,
      linkActorHp: false,
      color: "#22c55e",
      x: 945,
      y: 595,
      hpCurrent: 7,
      hpMax: 7,
      hidden: false,
      barMode: "public_bar",
    },
    {
      name: "Засада (скрыто)",
      actorId: null,
      linkActorHp: false,
      color: "#ef4444",
      x: 1085,
      y: 735,
      hpCurrent: 18,
      hpMax: 18,
      hidden: true,
      barMode: "public_bar",
    },
  ];

  for (const t of starterTokens) {
    db.insert(schema.tokens)
      .values({
        id: nanoid(10),
        sceneId,
        actorId: t.actorId,
        layer: "tokens",
        name: t.name,
        color: t.color,
        x: t.x,
        y: t.y,
        widthCells: 1,
        heightCells: 1,
        rotation: 0,
        hidden: t.hidden,
        locked: false,
        linkActorHp: t.linkActorHp,
        hpCurrent: t.hpCurrent,
        hpMax: t.hpMax,
        hpTemp: 0,
        conditionsJson: "[]",
        visionRange: t.actorId === warriorActorId || t.name === "Маг" ? 60 : 0,
        darkvisionRange: t.actorId === warriorActorId ? 0 : t.name === "Маг" ? 60 : 0,
        lightBrightRange: t.actorId === warriorActorId ? 20 : 0,
        lightDimRange: t.actorId === warriorActorId ? 40 : 0,
        lightColor: "#ffd28a",
        moveUsedCells: 0,
        barMode: t.barMode,
        controlledByUserIdsJson: "[]",
        createdAt: now,
      })
      .run();
  }

  // Seed a sample dividing wall with an interactive door between the party and enemies
  const sampleWalls = [
    { x1: 770, y1: 350, x2: 770, y2: 630, kind: "wall", doorState: null },
    { x1: 770, y1: 630, x2: 770, y2: 700, kind: "door", doorState: "closed" },
    { x1: 770, y1: 700, x2: 770, y2: 980, kind: "wall", doorState: null },
    { x1: 770, y1: 350, x2: 1260, y2: 350, kind: "wall", doorState: null },
    { x1: 770, y1: 980, x2: 1260, y2: 980, kind: "wall", doorState: null },
  ];
  for (const w of sampleWalls) {
    db.insert(schema.walls)
      .values({
        id: nanoid(10),
        sceneId,
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
        kind: w.kind,
        doorState: w.doorState,
        blocksLight: true,
        blocksSight: true,
        blocksMovement: true,
      })
      .run();
  }

  return { campaignId };
}
