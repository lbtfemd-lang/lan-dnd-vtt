import crypto from "node:crypto";
import type { Server, Socket } from "socket.io";
import { asc, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import {
  ActorCreatePayloadSchema,
  ActorSpawnTokenPayloadSchema,
  ActorStatsSchema,
  ActorUpdatePayloadSchema,
  AuthJoinPayloadSchema,
  CameraPingPayloadSchema,
  CampaignSettingsSchema,
  ChatSendPayloadSchema,
  DiceRollPayloadSchema,
  DoorTogglePayloadSchema,
  DrawingCreatePayloadSchema,
  EncounterRollInitiativePayloadSchema,
  EncounterUpsertEntryPayloadSchema,
  FogStrokeCreatePayloadSchema,
  SceneCreatePayloadSchema,
  SceneUpdatePayloadSchema,
  TokenCreatePayloadSchema,
  TokenDamagePayloadSchema,
  TokenMovePayloadSchema,
  TokenPreviewMovePayloadSchema,
  TokenUpdatePayloadSchema,
  WallUpsertPayloadSchema,
  abilityModifier,
  actorInitiativeModifier,
  applyDamageWithDefenses,
  concentrationSaveDc,
  createDefaultActorStats,
  critDamageFormula,
  effectiveAc,
  evaluateDiceRoll,
  measureDistanceCells,
  segmentsIntersect,
  snapPointToGrid,
  type ChatMessage,
  type ClientToServerEvents,
  type CompendiumEntry,
  type EncounterEntry,
  type JournalEntry,
  type ServerToClientEvents,
  type SessionSnapshot,
  type UserPublic,
  type UserRole,
} from "@vtt/shared";
import { db, hashSecret } from "./db/index.js";
import * as schema from "./db/schema.js";
import {
  canControlToken,
  canEditActor,
  projectActorForRole,
  projectChatMessageForRole,
  projectDrawingForRole,
  projectEncounterForRole,
  projectTokenForRole,
  projectWallForRole,
  toFogStroke,
  toScene,
  toUserPublic,
  toAssetUrl,
} from "./projections.js";

interface UndoCommand {
  label: string;
  undo: () => void;
}

interface SocketSession {
  userId: string;
  campaignId: string;
  role: UserRole;
  name: string;
  color: string;
  sceneId: string | null;
}

const DEFAULT_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#06b6d4",
  "#f97316",
];

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

function sortEncounterEntries(entries: EncounterEntry[]): EncounterEntry[] {
  return [...entries].sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (b.tieBreaker !== a.tieBreaker) return b.tieBreaker - a.tieBreaker;
    return a.name.localeCompare(b.name, "ru");
  });
}

function parseEntries(raw: string): EncounterEntry[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as EncounterEntry[]) : [];
  } catch {
    return [];
  }
}

