/// <reference types="vite/client" />
import { create, type StoreApi, type UseBoundStore } from "zustand";
import { io, type Socket } from "socket.io-client";
import { audioEngine } from "./lib/audio";
import {
  canControlToken,
  describeDoorInteraction,
  describeObjectApproach,
  formatUnitLabel,
  getControlledTokens,
  isEffectiveDm,
  measureDistanceBetweenPoints,
  parseActionRangeUnits,
} from "./lib/tactical";
import {
  buildDemoBundle,
  type DemoCombatSubMode,
  type DemoDialoguePreview,
  type DemoHazardZone,
  type DemoReactionPrompt,
  type DemoRoutePreview,
  type DemoScenarioId,
  type DemoSquadPreset,
  type DemoWorldObject,
} from "./demo/showcaseData";
import type {
  Actor,
  ActorKind,
  ActorStats,
  ActorVisibility,
  AssetKind,
  AssetPublic,
  AudioAmbientState,
  AudioSfx,
  CampaignPublic,
  ChatMessage,
  ChatVisibility,
  ClientToServerEvents,
  CompendiumEntry,
  DoorState,
  Drawing,
  DrawingKind,
  Encounter,
  EncounterEntry,
  FogStroke,
  JournalEntry,
  JournalKind,
  Scene,
  ServerToClientEvents,
  SessionSnapshot,
  Token,
  UserPublic,
  UserRole,
  Wall,
  WallKind,
} from "@vtt/shared";

export type ToolMode =
  | "select"
  | "ruler"
  | "ping"
  | "pan"
  | "wall"
  | "door"
  | "template"
  | "draw"
  | "fogReveal"
  | "fogHide"
  | "calibrate";
export type RightTab = "chat" | "combat" | "actors" | "world" | "audio";
export type TemplateKind = "circle" | "cone" | "cube" | "line";
export type ConnectionStatus = "idle" | "connecting" | "connected" | "reconnecting" | "disconnected";

export type SheetTab = "main" | "actions" | "features" | "spells" | "inventory";

export type InspectedEntity =
  | { kind: "token"; id: string }
  | { kind: "door"; id: string }
  | { kind: "demo_object"; id: string };

export interface ActionFeedback {
  id: string;
  targetTokenId?: string | null;
  wallId?: string | null;
  text: string;
  tone: "hit" | "miss" | "info" | "error";
  createdAt: number;
}

export interface PingEffect {
  id: string;
  sceneId: string;
  x: number;
  y: number;
  color: string;
  name: string;
  createdAt: number;
}

export interface PullRequest {
  sceneId: string;
  x: number;
  y: number;
  nonce: number;
}

interface VttState {
  socket: Socket<ServerToClientEvents, ClientToServerEvents> | null;
  connected: boolean;
  connectionStatus: ConnectionStatus;
  reconnectedNotice: string | null;
  joining: boolean;
  authError: string | null;

  me: UserPublic | null;
  campaign: CampaignPublic | null;
  users: UserPublic[];
  scenes: Scene[];
  activeScene: Scene | null;
  tokens: Token[];
  actors: Actor[];
  walls: Wall[];
  drawings: Drawing[];
  fogStrokes: FogStroke[];
  encounter: Encounter | null;
  previewPositions: Record<string, { x: number; y: number }>;
  messages: ChatMessage[];
  audioSfx: AudioSfx[];
  ambient: AudioAmbientState;
  journal: JournalEntry[];
  compendium: CompendiumEntry[];
  shownHandout: JournalEntry | null;
  localVolume: number;
  pings: PingEffect[];
  pullRequest: PullRequest | null;

  tool: ToolMode;
  templateKind: TemplateKind;
  drawColor: string;
  rightTab: RightTab;
  rightPanelOpen: boolean;
  toolbarCollapsed: boolean;
  viewAsPlayer: boolean;
  dmPin: string | null;
  zoomPercent: number;
  hoverCell: { col: number; row: number } | null;
  recenterNonce: number;

  // Separated tactical state: controlled hero vs inspected object vs attack target
  activeHeroTokenId: string | null;
  inspectedEntity: InspectedEntity | null;
  targetTokenId: string | null;
  hoveredTargetTokenId: string | null;
  selectedTokenId: string | null;
  selectedActionId: string | null;
  openActorId: string | null;
  openSheetTab: SheetTab;
  partyFollow: boolean;
  linkedCompanionIds: string[];
  demoActionUsed: boolean;
  openingHighlight: string | null;

  pendingActions: Record<string, { label: string; startedAt: number }>;
  actionFeedback: ActionFeedback | null;
  toast: { type: "error" | "info"; text: string } | null;

  // Isolated showcase state (only active when demoMode === true)
  demoMode: boolean;
  demoScenario: DemoScenarioId;
  demoSubMode: DemoCombatSubMode;
  demoSquad: DemoSquadPreset;
  demoHazards: DemoHazardZone[];
  demoObjects: DemoWorldObject[];
  demoReaction: DemoReactionPrompt | null;
  demoGroupRoute: DemoRoutePreview | null;
  demoDialogue: DemoDialoguePreview | null;

  connectAndJoin: (params: {
    name: string;
    role: UserRole;
    pin?: string;
    color?: string;
  }) => Promise<boolean>;
  tryRestoreSession: () => Promise<boolean>;
  logout: () => void;
  setTool: (tool: ToolMode) => void;
  setTemplateKind: (kind: TemplateKind) => void;
  setDrawColor: (color: string) => void;
  setRightTab: (tab: RightTab) => void;
  setRightPanelOpen: (open: boolean) => void;
  setToolbarCollapsed: (collapsed: boolean) => void;
  setViewAsPlayer: (view: boolean) => void;
  setZoomPercent: (zoom: number) => void;
  setHoverCell: (cell: { col: number; row: number } | null) => void;
  recenterCamera: () => void;
  setActiveHeroTokenId: (id: string | null) => void;
  setInspectedEntity: (entity: InspectedEntity | null) => void;
  setTargetTokenId: (id: string | null) => void;
  setHoveredTargetTokenId: (id: string | null) => void;
  setSelectedTokenId: (id: string | null) => void;
  setSelectedActionId: (id: string | null) => void;
  setOpenActorId: (id: string | null, tab?: SheetTab) => void;
  togglePartyFollow: () => void;
  toggleLinkedCompanion: (tokenId: string) => void;
  confirmInspectedAction: () => void;
  clearSelectionOrTopLayer: () => void;
  dismissReconnectedNotice: () => void;
  focusLocalCamera: (x: number, y: number) => void;
  clearToast: () => void;
  showToast: (type: "error" | "info", text: string) => void;
  setActionFeedback: (fb: Omit<ActionFeedback, "id" | "createdAt"> | null) => void;

  // Demo showcase actions
  enterDemoMode: (
    scenario?: DemoScenarioId,
    subMode?: DemoCombatSubMode,
    squad?: DemoSquadPreset
  ) => void;
  exitDemoMode: () => void;
  setDemoScenario: (scenario: DemoScenarioId) => void;
  setDemoSubMode: (subMode: DemoCombatSubMode) => void;
  setDemoSquad: (squad: DemoSquadPreset) => void;
  simulateDemoReconnect: () => void;
  simulateDemoServerError: () => void;
  resolveDemoReaction: (optionId: string) => void;
  resolveDemoDialogueCheck: (checkId: string) => void;
  interactDemoObject: (objectId: string) => Promise<void>;

  sendChat: (content: string, visibility?: ChatVisibility, recipientUserId?: string | null) => Promise<void>;
  rollDice: (formula: string, label?: string, visibility?: ChatVisibility, recipientUserId?: string | null) => Promise<void>;

  createScene: (name: string, backgroundAssetId?: string | null, width?: number, height?: number) => Promise<Scene | null>;
  updateScene: (patch: { id: string } & Partial<Scene>) => Promise<void>;
  switchScene: (sceneId: string, userIds?: string[]) => Promise<void>;

  createToken: (payload: {
    name: string;
    x: number;
    y: number;
    color?: string;
    assetId?: string | null;
    hpCurrent?: number | null;
    hpMax?: number | null;
    hidden?: boolean;
  }) => Promise<void>;
  previewMoveToken: (id: string, x: number, y: number) => void;
  moveToken: (id: string, x: number, y: number, snap: boolean) => Promise<void>;
  updateToken: (patch: { id: string } & Partial<Token>) => Promise<void>;
  damageToken: (id: string, delta: number) => Promise<void>;
  deleteToken: (id: string) => Promise<void>;

  createActor: (payload: {
    name: string;
    kind: ActorKind;
    isTemplate?: boolean;
    visibility?: ActorVisibility;
    stats?: ActorStats;
  }) => Promise<Actor | null>;
  updateActor: (patch: {
    id: string;
    name?: string;
    kind?: ActorKind;
    isTemplate?: boolean;
    ownerUserId?: string | null;
    visibility?: ActorVisibility;
    defaultTokenAssetId?: string | null;
    stats?: ActorStats;
  }) => Promise<void>;
  duplicateActor: (id: string, asInstance?: boolean) => Promise<Actor | null>;
  deleteActor: (id: string) => Promise<void>;
  transferItem: (fromActorId: string, toActorId: string, itemId: string) => Promise<void>;
  spawnActorToken: (actorId: string, x: number, y: number, hidden?: boolean) => Promise<void>;
  restActor: (actorId: string, type: "short" | "long", spendHitDice?: number) => Promise<void>;
  attackTarget: (
    attackerActorId: string,
    actionId: string,
    targetTokenId: string,
    mode?: "normal" | "adv" | "dis"
  ) => Promise<void>;

