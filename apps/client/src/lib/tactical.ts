import {
  measureDistanceUnits,
  snapPointToGrid,
  type Actor,
  type ActorAction,
  type DiagonalRule,
  type DoorState,
  type Encounter,
  type EncounterEntry,
  type HealthStatus,
  type Scene,
  type Token,
  type UserPublic,
  type Wall,
} from "@vtt/shared";

export interface EncounterViewState {
  active: boolean;
  isHiddenTurn: boolean;
  activeEntry: EncounterEntry | null;
  activeTokenId: string | null;
}

export interface TokenHpDisplay {
  exact: boolean;
  text: string;
  current: number | null;
  max: number | null;
  temp: number;
  status: HealthStatus | null;
  ratio: number | null;
}

export interface ActionEvaluation {
  available: boolean;
  reason: string | null;
  costLabel: string;
  distanceUnits: number | null;
  rangeUnits: number | null;
}

const HEALTH_STATUS_LABELS: Record<HealthStatus, string> = {
  healthy: "Здоров",
  wounded: "Ранен",
  critical: "Критическое состояние",
  down: "Повержен",
};

const DOOR_STATE_LABELS: Record<DoorState, string> = {
  open: "Открыта",
  closed: "Закрыта",
  locked: "Заперта",
};

export function formatUnitLabel(unit: string | null | undefined): string {
  if (!unit || unit === "ft" || unit === "m") return "м";
  if (unit === "sq") return "кл.";
  return unit;
}

/**
 * Multiplier converting raw scene units into metric meters (5 ft = 1.5 m per cell).
 */
export function getUnitScaleToMeters(scene: Pick<Scene, "gridUnit"> | null | undefined): number {
  if (!scene?.gridUnit || scene.gridUnit === "ft") return 0.3;
  return 1;
}

/**
 * Formats a numeric distance using Russian decimal comma without trailing .0.
 */
export function formatDistanceValue(value: number): string {
  const rounded = Number(value.toFixed(1));
  return String(rounded).replace(".", ",");
}

/**
 * Formats raw scene distance units into the user-facing string (e.g. "7,5 м").
 */
export function formatSceneDistance(
  rawUnits: number,
  scene: Pick<Scene, "gridUnit"> | null | undefined
): string {
  const scaled = rawUnits * getUnitScaleToMeters(scene);
  return `${formatDistanceValue(scaled)} ${formatUnitLabel(scene?.gridUnit)}`;
}

/**
 * Formats just the scaled number in scene units (e.g. "4,5").
 */
export function formatSceneNumber(
  rawUnits: number,
  scene: Pick<Scene, "gridUnit"> | null | undefined
): string {
  return formatDistanceValue(rawUnits * getUnitScaleToMeters(scene));
}

export function getHealthStatusLabel(status: HealthStatus | null | undefined): string {
  if (!status) return "Состояние скрыто";
  return HEALTH_STATUS_LABELS[status];
}

export function getDoorStateLabel(state: DoorState | null | undefined): string {
  if (!state) return "Закрыта";
  return DOOR_STATE_LABELS[state];
}

/**
 * Returns whether the current client view has DM privileges (false during DM "view as player").
 */
export function isEffectiveDm(me: UserPublic | null, viewAsPlayer = false): boolean {
  return me?.role === "dm" && !viewAsPlayer;
}

/**
 * Checks whether the current user can move/control a token.
 * Matches core rule: empty controlledByUserIds means DM-only control.
 */
export function canControlToken(
  token: Token | null | undefined,
  me: UserPublic | null,
  viewAsPlayer = false
): boolean {
  if (!token || !me) return false;
  if (isEffectiveDm(me, viewAsPlayer)) return true;
  if (token.locked || token.hidden) return false;
  return token.controlledByUserIds.includes(me.id);
}

/**
 * Checks whether a token provides line-of-sight / lighting for the active user perspective.
 * Matches core rule: empty controlledByUserIds belongs to DM only.
 */
export function canSeeFromToken(
  token: Token,
  me: UserPublic | null,
  viewAsPlayer = false
): boolean {
  if (token.layer !== "tokens") return false;
  const hasSight =
    token.visionRange > 0 ||
    token.darkvisionRange > 0 ||
    token.lightBrightRange > 0 ||
    token.lightDimRange > 0;
  if (!hasSight) return false;
  if (isEffectiveDm(me, viewAsPlayer)) return true;
  if (token.hidden) return false;
  return token.controlledByUserIds.includes(me?.id ?? "");
}