export function registerSocketHandlers(io: TypedIO, campaignId: string) {
  const socketSessions = new Map<string, SocketSession>();
  const undoStacks = new Map<string, UndoCommand[]>(); // key: `${sceneId}:${userId}`
  let ambientState = {
    assetId: null as string | null,
    url: null as string | null,
    title: null as string | null,
    volume: 0.4,
    playing: false,
  };

  const getCompendiumList = (): CompendiumEntry[] =>
    db
      .select()
      .from(schema.compendiumEntries)
      .where(eq(schema.compendiumEntries.campaignId, campaignId))
      .orderBy(asc(schema.compendiumEntries.name))
      .all()
      .map((r) => ({
        id: r.id,
        kind: r.kind as CompendiumEntry["kind"],
        name: r.name,
        subtitle: r.subtitle,
        data: (() => {
          try {
            return JSON.parse(r.dataJson || "{}") as Record<string, unknown>;
          } catch {
            return {};
          }
        })(),
      }));

  const toJournalEntry = (r: typeof schema.journalEntries.$inferSelect): JournalEntry => ({
    id: r.id,
    campaignId: r.campaignId,
    kind: r.kind as JournalEntry["kind"],
    title: r.title,
    content: r.content,
    imageAssetId: r.imageAssetId,
    imageUrl: toAssetUrl(r.imageAssetId),
    sceneId: r.sceneId,
    x: r.x,
    y: r.y,
    sharedWithPlayers: r.sharedWithPlayers,
    items: (() => {
      try {
        return JSON.parse(r.itemsJson || "[]") as JournalEntry["items"];
      } catch {
        return [];
      }
    })(),
    coins: (() => {
      try {
        return JSON.parse(r.coinsJson || '{"cp":0,"sp":0,"ep":0,"gp":0,"pp":0}') as JournalEntry["coins"];
      } catch {
        return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      }
    })(),
    updatedAt: r.updatedAt,
  });

  const emitJournalToCampaign = (row: typeof schema.journalEntries.$inferSelect) => {
    const entry = toJournalEntry(row);
    for (const [sockId, s] of socketSessions.entries()) {
      if (s.role === "dm" || entry.sharedWithPlayers) {
        io.to(sockId).emit("journal:upserted", entry);
      } else {
        io.to(sockId).emit("journal:deleted", { id: entry.id });
      }
    }
  };

  const getSfxList = () =>
    db
      .select()
      .from(schema.audioSfx)
      .where(eq(schema.audioSfx.campaignId, campaignId))
      .orderBy(asc(schema.audioSfx.sortOrder))
      .all()
      .map((r) => ({
        id: r.id,
        campaignId: r.campaignId,
        name: r.name,
        assetId: r.assetId,
        url: toAssetUrl(r.assetId) ?? "",
        volume: r.volume,
        sortOrder: r.sortOrder,
      }));

  const pushUndo = (sceneId: string, userId: string, cmd: UndoCommand) => {
    const key = `${sceneId}:${userId}`;
    const list = undoStacks.get(key) ?? [];
    list.push(cmd);
    if (list.length > 80) list.shift();
    undoStacks.set(key, list);
  };

  const emitWallToScene = (row: typeof schema.walls.$inferSelect) => {
    for (const [sockId, sess] of socketSessions.entries()) {
      if (sess.sceneId !== row.sceneId) continue;
      io.to(sockId).emit("wall:upserted", projectWallForRole(row, sess.role));
    }
  };

  const emitDrawingToScene = (row: typeof schema.drawings.$inferSelect) => {
    for (const [sockId, sess] of socketSessions.entries()) {
      if (sess.sceneId !== row.sceneId) continue;
      const projected = projectDrawingForRole(row, sess.role);
      if (projected) {
        io.to(sockId).emit("drawing:created", projected);
      }
    }
  };

  const getOnlineUserIds = (): Set<string> => {
    const ids = new Set<string>();
    for (const s of socketSessions.values()) {
      ids.add(s.userId);
    }
    return ids;
  };

  const broadcastUsers = () => {
    const online = getOnlineUserIds();
    const rows = db
      .select()
      .from(schema.users)
      .where(eq(schema.users.campaignId, campaignId))
      .all();
    const users: UserPublic[] = rows.map((r) => toUserPublic(r, online.has(r.id)));
    io.to(`campaign:${campaignId}`).emit("users:updated", users);
  };

  const getAuthorMap = (): Map<string, { name: string; color: string }> => {
    const rows = db
      .select()
      .from(schema.users)
      .where(eq(schema.users.campaignId, campaignId))
      .all();
    const map = new Map<string, { name: string; color: string }>();
    for (const r of rows) {
      map.set(r.id, { name: r.name, color: r.color });
    }
    return map;
  };

  const getCampaignSettings = () => {
    const campaign = db
      .select()
      .from(schema.campaigns)
      .where(eq(schema.campaigns.id, campaignId))
      .get();
    return CampaignSettingsSchema.parse(campaign ? JSON.parse(campaign.settingsJson) : {});
  };

  const getSceneWithMime = (sceneRow: typeof schema.scenes.$inferSelect) => {
    let mime: string | null = null;
    if (sceneRow.backgroundAssetId) {
      const a = db
        .select()
        .from(schema.assets)
        .where(eq(schema.assets.id, sceneRow.backgroundAssetId))
        .get();
      mime = a?.mimeType ?? null;
    }
    return toScene(sceneRow, mime);
  };

  const buildSceneBundle = (sceneId: string, viewer: { id: string; role: string }) => {
    const sceneRow = db.select().from(schema.scenes).where(eq(schema.scenes.id, sceneId)).get();
    if (!sceneRow) return null;

    const tokenRows = db.select().from(schema.tokens).where(eq(schema.tokens.sceneId, sceneId)).all();
    const wallRows = db.select().from(schema.walls).where(eq(schema.walls.sceneId, sceneId)).all();
    const drawingRows = db
      .select()
      .from(schema.drawings)
      .where(eq(schema.drawings.sceneId, sceneId))
      .all();
    const fogRows = db
      .select()
      .from(schema.fogStrokes)
      .where(eq(schema.fogStrokes.sceneId, sceneId))
      .orderBy(asc(schema.fogStrokes.createdAt))
      .all();
    const encRow = db
      .select()
      .from(schema.encounters)
      .where(eq(schema.encounters.sceneId, sceneId))
      .get();

    return {
      scene: getSceneWithMime(sceneRow),
      tokens: tokenRows
        .map((t) => projectTokenForRole(t, viewer))
        .filter((t): t is NonNullable<typeof t> => t !== null),
      walls: wallRows.map((w) => projectWallForRole(w, viewer.role)),
      drawings: drawingRows
        .map((d) => projectDrawingForRole(d, viewer.role))
        .filter((d): d is NonNullable<typeof d> => d !== null),
      fogStrokes: fogRows.map(toFogStroke),
      encounter: projectEncounterForRole(encRow, viewer.role),
    };
  };

  const emitTokenToScene = (
    event: "token:created" | "token:updated",
    row: typeof schema.tokens.$inferSelect
  ) => {
    for (const [sockId, sess] of socketSessions.entries()) {
      if (sess.sceneId !== row.sceneId) continue;
      const projected = projectTokenForRole(row, { id: sess.userId, role: sess.role });
      if (projected) {
        io.to(sockId).emit(event, projected);
      } else if (event === "token:updated") {
        io.to(sockId).emit("token:deleted", { id: row.id });
      }
    }
  };

  const emitActorToCampaign = (
    event: "actor:created" | "actor:updated",
    row: typeof schema.actors.$inferSelect
  ) => {
    for (const [sockId, sess] of socketSessions.entries()) {
      const projected = projectActorForRole(row, { id: sess.userId, role: sess.role });
      if (projected) {
        io.to(sockId).emit(event, projected);
      } else if (event === "actor:updated") {
        io.to(sockId).emit("actor:deleted", { id: row.id });
      }
    }
  };

  const emitEncounterToScene = (sceneId: string) => {
    const row = db
      .select()
      .from(schema.encounters)
      .where(eq(schema.encounters.sceneId, sceneId))
      .get();
    for (const [sockId, sess] of socketSessions.entries()) {
      if (sess.sceneId !== sceneId) continue;
      io.to(sockId).emit("encounter:updated", projectEncounterForRole(row, sess.role));
    }
  };

  const resetMoveForEntry = (entry: EncounterEntry | undefined) => {
    if (!entry?.tokenId) return;
    const tok = db.select().from(schema.tokens).where(eq(schema.tokens.id, entry.tokenId)).get();
    if (!tok) return;
    db.update(schema.tokens).set({ moveUsedCells: 0 }).where(eq(schema.tokens.id, tok.id)).run();
    const updated = db.select().from(schema.tokens).where(eq(schema.tokens.id, tok.id)).get()!;
    emitTokenToScene("token:updated", updated);
  };

  const emitChatToAllowed = (row: typeof schema.chatMessages.$inferSelect) => {
    const authors = getAuthorMap();
    const author = authors.get(row.authorUserId) ?? { name: "Система", color: "#94a3b8" };
    for (const [sockId, sess] of socketSessions.entries()) {
      const projected = projectChatMessageForRole(row, author, {
        id: sess.userId,
        role: sess.role,
      });
      if (projected) {
        io.to(sockId).emit("chat:message", projected);
      }
    }
  };

  const insertAndEmitChat = (params: {
    authorUserId: string;
    kind: ChatMessage["kind"];
    visibility: ChatMessage["visibility"];
    recipientUserId?: string | null;
    content: string;
    rollData?: ChatMessage["rollData"];
  }): typeof schema.chatMessages.$inferSelect => {
    const row: typeof schema.chatMessages.$inferInsert = {
      id: nanoid(12),
      campaignId,
      authorUserId: params.authorUserId,
      kind: params.kind,
      visibility: params.visibility,
      recipientUserId: params.recipientUserId ?? null,
      content: params.content,
      rollDataJson: params.rollData ? JSON.stringify(params.rollData) : null,
      createdAt: Date.now(),
    };
    db.insert(schema.chatMessages).values(row).run();
    const saved = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.id, row.id))
      .get()!;
    emitChatToAllowed(saved);
    return saved;
  };

  const syncLinkedActorHpFromToken = (tokenRow: typeof schema.tokens.$inferSelect) => {
    if (!tokenRow.linkActorHp || !tokenRow.actorId) return;
    const actorRow = db
      .select()
      .from(schema.actors)
      .where(eq(schema.actors.id, tokenRow.actorId))
      .get();
    if (!actorRow) return;
    let stats;
    try {
      stats = ActorStatsSchema.parse(JSON.parse(actorRow.statsJson || "{}"));
    } catch {
      stats = ActorStatsSchema.parse({});
    }
    const nextStats = {
      ...stats,
      hp: {
        current: tokenRow.hpCurrent ?? stats.hp.current,
        max: tokenRow.hpMax ?? stats.hp.max,
        temp: tokenRow.hpTemp ?? stats.hp.temp,
      },
    };
    db.update(schema.actors)
      .set({ statsJson: JSON.stringify(nextStats), updatedAt: Date.now() })
      .where(eq(schema.actors.id, actorRow.id))
      .run();
    const updatedActor = db
      .select()
      .from(schema.actors)
      .where(eq(schema.actors.id, actorRow.id))
      .get()!;
    emitActorToCampaign("actor:updated", updatedActor);
  };

  const ensureEncounterRow = (sceneId: string) => {
    let row = db
      .select()
      .from(schema.encounters)
      .where(eq(schema.encounters.sceneId, sceneId))
      .get();
    if (!row) {
      db.insert(schema.encounters)
        .values({
          id: nanoid(10),
          sceneId,
          active: false,
          round: 1,
          turnIndex: 0,
          entriesJson: "[]",
        })
        .run();
      row = db
        .select()
        .from(schema.encounters)
        .where(eq(schema.encounters.sceneId, sceneId))
        .get()!;
    }
    return row;
  };

  io.on("connection", (socket: TypedSocket) => {
    socket.on("auth:join", (rawPayload, ack) => {
      const parsed = AuthJoinPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack({ ok: false, error: "Некорректные данные входа" });
      }
      const payload = parsed.data;
      const campaign = db
        .select()
        .from(schema.campaigns)
        .where(eq(schema.campaigns.id, campaignId))
        .get();
      if (!campaign) {
        return ack({ ok: false, error: "Кампания не найдена" });
      }

      let userRow: typeof schema.users.$inferSelect | undefined;
      let restoredFromToken = false;
      if (payload.sessionToken) {
        const tokenHash = hashSecret(payload.sessionToken);
        userRow = db
          .select()
          .from(schema.users)
          .where(eq(schema.users.sessionTokenHash, tokenHash))
          .get();
        if (userRow && userRow.role === payload.role) {
          restoredFromToken = true;
        }
      }

      if (payload.role === "dm" && !restoredFromToken) {
        const pinOk = payload.pin && hashSecret(payload.pin) === campaign.dmPinHash;
        if (!pinOk) {
          return ack({ ok: false, error: "Неверный PIN-код ДМа" });
        }
      }

      const rawSessionToken = crypto.randomBytes(24).toString("hex");
      const now = Date.now();

      if (userRow) {
        db.update(schema.users)
          .set({
            name: payload.name,
            role: payload.role,
            color: payload.color ?? userRow.color,
            sessionTokenHash: hashSecret(rawSessionToken),
            lastSeenAt: now,
          })
          .where(eq(schema.users.id, userRow.id))
          .run();
        userRow = db.select().from(schema.users).where(eq(schema.users.id, userRow.id)).get()!;
      } else {
        const userId = nanoid(10);
        const color =
          payload.color ?? DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)]!;
        db.insert(schema.users)
          .values({
            id: userId,
            campaignId,
            name: payload.name,
            role: payload.role,
            color,
            sessionTokenHash: hashSecret(rawSessionToken),
            lastSeenAt: now,
          })
          .run();
        userRow = db.select().from(schema.users).where(eq(schema.users.id, userId)).get()!;
      }

      const sceneRows = db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.campaignId, campaignId))
        .orderBy(asc(schema.scenes.sortOrder))
        .all();

      const activeSceneId =
        userRow.activeSceneId ?? campaign.activeSceneId ?? sceneRows[0]?.id ?? null;

      socket.join(`campaign:${campaignId}`);
      socket.join(`user:${userRow.id}`);
      if (userRow.role === "dm") {
        socket.join(`campaign:${campaignId}:dm`);
      }
      if (activeSceneId) {
        socket.join(`scene:${activeSceneId}`);
      }

      socketSessions.set(socket.id, {
        userId: userRow.id,
        campaignId,
        role: userRow.role as UserRole,
        name: userRow.name,
        color: userRow.color,
        sceneId: activeSceneId,
      });

      const bundle = activeSceneId
        ? buildSceneBundle(activeSceneId, { id: userRow.id, role: userRow.role })
        : null;

      const actorRows = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.campaignId, campaignId))
        .orderBy(asc(schema.actors.name))
        .all();
      const actors = actorRows
        .map((a) => projectActorForRole(a, { id: userRow.id, role: userRow.role }))
        .filter((a): a is NonNullable<typeof a> => a !== null);

      const authors = getAuthorMap();
      const recentChatRows = db
        .select()
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.campaignId, campaignId))
        .orderBy(desc(schema.chatMessages.createdAt))
        .limit(80)
        .all()
        .reverse();

      const messages = recentChatRows
        .map((m) =>
          projectChatMessageForRole(
            m,
            authors.get(m.authorUserId) ?? { name: "Система", color: "#94a3b8" },
            { id: userRow.id, role: userRow.role }
          )
        )
        .filter((m): m is ChatMessage => m !== null);

      const online = getOnlineUserIds();
      const allUsers = db
        .select()
        .from(schema.users)
        .where(eq(schema.users.campaignId, campaignId))
        .all()
        .map((u) => toUserPublic(u, online.has(u.id)));

      const snapshot: SessionSnapshot = {
        me: toUserPublic(userRow, true),
        sessionToken: rawSessionToken,
        campaign: {
          id: campaign.id,
          name: campaign.name,
          system: campaign.system,
          activeSceneId: campaign.activeSceneId,
          settings: CampaignSettingsSchema.parse(JSON.parse(campaign.settingsJson)),
        },
        users: allUsers,
        scenes: sceneRows.map((r) => getSceneWithMime(r)),
        activeScene: bundle?.scene ?? null,
        tokens: bundle?.tokens ?? [],
        actors,
        walls: bundle?.walls ?? [],
        drawings: bundle?.drawings ?? [],
        fogStrokes: bundle?.fogStrokes ?? [],
        encounter: bundle?.encounter ?? null,
        messages,
        audioSfx: getSfxList(),
        ambient: ambientState,
        journal: db
          .select()
          .from(schema.journalEntries)
          .where(eq(schema.journalEntries.campaignId, campaignId))
          .orderBy(desc(schema.journalEntries.updatedAt))
          .all()
          .filter((r) => userRow.role === "dm" || r.sharedWithPlayers)
          .map(toJournalEntry),
        compendium: getCompendiumList(),
      };

      broadcastUsers();
      return ack({ ok: true, data: snapshot });
    });

    socket.on("scene:create", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может создавать сцены" });
      }
      const parsed = SceneCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack({ ok: false, error: "Некорректные параметры сцены" });
      }
      const now = Date.now();
      const count = db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.campaignId, campaignId))
        .all().length;
      const id = nanoid(10);
      db.insert(schema.scenes)
        .values({
          id,
          campaignId,
          name: parsed.data.name,
          sortOrder: count,
          backgroundAssetId: parsed.data.backgroundAssetId ?? null,
          width: parsed.data.width,
          height: parsed.data.height,
          gridSize: parsed.data.gridSize,
          cellDistance: parsed.data.cellDistance,
          gridUnit: parsed.data.gridUnit,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const allScenes = db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.campaignId, campaignId))
        .orderBy(asc(schema.scenes.sortOrder))
        .all()
        .map((r) => getSceneWithMime(r));
      io.to(`campaign:${campaignId}`).emit("scene:listUpdated", allScenes);

      const created = allScenes.find((s) => s.id === id)!;
      return ack({ ok: true, data: created });
    });

    socket.on("scene:update", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может менять настройки сцены" });
      }
      const parsed = SceneUpdatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack({ ok: false, error: "Некорректные настройки сцены" });
      }
      const { id, ...fields } = parsed.data;
      const existing = db.select().from(schema.scenes).where(eq(schema.scenes.id, id)).get();
      if (!existing) {
        return ack({ ok: false, error: "Сцена не найдена" });
      }

      db.update(schema.scenes)
        .set({ ...fields, updatedAt: Date.now() })
        .where(eq(schema.scenes.id, id))
        .run();

      const updated = getSceneWithMime(
        db.select().from(schema.scenes).where(eq(schema.scenes.id, id)).get()!
      );
      io.to(`campaign:${campaignId}`).emit("scene:updated", updated);
      return ack({ ok: true, data: updated });
    });

    socket.on("scene:setActive", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может переключать сцену" });
      }
      const targetScene = db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.id, payload.sceneId))
        .get();
      if (!targetScene) {
        return ack({ ok: false, error: "Сцена не найдена" });
      }

      const targetUsers = payload.userIds ? new Set(payload.userIds) : null;
      if (!targetUsers) {
        db.update(schema.campaigns)
          .set({ activeSceneId: targetScene.id, updatedAt: Date.now() })
          .where(eq(schema.campaigns.id, campaignId))
          .run();
        // Scene playlist: auto-switch ambient audio if assigned to the scene
        if (targetScene.ambientAudioAssetId) {
          ambientState = {
            assetId: targetScene.ambientAudioAssetId,
            url: toAssetUrl(targetScene.ambientAudioAssetId),
            title: `Саундтрек: ${targetScene.name}`,
            volume: targetScene.ambientVolume ?? 0.4,
            playing: true,
          };
          io.to(`campaign:${campaignId}`).emit("audio:ambientChanged", ambientState);
        }
      }

      for (const [sockId, s] of socketSessions.entries()) {
        if (targetUsers && !targetUsers.has(s.userId)) continue;
        const sock = io.sockets.sockets.get(sockId);
        if (s.sceneId) sock?.leave(`scene:${s.sceneId}`);
        s.sceneId = targetScene.id;
        sock?.join(`scene:${targetScene.id}`);
        const bundle = buildSceneBundle(targetScene.id, { id: s.userId, role: s.role });
        if (bundle) {
          io.to(sockId).emit("scene:switched", bundle);
        }
      }

      return ack({ ok: true, data: { sceneId: targetScene.id } });
    });

    socket.on("token:create", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может создавать токены" });
      }
      const parsed = TokenCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack({ ok: false, error: "Некорректные данные токена" });
      }
      const d = parsed.data;
      const id = nanoid(10);
      db.insert(schema.tokens)
        .values({
          id,
          sceneId: d.sceneId,
          layer: d.layer,
          name: d.name,
          assetId: d.assetId ?? null,
          color: d.color,
          x: d.x,
          y: d.y,
          widthCells: d.widthCells,
          heightCells: d.heightCells,
          hidden: d.hidden,
          hpCurrent: d.hpCurrent ?? null,
          hpMax: d.hpMax ?? null,
          hpTemp: 0,
          barMode: d.barMode ?? "public_bar",
          controlledByUserIdsJson: JSON.stringify(d.controlledByUserIds),
          createdAt: Date.now(),
        })
        .run();

      const saved = db.select().from(schema.tokens).where(eq(schema.tokens.id, id)).get()!;
      emitTokenToScene("token:created", saved);
      const projected = projectTokenForRole(saved, { id: sess.userId, role: sess.role })!;
      return ack({ ok: true, data: projected });
    });

    socket.on("token:previewMove", (rawPayload) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || !sess.sceneId) return;
      const parsed = TokenPreviewMovePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const row = db.select().from(schema.tokens).where(eq(schema.tokens.id, parsed.data.id)).get();
      if (!row || row.sceneId !== sess.sceneId) return;
      if (!canControlToken(row, { id: sess.userId, role: sess.role })) return;

      socket.to(`scene:${row.sceneId}`).emit("token:previewMoved", {
        id: row.id,
        x: parsed.data.x,
        y: parsed.data.y,
        userId: sess.userId,
      });
    });

    socket.on("token:move", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = TokenMovePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные координаты" });

      const row = db.select().from(schema.tokens).where(eq(schema.tokens.id, parsed.data.id)).get();
      if (!row) return ack({ ok: false, error: "Токен не найден" });
      if (!canControlToken(row, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав двигать этот токен" });
      }

      const scene = db.select().from(schema.scenes).where(eq(schema.scenes.id, row.sceneId)).get();
      let nextX = parsed.data.x;
      let nextY = parsed.data.y;
      let nextMoveUsed = row.moveUsedCells;

      if (scene) {
        if (parsed.data.snap) {
          const snapped = snapPointToGrid(
            nextX,
            nextY,
            scene.gridSize,
            scene.gridOffsetX,
            scene.gridOffsetY,
            row.widthCells,
            row.heightCells
          );
          nextX = snapped.x;
          nextY = snapped.y;
        }
        const settings = getCampaignSettings();
        const movedCells = measureDistanceCells(
          { x: row.x, y: row.y },
          { x: nextX, y: nextY },
          scene.gridSize,
          settings.diagonalRule
        );
        const enc = db
          .select()
          .from(schema.encounters)
          .where(eq(schema.encounters.sceneId, row.sceneId))
          .get();
        if (enc?.active) {
          nextMoveUsed = Number((row.moveUsedCells + movedCells).toFixed(1));
        }
      }

      // Block players from moving tokens straight through closed walls/doors
      if (sess.role !== "dm") {
        const sceneWalls = db
          .select()
          .from(schema.walls)
          .where(eq(schema.walls.sceneId, row.sceneId))
          .all();
        const blocked = sceneWalls.some((w) => {
          if (!w.blocksMovement) return false;
          if ((w.kind === "door" || w.kind === "secret_door") && w.doorState === "open") {
            return false;
          }
          return segmentsIntersect(
            { x: row.x, y: row.y },
            { x: nextX, y: nextY },
            { x: w.x1, y: w.y1 },
            { x: w.x2, y: w.y2 }
          );
        });
        if (blocked) {
          return ack({ ok: false, error: "Путь перекрыт стеной или закрытой дверью" });
        }
      }

      const prevX = row.x;
      const prevY = row.y;
      const prevMoveUsed = row.moveUsedCells;

      db.update(schema.tokens)
        .set({ x: nextX, y: nextY, moveUsedCells: nextMoveUsed })
        .where(eq(schema.tokens.id, row.id))
        .run();
      const updated = db.select().from(schema.tokens).where(eq(schema.tokens.id, row.id)).get()!;
      pushUndo(row.sceneId, sess.userId, {
        label: `Перемещение ${row.name}`,
        undo: () => {
          const exists = db.select().from(schema.tokens).where(eq(schema.tokens.id, row.id)).get();
          if (!exists) return;
          db.update(schema.tokens)
            .set({ x: prevX, y: prevY, moveUsedCells: prevMoveUsed })
            .where(eq(schema.tokens.id, row.id))
            .run();
          emitTokenToScene(
            "token:updated",
            db.select().from(schema.tokens).where(eq(schema.tokens.id, row.id)).get()!
          );
        },
      });
      emitTokenToScene("token:updated", updated);

      const projected = projectTokenForRole(updated, { id: sess.userId, role: sess.role })!;
      return ack({ ok: true, data: projected });
    });

    socket.on("token:update", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может изменять свойства токена" });
      }
      const parsed = TokenUpdatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные" });
      const { id, conditions, controlledByUserIds, ...rest } = parsed.data;
      const row = db.select().from(schema.tokens).where(eq(schema.tokens.id, id)).get();
      if (!row) return ack({ ok: false, error: "Токен не найден" });

      db.update(schema.tokens)
        .set({
          ...rest,
          ...(conditions !== undefined ? { conditionsJson: JSON.stringify(conditions) } : {}),
          ...(controlledByUserIds !== undefined
            ? { controlledByUserIdsJson: JSON.stringify(controlledByUserIds) }
            : {}),
        })
        .where(eq(schema.tokens.id, id))
        .run();

      const updated = db.select().from(schema.tokens).where(eq(schema.tokens.id, id)).get()!;
      if (rest.hpCurrent !== undefined || rest.hpMax !== undefined || rest.hpTemp !== undefined) {
        syncLinkedActorHpFromToken(updated);
      }
      emitTokenToScene("token:updated", updated);
      const projected = projectTokenForRole(updated, { id: sess.userId, role: sess.role })!;
      return ack({ ok: true, data: projected });
    });

    socket.on("token:damage", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может менять HP" });
      }
      const parsed = TokenDamagePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректное значение" });
      const row = db.select().from(schema.tokens).where(eq(schema.tokens.id, parsed.data.id)).get();
      if (!row) return ack({ ok: false, error: "Токен не найден" });

      const current = row.hpCurrent ?? 0;
      const max = row.hpMax ?? current;
      const next = Math.max(0, Math.min(max, current + parsed.data.delta));

      db.update(schema.tokens).set({ hpCurrent: next }).where(eq(schema.tokens.id, row.id)).run();
      const updated = db.select().from(schema.tokens).where(eq(schema.tokens.id, row.id)).get()!;
      syncLinkedActorHpFromToken(updated);
      emitTokenToScene("token:updated", updated);
      const projected = projectTokenForRole(updated, { id: sess.userId, role: sess.role })!;
      return ack({ ok: true, data: projected });
    });

    socket.on("token:delete", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может удалять токены" });
      }
      const row = db.select().from(schema.tokens).where(eq(schema.tokens.id, payload.id)).get();
      if (!row) return ack({ ok: false, error: "Токен не найден" });
      db.delete(schema.tokens).where(eq(schema.tokens.id, row.id)).run();
      pushUndo(row.sceneId, sess.userId, {
        label: `Удаление ${row.name}`,
        undo: () => {
          db.insert(schema.tokens).values(row).run();
          emitTokenToScene("token:created", row);
        },
      });
      io.to(`scene:${row.sceneId}`).emit("token:deleted", { id: row.id });
      return ack({ ok: true, data: { id: row.id } });
    });

    // === Walls, Doors, Drawings/Templates, Fog & Undo ===

    socket.on("wall:upsert", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может редактировать стены и двери" });
      }
      const parsed = WallUpsertPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные стены" });
      const d = parsed.data;
      const id = d.id ?? nanoid(10);
      const prev = db.select().from(schema.walls).where(eq(schema.walls.id, id)).get();
      const doorState =
        d.kind === "door" || d.kind === "secret_door" ? (d.doorState ?? "closed") : null;

      if (prev) {
        db.update(schema.walls)
          .set({
            x1: d.x1,
            y1: d.y1,
            x2: d.x2,
            y2: d.y2,
            kind: d.kind,
            doorState,
            blocksLight: d.blocksLight,
            blocksSight: d.blocksSight,
            blocksMovement: d.blocksMovement,
          })
          .where(eq(schema.walls.id, id))
          .run();
      } else {
        db.insert(schema.walls)
          .values({
            id,
            sceneId: d.sceneId,
            x1: d.x1,
            y1: d.y1,
            x2: d.x2,
            y2: d.y2,
            kind: d.kind,
            doorState,
            blocksLight: d.blocksLight,
            blocksSight: d.blocksSight,
            blocksMovement: d.blocksMovement,
          })
          .run();
        pushUndo(d.sceneId, sess.userId, {
          label: d.kind === "door" ? "Создание двери" : "Создание стены",
          undo: () => {
            db.delete(schema.walls).where(eq(schema.walls.id, id)).run();
            io.to(`scene:${d.sceneId}`).emit("wall:deleted", { id });
          },
        });
      }

      const saved = db.select().from(schema.walls).where(eq(schema.walls.id, id)).get()!;
      emitWallToScene(saved);
      return ack({ ok: true, data: projectWallForRole(saved, sess.role) });
    });

    socket.on("wall:delete", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может удалять стены" });
      }
      const prev = db.select().from(schema.walls).where(eq(schema.walls.id, payload.id)).get();
      if (!prev) return ack({ ok: false, error: "Стена не найдена" });
      db.delete(schema.walls).where(eq(schema.walls.id, prev.id)).run();
      pushUndo(prev.sceneId, sess.userId, {
        label: "Удаление стены",
        undo: () => {
          db.insert(schema.walls).values(prev).run();
          emitWallToScene(prev);
        },
      });
      io.to(`scene:${prev.sceneId}`).emit("wall:deleted", { id: prev.id });
      return ack({ ok: true, data: { id: prev.id } });
    });

    socket.on("door:toggle", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = DoorTogglePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные двери" });
      const wall = db
        .select()
        .from(schema.walls)
        .where(eq(schema.walls.id, parsed.data.id))
        .get();
      if (!wall || (wall.kind !== "door" && wall.kind !== "secret_door")) {
        return ack({ ok: false, error: "Дверь не найдена" });
      }

      if (sess.role !== "dm") {
        const settings = getCampaignSettings();
        if (!settings.playersCanOpenUnlockedDoors) {
          return ack({ ok: false, error: "ДМ отключил открытие дверей игроками" });
        }
        if (wall.doorState === "locked") {
          return ack({ ok: false, error: "Дверь заперта!" });
        }
      }

      const nextState =
        parsed.data.state ?? (wall.doorState === "open" ? "closed" : "open");
      if (sess.role !== "dm" && nextState === "locked") {
        return ack({ ok: false, error: "Только ДМ может запирать двери" });
      }

      db.update(schema.walls)
        .set({ doorState: nextState })
        .where(eq(schema.walls.id, wall.id))
        .run();
      const updated = db.select().from(schema.walls).where(eq(schema.walls.id, wall.id)).get()!;
      emitWallToScene(updated);
      return ack({ ok: true, data: projectWallForRole(updated, sess.role) });
    });

    socket.on("drawing:create", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = DrawingCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректный шаблон/рисунок" });
      const d = parsed.data;
      if (d.layer === "gm" && sess.role !== "dm") {
        return ack({ ok: false, error: "Нет прав на слой ДМа" });
      }
      const id = nanoid(10);
      db.insert(schema.drawings)
        .values({
          id,
          sceneId: d.sceneId,
          authorUserId: sess.userId,
          layer: d.layer,
          kind: d.kind,
          dataJson: JSON.stringify(d.data),
          color: d.color,
          fillAlpha: d.fillAlpha,
          hidden: d.hidden && sess.role === "dm",
          createdAt: Date.now(),
        })
        .run();
      const saved = db.select().from(schema.drawings).where(eq(schema.drawings.id, id)).get()!;
      pushUndo(d.sceneId, sess.userId, {
        label: "Удаление шаблона/рисунка",
        undo: () => {
          db.delete(schema.drawings).where(eq(schema.drawings.id, id)).run();
          io.to(`scene:${d.sceneId}`).emit("drawing:deleted", { id });
        },
      });
      emitDrawingToScene(saved);
      return ack({ ok: true, data: projectDrawingForRole(saved, sess.role)! });
    });

    socket.on("drawing:delete", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const prev = db
        .select()
        .from(schema.drawings)
        .where(eq(schema.drawings.id, payload.id))
        .get();
      if (!prev) return ack({ ok: false, error: "Элемент не найден" });
      if (sess.role !== "dm" && prev.authorUserId !== sess.userId) {
        return ack({ ok: false, error: "Нет прав удалить чужой рисунок" });
      }
      db.delete(schema.drawings).where(eq(schema.drawings.id, prev.id)).run();
      io.to(`scene:${prev.sceneId}`).emit("drawing:deleted", { id: prev.id });
      return ack({ ok: true, data: { id: prev.id } });
    });

    socket.on("drawing:clear", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может очищать рисунки" });
      }
      const rows = db
        .select()
        .from(schema.drawings)
        .where(eq(schema.drawings.sceneId, payload.sceneId))
        .all();
      for (const r of rows) {
        if (!payload.layer || r.layer === payload.layer) {
          db.delete(schema.drawings).where(eq(schema.drawings.id, r.id)).run();
        }
      }
      io.to(`scene:${payload.sceneId}`).emit("drawing:cleared", payload);
      return ack({ ok: true, data: { sceneId: payload.sceneId } });
    });

    socket.on("fog:stroke", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может менять туман войны" });
      }
      const parsed = FogStrokeCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректная область тумана" });
      const d = parsed.data;
      const id = nanoid(10);
      const row = {
        id,
        sceneId: d.sceneId,
        mode: d.mode,
        x: d.x,
        y: d.y,
        width: d.width,
        height: d.height,
        createdAt: Date.now(),
      };
      db.insert(schema.fogStrokes).values(row).run();
      pushUndo(d.sceneId, sess.userId, {
        label: d.mode === "reveal" ? "Открытие тумана" : "Скрытие тумана",
        undo: () => {
          db.delete(schema.fogStrokes).where(eq(schema.fogStrokes.id, id)).run();
          // Re-sync fog via scene switch payload subset or full reload event
          io.to(`scene:${d.sceneId}`).emit("fog:reset", { sceneId: d.sceneId });
          const remaining = db
            .select()
            .from(schema.fogStrokes)
            .where(eq(schema.fogStrokes.sceneId, d.sceneId))
            .orderBy(asc(schema.fogStrokes.createdAt))
            .all();
          for (const st of remaining) {
            io.to(`scene:${d.sceneId}`).emit("fog:stroked", toFogStroke(st));
          }
        },
      });
      const stroke = toFogStroke(row);
      io.to(`scene:${d.sceneId}`).emit("fog:stroked", stroke);
      return ack({ ok: true, data: stroke });
    });

    socket.on("fog:reset", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может сбрасывать туман войны" });
      }
      db.delete(schema.fogStrokes).where(eq(schema.fogStrokes.sceneId, payload.sceneId)).run();
      io.to(`scene:${payload.sceneId}`).emit("fog:reset", { sceneId: payload.sceneId });
      return ack({ ok: true, data: { sceneId: payload.sceneId } });
    });

    socket.on("history:undo", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const key = `${payload.sceneId}:${sess.userId}`;
      const list = undoStacks.get(key);
      const cmd = list?.pop();
      if (!cmd) {
        return ack({ ok: false, error: "Нечего отменять" });
      }
      cmd.undo();
      return ack({ ok: true, data: { label: cmd.label } });
    });

    // === Audio Soundboard ===

    socket.on("audio:ambient", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ управляет музыкой" });
      }
      ambientState = {
        assetId: payload.assetId,
        url: toAssetUrl(payload.assetId),
        title: payload.title ?? null,
        volume: Math.max(0, Math.min(1, payload.volume)),
        playing: payload.playing,
      };
      io.to(`campaign:${campaignId}`).emit("audio:ambientChanged", ambientState);
      return ack({ ok: true, data: ambientState });
    });

    socket.on("audio:sfxCreate", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ добавляет звуки" });
      }
      const id = nanoid(10);
      const list = getSfxList();
      db.insert(schema.audioSfx)
        .values({
          id,
          campaignId,
          name: payload.name.trim().slice(0, 40) || "Звук",
          assetId: payload.assetId,
          volume: Math.max(0, Math.min(1, payload.volume ?? 0.7)),
          sortOrder: list.length,
        })
        .run();
      const updated = getSfxList();
      io.to(`campaign:${campaignId}`).emit("audio:sfxUpdated", updated);
      return ack({ ok: true, data: updated.find((s) => s.id === id)! });
    });

    socket.on("audio:sfxDelete", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ удаляет звуки" });
      }
      db.delete(schema.audioSfx).where(eq(schema.audioSfx.id, payload.id)).run();
      io.to(`campaign:${campaignId}`).emit("audio:sfxUpdated", getSfxList());
      return ack({ ok: true, data: { id: payload.id } });
    });

    socket.on("audio:sfxPlay", (payload) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") return;
      const item = db
        .select()
        .from(schema.audioSfx)
        .where(eq(schema.audioSfx.id, payload.id))
        .get();
      if (!item) return;
      io.to(`campaign:${campaignId}`).emit("audio:sfxPlayed", {
        url: toAssetUrl(item.assetId) ?? "",
        name: item.name,
        volume: item.volume,
      });
    });

    // === Journal, Handouts, Loot & SRD Compendium ===

    socket.on("journal:upsert", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ редактирует журнал и сундуки" });
      }
      const id = payload.id ?? nanoid(10);
      const existing = db.select().from(schema.journalEntries).where(eq(schema.journalEntries.id, id)).get();
      const now = Date.now();
      const values = {
        kind: payload.kind,
        title: payload.title.trim() || "Заметка",
        content: payload.content,
        imageAssetId: payload.imageAssetId ?? existing?.imageAssetId ?? null,
        sceneId: payload.sceneId ?? existing?.sceneId ?? null,
        x: payload.x ?? existing?.x ?? null,
        y: payload.y ?? existing?.y ?? null,
        sharedWithPlayers: payload.sharedWithPlayers ?? existing?.sharedWithPlayers ?? false,
        itemsJson: JSON.stringify(payload.items ?? (existing ? JSON.parse(existing.itemsJson) : [])),
        coinsJson: JSON.stringify(payload.coins ?? (existing ? JSON.parse(existing.coinsJson) : { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 })),
        updatedAt: now,
      };

      if (existing) {
        db.update(schema.journalEntries).set(values).where(eq(schema.journalEntries.id, id)).run();
      } else {
        db.insert(schema.journalEntries).values({ id, campaignId, ...values }).run();
      }
      const saved = db.select().from(schema.journalEntries).where(eq(schema.journalEntries.id, id)).get()!;
      emitJournalToCampaign(saved);
      return ack({ ok: true, data: toJournalEntry(saved) });
    });

    socket.on("journal:delete", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ удаляет записи журнала" });
      }
      db.delete(schema.journalEntries).where(eq(schema.journalEntries.id, payload.id)).run();
      io.to(`campaign:${campaignId}`).emit("journal:deleted", { id: payload.id });
      return ack({ ok: true, data: { id: payload.id } });
    });

    socket.on("journal:showHandout", (payload) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") return;
      const row = db.select().from(schema.journalEntries).where(eq(schema.journalEntries.id, payload.id)).get();
      if (!row) return;
      if (!row.sharedWithPlayers) {
        db.update(schema.journalEntries)
          .set({ sharedWithPlayers: true, updatedAt: Date.now() })
          .where(eq(schema.journalEntries.id, row.id))
          .run();
      }
      const updated = db.select().from(schema.journalEntries).where(eq(schema.journalEntries.id, row.id)).get()!;
      emitJournalToCampaign(updated);
      io.to(`campaign:${campaignId}`).emit("journal:handoutShown", toJournalEntry(updated));
    });

    socket.on("journal:takeLoot", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const jRow = db.select().from(schema.journalEntries).where(eq(schema.journalEntries.id, payload.journalId)).get();
      if (!jRow || (sess.role !== "dm" && !jRow.sharedWithPlayers)) {
        return ack({ ok: false, error: "Контейнер недоступен" });
      }
      const aRow = db.select().from(schema.actors).where(eq(schema.actors.id, payload.targetActorId)).get();
      if (!aRow || !canEditActor(aRow, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав на выбранный лист" });
      }
      const entry = toJournalEntry(jRow);
      const stats = ActorStatsSchema.parse(JSON.parse(aRow.statsJson || "{}"));

      if (payload.takeCoins) {
        stats.coins = {
          cp: stats.coins.cp + entry.coins.cp,
          sp: stats.coins.sp + entry.coins.sp,
          ep: stats.coins.ep + entry.coins.ep,
          gp: stats.coins.gp + entry.coins.gp,
          pp: stats.coins.pp + entry.coins.pp,
        };
        entry.coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
      } else if (payload.itemId) {
        const idx = entry.items.findIndex((i) => i.id === payload.itemId);
        if (idx === -1) return ack({ ok: false, error: "Предмет уже забрали" });
        const [item] = entry.items.splice(idx, 1);
        stats.inventory = [
          ...stats.inventory,
          { ...item!, category: "gear", equipped: false, attuned: false },
        ];
      }

      db.update(schema.journalEntries)
        .set({
          itemsJson: JSON.stringify(entry.items),
          coinsJson: JSON.stringify(entry.coins),
          updatedAt: Date.now(),
        })
        .where(eq(schema.journalEntries.id, jRow.id))
        .run();
      db.update(schema.actors)
        .set({ statsJson: JSON.stringify(stats), updatedAt: Date.now() })
        .where(eq(schema.actors.id, aRow.id))
        .run();

      emitJournalToCampaign(db.select().from(schema.journalEntries).where(eq(schema.journalEntries.id, jRow.id)).get()!);
      emitActorToCampaign("actor:updated", db.select().from(schema.actors).where(eq(schema.actors.id, aRow.id)).get()!);
      return ack({ ok: true, data: { ok: true } });
    });

    socket.on("actor:transferItem", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const fromRow = db.select().from(schema.actors).where(eq(schema.actors.id, payload.fromActorId)).get();
      const toRow = db.select().from(schema.actors).where(eq(schema.actors.id, payload.toActorId)).get();
      if (!fromRow || !toRow) return ack({ ok: false, error: "Лист не найден" });
      if (!canEditActor(fromRow, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав передавать из этого листа" });
      }
      const fromStats = ActorStatsSchema.parse(JSON.parse(fromRow.statsJson || "{}"));
      const toStats = ActorStatsSchema.parse(JSON.parse(toRow.statsJson || "{}"));
      const idx = fromStats.inventory.findIndex((i) => i.id === payload.itemId);
      if (idx === -1) return ack({ ok: false, error: "Предмет не найден" });
      const [item] = fromStats.inventory.splice(idx, 1);
      toStats.inventory = [...toStats.inventory, item!];

      db.update(schema.actors).set({ statsJson: JSON.stringify(fromStats), updatedAt: Date.now() }).where(eq(schema.actors.id, fromRow.id)).run();
      db.update(schema.actors).set({ statsJson: JSON.stringify(toStats), updatedAt: Date.now() }).where(eq(schema.actors.id, toRow.id)).run();
      emitActorToCampaign("actor:updated", db.select().from(schema.actors).where(eq(schema.actors.id, fromRow.id)).get()!);
      emitActorToCampaign("actor:updated", db.select().from(schema.actors).where(eq(schema.actors.id, toRow.id)).get()!);
      return ack({ ok: true, data: { ok: true } });
    });

    socket.on("compendium:import", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ импортирует справочники" });
      }
      let imported = 0;
      for (const e of payload.entries.slice(0, 500)) {
        db.insert(schema.compendiumEntries)
          .values({
            id: nanoid(10),
            campaignId,
            kind: e.kind,
            name: e.name,
            subtitle: e.subtitle ?? "",
            dataJson: JSON.stringify(e.data ?? {}),
          })
          .run();
        imported++;
      }
      io.to(`campaign:${campaignId}`).emit("compendium:updated", getCompendiumList());
      return ack({ ok: true, data: { imported } });
    });

    socket.on("compendium:addToCampaign", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const entry = db
        .select()
        .from(schema.compendiumEntries)
        .where(eq(schema.compendiumEntries.id, payload.entryId))
        .get();
      if (!entry) return ack({ ok: false, error: "Запись SRD не найдена" });
      const data = JSON.parse(entry.dataJson || "{}") as Record<string, unknown>;

      if (entry.kind === "monster") {
        if (sess.role !== "dm") return ack({ ok: false, error: "Только ДМ добавляет монстров" });
        const stats = ActorStatsSchema.parse({
          subtitle: entry.subtitle,
          ac: Number(data.ac ?? 10),
          speed: Number(data.speed ?? 30),
          hp: { current: Number(data.hp ?? 10), max: Number(data.hp ?? 10), temp: 0 },
          abilities: data.abilities ?? {},
          damageResistances: Array.isArray(data.damageResistances) ? data.damageResistances : [],
          damageImmunities: Array.isArray(data.damageImmunities) ? data.damageImmunities : [],
          damageVulnerabilities: Array.isArray(data.damageVulnerabilities) ? data.damageVulnerabilities : [],
          actions: Array.isArray(data.actions) ? data.actions : [],
        });
        const id = nanoid(10);
        const now = Date.now();
        db.insert(schema.actors)
          .values({
            id,
            campaignId,
            kind: "monster",
            isTemplate: true,
            name: entry.name,
            visibility: "hidden",
            statsJson: JSON.stringify(stats),
            createdAt: now,
            updatedAt: now,
          })
          .run();
        emitActorToCampaign("actor:created", db.select().from(schema.actors).where(eq(schema.actors.id, id)).get()!);
        return ack({ ok: true, data: { message: `Шаблон «${entry.name}» добавлен в Листы` } });
      }

      if (!payload.targetActorId) {
        return ack({ ok: false, error: "Сначала выберите целевой лист персонажа" });
      }
      const actorRow = db.select().from(schema.actors).where(eq(schema.actors.id, payload.targetActorId)).get();
      if (!actorRow || !canEditActor(actorRow, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав на выбранный лист" });
      }
      const stats = ActorStatsSchema.parse(JSON.parse(actorRow.statsJson || "{}"));
      if (entry.kind === "spell") {
        const line = typeof data.text === "string" ? data.text : `${entry.name} (${entry.subtitle})`;
        stats.spellsText = stats.spellsText ? `${stats.spellsText}\n${line}` : line;
      } else {
        stats.inventory = [
          ...stats.inventory,
          {
            id: nanoid(8),
            name: entry.name,
            quantity: 1,
            weight: Number(data.weight ?? 0),
            notes: typeof data.notes === "string" ? data.notes : entry.subtitle,
            category: "gear",
            equipped: false,
            attuned: false,
          },
        ];
      }
      db.update(schema.actors)
        .set({ statsJson: JSON.stringify(stats), updatedAt: Date.now() })
        .where(eq(schema.actors.id, actorRow.id))
        .run();
      emitActorToCampaign("actor:updated", db.select().from(schema.actors).where(eq(schema.actors.id, actorRow.id)).get()!);
      return ack({ ok: true, data: { message: `«${entry.name}» добавлено в лист ${actorRow.name}` } });
    });

    // === Actors (Character Sheets & Monster Templates) ===

    socket.on("actor:create", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = ActorCreatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные листа" });

      const d = parsed.data;
      if (sess.role !== "dm" && (d.isTemplate || d.kind === "monster")) {
        return ack({ ok: false, error: "Только ДМ может создавать монстров и шаблоны" });
      }

      const now = Date.now();
      const id = nanoid(10);
      const stats = d.stats ?? createDefaultActorStats(d.kind);
      const visibility =
        d.visibility ?? (d.kind === "pc" ? "public" : "hidden");

      db.insert(schema.actors)
        .values({
          id,
          campaignId,
          kind: d.kind,
          isTemplate: d.isTemplate,
          name: d.name,
          ownerUserId: sess.role === "dm" ? (d.ownerUserId ?? null) : sess.userId,
          defaultTokenAssetId: d.defaultTokenAssetId ?? null,
          visibility,
          statsJson: JSON.stringify(stats),
          createdAt: now,
          updatedAt: now,
        })
        .run();

      const saved = db.select().from(schema.actors).where(eq(schema.actors.id, id)).get()!;
      emitActorToCampaign("actor:created", saved);
      const projected = projectActorForRole(saved, { id: sess.userId, role: sess.role })!;
      return ack({ ok: true, data: projected });
    });

    socket.on("actor:update", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = ActorUpdatePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные листа" });

      const row = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.id, parsed.data.id))
        .get();
      if (!row) return ack({ ok: false, error: "Лист не найден" });
      if (!canEditActor(row, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав редактировать этот лист" });
      }

      const { id, stats, ...rest } = parsed.data;
      let nextStatsJson: string | undefined;
      if (stats) {
        // Players cannot overwrite gmNotes
        let finalStats = stats;
        if (sess.role !== "dm") {
          let prevGmNotes = "";
          try {
            prevGmNotes = ActorStatsSchema.parse(JSON.parse(row.statsJson || "{}")).gmNotes;
          } catch {
            prevGmNotes = "";
          }
          finalStats = { ...stats, gmNotes: prevGmNotes };
        }
        nextStatsJson = JSON.stringify(finalStats);
      }

      db.update(schema.actors)
        .set({
          ...(rest.name !== undefined ? { name: rest.name } : {}),
          ...(rest.defaultTokenAssetId !== undefined
            ? { defaultTokenAssetId: rest.defaultTokenAssetId }
            : {}),
          ...(sess.role === "dm"
            ? {
                ...(rest.kind !== undefined ? { kind: rest.kind } : {}),
                ...(rest.isTemplate !== undefined ? { isTemplate: rest.isTemplate } : {}),
                ...(rest.ownerUserId !== undefined ? { ownerUserId: rest.ownerUserId } : {}),
                ...(rest.visibility !== undefined ? { visibility: rest.visibility } : {}),
              }
            : {}),
          ...(nextStatsJson !== undefined ? { statsJson: nextStatsJson } : {}),
          updatedAt: Date.now(),
        })
        .where(eq(schema.actors.id, id))
        .run();

      const updated = db.select().from(schema.actors).where(eq(schema.actors.id, id)).get()!;
      emitActorToCampaign("actor:updated", updated);

      // Sync HP to linked tokens
      if (stats) {
        const linkedTokens = db
          .select()
          .from(schema.tokens)
          .where(eq(schema.tokens.actorId, id))
          .all();
        for (const t of linkedTokens) {
          if (!t.linkActorHp) continue;
          db.update(schema.tokens)
            .set({
              hpCurrent: stats.hp.current,
              hpMax: stats.hp.max,
              hpTemp: stats.hp.temp,
            })
            .where(eq(schema.tokens.id, t.id))
            .run();
          const upTok = db.select().from(schema.tokens).where(eq(schema.tokens.id, t.id)).get()!;
          emitTokenToScene("token:updated", upTok);
        }
      }

      const projected = projectActorForRole(updated, { id: sess.userId, role: sess.role })!;
      return ack({ ok: true, data: projected });
    });

    socket.on("actor:duplicate", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может дублировать листы" });
      }
      const source = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.id, payload.id))
        .get();
      if (!source) return ack({ ok: false, error: "Лист не найден" });
      const now = Date.now();
      const id = nanoid(10);
      db.insert(schema.actors)
        .values({
          id,
          campaignId,
          kind: source.kind,
          isTemplate: payload.asInstance ? false : source.isTemplate,
          name: `${source.name} (копия)`,
          ownerUserId: source.ownerUserId,
          defaultTokenAssetId: source.defaultTokenAssetId,
          visibility: source.visibility,
          statsJson: source.statsJson,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      const saved = db.select().from(schema.actors).where(eq(schema.actors.id, id)).get()!;
      emitActorToCampaign("actor:created", saved);
      return ack({ ok: true, data: projectActorForRole(saved, { id: sess.userId, role: sess.role })! });
    });

    socket.on("actor:delete", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const row = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.id, payload.id))
        .get();
      if (!row) return ack({ ok: false, error: "Лист не найден" });
      if (!canEditActor(row, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав удалить этот лист" });
      }
      db.delete(schema.actors).where(eq(schema.actors.id, row.id)).run();
      io.to(`campaign:${campaignId}`).emit("actor:deleted", { id: row.id });
      return ack({ ok: true, data: { id: row.id } });
    });

    socket.on("actor:spawnToken", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может выставлять токены на карту" });
      }
      const parsed = ActorSpawnTokenPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные спавна" });

      const actor = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.id, parsed.data.actorId))
        .get();
      if (!actor) return ack({ ok: false, error: "Лист не найден" });

      const scene = db
        .select()
        .from(schema.scenes)
        .where(eq(schema.scenes.id, parsed.data.sceneId))
        .get();
      if (!scene) return ack({ ok: false, error: "Сцена не найдена" });

      let stats;
      try {
        stats = ActorStatsSchema.parse(JSON.parse(actor.statsJson || "{}"));
      } catch {
        stats = ActorStatsSchema.parse({});
      }

      const snapped = snapPointToGrid(
        parsed.data.x,
        parsed.data.y,
        scene.gridSize,
        scene.gridOffsetX,
        scene.gridOffsetY
      );

      const settings = getCampaignSettings();
      const id = nanoid(10);
      const isPc = actor.kind === "pc" && !actor.isTemplate;
      const color =
        actor.kind === "pc" ? "#3b82f6" : actor.kind === "npc" ? "#eab308" : "#22c55e";

      // Auto-number copies of monster templates (e.g. Гоблин 2, Гоблин 3)
      let tokenName = parsed.data.name ?? actor.name;
      if (!parsed.data.name && actor.isTemplate) {
        const sameTokens = db
          .select()
          .from(schema.tokens)
          .where(eq(schema.tokens.sceneId, scene.id))
          .all()
          .filter((t) => t.name.startsWith(actor.name));
        tokenName = `${actor.name} ${sameTokens.length + 1}`;
      }

      db.insert(schema.tokens)
        .values({
          id,
          sceneId: scene.id,
          actorId: actor.id,
          layer: "tokens",
          name: tokenName,
          assetId: actor.defaultTokenAssetId,
          color,
          x: snapped.x,
          y: snapped.y,
          widthCells: 1,
          heightCells: 1,
          hidden: parsed.data.hidden,
          linkActorHp: isPc,
          hpCurrent: stats.hp.max,
          hpMax: stats.hp.max,
          hpTemp: stats.hp.temp,
          visionRange: stats.vision.range,
          darkvisionRange: stats.vision.darkvision,
          lightBrightRange: stats.vision.lightBright,
          lightDimRange: stats.vision.lightDim,
          barMode: isPc ? "public_exact" : settings.defaultEnemyBarMode,
          controlledByUserIdsJson: JSON.stringify(actor.ownerUserId ? [actor.ownerUserId] : []),
          createdAt: Date.now(),
        })
        .run();

      const saved = db.select().from(schema.tokens).where(eq(schema.tokens.id, id)).get()!;
      emitTokenToScene("token:created", saved);
      return ack({
        ok: true,
        data: projectTokenForRole(saved, { id: sess.userId, role: sess.role })!,
      });
    });

    // === D&D 5e Automation: Short/Long Rest & Attack vs AC ===

    socket.on("actor:rest", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const row = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.id, payload.actorId))
        .get();
      if (!row) return ack({ ok: false, error: "Лист не найден" });
      if (!canEditActor(row, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав" });
      }

      let stats;
      try {
        stats = ActorStatsSchema.parse(JSON.parse(row.statsJson || "{}"));
      } catch {
        stats = ActorStatsSchema.parse({});
      }

      let summary = "";
      if (payload.type === "long") {
        const recoverDice = Math.max(1, Math.floor(stats.hitDice.max / 2));
        const restoredSlots: typeof stats.spellSlots = {};
        for (const [k, v] of Object.entries(stats.spellSlots)) {
          restoredSlots[k] = { current: v.max, max: v.max };
        }
        const restoredFeatures = stats.features.map((f) =>
          f.recharge === "short" || f.recharge === "long"
            ? { ...f, usesCurrent: f.usesMax }
            : f
        );
        stats = {
          ...stats,
          hp: { current: stats.hp.max, max: stats.hp.max, temp: 0 },
          deathSaves: { successes: 0, failures: 0 },
          spellSlots: restoredSlots,
          features: restoredFeatures,
          hitDice: {
            ...stats.hitDice,
            current: Math.min(stats.hitDice.max, stats.hitDice.current + recoverDice),
          },
        };
        summary = `${row.name} завершил длинный отдых: HP восстановлены (${stats.hp.max}), ячейки магии, умения и +${recoverDice} к. хитов.`;
      } else {
        const spend = Math.max(0, Math.min(stats.hitDice.current, payload.spendHitDice ?? 1));
        const restoredFeatures = stats.features.map((f) =>
          f.recharge === "short" ? { ...f, usesCurrent: f.usesMax } : f
        );
        if (spend > 0) {
          const conMod = abilityModifier(stats.abilities.con);
          const die = stats.hitDice.die.startsWith("d") ? stats.hitDice.die : `d${stats.hitDice.die}`;
          const formula = conMod >= 0 ? `${spend}${die}+${spend * conMod}` : `${spend}${die}${spend * conMod}`;
          const roll = evaluateDiceRoll(formula, `Короткий отдых: ${row.name}`);
          const heal = Math.max(0, roll.total);
          stats = {
            ...stats,
            hp: {
              ...stats.hp,
              current: Math.min(stats.hp.max, stats.hp.current + heal),
            },
            features: restoredFeatures,
            hitDice: { ...stats.hitDice, current: stats.hitDice.current - spend },
          };
          summary = `${row.name} завершил короткий отдых (потрачено ${spend} ${die}): +${heal} HP (${stats.hp.current}/${stats.hp.max}), умения кор. отдыха восстановлены.`;
        } else {
          stats = { ...stats, features: restoredFeatures };
          summary = `${row.name} завершил короткий отдых (без траты костей хитов), умения кор. отдыха восстановлены.`;
        }
      }

      db.update(schema.actors)
        .set({ statsJson: JSON.stringify(stats), updatedAt: Date.now() })
        .where(eq(schema.actors.id, row.id))
        .run();
      const updated = db.select().from(schema.actors).where(eq(schema.actors.id, row.id)).get()!;
      emitActorToCampaign("actor:updated", updated);

      // Sync linked tokens
      const linked = db.select().from(schema.tokens).where(eq(schema.tokens.actorId, row.id)).all();
      for (const t of linked) {
        if (!t.linkActorHp) continue;
        db.update(schema.tokens)
          .set({ hpCurrent: stats.hp.current, hpMax: stats.hp.max, hpTemp: stats.hp.temp })
          .where(eq(schema.tokens.id, t.id))
          .run();
        emitTokenToScene(
          "token:updated",
          db.select().from(schema.tokens).where(eq(schema.tokens.id, t.id)).get()!
        );
      }

      insertAndEmitChat({
        authorUserId: sess.userId,
        kind: "system",
        visibility: "public",
        content: summary,
      });

      return ack({
        ok: true,
        data: projectActorForRole(updated, { id: sess.userId, role: sess.role })!,
      });
    });

    socket.on("combat:attack", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });

      const attackerRow = db
        .select()
        .from(schema.actors)
        .where(eq(schema.actors.id, payload.attackerActorId))
        .get();
      if (!attackerRow) return ack({ ok: false, error: "Атакующий лист не найден" });
      if (!canEditActor(attackerRow, { id: sess.userId, role: sess.role })) {
        return ack({ ok: false, error: "Нет прав атаковать этим персонажем" });
      }

      const targetToken = db
        .select()
        .from(schema.tokens)
        .where(eq(schema.tokens.id, payload.targetTokenId))
        .get();
      if (!targetToken) return ack({ ok: false, error: "Цель не найдена на карте" });

      const attackerStats = ActorStatsSchema.parse(JSON.parse(attackerRow.statsJson || "{}"));
      const action = attackerStats.actions.find((a) => a.id === payload.actionId);
      if (!action || action.attackBonus === null) {
        return ack({ ok: false, error: "У действия не задан бонус атаки" });
      }

      let targetStats = ActorStatsSchema.parse({ ac: 10 });
      if (targetToken.actorId) {
        const targetActorRow = db
          .select()
          .from(schema.actors)
          .where(eq(schema.actors.id, targetToken.actorId))
          .get();
        if (targetActorRow) {
          try {
            targetStats = ActorStatsSchema.parse(JSON.parse(targetActorRow.statsJson || "{}"));
          } catch {
            targetStats = ActorStatsSchema.parse({ ac: 10 });
          }
        }
      }

      const ac = effectiveAc(targetStats);
      const baseDie =
        payload.mode === "adv" ? "2d20kh1" : payload.mode === "dis" ? "2d20kl1" : "1d20";
      const atkFormula =
        action.attackBonus >= 0 ? `${baseDie}+${action.attackBonus}` : `${baseDie}${action.attackBonus}`;
      const atkRoll = evaluateDiceRoll(atkFormula, `${attackerRow.name} → ${targetToken.name}: ${action.name}`);

      const crit = atkRoll.isCritSuccess;
      const fumble = atkRoll.isCritFail;
      const hit = crit || (!fumble && atkRoll.total >= ac);

      let damageApplied = 0;
      let defenseNote = "";
      let concDc: number | null = null;
      let conditions: string[] = [];
      try {
        conditions = JSON.parse(targetToken.conditionsJson || "[]") as string[];
      } catch {
        conditions = [];
      }

      let msgContent = `${attackerRow.name} атакует ${targetToken.name} (${action.name}): ${
        crit ? "КРИТ. ПОПАДАНИЕ!" : hit ? "ПОПАДАНИЕ!" : fumble ? "КРИТ. ПРОВАЛ!" : "ПРОМАХ"
      }`;

      if (hit && action.damageFormula.trim()) {
        const dmgFormula = crit ? critDamageFormula(action.damageFormula) : action.damageFormula;
        const dmgRoll = evaluateDiceRoll(dmgFormula, `Урон (${action.damageType || "без типа"})`);
        const defended = applyDamageWithDefenses(dmgRoll.total, action.damageType, targetStats);
        damageApplied = defended.finalAmount;

        if (defended.defense === "immune") defenseNote = " (иммунитет → 0)";
        else if (defended.defense === "resistant") defenseNote = " (сопротивление → ×½)";
        else if (defended.defense === "vulnerable") defenseNote = " (уязвимость → ×2)";

        // Apply temp HP first, then HP
        let temp = targetToken.hpTemp ?? 0;
        let cur = targetToken.hpCurrent ?? 0;
        let remaining = damageApplied;
        if (temp > 0) {
          const absorbed = Math.min(temp, remaining);
          temp -= absorbed;
          remaining -= absorbed;
        }
        cur = Math.max(0, cur - remaining);

        if (damageApplied > 0 && conditions.includes("concentration")) {
          concDc = concentrationSaveDc(damageApplied);
        }
        if (cur === 0 && !conditions.includes("unconscious")) {
          conditions.push("unconscious");
        }

        db.update(schema.tokens)
          .set({ hpCurrent: cur, hpTemp: temp, conditionsJson: JSON.stringify(conditions) })
          .where(eq(schema.tokens.id, targetToken.id))
          .run();
        const updatedTok = db
          .select()
          .from(schema.tokens)
          .where(eq(schema.tokens.id, targetToken.id))
          .get()!;
        syncLinkedActorHpFromToken(updatedTok);
        emitTokenToScene("token:updated", updatedTok);

        msgContent += `\nУрон: ${damageApplied}${action.damageType ? ` ${action.damageType}` : ""}${defenseNote}`;
        if (concDc !== null) {
          msgContent += `\n⚠ Проверка концентрации (${targetToken.name}): спасбросок ТЕЛ Сл ${concDc}`;
        }
        if (cur === 0) {
          msgContent += `\n☠ ${targetToken.name} падает без сознания (0 HP)!`;
        }
      }

      insertAndEmitChat({
        authorUserId: sess.userId,
        kind: "roll",
        visibility: "public",
        content: msgContent,
        rollData: { ...atkRoll, label: msgContent },
      });

      return ack({
        ok: true,
        data: {
          hit,
          crit,
          fumble,
          attackTotal: atkRoll.total,
          targetAc: sess.role === "dm" ? ac : 0,
          damageApplied,
          concentrationDc: concDc,
        },
      });
    });

    // === Encounter / Initiative Tracker ===

    socket.on("encounter:start", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может начать бой" });
      }
      const row = ensureEncounterRow(payload.sceneId);
      const entries = sortEncounterEntries(parseEntries(row.entriesJson));
      db.update(schema.encounters)
        .set({ active: true, round: Math.max(1, row.round), turnIndex: 0, entriesJson: JSON.stringify(entries) })
        .where(eq(schema.encounters.id, row.id))
        .run();
      resetMoveForEntry(entries[0]);
      emitEncounterToScene(payload.sceneId);
      const updated = db.select().from(schema.encounters).where(eq(schema.encounters.id, row.id)).get()!;
      return ack({ ok: true, data: projectEncounterForRole(updated, sess.role)! });
    });

    socket.on("encounter:end", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может завершить бой" });
      }
      const row = ensureEncounterRow(payload.sceneId);
      db.update(schema.encounters)
        .set({ active: false, round: 1, turnIndex: 0 })
        .where(eq(schema.encounters.id, row.id))
        .run();
      // Reset moveUsedCells on all tokens of the scene
      const sceneTokens = db
        .select()
        .from(schema.tokens)
        .where(eq(schema.tokens.sceneId, payload.sceneId))
        .all();
      for (const t of sceneTokens) {
        if (t.moveUsedCells !== 0) {
          db.update(schema.tokens).set({ moveUsedCells: 0 }).where(eq(schema.tokens.id, t.id)).run();
          emitTokenToScene(
            "token:updated",
            db.select().from(schema.tokens).where(eq(schema.tokens.id, t.id)).get()!
          );
        }
      }
      emitEncounterToScene(payload.sceneId);
      return ack({ ok: true, data: { sceneId: payload.sceneId } });
    });

    socket.on("encounter:nextTurn", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может переключать ход" });
      }
      const row = ensureEncounterRow(payload.sceneId);
      const entries = parseEntries(row.entriesJson);
      if (entries.length === 0) {
        return ack({ ok: false, error: "Нет участников в бою" });
      }

      let round = row.round;
      let turnIndex = row.turnIndex;
      for (let i = 0; i < entries.length; i++) {
        turnIndex += 1;
        if (turnIndex >= entries.length) {
          turnIndex = 0;
          round += 1;
        }
        if (!entries[turnIndex]?.defeated) break;
      }

      db.update(schema.encounters)
        .set({ active: true, round, turnIndex })
        .where(eq(schema.encounters.id, row.id))
        .run();
      resetMoveForEntry(entries[turnIndex]);
      emitEncounterToScene(payload.sceneId);
      const updated = db.select().from(schema.encounters).where(eq(schema.encounters.id, row.id)).get()!;
      return ack({ ok: true, data: projectEncounterForRole(updated, sess.role)! });
    });

    socket.on("encounter:prevTurn", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может переключать ход" });
      }
      const row = ensureEncounterRow(payload.sceneId);
      const entries = parseEntries(row.entriesJson);
      if (entries.length === 0) {
        return ack({ ok: false, error: "Нет участников в бою" });
      }

      let round = row.round;
      let turnIndex = row.turnIndex - 1;
      if (turnIndex < 0) {
        turnIndex = entries.length - 1;
        round = Math.max(1, round - 1);
      }

      db.update(schema.encounters)
        .set({ active: true, round, turnIndex })
        .where(eq(schema.encounters.id, row.id))
        .run();
      resetMoveForEntry(entries[turnIndex]);
      emitEncounterToScene(payload.sceneId);
      const updated = db.select().from(schema.encounters).where(eq(schema.encounters.id, row.id)).get()!;
      return ack({ ok: true, data: projectEncounterForRole(updated, sess.role)! });
    });

    socket.on("encounter:upsertEntry", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может менять список боя" });
      }
      const parsed = EncounterUpsertEntryPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные участника" });

      const { sceneId, entry } = parsed.data;
      const row = ensureEncounterRow(sceneId);
      const entries = parseEntries(row.entriesJson);
      const activeId = entries[row.turnIndex]?.id ?? null;

      const idx = entries.findIndex((e) => e.id === entry.id);
      if (idx >= 0) {
        entries[idx] = entry;
      } else {
        entries.push(entry);
      }
      const sorted = sortEncounterEntries(entries);
      let nextTurnIndex = activeId ? sorted.findIndex((e) => e.id === activeId) : 0;
      if (nextTurnIndex < 0) nextTurnIndex = 0;

      db.update(schema.encounters)
        .set({ entriesJson: JSON.stringify(sorted), turnIndex: nextTurnIndex })
        .where(eq(schema.encounters.id, row.id))
        .run();
      emitEncounterToScene(sceneId);
      const updated = db.select().from(schema.encounters).where(eq(schema.encounters.id, row.id)).get()!;
      return ack({ ok: true, data: projectEncounterForRole(updated, sess.role)! });
    });

    socket.on("encounter:removeEntry", (payload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может менять список боя" });
      }
      const row = ensureEncounterRow(payload.sceneId);
      const entries = parseEntries(row.entriesJson).filter((e) => e.id !== payload.entryId);
      const nextTurnIndex = entries.length === 0 ? 0 : Math.min(row.turnIndex, entries.length - 1);

      db.update(schema.encounters)
        .set({ entriesJson: JSON.stringify(entries), turnIndex: nextTurnIndex })
        .where(eq(schema.encounters.id, row.id))
        .run();
      emitEncounterToScene(payload.sceneId);
      const updated = db.select().from(schema.encounters).where(eq(schema.encounters.id, row.id)).get()!;
      return ack({ ok: true, data: projectEncounterForRole(updated, sess.role)! });
    });

    socket.on("encounter:rollInitiative", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") {
        return ack({ ok: false, error: "Только ДМ может бросать инициативу всем" });
      }
      const parsed = EncounterRollInitiativePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректные данные" });

      const { sceneId, entryIds } = parsed.data;
      const filterSet = entryIds ? new Set(entryIds) : null;
      const row = ensureEncounterRow(sceneId);
      const entries = parseEntries(row.entriesJson);

      const updatedEntries = entries.map((e) => {
        if (filterSet && !filterSet.has(e.id)) return e;
        let mod = e.tieBreaker || 0;
        if (e.actorId) {
          const actorRow = db.select().from(schema.actors).where(eq(schema.actors.id, e.actorId)).get();
          if (actorRow) {
            try {
              const stats = ActorStatsSchema.parse(JSON.parse(actorRow.statsJson || "{}"));
              mod = actorInitiativeModifier(stats);
            } catch {
              // ignore
            }
          }
        }
        const formula = mod >= 0 ? `1d20+${mod}` : `1d20${mod}`;
        const roll = evaluateDiceRoll(formula, `Инициатива: ${e.name}`);
        return { ...e, initiative: roll.total, tieBreaker: mod };
      });

      const sorted = sortEncounterEntries(updatedEntries);
      db.update(schema.encounters)
        .set({ entriesJson: JSON.stringify(sorted), turnIndex: 0 })
        .where(eq(schema.encounters.id, row.id))
        .run();
      emitEncounterToScene(sceneId);
      const updated = db.select().from(schema.encounters).where(eq(schema.encounters.id, row.id)).get()!;
      return ack({ ok: true, data: projectEncounterForRole(updated, sess.role)! });
    });

    // === Chat & Dice ===

    socket.on("chat:send", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = ChatSendPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Пустое сообщение" });

      const content = parsed.data.content;
      const visibility = parsed.data.visibility;

      const rollMatch = content.match(/^\/(?:r|roll|gmroll)\s+(.+)$/i);
      if (rollMatch && rollMatch[1]) {
        const isGmRoll = content.toLowerCase().startsWith("/gmroll");
        try {
          const rollData = evaluateDiceRoll(rollMatch[1]);
          const saved = insertAndEmitChat({
            authorUserId: sess.userId,
            kind: "roll",
            visibility: isGmRoll ? "dm" : visibility,
            recipientUserId: parsed.data.recipientUserId,
            content: rollData.label ?? rollData.formula,
            rollData,
          });
          return ack({
            ok: true,
            data: projectChatMessageForRole(
              saved,
              { name: sess.name, color: sess.color },
              { id: sess.userId, role: sess.role }
            )!,
          });
        } catch (err) {
          return ack({
            ok: false,
            error: `Ошибка формулы броска: ${(err as Error).message}`,
          });
        }
      }

      const saved = insertAndEmitChat({
        authorUserId: sess.userId,
        kind: "text",
        visibility,
        recipientUserId: parsed.data.recipientUserId,
        content,
      });

      return ack({
        ok: true,
        data: projectChatMessageForRole(
          saved,
          { name: sess.name, color: sess.color },
          { id: sess.userId, role: sess.role }
        )!,
      });
    });

    socket.on("dice:roll", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = DiceRollPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Некорректная формула" });

      try {
        const rollData = evaluateDiceRoll(parsed.data.formula, parsed.data.label);
        const saved = insertAndEmitChat({
          authorUserId: sess.userId,
          kind: "roll",
          visibility: parsed.data.visibility,
          recipientUserId: parsed.data.recipientUserId,
          content: rollData.label ?? rollData.formula,
          rollData,
        });
        return ack({
          ok: true,
          data: projectChatMessageForRole(
            saved,
            { name: sess.name, color: sess.color },
            { id: sess.userId, role: sess.role }
          )!,
        });
      } catch (err) {
        return ack({
          ok: false,
          error: `Ошибка формулы: ${(err as Error).message}`,
        });
      }
    });

    socket.on("camera:ping", (rawPayload) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return;
      const parsed = CameraPingPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      io.to(`scene:${parsed.data.sceneId}`).emit("camera:pinged", {
        ...parsed.data,
        color: sess.color,
        name: sess.name,
      });
    });

    socket.on("camera:pull", (rawPayload) => {
      const sess = socketSessions.get(socket.id);
      if (!sess || sess.role !== "dm") return;
      const parsed = CameraPingPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      io.to(`scene:${parsed.data.sceneId}`).emit("camera:pulled", parsed.data);
    });

    socket.on("disconnect", () => {
      socketSessions.delete(socket.id);
      broadcastUsers();
    });
  });
}
