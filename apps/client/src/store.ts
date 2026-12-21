import { create } from "zustand";
import { io, type Socket } from "socket.io-client";
import { audioEngine } from "./lib/audio";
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
  dmPin: string | null;
  zoomPercent: number;
  hoverCell: { col: number; row: number } | null;
  recenterNonce: number;
  selectedTokenId: string | null;
  openActorId: string | null;
  toast: { type: "error" | "info"; text: string } | null;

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
  setZoomPercent: (zoom: number) => void;
  setHoverCell: (cell: { col: number; row: number } | null) => void;
  recenterCamera: () => void;
  setSelectedTokenId: (id: string | null) => void;
  setOpenActorId: (id: string | null) => void;
  focusLocalCamera: (x: number, y: number) => void;
  clearToast: () => void;
  showToast: (type: "error" | "info", text: string) => void;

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
let toastTimer: number | null = null;

function applySnapshot(set: (partial: Partial<VttState>) => void, snap: SessionSnapshot) {
  sessionStorage.setItem(SESSION_KEY, snap.sessionToken);
  sessionStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({ name: snap.me.name, role: snap.me.role, color: snap.me.color })
  );
  set({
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
    selectedTokenId: null,
    joining: false,
    authError: null,
  });
}

export const useVttStore = create<VttState>((set, get) => ({
  socket: null,
  connected: false,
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

  tool: "select",
  templateKind: "circle",
  drawColor: "#d9a441",
  rightTab: "chat",
  rightPanelOpen: true,
  dmPin: sessionStorage.getItem(DM_PIN_KEY),
  zoomPercent: 100,
  hoverCell: null,
  recenterNonce: 0,
  selectedTokenId: null,
  openActorId: null,
  toast: null,

  showToast: (type, text) => {
    if (toastTimer) window.clearTimeout(toastTimer);
    set({ toast: { type, text } });
    toastTimer = window.setTimeout(() => set({ toast: null }), 3500);
  },

  clearToast: () => set({ toast: null }),

  connectAndJoin: async ({ name, role, pin, color }) => {
    set({ joining: true, authError: null });

    let socket = get().socket;
    if (!socket) {
      socket = io({ transports: ["websocket", "polling"] });

      socket.on("connect", () => set({ connected: true }));
      socket.on("disconnect", () => set({ connected: false }));

      socket.on("users:updated", (users) => set({ users }));

      socket.on("scene:listUpdated", (scenes) => set({ scenes }));

      socket.on("scene:updated", (scene) => {
        set((state) => ({
          scenes: state.scenes.map((s) => (s.id === scene.id ? scene : s)),
          activeScene: state.activeScene?.id === scene.id ? scene : state.activeScene,
        }));
      });

      socket.on("scene:switched", ({ scene, tokens, walls, drawings, fogStrokes, encounter }) => {
        set({
          activeScene: scene,
          tokens,
          walls,
          drawings,
          fogStrokes,
          encounter,
          previewPositions: {},
          selectedTokenId: null,
          pings: [],
        });
      });

      socket.on("token:created", (token) => {
        set((state) => {
          if (state.activeScene?.id !== token.sceneId) return state;
          if (state.tokens.some((t) => t.id === token.id)) {
            return { tokens: state.tokens.map((t) => (t.id === token.id ? token : t)) };
          }
          return { tokens: [...state.tokens, token] };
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
          return {
            tokens: exists
              ? state.tokens.map((t) => (t.id === token.id ? token : t))
              : [...state.tokens, token],
            previewPositions: nextPreviews,
          };
        });
      });

      socket.on("token:deleted", ({ id }) => {
        set((state) => {
          const nextPreviews = { ...state.previewPositions };
          delete nextPreviews[id];
          return {
            tokens: state.tokens.filter((t) => t.id !== id),
            previewPositions: nextPreviews,
            selectedTokenId: state.selectedTokenId === id ? null : state.selectedTokenId,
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
        set((state) => ({ walls: state.walls.filter((w) => w.id !== id) }));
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
          set({ joining: false, authError: res.error });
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
        applySnapshot(set, res.data);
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
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(PROFILE_KEY);
    sessionStorage.removeItem(DM_PIN_KEY);
    get().socket?.disconnect();
    set({
      socket: null,
      connected: false,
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
      selectedTokenId: null,
      openActorId: null,
    });
  },

  setTool: (tool) => set({ tool }),
  setTemplateKind: (templateKind) => set({ templateKind }),
  setDrawColor: (drawColor) => set({ drawColor }),
  setRightTab: (rightTab) => set({ rightTab, rightPanelOpen: true }),
  setRightPanelOpen: (rightPanelOpen) => set({ rightPanelOpen }),
  setZoomPercent: (zoomPercent) => set({ zoomPercent }),
  setHoverCell: (hoverCell) => set({ hoverCell }),
  recenterCamera: () => set({ recenterNonce: Date.now() }),
  setSelectedTokenId: (id) => set({ selectedTokenId: id }),
  setOpenActorId: (id) => set({ openActorId: id }),

  focusLocalCamera: (x, y) => {
    const scene = get().activeScene;
    if (!scene) return;
    set({ pullRequest: { sceneId: scene.id, x, y, nonce: Date.now() } });
  },

  sendChat: async (content, visibility = "public", recipientUserId = null) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("chat:send", { content, visibility, recipientUserId }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  rollDice: async (formula, label, visibility = "public", recipientUserId = null) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("dice:roll", { formula, label, visibility, recipientUserId }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  createScene: async (name, backgroundAssetId, width = 2100, height = 1400) => {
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
    const socket = get().socket;
    if (!socket) return;
    socket.emit("scene:update", patch, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  switchScene: async (sceneId, userIds) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("scene:setActive", { sceneId, userIds }, (res) => {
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
    get().socket?.emit("token:previewMove", { id, x, y });
  },

  moveToken: async (id, x, y, snap) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("token:move", { id, x, y, snap }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  updateToken: async (patch) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("token:update", patch, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  damageToken: async (id, delta) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("token:damage", { id, delta }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  deleteToken: async (id) => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("token:delete", { id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  createActor: async ({ name, kind, isTemplate = false, visibility, stats }) => {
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
    const socket = get().socket;
    if (!socket) return;
    socket.emit("actor:update", patch, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  duplicateActor: async (id, asInstance = false) => {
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
    const socket = get().socket;
    if (!socket) return;
    socket.emit("actor:delete", { id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  transferItem: async (fromActorId, toActorId, itemId) => {
    get().socket?.emit("actor:transferItem", { fromActorId, toActorId, itemId }, (res) => {
      if (!res.ok) {
        get().showToast("error", res.error);
        return;
      }
      get().showToast("info", "Предмет передан");
    });
  },

  spawnActorToken: async (actorId, x, y, hidden = false) => {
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
    get().socket?.emit("actor:rest", { actorId, type, spendHitDice }, (res) => {
      if (!res.ok) {
        get().showToast("error", res.error);
        return;
      }
      get().showToast("info", type === "long" ? "Длинный отдых завершён" : "Короткий отдых завершён");
    });
  },

  attackTarget: async (attackerActorId, actionId, targetTokenId, mode = "normal") => {
    get().socket?.emit("combat:attack", { attackerActorId, actionId, targetTokenId, mode }, (res) => {
      if (!res.ok) {
        get().showToast("error", res.error);
        return;
      }
      get().setRightTab("chat");
      if (res.data.hit) {
        get().showToast("info", `Попадание! Урон: ${res.data.damageApplied}`);
      } else {
        get().showToast("info", "Промах!");
      }
    });
  },

  startEncounter: async () => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:start", { sceneId: scene.id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  endEncounter: async () => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:end", { sceneId: scene.id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  nextTurn: async () => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:nextTurn", { sceneId: scene.id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  prevTurn: async () => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:prevTurn", { sceneId: scene.id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  upsertEncounterEntry: async (entry) => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:upsertEntry", { sceneId: scene.id, entry }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  removeEncounterEntry: async (entryId) => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:removeEntry", { sceneId: scene.id, entryId }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  rollAllInitiative: async () => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("encounter:rollInitiative", { sceneId: scene.id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  upsertWall: async (payload) => {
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
    get().socket?.emit("wall:delete", { id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  toggleDoor: async (id, state) => {
    get().socket?.emit("door:toggle", { id, state }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  createDrawing: async (payload) => {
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
    get().socket?.emit("drawing:delete", { id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  clearDrawings: async (layer) => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("drawing:clear", { sceneId: scene.id, layer }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  addFogStroke: async (mode, x, y, width, height) => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("fog:stroke", { sceneId: scene.id, mode, x, y, width, height }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  resetFog: async () => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("fog:reset", { sceneId: scene.id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  undoLast: async () => {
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
    get().socket?.emit("audio:ambient", payload, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  createSfx: async (name, assetId, volume = 0.75) => {
    get().socket?.emit("audio:sfxCreate", { name, assetId, volume }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  deleteSfx: async (id) => {
    get().socket?.emit("audio:sfxDelete", { id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  playSfx: (id) => {
    get().socket?.emit("audio:sfxPlay", { id });
  },

  setShownHandout: (shownHandout) => set({ shownHandout }),

  upsertJournal: async (payload) => {
    get().socket?.emit("journal:upsert", payload, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  deleteJournal: async (id) => {
    get().socket?.emit("journal:delete", { id }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  showHandout: (id) => {
    get().socket?.emit("journal:showHandout", { id });
  },

  takeLoot: async (journalId, targetActorId, itemId, takeCoins) => {
    get().socket?.emit("journal:takeLoot", { journalId, targetActorId, itemId, takeCoins }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
      else get().showToast("info", "Добавлено в инвентарь");
    });
  },

  importCompendium: async (entries) => {
    get().socket?.emit("compendium:import", { entries }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
      else get().showToast("info", `Импортировано записей: ${res.data.imported}`);
    });
  },

  addCompendiumToCampaign: async (entryId, targetActorId) => {
    get().socket?.emit("compendium:addToCampaign", { entryId, targetActorId }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
      else get().showToast("info", res.data.message);
    });
  },

  pingCamera: (x, y) => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("camera:ping", { sceneId: scene.id, x, y });
  },

  pullCamera: (x, y) => {
    const scene = get().activeScene;
    if (!scene) return;
    get().socket?.emit("camera:pull", { sceneId: scene.id, x, y });
  },

  uploadAsset: async (file, kind) => {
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
}));