/**
 * Returns tokens controlled by the active user (party heroes and summons).
 */
export function getControlledTokens(
  tokens: Token[],
  actors: Actor[],
  me: UserPublic | null,
  viewAsPlayer = false
): Token[] {
  if (!me) return [];
  if (isEffectiveDm(me, viewAsPlayer)) {
    const partyTokens = tokens.filter((t) => {
      if (t.layer !== "tokens") return false;
      const actor = t.actorId ? actors.find((a) => a.id === t.actorId) : null;
      return actor?.kind === "pc" || t.controlledByUserIds.length > 0;
    });
    return partyTokens.length > 0 ? partyTokens : tokens.filter((t) => t.layer === "tokens");
  }
  return tokens.filter((t) => t.layer === "tokens" && canControlToken(t, me, viewAsPlayer));
}

/**
 * Computes active encounter state without ever fabricating turn 0 when turnIndex is -1.
 */
export function getVisibleEncounterState(
  encounter: Encounter | null | undefined
): EncounterViewState {
  if (!encounter || !encounter.active) {
    return {
      active: false,
      isHiddenTurn: false,
      activeEntry: null,
      activeTokenId: null,
    };
  }
  if (encounter.turnIndex < 0 || encounter.turnIndex >= encounter.entries.length) {
    return {
      active: true,
      isHiddenTurn: true,
      activeEntry: null,
      activeTokenId: null,
    };
  }
  const activeEntry = encounter.entries[encounter.turnIndex] ?? null;
  if (!activeEntry) {
    return {
      active: true,
      isHiddenTurn: true,
      activeEntry: null,
      activeTokenId: null,
    };
  }
  return {
    active: true,
    isHiddenTurn: false,
    activeEntry,
    activeTokenId: activeEntry.tokenId ?? null,
  };
}

/**
 * Formats token HP strictly from server-provided fields (never replaces null with 0).
 */
export function formatTokenHp(token: Token): TokenHpDisplay {
  const temp = token.hpTemp ?? 0;
  if (token.hpCurrent !== null && token.hpMax !== null && token.hpMax > 0) {
    const ratio = Math.max(0, Math.min(1, token.hpCurrent / token.hpMax));
    const tempSuffix = temp > 0 ? ` (+${temp})` : "";
    return {
      exact: true,
      text: `${token.hpCurrent}/${token.hpMax}${tempSuffix} HP`,
      current: token.hpCurrent,
      max: token.hpMax,
      temp,
      status: token.healthStatus,
      ratio,
    };
  }
  return {
    exact: false,
    text: getHealthStatusLabel(token.healthStatus),
    current: null,
    max: null,
    temp: 0,
    status: token.healthStatus,
    ratio: null,
  };
}

/**
 * Parses an action range string (e.g. "24 м", "1,5 м", "80 фт.", "касание") into raw scene units.
 */
export function parseActionRangeUnits(
  rangeStr: string | undefined | null,
  cellDistance = 5,
  gridUnit: string | null | undefined = "ft"
): number | null {
  if (!rangeStr) return cellDistance;
  const lower = rangeStr.trim().toLowerCase();
  if (!lower) return cellDistance;
  if (lower.includes("на себя") || lower.includes("self")) return 0;
  if (lower.includes("касан") || lower.includes("touch") || lower.includes("ближ")) {
    return cellDistance;
  }
  const match = lower.match(/(\d+(?:[.,]\d+)?)/);
  if (!match) return null;
  const num = Number.parseFloat(match[1]!.replace(",", "."));
  if (!Number.isFinite(num)) return null;
  const isMeters = /\bм\.?$/.test(lower) || /\sм(?:\s|\b|$)/.test(lower) || /\dm/.test(lower);
  const isFeetOrLegacyCm = lower.includes("фт") || lower.includes("ft") || lower.includes("см");
  if (isMeters && (!gridUnit || gridUnit === "ft")) {
    return Number((num / 0.3).toFixed(1));
  }
  if (isFeetOrLegacyCm && gridUnit === "m") {
    return Number((num * 0.3).toFixed(1));
  }
  return num;
}