  startEncounter: () => Promise<void>;
  endEncounter: () => Promise<void>;
  nextTurn: () => Promise<void>;
  prevTurn: () => Promise<void>;
  upsertEncounterEntry: (entry: EncounterEntry) => Promise<void>;
  removeEncounterEntry: (entryId: string) => Promise<void>;
  rollAllInitiative: () => Promise<void>;

  upsertWall: (payload: {
    id?: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    kind: WallKind;
    doorState?: DoorState | null;
  }) => Promise<void>;
  deleteWall: (id: string) => Promise<void>;
  toggleDoor: (id: string, state?: DoorState) => Promise<void>;
  approachAndToggleDoor: (id: string) => Promise<void>;
  createDrawing: (payload: {
    layer: "drawings" | "templates" | "gm";
    kind: DrawingKind;
    data: Record<string, unknown>;
    color?: string;
    fillAlpha?: number;
  }) => Promise<void>;
  deleteDrawing: (id: string) => Promise<void>;
  clearDrawings: (layer?: "drawings" | "templates" | "gm") => Promise<void>;
  addFogStroke: (mode: "reveal" | "hide", x: number, y: number, width: number, height: number) => Promise<void>;
  resetFog: () => Promise<void>;
  undoLast: () => Promise<void>;

  setLocalVolume: (vol: number) => void;
  setAmbient: (payload: { assetId: string | null; title?: string | null; volume: number; playing: boolean }) => Promise<void>;
  createSfx: (name: string, assetId: string, volume?: number) => Promise<void>;
  deleteSfx: (id: string) => Promise<void>;
  playSfx: (id: string) => void;

  setShownHandout: (entry: JournalEntry | null) => void;
  upsertJournal: (payload: {
    id?: string;
    kind: JournalKind;
    title: string;
    content: string;
    sharedWithPlayers?: boolean;
    items?: JournalEntry["items"];
    coins?: JournalEntry["coins"];
  }) => Promise<void>;
  deleteJournal: (id: string) => Promise<void>;
  showHandout: (id: string) => void;
  takeLoot: (journalId: string, targetActorId: string, itemId?: string, takeCoins?: boolean) => Promise<void>;
  importCompendium: (entries: CompendiumEntry[]) => Promise<void>;
  addCompendiumToCampaign: (entryId: string, targetActorId?: string) => Promise<void>;

  pingCamera: (x: number, y: number) => void;
  pullCamera: (x: number, y: number) => void;
  uploadAsset: (file: File, kind: AssetKind) => Promise<AssetPublic | null>;
}

const SESSION_KEY = "lan_dnd_vtt_session_token";
const PROFILE_KEY = "lan_dnd_vtt_profile";
const DM_PIN_KEY = "lan_dnd_vtt_dm_pin";
const HERO_KEY = "lan_dnd_vtt_active_hero";

let toastTimer: number | null = null;
let feedbackTimer: number | null = null;
let reconnectTimer: number | null = null;

function resolveActiveHeroId(
  tokens: Token[],
  actors: Actor[],
  me: UserPublic | null,
  preferredId: string | null,
  viewAsPlayer: boolean
): string | null {
  const candidates = [preferredId, sessionStorage.getItem(HERO_KEY)].filter(Boolean) as string[];
  for (const id of candidates) {
    const found = tokens.find((t) => t.id === id);
    if (found && canControlToken(found, me, viewAsPlayer)) {
      return found.id;
    }
  }
  const controllable = getControlledTokens(tokens, actors, me, viewAsPlayer);
  return controllable[0]?.id ?? null;
}

function sanitizeEntityVisibility(
  tokens: Token[],
  walls: Wall[],
  me: UserPublic | null,
  viewAsPlayer: boolean,
  targetTokenId: string | null,
  inspectedEntity: InspectedEntity | null
): { targetTokenId: string | null; inspectedEntity: InspectedEntity | null } {
  const effDm = isEffectiveDm(me, viewAsPlayer);
  const nextTarget =
    targetTokenId &&
    tokens.some((t) => t.id === targetTokenId && (effDm || !t.hidden))
      ? targetTokenId
      : null;

  let nextInspected = inspectedEntity;
  if (nextInspected?.kind === "token") {
    const valid = tokens.some(
      (t) => t.id === nextInspected!.id && (effDm || !t.hidden)
    );
    if (!valid) nextInspected = null;
  } else if (nextInspected?.kind === "door") {
    const valid = walls.some(
      (w) =>
        w.id === nextInspected!.id &&
        (w.kind === "door" || (effDm && w.kind === "secret_door"))
    );
    if (!valid) nextInspected = null;
  }

  return { targetTokenId: nextTarget, inspectedEntity: nextInspected };
}

function applySnapshot(
  set: (partial: Partial<VttState> | ((s: VttState) => Partial<VttState>)) => void,
  snap: SessionSnapshot,
  wasReconnect = false
) {
  sessionStorage.setItem(SESSION_KEY, snap.sessionToken);
  sessionStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({ name: snap.me.name, role: snap.me.role, color: snap.me.color })
  );

  set((prev) => {
    const nextHero = resolveActiveHeroId(
      snap.tokens,
      snap.actors,
      snap.me,
      prev.activeHeroTokenId,
      prev.viewAsPlayer
    );
    if (nextHero) sessionStorage.setItem(HERO_KEY, nextHero);
    const cleaned = sanitizeEntityVisibility(
      snap.tokens,
      snap.walls,
      snap.me,
      prev.viewAsPlayer,
      prev.targetTokenId,
      prev.inspectedEntity
    );
    return {
      me: snap.me,
      campaign: snap.campaign,
      users: snap.users,
      scenes: snap.scenes,
      activeScene: snap.activeScene,
      tokens: snap.tokens,
      actors: snap.actors,
      walls: snap.walls,
      drawings: snap.drawings,
      fogStrokes: snap.fogStrokes,
      encounter: snap.encounter,
      messages: snap.messages,
      audioSfx: snap.audioSfx,
      ambient: snap.ambient,
      journal: snap.journal,
      compendium: snap.compendium,
      previewPositions: {},
      activeHeroTokenId: nextHero,
      targetTokenId: cleaned.targetTokenId,
      inspectedEntity: cleaned.inspectedEntity,
      selectedTokenId: cleaned.inspectedEntity?.kind === "token" ? cleaned.inspectedEntity.id : nextHero,
      linkedCompanionIds: prev.linkedCompanionIds.filter(
        (id) => id !== nextHero && snap.tokens.some((t) => t.id === id)
      ),
      joining: false,
      connected: true,
      connectionStatus: "connected",
      reconnectedNotice: wasReconnect
        ? nextHero
          ? "Связь восстановлена · выбранный герой сохранён, прерванные команды не повторялись"
          : "Связь восстановлена"
        : null,
      authError: null,
    };
  });
}

