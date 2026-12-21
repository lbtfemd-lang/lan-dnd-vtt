import {
  ActorStatsSchema,
  computeHealthStatus,
  type Actor,
  type ActorKind,
  type ActorVisibility,
  type BarMode,
  type ChatMessage,
  type ChatVisibility,
  type Encounter,
  type GridUnit,
  type RollData,
  type Scene,
  type SceneWeather,
  type Token,
  type TokenLayer,
  type UserPublic,
  type UserRole,
  type Wall,
  type WallKind,
  type DoorState,
  type Drawing,
  type DrawingKind,
  type FogStroke,
} from "@vtt/shared";
import type * as schema from "./db/schema.js";

type SceneRow = typeof schema.scenes.$inferSelect;
type TokenRow = typeof schema.tokens.$inferSelect;
type ActorRow = typeof schema.actors.$inferSelect;
type WallRow = typeof schema.walls.$inferSelect;
type DrawingRow = typeof schema.drawings.$inferSelect;
type FogStrokeRow = typeof schema.fogStrokes.$inferSelect;
type EncounterRow = typeof schema.encounters.$inferSelect;
type ChatRow = typeof schema.chatMessages.$inferSelect;
type UserRow = typeof schema.users.$inferSelect;

export function toAssetUrl(assetId: string | null): string | null {
  return assetId ? `/api/assets/${assetId}/file` : null;
}

export function toUserPublic(row: UserRow, online: boolean): UserPublic {
  return {
    id: row.id,
    campaignId: row.campaignId,
    name: row.name,
    role: row.role as UserRole,
    color: row.color,
    avatarAssetId: row.avatarAssetId,
    activeSceneId: row.activeSceneId,
    online,
  };
}

export function toScene(row: SceneRow, backgroundMimeType: string | null = null): Scene {
  return {
    id: row.id,
    campaignId: row.campaignId,
    name: row.name,
    sortOrder: row.sortOrder,
    backgroundAssetId: row.backgroundAssetId,
    backgroundUrl: toAssetUrl(row.backgroundAssetId),
    backgroundMimeType,
    width: row.width,
    height: row.height,
    gridSize: row.gridSize,
    gridOffsetX: row.gridOffsetX,
    gridOffsetY: row.gridOffsetY,
    gridColor: row.gridColor,
    gridOpacity: row.gridOpacity,
    cellDistance: row.cellDistance,
    gridUnit: row.gridUnit as GridUnit,
    fogEnabled: row.fogEnabled,
    lightingEnabled: row.lightingEnabled,
    globalLight: row.globalLight,
    ambientColor: row.ambientColor,
    ambientDarkness: row.ambientDarkness,
    weather: (row.weather || "none") as SceneWeather,
    ambientAudioAssetId: row.ambientAudioAssetId ?? null,
    ambientVolume: row.ambientVolume ?? 0.4,
  };
}

function parseJsonArray<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function canEditActor(actor: ActorRow, user: { id: string; role: string }): boolean {
  if (user.role === "dm") return true;
  if (actor.isTemplate) return false;
  return actor.ownerUserId === user.id;
}