/**
 * Measures grid distance in scene units between two world points.
 */
export function measureDistanceBetweenPoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
  scene: Scene,
  diagonalRule: DiagonalRule = "5-5-5"
): number {
  return measureDistanceUnits(a, b, scene.gridSize, scene.cellDistance, diagonalRule);
}

/**
 * Measures grid distance in scene units from a token to the nearest side of a door segment.
 */
export function measureDistanceToDoor(
  heroToken: { x: number; y: number },
  door: { x1: number; y1: number; x2: number; y2: number },
  scene: Scene,
  diagonalRule: DiagonalRule = "5-5-5"
): { distance: number; approachPoint: { x: number; y: number } } {
  const dmx = (door.x1 + door.x2) / 2;
  const dmy = (door.y1 + door.y2) / 2;
  const dx = door.x2 - door.x1;
  const dy = door.y2 - door.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const sideA = {
    x: dmx + nx * (scene.gridSize * 0.5),
    y: dmy + ny * (scene.gridSize * 0.5),
  };
  const sideB = {
    x: dmx - nx * (scene.gridSize * 0.5),
    y: dmy - ny * (scene.gridSize * 0.5),
  };
  const distA = Math.hypot(heroToken.x - sideA.x, heroToken.y - sideA.y);
  const distB = Math.hypot(heroToken.x - sideB.x, heroToken.y - sideB.y);
  const approachPoint = distA <= distB ? sideA : sideB;
  // Bias 1px toward hero so boundary doors snap to the adjacent cell on hero's side
  const biasedApproach = {
    x: approachPoint.x + Math.sign(heroToken.x - approachPoint.x),
    y: approachPoint.y + Math.sign(heroToken.y - approachPoint.y),
  };
  const snappedCell = snapPointToGrid(
    biasedApproach.x,
    biasedApproach.y,
    scene.gridSize,
    scene.gridOffsetX,
    scene.gridOffsetY
  );
  const distance = measureDistanceUnits(
    heroToken,
    snappedCell,
    scene.gridSize,
    scene.cellDistance,
    diagonalRule
  );
  return { distance, approachPoint: snappedCell };
}

export interface ApproachRouteInfo {
  destination: { x: number; y: number };
  waypoints: { x: number; y: number }[];
  distanceUnits: number;
  needsApproach: boolean;
}

/**
 * Computes step-by-step grid cell waypoints from hero to an accessible target cell.
 */
export function computeApproachRoute(
  heroToken: { x: number; y: number },
  destinationPoint: { x: number; y: number },
  scene: Scene,
  diagonalRule: DiagonalRule = "5-5-5"
): ApproachRouteInfo {
  const start = snapPointToGrid(
    heroToken.x,
    heroToken.y,
    scene.gridSize,
    scene.gridOffsetX,
    scene.gridOffsetY
  );
  const destination = snapPointToGrid(
    destinationPoint.x,
    destinationPoint.y,
    scene.gridSize,
    scene.gridOffsetX,
    scene.gridOffsetY
  );
  const waypoints: { x: number; y: number }[] = [{ x: start.x, y: start.y }];
  let curCol = Math.round((start.x - scene.gridOffsetX - scene.gridSize / 2) / scene.gridSize);
  let curRow = Math.round((start.y - scene.gridOffsetY - scene.gridSize / 2) / scene.gridSize);
  const targetCol = Math.round((destination.x - scene.gridOffsetX - scene.gridSize / 2) / scene.gridSize);
  const targetRow = Math.round((destination.y - scene.gridOffsetY - scene.gridSize / 2) / scene.gridSize);

  let guard = 0;
  while ((curCol !== targetCol || curRow !== targetRow) && guard < 40) {
    guard++;
    if (curCol !== targetCol) curCol += Math.sign(targetCol - curCol);
    if (curRow !== targetRow) curRow += Math.sign(targetRow - curRow);
    waypoints.push({
      x: scene.gridOffsetX + curCol * scene.gridSize + scene.gridSize / 2,
      y: scene.gridOffsetY + curRow * scene.gridSize + scene.gridSize / 2,
    });
  }

  const distanceUnits = measureDistanceBetweenPoints(start, destination, scene, diagonalRule);
  return {
    destination,
    waypoints,
    distanceUnits,
    needsApproach: distanceUnits > 0,
  };
}

