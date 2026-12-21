import { create } from "zustand";
import { io, type Socket } from "socket.io-client";
import type {
  Actor,
  ActorKind,
  ActorStats,
  ActorVisibility,
  AssetKind,
  AssetPublic,
  CampaignPublic,
  ChatMessage,
  ChatVisibility,
  ClientToServerEvents,
  Encounter,
  EncounterEntry,
  Scene,
  ServerToClientEvents,
  SessionSnapshot,
  Token,
  UserPublic,
  UserRole,
} from "@vtt/shared";

export type ToolMode = "select" | "ruler" | "ping" | "pan";
export type RightTab = "chat" | "combat" | "actors";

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
  encounter: Encounter | null;
  previewPositions: Record<string, { x: number; y: number }>;
  messages: ChatMessage[];
  pings: PingEffect[];
  pullRequest: PullRequest | null;

  tool: ToolMode;
  rightTab: RightTab;
  selectedTokenId: string | null;
  openActorId: string | null;
  toast: { type: "error" | "info"; text: string } | null;

  connectAndJoin: (params: {
    name: string;
    role: UserRole;
    pin?: string;
    color?: string;
  }) => Promise<boolean>;
  logout: () => void;
  setTool: (tool: ToolMode) => void;
  setRightTab: (tab: RightTab) => void;
  setSelectedTokenId: (id: string | null) => void;
  setOpenActorId: (id: string | null) => void;
  focusLocalCamera: (x: number, y: number) => void;
  clearToast: () => void;
  showToast: (type: "error" | "info", text: string) => void;

  sendChat: (content: string, visibility?: ChatVisibility) => Promise<void>;
  rollDice: (formula: string, label?: string, visibility?: ChatVisibility) => Promise<void>;

  createScene: (name: string, backgroundAssetId?: string | null, width?: number, height?: number) => Promise<Scene | null>;
  updateScene: (patch: { id: string } & Partial<Scene>) => Promise<void>;
  switchScene: (sceneId: string) => Promise<void>;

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
  spawnActorToken: (actorId: string, x: number, y: number, hidden?: boolean) => Promise<void>;

  startEncounter: () => Promise<void>;
  endEncounter: () => Promise<void>;
  nextTurn: () => Promise<void>;
  prevTurn: () => Promise<void>;
  upsertEncounterEntry: (entry: EncounterEntry) => Promise<void>;
  removeEncounterEntry: (entryId: string) => Promise<void>;
  rollAllInitiative: () => Promise<void>;

  pingCamera: (x: number, y: number) => void;
  pullCamera: (x: number, y: number) => void;
  uploadAsset: (file: File, kind: AssetKind) => Promise<AssetPublic | null>;
}

const SESSION_KEY = "lan_dnd_vtt_session_token";
let toastTimer: number | null = null;

function applySnapshot(set: (partial: Partial<VttState>) => void, snap: SessionSnapshot) {
  sessionStorage.setItem(SESSION_KEY, snap.sessionToken);
  set({
    me: snap.me,
    campaign: snap.campaign,
    users: snap.users,
    scenes: snap.scenes,
    activeScene: snap.activeScene,
    tokens: snap.tokens,
    actors: snap.actors,
    encounter: snap.encounter,
    messages: snap.messages,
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
  encounter: null,
  previewPositions: {},
  messages: [],
  pings: [],
  pullRequest: null,

  tool: "select",
  rightTab: "chat",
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

      socket.on("scene:switched", ({ scene, tokens, encounter }) => {
        set({
          activeScene: scene,
          tokens,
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
        applySnapshot(set, res.data);
        resolve(true);
      });
    });
  },

  logout: () => {
    sessionStorage.removeItem(SESSION_KEY);
    get().socket?.disconnect();
    set({
      socket: null,
      connected: false,
      me: null,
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
  setRightTab: (rightTab) => set({ rightTab }),
  setSelectedTokenId: (id) => set({ selectedTokenId: id }),
  setOpenActorId: (id) => set({ openActorId: id }),

  focusLocalCamera: (x, y) => {
    const scene = get().activeScene;
    if (!scene) return;
    set({ pullRequest: { sceneId: scene.id, x, y, nonce: Date.now() } });
  },

  sendChat: async (content, visibility = "public") => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("chat:send", { content, visibility }, (res) => {
      if (!res.ok) get().showToast("error", res.error);
    });
  },

  rollDice: async (formula, label, visibility = "public") => {
    const socket = get().socket;
    if (!socket) return;
    socket.emit("dice:roll", { formula, label, visibility }, (res) => {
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

  switchScene: async (sceneId) => {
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