function makeDemoFeedbackDelay(ms = 240): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function createVttState(
  set: StoreApi<VttState>["setState"],
  get: StoreApi<VttState>["getState"]
): VttState {
  const setPending = (key: string, label: string) => {
    set((state) => ({
      pendingActions: {
        ...state.pendingActions,
        [key]: { label, startedAt: Date.now() },
      },
    }));
  };

  const clearPending = (key: string) => {
    set((state) => {
      if (!state.pendingActions[key]) return state;
      const next = { ...state.pendingActions };
      delete next[key];
      return { pendingActions: next };
    });
  };

  const runGuardedSocket = <T>(
    key: string,
    label: string,
    exec: (done: (result?: T) => void) => void
  ): Promise<T | undefined> => {
    if (get().pendingActions[key]) {
      return Promise.resolve(undefined);
    }
    setPending(key, label);
    return new Promise<T | undefined>((resolve) => {
      const safetyTimer = window.setTimeout(() => {
        clearPending(key);
        get().showToast("error", "Сервер не ответил вовремя. Попробуйте ещё раз.");
        resolve(undefined);
      }, 12000);
      exec((result) => {
        window.clearTimeout(safetyTimer);
        clearPending(key);
        resolve(result);
      });
    });
  };

  const applyDemoBundleToState = (
    scenario: DemoScenarioId,
    subMode: DemoCombatSubMode,
    squad: DemoSquadPreset
  ) => {
    const bundle = buildDemoBundle(scenario, subMode, squad);
    if (bundle.activeHeroTokenId) {
      sessionStorage.setItem(HERO_KEY, bundle.activeHeroTokenId);
    }
    const heroTok = bundle.tokens.find((t) => t.id === bundle.activeHeroTokenId);
    const heroActor = heroTok?.actorId
      ? bundle.actors.find((a) => a.id === heroTok.actorId)
      : null;
    set({
      demoMode: true,
      openingHighlight: null,
      demoScenario: scenario,
      demoSubMode: subMode,
      demoSquad: squad,
      connected: true,
      connectionStatus: "connected",
      reconnectedNotice: null,
      joining: false,
      authError: null,
      me: bundle.me,
      campaign: bundle.campaign,
      users: bundle.users,
      scenes: bundle.scenes,
      activeScene: bundle.activeScene,
      tokens: bundle.tokens,
      actors: bundle.actors,
      walls: bundle.walls,
      drawings: [],
      fogStrokes: [],
      encounter: bundle.encounter,
      previewPositions: {},
      messages: bundle.messages,
      audioSfx: [],
      ambient: { assetId: null, url: null, title: null, volume: 0.4, playing: false },
      journal: bundle.journal,
      compendium: [],
      shownHandout: bundle.shownHandout,
      viewAsPlayer: false,
      rightPanelOpen: scenario === "dm",
      activeHeroTokenId: bundle.activeHeroTokenId,
      targetTokenId: bundle.targetTokenId,
      hoveredTargetTokenId: null,
      selectedActionId: scenario === "opening" ? null : heroActor?.stats.actions[0]?.id ?? null,
      demoActionUsed: false,
      inspectedEntity: bundle.inspectedDoorId
        ? { kind: "door", id: bundle.inspectedDoorId }
        : bundle.targetTokenId
        ? { kind: "token", id: bundle.targetTokenId }
        : null,
      selectedTokenId: bundle.targetTokenId ?? bundle.activeHeroTokenId,
      openActorId: null,
      openSheetTab: "main",
      partyFollow: true,
      linkedCompanionIds: bundle.tokens
        .filter((t) => t.id !== bundle.activeHeroTokenId && t.controlledByUserIds.includes(bundle.me.id))
        .map((t) => t.id),
      pendingActions: {},
      actionFeedback: null,
      demoHazards: bundle.hazards,
      demoObjects: bundle.worldObjects,
      demoReaction: bundle.reactionPrompt,
      demoGroupRoute: bundle.groupRoute,
      demoDialogue: bundle.dialoguePreview,
    });
  };

  return {
    socket: null,
    connected: false,
    connectionStatus: "idle",
    reconnectedNotice: null,
    joining: false,
    authError: null,

    me: null,
    campaign: null,
    users: [],
    scenes: [],
    activeScene: null,
    tokens: [],
    actors: [],
    walls: [],
    drawings: [],
    fogStrokes: [],
    encounter: null,
    previewPositions: {},
    messages: [],
    audioSfx: [],
    ambient: { assetId: null, url: null, title: null, volume: 0.4, playing: false },
    journal: [],
    compendium: [],
    shownHandout: null,
    localVolume: 0.8,
    pings: [],
    pullRequest: null,

    tool: "pan",
    templateKind: "circle",
    drawColor: "#d9a441",
    rightTab: "chat",
    rightPanelOpen: true,
    toolbarCollapsed: false,
    viewAsPlayer: false,
    dmPin: sessionStorage.getItem(DM_PIN_KEY),
    zoomPercent: 100,
    hoverCell: null,
    recenterNonce: 0,
    activeHeroTokenId: null,
    inspectedEntity: null,
    targetTokenId: null,
    hoveredTargetTokenId: null,
    selectedTokenId: null,
    selectedActionId: null,
    openActorId: null,
    openSheetTab: "main",
    partyFollow: true,
    linkedCompanionIds: [],
    demoActionUsed: false,
    pendingActions: {},
    actionFeedback: null,
    toast: null,

    demoMode: false,
    openingHighlight: null,
    demoScenario: "explore",
    demoSubMode: "normal",
    demoSquad: "duo",
    demoHazards: [],
    demoObjects: [],
    demoReaction: null,
    demoGroupRoute: null,
    demoDialogue: null,

    showToast: (type, text) => {
      if (toastTimer) window.clearTimeout(toastTimer);
      set({ toast: { type, text } });
      toastTimer = window.setTimeout(() => set({ toast: null }), 3800);
    },

    clearToast: () => set({ toast: null }),

    setActionFeedback: (fb) => {
      if (feedbackTimer) window.clearTimeout(feedbackTimer);
      if (!fb) {
        set({ actionFeedback: null });
        return;
      }
      const next: ActionFeedback = {
        ...fb,
        id: `${Date.now()}-${Math.random()}`,
        createdAt: Date.now(),
      };
      set({ actionFeedback: next });
      feedbackTimer = window.setTimeout(() => {
        set((s) => (s.actionFeedback?.id === next.id ? { actionFeedback: null } : s));
      }, 3600);
    },

    dismissReconnectedNotice: () => set({ reconnectedNotice: null }),

    enterDemoMode: (scenario = "explore", subMode = "normal", squad = "duo") => {
      get().socket?.disconnect();
      set({ socket: null });
      applyDemoBundleToState(scenario, subMode, squad);
    },

    exitDemoMode: () => {
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      set({
        demoMode: false,
        me: null,
        campaign: null,
        users: [],
        scenes: [],
        activeScene: null,
        tokens: [],
        actors: [],
        walls: [],
        encounter: null,
        messages: [],
        journal: [],
        shownHandout: null,
        activeHeroTokenId: null,
        inspectedEntity: null,
        targetTokenId: null,
        selectedTokenId: null,
        openActorId: null,
        pendingActions: {},
        actionFeedback: null,
        demoHazards: [],
        demoObjects: [],
        demoReaction: null,
        demoGroupRoute: null,
        demoDialogue: null,
        connectionStatus: "idle",
        connected: false,
      });
    },

    setDemoScenario: (scenario) => {
      const sub = scenario === "combat" ? get().demoSubMode : "normal";
      applyDemoBundleToState(scenario, sub, get().demoSquad);
    },

    setDemoSubMode: (subMode) => {
      applyDemoBundleToState("combat", subMode, get().demoSquad);
    },

    setDemoSquad: (squad) => {
      applyDemoBundleToState(get().demoScenario, get().demoSubMode, squad);
    },

    simulateDemoReconnect: () => {
      if (!get().demoMode) return;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      set({
        connected: false,
        connectionStatus: "reconnecting",
        pendingActions: {},
        reconnectedNotice: null,
      });
      reconnectTimer = window.setTimeout(() => {
        set((s) => ({
          connected: true,
          connectionStatus: "connected",
          reconnectedNotice: s.activeHeroTokenId
            ? "Связь восстановлена · выбор героя сохранён, прерванные команды не повторялись"
            : "Связь восстановлена",
        }));
        get().showToast("info", "Переподключение завершено · герой сохранён");
      }, 1300);
    },

    simulateDemoServerError: () => {
      if (!get().demoMode) return;
      if (get().pendingActions["attack"]) return;
      setPending("attack", "Атака...");
      window.setTimeout(() => {
        clearPending("attack");
        const reason = "Отказ сервера: цель ушла в полное укрытие, управление возвращено.";
        get().setActionFeedback({
          targetTokenId: get().targetTokenId,
          text: "Отказ: цель в полном укрытии",
          tone: "error",
        });
        get().showToast("error", reason);
      }, 320);
    },

    resolveDemoReaction: (optionId) => {
      const reaction = get().demoReaction;
      if (!reaction) return;
      const picked = reaction.options.find((o) => o.id === optionId);
      set((s) => ({
        demoReaction: null,
        messages: [
          ...s.messages,
          {
            id: `msg_react_${Date.now()}`,
            campaignId: s.campaign?.id ?? "demo",
            authorUserId: s.me?.id ?? "demo",
            authorName: reaction.actorName,
            authorColor: "#2b7a78",
            kind: "system",
            visibility: "public",
            recipientUserId: null,
            content:
              optionId === "opt_shot"
                ? `${reaction.actorName} использует реакцию (${reaction.cost}): ${picked?.label} → попадание на 7 урона!`
                : `${reaction.actorName} сохраняет реакцию.`,
            rollData: null,
            createdAt: Date.now(),
          },
        ],
      }));
      get().setActionFeedback({
        targetTokenId: get().targetTokenId,
        text: optionId === "opt_shot" ? "Реакция: −7 HP" : "Реакция сохранена",
        tone: optionId === "opt_shot" ? "hit" : "info",
      });
    },

    resolveDemoDialogueCheck: (checkId) => {
      const dlg = get().demoDialogue;
      if (!dlg) return;
      const chk = dlg.checks.find((c) => c.id === checkId);
      if (!chk) return;
      const total = checkId === "chk_pers" ? 16 : 11;
      const passed = total >= chk.dc;
      set((s) => ({
        demoDialogue: null,
        messages: [
          ...s.messages,
          {
            id: `msg_dlg_${Date.now()}`,
            campaignId: s.campaign?.id ?? "demo",
            authorUserId: s.me?.id ?? "demo",
            authorName: "Элира",
            authorColor: "#2b7a78",
            kind: "roll",
            visibility: "public",
            recipientUserId: null,
            content: `${chk.label} (СЛ ${chk.dc})`,
            rollData: {
              formula: "1d20+2",
              total,
              output: `1d20+2: [${total - 2}]+2 = ${total} (СЛ ${chk.dc})`,
              label: `${chk.label} · ${passed ? "Успех" : "Провал"}`,
              isCritSuccess: false,
              isCritFail: false,
              groups: [],
            },
            createdAt: Date.now(),
          },
        ],
      }));
      get().showToast(
        passed ? "info" : "error",
        `${chk.label}: ${total} против СЛ ${chk.dc} — ${passed ? "успех" : "провал"}`
      );
    },

    connectAndJoin: async ({ name, role, pin, color }) => {
      set({ joining: true, authError: null, connectionStatus: "connecting" });

      let socket = get().socket;
      if (!socket) {
        socket = io({ transports: ["websocket", "polling"] });

        socket.on("connect", () => {
          const cur = get();
          if (cur.demoMode) return;
          set({ connected: true });
          // Auto re-auth after network drop without losing hero selection or resending commands
          if (cur.me && !cur.joining && cur.connectionStatus === "reconnecting") {
            const token = sessionStorage.getItem(SESSION_KEY) ?? undefined;
            socket?.emit("auth:join", { name: cur.me.name, role: cur.me.role, pin: cur.dmPin ?? undefined, color: cur.me.color, sessionToken: token }, (res) => {
              if (!res.ok) {
                set({ connectionStatus: "disconnected", authError: res.error });
                get().showToast("error", `Ошибка переподключения: ${res.error}`);
                return;
              }
              applySnapshot(set, res.data, true);
            });
          } else {
            set({ connectionStatus: "connected" });
          }
        });

        socket.on("disconnect", () => {
          const cur = get();
          if (cur.demoMode) return;
          set({
            connected: false,
            connectionStatus: cur.me ? "reconnecting" : "disconnected",
            pendingActions: {},
          });
        });

        socket.on("users:updated", (users) => set({ users }));

        socket.on("scene:listUpdated", (scenes) => set({ scenes }));

        socket.on("scene:updated", (scene) => {
          set((state) => ({
            scenes: state.scenes.map((s) => (s.id === scene.id ? scene : s)),
            activeScene: state.activeScene?.id === scene.id ? scene : state.activeScene,
          }));
        });

        socket.on("scene:switched", ({ scene, tokens, walls, drawings, fogStrokes, encounter }) => {
          set((state) => {
            const nextHero = resolveActiveHeroId(tokens, state.actors, state.me, state.activeHeroTokenId, state.viewAsPlayer);
            if (nextHero) sessionStorage.setItem(HERO_KEY, nextHero);
            return {
              activeScene: scene,
              tokens,
              walls,
              drawings,
              fogStrokes,
              encounter,
              previewPositions: {},
              activeHeroTokenId: nextHero,
              inspectedEntity: null,
              targetTokenId: null,
              selectedTokenId: nextHero,
              pings: [],
            };
          });
        });

        socket.on("token:created", (token) => {
          set((state) => {
            if (state.activeScene?.id !== token.sceneId) return state;
            const nextTokens = state.tokens.some((t) => t.id === token.id)
              ? state.tokens.map((t) => (t.id === token.id ? token : t))
              : [...state.tokens, token];
            const nextHero =
              state.activeHeroTokenId ??
              resolveActiveHeroId(nextTokens, state.actors, state.me, null, state.viewAsPlayer);
            return { tokens: nextTokens, activeHeroTokenId: nextHero };
          });
        });

        socket.on("token:previewMoved", ({ id, x, y, userId }) => {
          if (userId === get().me?.id) return;
          set((state) => ({
            previewPositions: { ...state.previewPositions, [id]: { x, y } },
          }));
        });

        socket.on("token:updated", (token) => {
          set((state) => {
            if (state.activeScene?.id !== token.sceneId) return state;
            const nextPreviews = { ...state.previewPositions };
            delete nextPreviews[token.id];
            const exists = state.tokens.some((t) => t.id === token.id);
            const nextTokens = exists
              ? state.tokens.map((t) => (t.id === token.id ? token : t))
              : [...state.tokens, token];
            const cleaned = sanitizeEntityVisibility(
              nextTokens,
              state.walls,
              state.me,
              state.viewAsPlayer,
              state.targetTokenId,
              state.inspectedEntity
            );
            const nextHero =
              state.activeHeroTokenId &&
              nextTokens.some(
                (t) => t.id === state.activeHeroTokenId && canControlToken(t, state.me, state.viewAsPlayer)
              )
                ? state.activeHeroTokenId
                : resolveActiveHeroId(nextTokens, state.actors, state.me, null, state.viewAsPlayer);
            return {
              tokens: nextTokens,
              previewPositions: nextPreviews,
              activeHeroTokenId: nextHero,
              targetTokenId: cleaned.targetTokenId,
              inspectedEntity: cleaned.inspectedEntity,
            };
          });
        });

        socket.on("token:deleted", ({ id }) => {
          set((state) => {
            const nextPreviews = { ...state.previewPositions };
            delete nextPreviews[id];
            const nextTokens = state.tokens.filter((t) => t.id !== id);
            const cleaned = sanitizeEntityVisibility(
              nextTokens,
              state.walls,
              state.me,
              state.viewAsPlayer,
              state.targetTokenId === id ? null : state.targetTokenId,
              state.inspectedEntity?.kind === "token" && state.inspectedEntity.id === id
                ? null
                : state.inspectedEntity
            );
            const nextHero =
              state.activeHeroTokenId === id
                ? resolveActiveHeroId(nextTokens, state.actors, state.me, null, state.viewAsPlayer)
                : state.activeHeroTokenId;
            return {
              tokens: nextTokens,
              previewPositions: nextPreviews,
              activeHeroTokenId: nextHero,
              targetTokenId: cleaned.targetTokenId,
              inspectedEntity: cleaned.inspectedEntity,
              selectedTokenId: state.selectedTokenId === id ? nextHero : state.selectedTokenId,
            };
          });
        });

        socket.on("actor:created", (actor) => {
          set((state) => {
            if (state.actors.some((a) => a.id === actor.id)) {
              return { actors: state.actors.map((a) => (a.id === actor.id ? actor : a)) };
            }
            return { actors: [...state.actors, actor].sort((a, b) => a.name.localeCompare(b.name, "ru")) };
          });
        });

        socket.on("actor:updated", (actor) => {
          set((state) => {
            const exists = state.actors.some((a) => a.id === actor.id);
            const next = exists
              ? state.actors.map((a) => (a.id === actor.id ? actor : a))
              : [...state.actors, actor];
            return { actors: next.sort((a, b) => a.name.localeCompare(b.name, "ru")) };
          });
        });

        socket.on("actor:deleted", ({ id }) => {
          set((state) => ({
            actors: state.actors.filter((a) => a.id !== id),
            openActorId: state.openActorId === id ? null : state.openActorId,
          }));
        });

        socket.on("wall:upserted", (wall) => {
          set((state) => {
            if (state.activeScene?.id !== wall.sceneId) return state;
            const exists = state.walls.some((w) => w.id === wall.id);
            return {
              walls: exists ? state.walls.map((w) => (w.id === wall.id ? wall : w)) : [...state.walls, wall],
            };
          });
        });

        socket.on("wall:deleted", ({ id }) => {
          set((state) => ({
            walls: state.walls.filter((w) => w.id !== id),
            inspectedEntity:
              state.inspectedEntity?.kind === "door" && state.inspectedEntity.id === id
                ? null
                : state.inspectedEntity,
          }));
        });

        socket.on("drawing:created", (drawing) => {
          set((state) => {
            if (state.activeScene?.id !== drawing.sceneId) return state;
            if (state.drawings.some((d) => d.id === drawing.id)) return state;
            return { drawings: [...state.drawings, drawing] };
          });
        });

        socket.on("drawing:deleted", ({ id }) => {
          set((state) => ({ drawings: state.drawings.filter((d) => d.id !== id) }));
        });

        socket.on("drawing:cleared", ({ sceneId, layer }) => {
          set((state) => {
            if (state.activeScene?.id !== sceneId) return state;
            return {
              drawings: layer ? state.drawings.filter((d) => d.layer !== layer) : [],
            };
          });
        });

        socket.on("fog:stroked", (stroke) => {
          set((state) => {
            if (state.activeScene?.id !== stroke.sceneId) return state;
            return { fogStrokes: [...state.fogStrokes, stroke] };
          });
        });

        socket.on("fog:reset", ({ sceneId }) => {
          set((state) => (state.activeScene?.id === sceneId ? { fogStrokes: [] } : state));
        });

        socket.on("encounter:updated", (encounter) => {
          set({ encounter });
        });

        socket.on("chat:message", (msg) => {
          set((state) => ({
            messages: [...state.messages.slice(-199), msg],
          }));
        });

        socket.on("camera:pinged", (ping) => {
          const id = `${Date.now()}-${Math.random()}`;
          set((state) => ({
            pings: [...state.pings, { ...ping, id, createdAt: Date.now() }],
          }));
          window.setTimeout(() => {
            set((state) => ({ pings: state.pings.filter((p) => p.id !== id) }));
          }, 2200);
        });

        socket.on("camera:pulled", (payload) => {
          set({ pullRequest: { ...payload, nonce: Date.now() } });
        });

        socket.on("audio:ambientChanged", (ambient) => {
          set({ ambient });
          audioEngine.applyAmbient(ambient.url, ambient.volume, ambient.playing);
        });

        socket.on("audio:sfxUpdated", (audioSfx) => set({ audioSfx }));

        socket.on("audio:sfxPlayed", ({ url, volume }) => {
          audioEngine.playSfx(url, volume);
        });

        socket.on("journal:upserted", (entry) => {
          set((state) => {
            const exists = state.journal.some((j) => j.id === entry.id);
            return {
              journal: exists
                ? state.journal.map((j) => (j.id === entry.id ? entry : j))
                : [entry, ...state.journal],
            };
          });
        });

        socket.on("journal:deleted", ({ id }) => {
          set((state) => ({ journal: state.journal.filter((j) => j.id !== id) }));
        });

        socket.on("journal:handoutShown", (entry) => {
          set({ shownHandout: entry });
        });

        socket.on("compendium:updated", (compendium) => set({ compendium }));

        socket.on("toast:error", (msg) => get().showToast("error", msg));
        socket.on("toast:info", (msg) => get().showToast("info", msg));

        set({ socket });
      }

      if (!socket.connected) {
        await new Promise<void>((resolve) => {
          const onConnect = () => {
            socket?.off("connect", onConnect);
            resolve();
          };
          socket?.on("connect", onConnect);
        });
      }

      const sessionToken = sessionStorage.getItem(SESSION_KEY) ?? undefined;

      return await new Promise<boolean>((resolve) => {
        socket!.emit("auth:join", { name, role, pin, color, sessionToken }, (res) => {
          if (!res.ok) {
            set({ joining: false, authError: res.error, connectionStatus: "disconnected" });
            resolve(false);
            return;
          }
          if (role === "dm" && pin) {
            sessionStorage.setItem(DM_PIN_KEY, pin);
            set({ dmPin: pin });
          } else {
            sessionStorage.removeItem(DM_PIN_KEY);
            set({ dmPin: null });
          }
          applySnapshot(set, res.data, false);
          resolve(true);
        });
      });
    },

    tryRestoreSession: async () => {
      const token = sessionStorage.getItem(SESSION_KEY);
      const rawProfile = sessionStorage.getItem(PROFILE_KEY);
      if (!token || !rawProfile) return false;
      try {
        const profile = JSON.parse(rawProfile) as { name: string; role: UserRole; color?: string };
        if (!profile.name || !profile.role) return false;
        const savedPin = sessionStorage.getItem(DM_PIN_KEY) ?? undefined;
        return await get().connectAndJoin({
          name: profile.name,
          role: profile.role,
          color: profile.color,
          pin: profile.role === "dm" ? savedPin : undefined,
        });
      } catch {
        return false;
      }
    },

    logout: () => {
      if (get().demoMode) {
        get().exitDemoMode();
        return;
      }
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(PROFILE_KEY);
      sessionStorage.removeItem(DM_PIN_KEY);
      sessionStorage.removeItem(HERO_KEY);
      get().socket?.disconnect();
      set({
        socket: null,
        connected: false,
        connectionStatus: "idle",
        reconnectedNotice: null,
        me: null,
        dmPin: null,
        campaign: null,
        users: [],
        scenes: [],
        activeScene: null,
        tokens: [],
        actors: [],
        encounter: null,
        messages: [],
        activeHeroTokenId: null,
        inspectedEntity: null,
        targetTokenId: null,
        selectedTokenId: null,
        openActorId: null,
        pendingActions: {},
        actionFeedback: null,
        viewAsPlayer: false,
      });
    },

    setTool: (tool) => set({ tool }),
    setTemplateKind: (templateKind) => set({ templateKind }),
    setDrawColor: (drawColor) => set({ drawColor }),
    setRightTab: (rightTab) => set({ rightTab, rightPanelOpen: true }),
    setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
    setToolbarCollapsed: (toolbarCollapsed) => set({ toolbarCollapsed }),

    setViewAsPlayer: (viewAsPlayer) =>
      set((state) => {
        const cleaned = sanitizeEntityVisibility(
          state.tokens,
          state.walls,
          state.me,
          viewAsPlayer,
          state.targetTokenId,
          state.inspectedEntity
        );
        const nextHero = resolveActiveHeroId(
          state.tokens,
          state.actors,
          state.me,
          state.activeHeroTokenId,
          viewAsPlayer
        );
        return {
          viewAsPlayer,
          targetTokenId: cleaned.targetTokenId,
          inspectedEntity: cleaned.inspectedEntity,
          activeHeroTokenId: nextHero,
        };
      }),

    setZoomPercent: (zoomPercent) => set({ zoomPercent }),
    setHoverCell: (hoverCell) => set({ hoverCell }),
    recenterCamera: () => set({ recenterNonce: Date.now() }),

    setActiveHeroTokenId: (id) => {
      if (id) sessionStorage.setItem(HERO_KEY, id);
      else sessionStorage.removeItem(HERO_KEY);
      set((state) => {
        const tok = id ? state.tokens.find((t) => t.id === id) : null;
        const actor = tok?.actorId ? state.actors.find((a) => a.id === tok.actorId) : null;
        return {
          activeHeroTokenId: id,
          selectedTokenId: id,
          selectedActionId: state.demoMode && state.demoScenario === "opening" ? null : actor?.stats.actions[0]?.id ?? null,
          actionFeedback: null,
          linkedCompanionIds: id
            ? state.linkedCompanionIds.filter((cid) => cid !== id)
            : state.linkedCompanionIds,
        };
      });
    },

    setInspectedEntity: (inspectedEntity) =>
      set((state) => ({
        inspectedEntity,
        selectedTokenId:
          inspectedEntity?.kind === "token" ? inspectedEntity.id : state.activeHeroTokenId,
      })),

    setTargetTokenId: (targetTokenId) => set({ targetTokenId, actionFeedback: null }),

    setHoveredTargetTokenId: (hoveredTargetTokenId) => set({ hoveredTargetTokenId }),

    setSelectedActionId: (selectedActionId) => set({ selectedActionId, actionFeedback: null }),

    setSelectedTokenId: (id) =>
      set((state) => {
        if (!id) {
          return {
            selectedTokenId: null,
            inspectedEntity: null,
          };
        }
        const tok = state.tokens.find((t) => t.id === id);
        if (tok && canControlToken(tok, state.me, state.viewAsPlayer)) {
          sessionStorage.setItem(HERO_KEY, tok.id);
          return {
            selectedTokenId: tok.id,
            activeHeroTokenId: tok.id,
            inspectedEntity: { kind: "token", id: tok.id },
          };
        }
        return {
          selectedTokenId: id,
          inspectedEntity: { kind: "token", id },
        };
      }),

    setOpenActorId: (id, tab = "main") => set({ openActorId: id, openSheetTab: tab }),

    togglePartyFollow: () => set((state) => ({ partyFollow: !state.partyFollow })),

    toggleLinkedCompanion: (tokenId) =>
      set((state) => {
        if (tokenId === state.activeHeroTokenId) return state;
        const exists = state.linkedCompanionIds.includes(tokenId);
        return {
          linkedCompanionIds: exists
            ? state.linkedCompanionIds.filter((id) => id !== tokenId)
            : [...state.linkedCompanionIds, tokenId],
        };
      }),

    confirmInspectedAction: () => {
      const s = get();
      if (s.openActorId || s.shownHandout) return;
      if (s.inspectedEntity?.kind === "door") {
        void s.approachAndToggleDoor(s.inspectedEntity.id);
        return;
      }
      if (s.inspectedEntity?.kind === "demo_object") {
        void s.interactDemoObject(s.inspectedEntity.id);
        return;
      }
      if (s.demoMode && s.demoScenario === "opening") return;
      const targetId = s.targetTokenId ?? s.hoveredTargetTokenId;
      if (targetId && s.activeHeroTokenId) {
        const heroTok = s.tokens.find((t) => t.id === s.activeHeroTokenId);
        const heroActor = heroTok?.actorId ? s.actors.find((a) => a.id === heroTok.actorId) : null;
        const chosen =
          heroActor?.stats.actions.find((a) => a.id === s.selectedActionId) ??
          heroActor?.stats.actions[0];
        if (heroActor && chosen) {
          void s.attackTarget(heroActor.id, chosen.id, targetId, "normal");
        }
      }
    },

    clearSelectionOrTopLayer: () => {
      const s = get();
      if (s.shownHandout) {
        set({ shownHandout: null });
        return;
      }
      if (s.openActorId) {
        set({ openActorId: null });
        return;
      }
      if (s.targetTokenId) {
        set({ targetTokenId: null });
        return;
      }
      if (s.inspectedEntity) {
        set({ inspectedEntity: null, selectedTokenId: s.activeHeroTokenId });
        return;
      }
      if (s.tool !== "pan") {
        set({ tool: "pan" });
      }
    },

    focusLocalCamera: (x, y) => {
      const scene = get().activeScene;
      if (!scene) return;
      set({ pullRequest: { sceneId: scene.id, x, y, nonce: Date.now() } });
    },

    sendChat: async (content, visibility = "public", recipientUserId = null) => {
      if (get().demoMode) {
        const s = get();
        if (!s.me) return;
        const trimmed = content.trim();
        if (!trimmed) return;
        if (trimmed.startsWith("/r ") || trimmed.startsWith("/roll ")) {
          const formula = trimmed.replace(/^\/(r|roll)\s+/i, "");
          await get().rollDice(formula, undefined, visibility, recipientUserId);
          return;
        }
        const msg: ChatMessage = {
          id: `demo_msg_${Date.now()}`,
          campaignId: s.campaign?.id ?? "demo",
          authorUserId: s.me.id,
          authorName: s.me.name,
          authorColor: s.me.color,
          kind: "text",
          visibility,
          recipientUserId,
          content: trimmed,
          rollData: null,
          createdAt: Date.now(),
        };
        set((cur) => ({ messages: [...cur.messages, msg] }));
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("chat:send", { content, visibility, recipientUserId }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    rollDice: async (formula, label, visibility = "public", recipientUserId = null) => {
      if (get().demoMode) {
        const s = get();
        if (!s.me) return;
        const d20 = Math.floor(Math.random() * 20) + 1;
        const bonusMatch = formula.match(/([+-]\s*\d+)/);
        const bonus = bonusMatch ? Number.parseInt(bonusMatch[1]!.replace(/\s+/g, ""), 10) : 0;
        const total = d20 + (Number.isNaN(bonus) ? 0 : bonus);
        const msg: ChatMessage = {
          id: `demo_roll_${Date.now()}`,
          campaignId: s.campaign?.id ?? "demo",
          authorUserId: s.me.id,
          authorName: s.me.name,
          authorColor: s.me.color,
          kind: "roll",
          visibility,
          recipientUserId,
          content: `${formula} = ${total}`,
          rollData: {
            formula,
            total,
            output: `${formula}: [${d20}]${bonus >= 0 && bonus !== 0 ? `+${bonus}` : bonus || ""} = ${total}`,
            label,
            isCritSuccess: d20 === 20,
            isCritFail: d20 === 1,
            groups: [],
          },
          createdAt: Date.now(),
        };
        set((cur) => ({ messages: [...cur.messages, msg] }));
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("dice:roll", { formula, label, visibility, recipientUserId }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    createScene: async (name, backgroundAssetId, width = 2100, height = 1400) => {
      if (get().demoMode) {
        get().showToast("info", "В демо-стенде сцены преднастроены");
        return null;
      }
      const socket = get().socket;
      if (!socket) return null;
      return await new Promise<Scene | null>((resolve) => {
        socket.emit(
          "scene:create",
          { name, backgroundAssetId: backgroundAssetId ?? null, width, height, gridSize: 70, cellDistance: 5, gridUnit: "ft" },
          (res) => {
            if (!res.ok) {
              get().showToast("error", res.error);
              resolve(null);
              return;
            }
            resolve(res.data);
          }
        );
      });
    },

    updateScene: async (patch) => {
      if (get().demoMode) {
        set((s) => ({
          scenes: s.scenes.map((sc) => (sc.id === patch.id ? { ...sc, ...patch } : sc)),
          activeScene: s.activeScene?.id === patch.id ? { ...s.activeScene, ...patch } : s.activeScene,
        }));
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("scene:update", patch, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    switchScene: async (sceneId) => {
      if (get().demoMode) {
        const next = get().scenes.find((s) => s.id === sceneId);
        if (next) {
          set({ activeScene: next });
          get().showToast("info", `Переключена сцена: ${next.name}`);
        }
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("scene:setActive", { sceneId }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    createToken: async (payload) => {
      const socket = get().socket;
      const scene = get().activeScene;
      if (!socket || !scene) return;
      socket.emit(
        "token:create",
        {
          sceneId: scene.id,
          name: payload.name,
          x: payload.x,
          y: payload.y,
          color: payload.color ?? "#4f8cff",
          assetId: payload.assetId ?? null,
          layer: "tokens",
          widthCells: 1,
          heightCells: 1,
          hidden: payload.hidden ?? false,
          hpCurrent: payload.hpCurrent ?? 10,
          hpMax: payload.hpMax ?? 10,
          barMode: get().campaign?.settings.defaultEnemyBarMode ?? "public_bar",
          controlledByUserIds: [],
        },
        (res) => {
          if (!res.ok) get().showToast("error", res.error);
        }
      );
    },

    previewMoveToken: (id, x, y) => {
      if (get().demoMode) return;
      get().socket?.emit("token:previewMove", { id, x, y });
    },

    moveToken: async (id, x, y, snap) => {
      const key = `move:${id}`;
      if (get().pendingActions[key]) return;
      if (get().demoMode) {
        const scene = get().activeScene;
        const tok = get().tokens.find((t) => t.id === id);
        if (!scene || !tok) return;
        if (!canControlToken(tok, get().me, get().viewAsPlayer)) {
          get().showToast("error", "Токен не принадлежит вашему герою");
          return;
        }
        const tx = snap ? Math.floor(x / scene.gridSize) * scene.gridSize + scene.gridSize / 2 : x;
        const ty = snap ? Math.floor(y / scene.gridSize) * scene.gridSize + scene.gridSize / 2 : y;
        const clampedX = Math.max(scene.gridSize / 2, Math.min(scene.width - scene.gridSize / 2, tx));
        const clampedY = Math.max(scene.gridSize / 2, Math.min(scene.height - scene.gridSize / 2, ty));
        setPending(key, "Перемещение...");
        await makeDemoFeedbackDelay(120);
        clearPending(key);
        const stepCells = Math.round(
          Math.max(Math.abs(clampedX - tok.x), Math.abs(clampedY - tok.y)) / scene.gridSize
        );
        set((s) => ({
          tokens: s.tokens.map((t) =>
            t.id === id
              ? { ...t, x: clampedX, y: clampedY, moveUsedCells: t.moveUsedCells + stepCells }
              : t
          ),
        }));
        return;
      }

      const socket = get().socket;
      if (!socket) return;
      await runGuardedSocket(key, "Перемещение...", (done) => {
        socket.emit("token:move", { id, x, y, snap }, (res) => {
          if (!res.ok) get().showToast("error", res.error);
          done();
        });
      });
    },

    updateToken: async (patch) => {
      if (get().demoMode) {
        set((s) => ({
          tokens: s.tokens.map((t) => (t.id === patch.id ? { ...t, ...patch } : t)),
        }));
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("token:update", patch, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    damageToken: async (id, delta) => {
      if (get().demoMode) {
        set((s) => ({
          tokens: s.tokens.map((t) => {
            if (t.id !== id || t.hpCurrent === null || t.hpMax === null) return t;
            const nextHp = Math.max(0, Math.min(t.hpMax, t.hpCurrent + delta));
            return { ...t, hpCurrent: nextHp };
          }),
        }));
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("token:damage", { id, delta }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    deleteToken: async (id) => {
      if (get().demoMode) return;
      const socket = get().socket;
      if (!socket) return;
      socket.emit("token:delete", { id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    createActor: async ({ name, kind, isTemplate = false, visibility, stats }) => {
      if (get().demoMode) return null;
      const socket = get().socket;
      if (!socket) return null;
      return await new Promise<Actor | null>((resolve) => {
        socket.emit("actor:create", { name, kind, isTemplate, visibility, stats }, (res) => {
          if (!res.ok) {
            get().showToast("error", res.error);
            resolve(null);
            return;
          }
          resolve(res.data);
        });
      });
    },

    updateActor: async (patch) => {
      if (get().demoMode) {
        set((s) => ({
          actors: s.actors.map((a) =>
            a.id === patch.id
              ? { ...a, ...patch, stats: patch.stats ?? a.stats, updatedAt: Date.now() }
              : a
          ),
        }));
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      socket.emit("actor:update", patch, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    duplicateActor: async (id, asInstance = false) => {
      if (get().demoMode) return null;
      const socket = get().socket;
      if (!socket) return null;
      return await new Promise<Actor | null>((resolve) => {
        socket.emit("actor:duplicate", { id, asInstance }, (res) => {
          if (!res.ok) {
            get().showToast("error", res.error);
            resolve(null);
            return;
          }
          resolve(res.data);
        });
      });
    },

    deleteActor: async (id) => {
      if (get().demoMode) return;
      const socket = get().socket;
      if (!socket) return;
      socket.emit("actor:delete", { id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    transferItem: async (fromActorId, toActorId, itemId) => {
      if (get().demoMode) return;
      get().socket?.emit("actor:transferItem", { fromActorId, toActorId, itemId }, (res) => {
        if (!res.ok) {
          get().showToast("error", res.error);
          return;
        }
        get().showToast("info", "Предмет передан");
      });
    },

    spawnActorToken: async (actorId, x, y, hidden = false) => {
      if (get().demoMode) return;
      const socket = get().socket;
      const scene = get().activeScene;
      if (!socket || !scene) return;
      socket.emit("actor:spawnToken", { actorId, sceneId: scene.id, x, y, hidden }, (res) => {
        if (!res.ok) {
          get().showToast("error", res.error);
          return;
        }
        get().showToast("info", `Выставлен токен: ${res.data.name}`);
      });
    },

    restActor: async (actorId, type, spendHitDice = 1) => {
      if (get().demoMode) {
        get().showToast("info", type === "long" ? "Длинный отдых (демо)" : "Короткий отдых (демо)");
        return;
      }
      const socket = get().socket;
      if (!socket) return;
      await runGuardedSocket(`rest:${actorId}`, "Отдых...", (done) => {
        socket.emit("actor:rest", { actorId, type, spendHitDice }, (res) => {
          if (!res.ok) {
            get().showToast("error", res.error);
          } else {
            get().showToast("info", type === "long" ? "Длинный отдых завершён" : "Короткий отдых завершён");
          }
          done();
        });
      });
    },

    attackTarget: async (attackerActorId, actionId, targetTokenId, mode = "normal") => {
      if (get().pendingActions["attack"]) return;
      if (get().demoMode) {
        const s = get();
        const actor = s.actors.find((a) => a.id === attackerActorId);
        const action = actor?.stats.actions.find((a) => a.id === actionId);
        const heroTok = s.tokens.find((t) => t.actorId === attackerActorId);
        const targetTok = s.tokens.find((t) => t.id === targetTokenId);
        const scene = s.activeScene;
        if (!actor || !action || !heroTok || !targetTok || !scene) return;

        const range = parseActionRangeUnits(action.range, scene.cellDistance);
        const dist = measureDistanceBetweenPoints(heroTok, targetTok, scene, s.campaign?.settings.diagonalRule ?? "5-5-5");
        if (range !== null && range > 0 && dist > range) {
          const unit = formatUnitLabel(scene.gridUnit);
          const reason = `До цели ${dist} ${unit} · дальность «${action.name}» ${range} ${unit}`;
          get().setActionFeedback({ targetTokenId, text: reason, tone: "error" });
          get().showToast("error", reason);
          return;
        }

        setPending("attack", `${action.name}...`);
        await makeDemoFeedbackDelay(260);
        const opening = s.demoScenario === "opening";
        if (opening && get().encounter !== s.encounter) return;
        clearPending("attack");
        const firstStrike = opening && s.encounter && !s.encounter.active;
        const dmg = 8;
        const nextMessages: ChatMessage[] = [
          ...get().messages,
          {
            id: `demo_atk_${Date.now()}`,
            campaignId: s.campaign?.id ?? "demo",
            authorUserId: s.me?.id ?? "demo",
            authorName: actor.name,
            authorColor: heroTok.color,
            kind: "roll",
            visibility: "public",
            recipientUserId: null,
            content: `${action.name} → ${targetTok.name}`,
            rollData: {
              formula: action.attackBonus !== null ? `1d20+${action.attackBonus}` : action.damageFormula,
              total: 19,
              output: `Попадание по КД 13 · Урон ${dmg} (${action.damageType})`,
              label: `${action.name} → ${targetTok.name}`,
              isCritSuccess: false,
              isCritFail: false,
              groups: [],
            },
            createdAt: Date.now(),
          },
        ];

        const isBonus = /метка|бонус|второе дыхание/i.test(`${action.name} ${action.description}`);
        set((cur) => ({
          messages: nextMessages,
          demoActionUsed: firstStrike ? false : isBonus ? cur.demoActionUsed : true,
          ...(firstStrike && s.encounter ? {
            encounter: { ...s.encounter, active: true },
          } : {}),
          tokens: cur.tokens.map((t) => {
            if (t.id !== targetTokenId) return t;
            const nextCur = t.hpCurrent !== null ? Math.max(0, t.hpCurrent - dmg) : null;
            return {
              ...t,
              hpCurrent: nextCur,
              healthStatus: "critical",
            };
          }),
        }));

        get().setActionFeedback({
          targetTokenId,
          text: isBonus ? `${action.name} · +1d6` : `Попадание · −${dmg} ОЗ`,
          tone: "hit",
        });
        return;
      }

      const socket = get().socket;
      if (!socket) return;
      await runGuardedSocket("attack", "Выполняется атака...", (done) => {
        socket.emit("combat:attack", { attackerActorId, actionId, targetTokenId, mode }, (res) => {
          if (!res.ok) {
            get().setActionFeedback({ targetTokenId, text: res.error, tone: "error" });
            get().showToast("error", res.error);
            done();
            return;
          }
          if (res.data.hit) {
            const txt = `Попадание (${res.data.attackTotal} vs КД ${res.data.targetAc}) · −${res.data.damageApplied} HP`;
            get().setActionFeedback({ targetTokenId, text: txt, tone: "hit" });
            get().showToast("info", `Попадание · урон: ${res.data.damageApplied}`);
          } else {
            get().setActionFeedback({
              targetTokenId,
              text: `Промах (${res.data.attackTotal} vs КД ${res.data.targetAc})`,
              tone: "miss",
            });
            get().showToast("info", "Промах");
          }
          done();
        });
      });
    },

    startEncounter: async () => {
      if (get().demoMode) {
        set((s) => (s.encounter ? { encounter: { ...s.encounter, active: true, turnIndex: 0 } } : s));
        return;
      }
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("encounter:start", { sceneId: scene.id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    endEncounter: async () => {
      if (get().demoMode) {
        set((s) => (s.encounter ? { encounter: { ...s.encounter, active: false } } : s));
        return;
      }
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("encounter:end", { sceneId: scene.id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    nextTurn: async () => {
      if (get().pendingActions["turn"]) return;
      if (get().demoMode) {
        const enc = get().encounter;
        if (!enc || !enc.active || enc.entries.length === 0) return;
        setPending("turn", "Передача хода...");
        await makeDemoFeedbackDelay(180);
        if (get().encounter !== enc) return;
        clearPending("turn");
        const nextIdx = (Math.max(-1, enc.turnIndex) + 1) % enc.entries.length;
        const nextRound = nextIdx === 0 ? enc.round + 1 : enc.round;
        set({
          encounter: { ...enc, turnIndex: nextIdx, round: nextRound },
          ...(get().demoScenario === "opening" ? { selectedActionId: null } : {}),
          demoActionUsed: false,
          actionFeedback: null,
        });
        return;
      }
      const scene = get().activeScene;
      const socket = get().socket;
      if (!scene || !socket) return;
      await runGuardedSocket("turn", "Следующий ход...", (done) => {
        socket.emit("encounter:nextTurn", { sceneId: scene.id }, (res) => {
          if (!res.ok) get().showToast("error", res.error);
          done();
        });
      });
    },

    prevTurn: async () => {
      if (get().pendingActions["turn"]) return;
      if (get().demoMode) {
        const enc = get().encounter;
        if (!enc || !enc.active || enc.entries.length === 0) return;
        const prevIdx = enc.turnIndex <= 0 ? enc.entries.length - 1 : enc.turnIndex - 1;
        set({ encounter: { ...enc, turnIndex: prevIdx } });
        return;
      }
      const scene = get().activeScene;
      const socket = get().socket;
      if (!scene || !socket) return;
      await runGuardedSocket("turn", "Предыдущий ход...", (done) => {
        socket.emit("encounter:prevTurn", { sceneId: scene.id }, (res) => {
          if (!res.ok) get().showToast("error", res.error);
          done();
        });
      });
    },

    upsertEncounterEntry: async (entry) => {
      if (get().demoMode) {
        set((s) => {
          if (!s.encounter) return s;
          const exists = s.encounter.entries.some((e) => e.id === entry.id);
          const nextEntries = (exists
            ? s.encounter.entries.map((e) => (e.id === entry.id ? entry : e))
            : [...s.encounter.entries, entry]
          ).sort((a, b) => b.initiative - a.initiative);
          return { encounter: { ...s.encounter, entries: nextEntries } };
        });
        return;
      }
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("encounter:upsertEntry", { sceneId: scene.id, entry }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    removeEncounterEntry: async (entryId) => {
      if (get().demoMode) {
        set((s) =>
          s.encounter
            ? {
                encounter: {
                  ...s.encounter,
                  entries: s.encounter.entries.filter((e) => e.id !== entryId),
                },
              }
            : s
        );
        return;
      }
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("encounter:removeEntry", { sceneId: scene.id, entryId }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    rollAllInitiative: async () => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("encounter:rollInitiative", { sceneId: scene.id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    upsertWall: async (payload) => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit(
        "wall:upsert",
        {
          sceneId: scene.id,
          id: payload.id,
          x1: payload.x1,
          y1: payload.y1,
          x2: payload.x2,
          y2: payload.y2,
          kind: payload.kind,
          doorState: payload.doorState ?? (payload.kind === "door" ? "closed" : null),
          blocksLight: payload.kind !== "window",
          blocksSight: payload.kind !== "window",
          blocksMovement: true,
        },
        (res) => {
          if (!res.ok) get().showToast("error", res.error);
        }
      );
    },

    deleteWall: async (id) => {
      if (get().demoMode) return;
      get().socket?.emit("wall:delete", { id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    toggleDoor: async (id, state) => {
      const key = `door:${id}`;
      if (get().pendingActions[key]) return;
      if (get().demoMode) {
        const wall = get().walls.find((w) => w.id === id);
        if (!wall) return;
        const effDm = isEffectiveDm(get().me, get().viewAsPlayer);
        if (!effDm && wall.doorState === "locked") {
          get().setActionFeedback({ wallId: id, text: "Дверь заперта", tone: "error" });
          get().showToast("error", "Дверь заперта — нужен ключ или взлом");
          return;
        }
        setPending(key, "Открытие двери...");
        await makeDemoFeedbackDelay(200);
        clearPending(key);
        const nextState: DoorState =
          state ?? (wall.doorState === "open" ? "closed" : "open");
        const blocks = nextState !== "open";
        set((s) => ({
          walls: s.walls.map((w) =>
            w.id === id
              ? { ...w, doorState: nextState, blocksLight: blocks, blocksSight: blocks, blocksMovement: blocks }
              : w
          ),
        }));
        get().setActionFeedback({
          wallId: id,
          text: nextState === "open" ? "Дверь открыта" : nextState === "locked" ? "Дверь заперта" : "Дверь закрыта",
          tone: "info",
        });
        return;
      }

      const socket = get().socket;
      if (!socket) return;
      await runGuardedSocket(key, "Дверь...", (done) => {
        socket.emit("door:toggle", { id, state }, (res) => {
          if (!res.ok) {
            get().setActionFeedback({ wallId: id, text: res.error, tone: "error" });
            get().showToast("error", res.error);
          } else {
            get().setActionFeedback({
              wallId: id,
              text:
                res.data.doorState === "open"
                  ? "Дверь открыта"
                  : res.data.doorState === "locked"
                  ? "Дверь заперта"
                  : "Дверь закрыта",
              tone: "info",
            });
          }
          done();
        });
      });
    },

    approachAndToggleDoor: async (id) => {
      const s = get();
      const door = s.walls.find((w) => w.id === id);
      const scene = s.activeScene;
      if (!door || !scene) return;
      const effDm = isEffectiveDm(s.me, s.viewAsPlayer);
      const heroToken = s.activeHeroTokenId
        ? s.tokens.find((t) => t.id === s.activeHeroTokenId) ?? null
        : null;
      const info = describeDoorInteraction({
        door,
        heroToken,
        scene,
        effectiveDm: effDm,
        playersAllowed: s.campaign?.settings.playersCanOpenUnlockedDoors ?? true,
        diagonalRule: s.campaign?.settings.diagonalRule ?? "5-5-5",
      });
      if (info.blockedReason) {
        get().setActionFeedback({ wallId: id, text: info.blockedReason, tone: "error" });
        get().showToast("error", info.blockedReason);
        return;
      }
      if (info.needsApproach && heroToken) {
        await get().moveToken(heroToken.id, info.approachDestination.x, info.approachDestination.y, true);
      }
      await get().toggleDoor(id);
    },

    interactDemoObject: async (objectId) => {
      const s = get();
      if (!s.demoMode || !s.activeScene) return;
      const obj = s.demoObjects.find((o) => o.id === objectId);
      if (!obj) return;
      const heroToken = s.activeHeroTokenId
        ? s.tokens.find((t) => t.id === s.activeHeroTokenId) ?? null
        : null;
      const key = `obj:${objectId}`;
      if (s.pendingActions[key]) return;
      setPending(key, "Ожидание ответа...");
      const approach = describeObjectApproach(
        heroToken,
        { x: obj.x, y: obj.y },
        s.activeScene,
        s.campaign?.settings.diagonalRule ?? "5-5-5"
      );
      if (approach.needsApproach && heroToken && approach.route) {
        await makeDemoFeedbackDelay(180);
        await get().moveToken(heroToken.id, approach.route.destination.x, approach.route.destination.y, true);
      }
      await makeDemoFeedbackDelay(160);
      clearPending(key);

      if (obj.blockedReason) {
        get().showToast("info", obj.feedbackText);
      } else {
        get().showToast("info", obj.feedbackText);
      }
      if (obj.dialogue) {
        set({ demoDialogue: obj.dialogue });
      }
    },

    createDrawing: async (payload) => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit(
        "drawing:create",
        {
          sceneId: scene.id,
          layer: payload.layer,
          kind: payload.kind,
          data: payload.data,
          color: payload.color ?? get().drawColor,
          fillAlpha: payload.fillAlpha ?? 0.28,
          hidden: false,
        },
        (res) => {
          if (!res.ok) get().showToast("error", res.error);
        }
      );
    },

    deleteDrawing: async (id) => {
      if (get().demoMode) return;
      get().socket?.emit("drawing:delete", { id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    clearDrawings: async (layer) => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("drawing:clear", { sceneId: scene.id, layer }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    addFogStroke: async (mode, x, y, width, height) => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("fog:stroke", { sceneId: scene.id, mode, x, y, width, height }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    resetFog: async () => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("fog:reset", { sceneId: scene.id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    undoLast: async () => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("history:undo", { sceneId: scene.id }, (res) => {
        if (!res.ok) {
          get().showToast("error", res.error);
          return;
        }
        get().showToast("info", `Отменено: ${res.data.label}`);
      });
    },

    setLocalVolume: (vol) => {
      audioEngine.setLocalVolume(vol);
      audioEngine.resumeIfNeeded();
      set({ localVolume: vol });
    },

    setAmbient: async (payload) => {
      if (get().demoMode) return;
      get().socket?.emit("audio:ambient", payload, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    createSfx: async (name, assetId, volume = 0.75) => {
      if (get().demoMode) return;
      get().socket?.emit("audio:sfxCreate", { name, assetId, volume }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    deleteSfx: async (id) => {
      if (get().demoMode) return;
      get().socket?.emit("audio:sfxDelete", { id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    playSfx: (id) => {
      if (get().demoMode) return;
      get().socket?.emit("audio:sfxPlay", { id });
    },

    setShownHandout: (shownHandout) => set({ shownHandout }),

    upsertJournal: async (payload) => {
      if (get().demoMode) return;
      get().socket?.emit("journal:upsert", payload, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    deleteJournal: async (id) => {
      if (get().demoMode) return;
      get().socket?.emit("journal:delete", { id }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
      });
    },

    showHandout: (id) => {
      if (get().demoMode) {
        const entry = get().journal.find((j) => j.id === id) ?? null;
        if (entry) set({ shownHandout: entry });
        return;
      }
      get().socket?.emit("journal:showHandout", { id });
    },

    takeLoot: async (journalId, targetActorId, itemId, takeCoins) => {
      if (get().demoMode) return;
      get().socket?.emit("journal:takeLoot", { journalId, targetActorId, itemId, takeCoins }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
        else get().showToast("info", "Добавлено в инвентарь");
      });
    },

    importCompendium: async (entries) => {
      if (get().demoMode) return;
      get().socket?.emit("compendium:import", { entries }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
        else get().showToast("info", `Импортировано записей: ${res.data.imported}`);
      });
    },

    addCompendiumToCampaign: async (entryId, targetActorId) => {
      if (get().demoMode) return;
      get().socket?.emit("compendium:addToCampaign", { entryId, targetActorId }, (res) => {
        if (!res.ok) get().showToast("error", res.error);
        else get().showToast("info", res.data.message);
      });
    },

    pingCamera: (x, y) => {
      if (get().demoMode) {
        const scene = get().activeScene;
        const me = get().me;
        if (!scene || !me) return;
        const id = `ping_${Date.now()}`;
        set((s) => ({
          pings: [...s.pings, { id, sceneId: scene.id, x, y, color: me.color, name: me.name, createdAt: Date.now() }],
        }));
        window.setTimeout(() => {
          set((s) => ({ pings: s.pings.filter((p) => p.id !== id) }));
        }, 2000);
        return;
      }
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("camera:ping", { sceneId: scene.id, x, y });
    },

    pullCamera: (x, y) => {
      if (get().demoMode) return;
      const scene = get().activeScene;
      if (!scene) return;
      get().socket?.emit("camera:pull", { sceneId: scene.id, x, y });
    },

    uploadAsset: async (file, kind) => {
      if (get().demoMode) return null;
      try {
        const form = new FormData();
        form.append("kind", kind);
        form.append("file", file);
        const res = await fetch("/api/assets", { method: "POST", body: form });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          get().showToast("error", body.error ?? "Ошибка загрузки файла");
          return null;
        }
        return (await res.json()) as AssetPublic;
      } catch (err) {
        get().showToast("error", `Ошибка сети: ${(err as Error).message}`);
        return null;
      }
    },
  };
}

const devStoreHost = globalThis as typeof globalThis & {
  __LAN_DND_VTT_STORE__?: UseBoundStore<StoreApi<VttState>>;
};

function createOrReuseVttStore(): UseBoundStore<StoreApi<VttState>> {
  if (import.meta.env.DEV && devStoreHost.__LAN_DND_VTT_STORE__) {
    const existing = devStoreHost.__LAN_DND_VTT_STORE__;
    const refreshed = createVttState(existing.setState, existing.getState);
    const actionPatch: Partial<VttState> = {};
    for (const [key, value] of Object.entries(refreshed)) {
      if (typeof value === "function") {
        (actionPatch as Record<string, unknown>)[key] = value;
      }
    }
    existing.setState(actionPatch);
    return existing;
  }

  const created = create<VttState>((set, get) => createVttState(set, get));
  if (import.meta.env.DEV) {
    devStoreHost.__LAN_DND_VTT_STORE__ = created;
  }
  return created;
}

export const useVttStore = createOrReuseVttStore();

if (import.meta.hot) {
  import.meta.hot.accept();
}