export function projectActorForRole(
  row: ActorRow,
  user: { id: string; role: string }
): Actor | null {
  const isDm = user.role === "dm";
  const isOwner = row.ownerUserId === user.id;
  if (!isDm && !isOwner) {
    if (row.isTemplate || row.visibility === "hidden" || row.kind === "monster") {
      return null;
    }
  }

  let parsedStats;
  try {
    parsedStats = ActorStatsSchema.parse(JSON.parse(row.statsJson || "{}"));
  } catch {
    parsedStats = ActorStatsSchema.parse({});
  }

  // Always strip DM notes for non-DM viewers
  if (!isDm) {
    parsedStats = { ...parsedStats, gmNotes: "" };
  }

  return {
    id: row.id,
    campaignId: row.campaignId,
    kind: row.kind as ActorKind,
    isTemplate: row.isTemplate,
    name: row.name,
    ownerUserId: row.ownerUserId,
    defaultTokenAssetId: row.defaultTokenAssetId,
    defaultTokenUrl: toAssetUrl(row.defaultTokenAssetId),
    visibility: row.visibility as ActorVisibility,
    stats: parsedStats,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function canControlToken(token: TokenRow, user: { id: string; role: string }): boolean {
  if (user.role === "dm") return true;
  if (token.hidden || token.layer === "gm" || token.locked) return false;
  const controllers = parseJsonArray<string>(token.controlledByUserIdsJson);
  // If no explicit owners are set, allow players to drag non-hidden tokens in v0.1 slice 1
  return controllers.length === 0 || controllers.includes(user.id);
}

export function projectTokenForRole(
  row: TokenRow,
  user: { id: string; role: string }
): Token | null {
  const isDm = user.role === "dm";
  if (!isDm && (row.hidden || row.layer === "gm")) {
    return null;
  }

  const controlledByUserIds = parseJsonArray<string>(row.controlledByUserIdsJson);
  const isOwner = controlledByUserIds.includes(user.id);
  const barMode = row.barMode as BarMode;
  const healthStatus = computeHealthStatus(row.hpCurrent, row.hpMax);

  const canSeeExactHp =
    isDm ||
    barMode === "public_exact" ||
    (barMode === "owner" && isOwner);

  const canSeeStatus =
    isDm ||
    barMode === "public_exact" ||
    barMode === "public_bar" ||
    (barMode === "owner" && isOwner);

  return {
    id: row.id,
    sceneId: row.sceneId,
    actorId: row.actorId,
    layer: row.layer as TokenLayer,
    name: row.name,
    assetId: row.assetId,
    imageUrl: toAssetUrl(row.assetId),
    color: row.color,
    x: row.x,
    y: row.y,
    widthCells: row.widthCells,
    heightCells: row.heightCells,
    rotation: row.rotation,
    hidden: row.hidden,
    locked: row.locked,
    linkActorHp: row.linkActorHp,
    hpCurrent: canSeeExactHp ? row.hpCurrent : null,
    hpMax: canSeeExactHp ? row.hpMax : null,
    hpTemp: canSeeExactHp ? row.hpTemp : null,
    healthStatus: canSeeStatus ? healthStatus : null,
    conditions: parseJsonArray<string>(row.conditionsJson),
    visionRange: row.visionRange,
    darkvisionRange: row.darkvisionRange,
    lightBrightRange: row.lightBrightRange,
    lightDimRange: row.lightDimRange,
    lightColor: row.lightColor,
    moveUsedCells: row.moveUsedCells,
    barMode,
    controlledByUserIds,
  };
}

export function projectWallForRole(row: WallRow, role: string): Wall {
  const isSecretForPlayer = role !== "dm" && row.kind === "secret_door";
  return {
    id: row.id,
    sceneId: row.sceneId,
    x1: row.x1,
    y1: row.y1,
    x2: row.x2,
    y2: row.y2,
    kind: (isSecretForPlayer ? "wall" : row.kind) as WallKind,
    doorState: (isSecretForPlayer ? null : row.doorState) as DoorState | null,
    blocksLight: row.blocksLight,
    blocksSight: row.blocksSight,
    blocksMovement: row.blocksMovement,
  };
}

export function projectDrawingForRole(row: DrawingRow, role: string): Drawing | null {
  if (role !== "dm" && (row.hidden || row.layer === "gm")) return null;
  let data: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(row.dataJson || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    data = {};
  }
  return {
    id: row.id,
    sceneId: row.sceneId,
    authorUserId: row.authorUserId,
    layer: row.layer as Drawing["layer"],
    kind: row.kind as DrawingKind,
    data,
    color: row.color,
    fillAlpha: row.fillAlpha,
    hidden: row.hidden,
  };
}

export function toFogStroke(row: FogStrokeRow): FogStroke {
  return {
    id: row.id,
    sceneId: row.sceneId,
    mode: row.mode as FogStroke["mode"],
    x: row.x,
    y: row.y,
    width: row.width,
    height: row.height,
    createdAt: row.createdAt,
  };
}

export function projectEncounterForRole(
  row: EncounterRow | undefined,
  role: string
): Encounter | null {
  if (!row) return null;
  const entries = parseJsonArray<Encounter["entries"][number]>(row.entriesJson);
  return {
    id: row.id,
    sceneId: row.sceneId,
    active: row.active,
    round: row.round,
    turnIndex: row.turnIndex,
    entries: role === "dm" ? entries : entries.filter((e) => !e.hidden),
  };
}

export function projectChatMessageForRole(
  row: ChatRow,
  author: { name: string; color: string },
  user: { id: string; role: string }
): ChatMessage | null {
  const visibility = row.visibility as ChatVisibility;
  if (visibility === "dm" && user.role !== "dm" && row.authorUserId !== user.id) {
    return null;
  }
  if (
    visibility === "whisper" &&
    user.role !== "dm" &&
    row.authorUserId !== user.id &&
    row.recipientUserId !== user.id
  ) {
    return null;
  }

  let rollData: RollData | null = null;
  if (row.rollDataJson) {
    try {
      rollData = JSON.parse(row.rollDataJson) as RollData;
    } catch {
      rollData = null;
    }
  }

  return {
    id: row.id,
    campaignId: row.campaignId,
    authorUserId: row.authorUserId,
    authorName: author.name,
    authorColor: author.color,
    kind: row.kind as ChatMessage["kind"],
    visibility,
    recipientUserId: row.recipientUserId,
    content: row.content,
    rollData,
    createdAt: row.createdAt,
  };
}