export interface DoorInteractionInfo {
  isOpen: boolean;
  isLocked: boolean;
  stateLabel: string;
  distanceUnits: number | null;
  approachDestination: { x: number; y: number };
  waypoints: { x: number; y: number }[];
  needsApproach: boolean;
  buttonLabel: string;
  blockedReason: string | null;
  helperText: string;
}

/**
 * Evaluates door state ("Открыта", "Закрыта", "Заперта") and whether hero must approach first.
 */
export function describeDoorInteraction(params: {
  door: Wall;
  heroToken: Token | null;
  scene: Scene;
  effectiveDm: boolean;
  playersAllowed: boolean;
  diagonalRule?: DiagonalRule;
}): DoorInteractionInfo {
  const {
    door,
    heroToken,
    scene,
    effectiveDm,
    playersAllowed,
    diagonalRule = "5-5-5",
  } = params;
  const isOpen = door.doorState === "open";
  const isLocked = door.doorState === "locked";
  const stateLabel = getDoorStateLabel(door.doorState);

  const mid = { x: (door.x1 + door.x2) / 2, y: (door.y1 + door.y2) / 2 };
  const doorMeasure = heroToken
    ? measureDistanceToDoor(heroToken, door, scene, diagonalRule)
    : { distance: 0, approachPoint: mid };
  const route = heroToken
    ? computeApproachRoute(heroToken, doorMeasure.approachPoint, scene, diagonalRule)
    : { destination: doorMeasure.approachPoint, waypoints: [], distanceUnits: 0, needsApproach: false };

  const distanceUnits = heroToken ? doorMeasure.distance : null;
  const needsApproach = Boolean(
    !effectiveDm && !isOpen && !isLocked && heroToken && distanceUnits !== null && distanceUnits > 0
  );

  if (!effectiveDm && isLocked) {
    return {
      isOpen,
      isLocked,
      stateLabel,
      distanceUnits,
      approachDestination: route.destination,
      waypoints: route.waypoints,
      needsApproach: Boolean(distanceUnits !== null && distanceUnits > 0),
      buttonLabel: "Заперта · нужен ключ",
      blockedReason: "Дверь заперта — нужен ключ или проверка взлома",
      helperText: "Без подтверждения сервера замок не откроется.",
    };
  }

  if (!effectiveDm && !playersAllowed) {
    return {
      isOpen,
      isLocked,
      stateLabel,
      distanceUnits,
      approachDestination: route.destination,
      waypoints: route.waypoints,
      needsApproach: false,
      buttonLabel: isOpen ? "Закрыть дверь" : "Открыть дверь",
      blockedReason: "Открытие дверей отключено правилами кампании",
      helperText: "Требуется разрешение мастера.",
    };
  }

  if (isOpen) {
    return {
      isOpen,
      isLocked,
      stateLabel,
      distanceUnits,
      approachDestination: route.destination,
      waypoints: route.waypoints,
      needsApproach: false,
      buttonLabel: "Закрыть дверь",
      blockedReason: null,
      helperText: "Проход свободен · отправляется на сервер.",
    };
  }

  if (needsApproach) {
    return {
      isOpen,
      isLocked,
      stateLabel,
      distanceUnits,
      approachDestination: route.destination,
      waypoints: route.waypoints,
      needsApproach: true,
      buttonLabel: "Подойти и открыть",
      blockedReason: null,
      helperText: "Сначала шаг к клетке у двери, затем открытие после ответа сервера.",
    };
  }

  return {
    isOpen,
    isLocked,
    stateLabel,
    distanceUnits,
    approachDestination: route.destination,
    waypoints: route.waypoints,
    needsApproach: false,
    buttonLabel: "Открыть дверь",
    blockedReason: null,
    helperText: "В пределах досягаемости · выполняется после ответа сервера.",
  };
}

/**
 * Computes adjacent reachable cell route from hero to an interactive object or NPC.
 */
