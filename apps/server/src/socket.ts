import crypto from "node:crypto";
import type { Server, Socket } from "socket.io";
import { asc, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import {
  AuthJoinPayloadSchema,
  CameraPingPayloadSchema,
  CampaignSettingsSchema,
  ChatSendPayloadSchema,
  DiceRollPayloadSchema,
  SceneCreatePayloadSchema,
  SceneUpdatePayloadSchema,
  TokenCreatePayloadSchema,
  TokenDamagePayloadSchema,
  TokenMovePayloadSchema,
  TokenPreviewMovePayloadSchema,
  TokenUpdatePayloadSchema,
  evaluateDiceRoll,
  snapPointToGrid,
  type ChatMessage,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SessionSnapshot,
  type UserPublic,
  type UserRole,
} from "@vtt/shared";
import { db, hashSecret } from "./db/index.js";
import * as schema from "./db/schema.js";
import {
  canControlToken,
  projectChatMessageForRole,
  projectEncounterForRole,
  projectTokenForRole,
  projectWallForRole,
  toScene,
  toUserPublic,
} from "./projections.js";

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

export function registerSocketHandlers(io: TypedIO, campaignId: string) {
  const socketSessions = new Map<string, SocketSession>();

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

  const buildSceneBundle = (sceneId: string, viewer: { id: string; role: string }) => {
    const sceneRow = db.select().from(schema.scenes).where(eq(schema.scenes.id, sceneId)).get();
    if (!sceneRow) return null;

    const tokenRows = db.select().from(schema.tokens).where(eq(schema.tokens.sceneId, sceneId)).all();
    const wallRows = db.select().from(schema.walls).where(eq(schema.walls.sceneId, sceneId)).all();
    const encRow = db
      .select()
      .from(schema.encounters)
      .where(eq(schema.encounters.sceneId, sceneId))
      .get();

    return {
      scene: toScene(sceneRow),
      tokens: tokenRows
        .map((t) => projectTokenForRole(t, viewer))
        .filter((t): t is NonNullable<typeof t> => t !== null),
      walls: wallRows.map((w) => projectWallForRole(w, viewer.role)),
      drawings: [],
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
        // Hide token on player client if DM just switched it to hidden
        io.to(sockId).emit("token:deleted", { id: row.id });
      }
    }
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

      if (payload.role === "dm") {
        const pinOk = payload.pin && hashSecret(payload.pin) === campaign.dmPinHash;
        if (!pinOk) {
          return ack({ ok: false, error: "Неверный PIN-код ДМа" });
        }
      }

      // Restore existing user by sessionToken if present
      let userRow: typeof schema.users.$inferSelect | undefined;
      if (payload.sessionToken) {
        const tokenHash = hashSecret(payload.sessionToken);
        userRow = db
          .select()
          .from(schema.users)
          .where(eq(schema.users.sessionTokenHash, tokenHash))
          .get();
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

      // Join rooms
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
        scenes: sceneRows.map(toScene),
        activeScene: bundle?.scene ?? null,
        tokens: bundle?.tokens ?? [],
        walls: bundle?.walls ?? [],
        drawings: [],
        encounter: bundle?.encounter ?? null,
        messages,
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
        .map(toScene);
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

      const updated = toScene(db.select().from(schema.scenes).where(eq(schema.scenes.id, id)).get()!);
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
      if (scene && parsed.data.snap) {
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

      db.update(schema.tokens).set({ x: nextX, y: nextY }).where(eq(schema.tokens.id, row.id)).run();
      const updated = db.select().from(schema.tokens).where(eq(schema.tokens.id, row.id)).get()!;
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
      io.to(`scene:${row.sceneId}`).emit("token:deleted", { id: row.id });
      return ack({ ok: true, data: { id: row.id } });
    });

    socket.on("chat:send", (rawPayload, ack) => {
      const sess = socketSessions.get(socket.id);
      if (!sess) return ack({ ok: false, error: "Не авторизован" });
      const parsed = ChatSendPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) return ack({ ok: false, error: "Пустое сообщение" });

      const content = parsed.data.content;
      const visibility = parsed.data.visibility;

      // Support inline /r or /roll command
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