export function describeObjectApproach(
  heroToken: Token | null,
  objectPt: { x: number; y: number },
  scene: Scene,
  diagonalRule: DiagonalRule = "5-5-5"
): { distanceUnits: number | null; route: ApproachRouteInfo | null; needsApproach: boolean } {
  if (!heroToken) return { distanceUnits: null, route: null, needsApproach: false };
  const totalDist = measureDistanceBetweenPoints(heroToken, objectPt, scene, diagonalRule);
  if (totalDist <= scene.cellDistance) {
    return {
      distanceUnits: totalDist,
      route: computeApproachRoute(heroToken, heroToken, scene, diagonalRule),
      needsApproach: false,
    };
  }
  const objSnap = snapPointToGrid(
    objectPt.x,
    objectPt.y,
    scene.gridSize,
    scene.gridOffsetX,
    scene.gridOffsetY
  );
  const heroSnap = snapPointToGrid(
    heroToken.x,
    heroToken.y,
    scene.gridSize,
    scene.gridOffsetX,
    scene.gridOffsetY
  );
  const stepX = Math.sign(heroSnap.x - objSnap.x) * scene.gridSize;
  const stepY = Math.sign(heroSnap.y - objSnap.y) * scene.gridSize;
  const adjCell = { x: objSnap.x + stepX, y: objSnap.y + stepY };
  const route = computeApproachRoute(heroSnap, adjCell, scene, diagonalRule);
  return {
    distanceUnits: totalDist,
    route,
    needsApproach: route.distanceUnits > 0,
  };
}

/**
 * Infers action cost badge from action description/name until core exposes explicit cost metadata.
 */
export function inferActionCostLabel(action: ActorAction): string {
  const hay = `${action.name} ${action.description}`.toLowerCase();
  if (hay.includes("бонус") || hay.includes("метка") || hay.includes("второе дыхание")) {
    return "Бонус";
  }
  if (hay.includes("реакц") || hay.includes("перехват") || hay.includes("контратак")) {
    return "Реакция";
  }
  return "Действие";
}

/**
 * Evaluates whether a hero action can currently be executed against the selected target.
 */
export function evaluateCombatAction(params: {
  action: ActorAction;
  heroToken: Token | null;
  targetToken: Token | null;
  scene: Scene | null;
  diagonalRule?: DiagonalRule;
  pendingReason?: string | null;
  blockedReason?: string | null;
}): ActionEvaluation {
  const {
    action,
    heroToken,
    targetToken,
    scene,
    diagonalRule = "5-5-5",
    pendingReason = null,
    blockedReason = null,
  } = params;

  const costLabel = inferActionCostLabel(action);
  const rangeUnits = parseActionRangeUnits(action.range, scene?.cellDistance ?? 5, scene?.gridUnit ?? "ft");

  if (!heroToken || !scene) {
    return {
      available: false,
      reason: "Выберите подконтрольного героя",
      costLabel,
      distanceUnits: null,
      rangeUnits,
    };
  }

  if (pendingReason) {
    return {
      available: false,
      reason: pendingReason,
      costLabel,
      distanceUnits: null,
      rangeUnits,
    };
  }

  if (blockedReason) {
    return {
      available: false,
      reason: blockedReason,
      costLabel,
      distanceUnits: null,
      rangeUnits,
    };
  }

  if (rangeUnits === 0) {
    return {
      available: true,
      reason: null,
      costLabel,
      distanceUnits: 0,
      rangeUnits: 0,
    };
  }

  if (!targetToken) {
    return {
      available: false,
      reason: "Выберите цель на карте",
      costLabel,
      distanceUnits: null,
      rangeUnits,
    };
  }

  if (targetToken.id === heroToken.id) {
    return {
      available: false,
      reason: "Нельзя атаковать самого себя",
      costLabel,
      distanceUnits: 0,
      rangeUnits,
    };
  }

  const dist = measureDistanceBetweenPoints(heroToken, targetToken, scene, diagonalRule);
  if (rangeUnits !== null && dist > rangeUnits) {
    return {
      available: false,
      reason: `До цели ${formatSceneDistance(dist, scene)} · дальность ${formatSceneDistance(rangeUnits, scene)}`,
      costLabel,
      distanceUnits: dist,
      rangeUnits,
    };
  }

  return {
    available: true,
    reason: null,
    costLabel,
    distanceUnits: dist,
    rangeUnits,
  };
}
