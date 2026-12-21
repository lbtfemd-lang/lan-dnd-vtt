import { useEffect, useRef, useState } from "react";
import { Application, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import {
  DND_CONDITIONS,
  distanceToSegment,
  measureDistanceUnits,
  snapPointToGrid,
  type ActorAction,
  type Drawing,
  type Token,
  type Wall,
} from "@vtt/shared";
import { useVttStore } from "../store";
import { generatePresetMapCanvas, inferPresetFromSceneName } from "../lib/starterMap";
import { loadImageTexture } from "../lib/textures";
import {
  canControlToken,
  canSeeFromToken,
  describeDoorInteraction,
  describeObjectApproach,
  evaluateCombatAction,
  formatSceneDistance,
  getVisibleEncounterState,
  inferActionCostLabel,
  isEffectiveDm,
  measureDistanceBetweenPoints,
} from "../lib/tactical";
import { isOpening, openingCommands, useOpeningSlot } from "../demo/opening";
import type { DemoWorldObject } from "../demo/showcaseData";
import { computeVisibilityPolygon } from "../lib/visibility";
import { drawWallsLayer } from "../lib/wallRenderer";

const STATUS_COLORS: Record<string, number> = {
  healthy: 0x22c55e,
  wounded: 0xf59e0b,
  critical: 0xef4444,
  down: 0x475569,
};

function parseHexColor(hex: string, fallback = 0x4f8cff): number {
  const cleaned = hex.replace("#", "");
  const num = Number.parseInt(cleaned, 16);
  return Number.isNaN(num) ? fallback : num;
}

function snapToGridCorner(x: number, y: number, gridSize: number, offsetX = 0, offsetY = 0) {
  return {
    x: offsetX + Math.round((x - offsetX) / gridSize) * gridSize,
    y: offsetY + Math.round((y - offsetY) / gridSize) * gridSize,
  };
}

function drawDashedLine(
  g: Graphics,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: number,
  width = 2.5,
  alpha = 0.9,
  dashLen = 10,
  gapLen = 7
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2) return;
  const ux = dx / len;
  const uy = dy / len;
  let pos = 0;
  while (pos < len) {
    const end = Math.min(len, pos + dashLen);
    g.moveTo(x1 + ux * pos, y1 + uy * pos)
      .lineTo(x1 + ux * end, y1 + uy * end)
      .stroke({ color, width, alpha, cap: "round" });
    pos += dashLen + gapLen;
  }
}

function drawDashedCircle(
  g: Graphics,
  cx: number,
  cy: number,
  radius: number,
  color: number,
  width = 2.5,
  alpha = 0.9,
  segments = 14
) {
  const step = (Math.PI * 2) / segments;
  for (let i = 0; i < segments; i++) {
    const a1 = i * step;
    const a2 = a1 + step * 0.56;
    g.moveTo(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius)
      .arc(cx, cy, radius, a1, a2)
      .stroke({ color, width, alpha });
  }
}

function drawTargetBrackets(g: Graphics, radius: number, color = 0xffe09c) {
  const pad = radius + 8;
  const arm = Math.max(8, radius * 0.34);
  const corners: [number, number, number, number][] = [
    [-pad, -pad, 1, 1],
    [pad, -pad, -1, 1],
    [-pad, pad, 1, -1],
    [pad, pad, -1, -1],
  ];
  for (const [cx, cy, sx, sy] of corners) {
    g.moveTo(cx, cy + sy * arm)
      .lineTo(cx, cy)
      .lineTo(cx + sx * arm, cy)
      .stroke({ color, width: 3, alpha: 0.95, cap: "round", join: "round" });
  }
}

function drawShape(
  g: Graphics,
  kind: Drawing["kind"],
  data: Record<string, unknown>,
  color: number,
  fillAlpha: number
) {
  if (kind === "circle") {
    const cx = Number(data.x ?? 0);
    const cy = Number(data.y ?? 0);
    const r = Number(data.radius ?? 0);
    if (r < 2) return;
    g.circle(cx, cy, r).fill({ color, alpha: fillAlpha });
    g.circle(cx, cy, r).stroke({ color, width: 2.5, alpha: 0.9 });
  } else if (kind === "cube" || kind === "rect") {
    const x = Number(data.x ?? 0);
    const y = Number(data.y ?? 0);
    const w = Number(data.width ?? 0);
    const h = Number(data.height ?? w);
    g.rect(x, y, w, h).fill({ color, alpha: fillAlpha });
    g.rect(x, y, w, h).stroke({ color, width: 2.5, alpha: 0.9 });
  } else if (kind === "cone") {
    const x1 = Number(data.x1 ?? 0);
    const y1 = Number(data.y1 ?? 0);
    const x2 = Number(data.x2 ?? 0);
    const y2 = Number(data.y2 ?? 0);
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 4) return;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const halfSpread = 0.4636;
    const pts = [
      x1,
      y1,
      x1 + Math.cos(angle - halfSpread) * len,
      y1 + Math.sin(angle - halfSpread) * len,
      x1 + Math.cos(angle + halfSpread) * len,
      y1 + Math.sin(angle + halfSpread) * len,
    ];
    g.poly(pts).fill({ color, alpha: fillAlpha });
    g.poly(pts).stroke({ color, width: 2.5, alpha: 0.9 });
  } else if (kind === "line") {
    const x1 = Number(data.x1 ?? 0);
    const y1 = Number(data.y1 ?? 0);
    const x2 = Number(data.x2 ?? 0);
    const y2 = Number(data.y2 ?? 0);
    const width = Number(data.width ?? 30);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 4) return;
    const nx = (-dy / len) * (width / 2);
    const ny = (dx / len) * (width / 2);
    const pts = [x1 + nx, y1 + ny, x2 + nx, y2 + ny, x2 - nx, y2 - ny, x1 - nx, y1 - ny];
    g.poly(pts).fill({ color, alpha: fillAlpha });
    g.poly(pts).stroke({ color, width: 2.5, alpha: 0.9 });
  } else if (kind === "freehand") {
    const pts = Array.isArray(data.points) ? (data.points as { x: number; y: number }[]) : [];
    if (pts.length < 2) return;
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) {
      g.lineTo(pts[i]!.x, pts[i]!.y);
    }
    g.stroke({ color, width: 4, alpha: 0.9, cap: "round", join: "round" });
  }
}

function addContrastPillText(
  parent: Container,
  label: string,
  x: number,
  y: number,
  fill: number,
  fontSize = 11,
  borderColor = 0x334155
) {
  const txt = new Text({
    text: label,
    style: {
      fontSize,
      fontWeight: "bold",
      fill,
    },
  });
  txt.anchor.set(0.5);
  const padX = 6;
  const padY = 3;
  const w = txt.width + padX * 2;
  const h = txt.height + padY * 2;
  const pill = new Graphics();
  pill.roundRect(-w / 2, -h / 2, w, h, 6).fill({ color: 0x06090f, alpha: 0.88 });
  pill.roundRect(-w / 2, -h / 2, w, h, 6).stroke({ color: borderColor, width: 1, alpha: 0.7 });
  const wrap = new Container();
  wrap.position.set(x, y);
  wrap.addChild(pill, txt);
  parent.addChild(wrap);
  return wrap;
}

function computeAutoFitView(rect: { width: number; height: number }, scene: { name: string; backgroundUrl: string | null; width: number; height: number }, fallbackW = 1200, fallbackH = 640, fallbackCenterX = 660, fallbackCenterY = 320) {
  const isOutpost = scene.name.toLowerCase().includes("застав");
  const focusW = scene.backgroundUrl ? scene.width : isOutpost ? 1200 : fallbackW;
  const focusH = scene.backgroundUrl ? scene.height : isOutpost ? 640 : fallbackH;
  const maxAutoScale = rect.width >= 1200 ? 1.28 : 1.05;
  const scale = Math.max(0.45, Math.min(maxAutoScale, Math.min(rect.width / focusW, rect.height / focusH) * 0.92));
  const centerX = scene.backgroundUrl ? scene.width / 2 : isOutpost ? 660 : fallbackCenterX;
  const centerY = scene.backgroundUrl ? scene.height / 2 : isOutpost ? 320 : fallbackCenterY;
  return {
    scale,
    x: rect.width / 2 - centerX * scale,
    y: rect.height / 2 - centerY * scale,
  };
}

export function VttCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exploredCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exploredSceneRef = useRef<string | null>(null);
  const lastSizeRef = useRef<{ width: number; height: number } | null>(null);

  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const bgLayerRef = useRef<Container | null>(null);
  const gridLayerRef = useRef<Graphics | null>(null);
  const hoverLayerRef = useRef<Graphics | null>(null);
  const guideLayerRef = useRef<Container | null>(null);
  const guideGfxRef = useRef<Graphics | null>(null);
  const drawingLayerRef = useRef<Graphics | null>(null);
  const tokenLayerRef = useRef<Container | null>(null);
  const wallLayerRef = useRef<Graphics | null>(null);
  const overlayLayerRef = useRef<Graphics | null>(null);
  const rulerTextRef = useRef<Text | null>(null);
  const pingLayerRef = useRef<Graphics | null>(null);
  const hoveredWallIdRef = useRef<string | null>(null);
  const weatherLayerRef = useRef<Graphics | null>(null);
  const cameraInitializedForSceneRef = useRef<string | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [, setCameraTick] = useState(0);

  const me = useVttStore((s) => s.me);
  const viewAsPlayer = useVttStore((s) => s.viewAsPlayer);
  const activeScene = useVttStore((s) => s.activeScene);
  const tokens = useVttStore((s) => s.tokens);
  const actors = useVttStore((s) => s.actors);
  const walls = useVttStore((s) => s.walls);
  const drawings = useVttStore((s) => s.drawings);
  const fogStrokes = useVttStore((s) => s.fogStrokes);
  const encounter = useVttStore((s) => s.encounter);
  const previewPositions = useVttStore((s) => s.previewPositions);
  const activeHeroTokenId = useVttStore((s) => s.activeHeroTokenId);
  const opening = useVttStore(isOpening);
  const highlight = useVttStore(s => isOpening(s) ? s.openingHighlight : null);
  const targetTokenId = useVttStore(s => s.targetTokenId ?? (isOpening(s) ? s.hoveredTargetTokenId : null));
  const hoveredTargetTokenId = useVttStore((s) => s.hoveredTargetTokenId);
  const inspectedEntity = useVttStore((s) => s.inspectedEntity);
  const selectedActionId = useVttStore((s) => s.selectedActionId);
  const demoMode = useVttStore((s) => s.demoMode);
  const demoActionUsed = useVttStore((s) => s.demoActionUsed);
  const campaign = useVttStore((s) => s.campaign);
  const tool = useVttStore((s) => s.tool);
  const pullRequest = useVttStore((s) => s.pullRequest);
  const recenterNonce = useVttStore((s) => s.recenterNonce);
  const demoHazards = useVttStore((s) => s.demoHazards);
  const demoObjects = useVttStore((s) => s.demoObjects);
  const demoGroupRoute = useVttStore((s) => s.demoGroupRoute);
  const actionFeedback = useVttStore((s) => s.actionFeedback);
  const zoomPercent = useVttStore((s) => s.zoomPercent);

  const effectiveDm = isEffectiveDm(me, viewAsPlayer);
  const encounterView = getVisibleEncounterState(encounter);
  const activeTurnTokenId = encounterView.activeTokenId;

  const syncDomAnchor = () => {
    const st = useVttStore.getState();
    if (st.actionFeedback || st.targetTokenId || st.hoveredTargetTokenId || st.inspectedEntity) {
      setCameraTick((t) => (t + 1) & 0x7fffffff);
    }
  };

  const getWorldPoint = (clientX: number, clientY: number) => {
    const el = containerRef.current;
    const world = worldRef.current;
    if (!el || !world) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: (clientX - rect.left - world.x) / world.scale.x,
      y: (clientY - rect.top - world.y) / world.scale.y,
    };
  };

  // Renders dynamic lighting / fog of war onto an aligned overlay 2D canvas
  const renderFogAndLighting = () => {
    const fogCanvas = fogCanvasRef.current;
    const el = containerRef.current;
    const world = worldRef.current;
    const state = useVttStore.getState();
    const scene = state.activeScene;
    if (!fogCanvas || !el || !world || !scene) return;

    const rect = el.getBoundingClientRect();
    if (fogCanvas.width !== Math.round(rect.width) || fogCanvas.height !== Math.round(rect.height)) {
      fogCanvas.width = Math.max(1, Math.round(rect.width));
      fogCanvas.height = Math.max(1, Math.round(rect.height));
    }

    const ctx = fogCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, fogCanvas.width, fogCanvas.height);

    const forceSceneBg =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("bg") === "scene";
    const needsFog =
      !forceSceneBg && (scene.fogEnabled || (scene.lightingEnabled && !scene.globalLight));
    if (!needsFog) return;

    const effDm = isEffectiveDm(state.me, state.viewAsPlayer);
    const scale = world.scale.x;

    // Ensure explored memory canvas exists for this scene
    if (!exploredCanvasRef.current || exploredSceneRef.current !== scene.id) {
      const mem = document.createElement("canvas");
      mem.width = scene.width;
      mem.height = scene.height;
      exploredCanvasRef.current = mem;
      exploredSceneRef.current = scene.id;
    }
    const memCanvas = exploredCanvasRef.current;
    const memCtx = memCanvas.getContext("2d")!;

    // Compute visibility polygons only for tokens this user owns/sees
    const visPolys: { x: number; y: number; poly: [number, number][]; radiusPx: number }[] = [];
    if (scene.lightingEnabled) {
      const viewerTokens = state.tokens.filter((t) =>
        canSeeFromToken(t, state.me, state.viewAsPlayer)
      );

      const pxPerUnit = scene.gridSize / scene.cellDistance;
      for (const t of viewerTokens) {
        const preview = state.previewPositions[t.id];
        const ox = preview?.x ?? t.x;
        const oy = preview?.y ?? t.y;
        const rangeUnits = Math.max(t.visionRange, t.darkvisionRange, t.lightDimRange, t.lightBrightRange, 30);
        const radiusPx = rangeUnits * pxPerUnit;
        const poly = computeVisibilityPolygon({ x: ox, y: oy }, state.walls, scene.width, scene.height, radiusPx);
        visPolys.push({ x: ox, y: oy, poly, radiusPx });

        // Paint into explored memory
        memCtx.save();
        memCtx.fillStyle = "#ffffff";
        memCtx.beginPath();
        if (poly.length > 2) {
          memCtx.moveTo(poly[0]![0], poly[0]![1]);
          for (let i = 1; i < poly.length; i++) memCtx.lineTo(poly[i]![0], poly[i]![1]);
          memCtx.closePath();
        }
        memCtx.fill();
        memCtx.restore();
      }
    }

    ctx.save();
    ctx.translate(world.x, world.y);
    ctx.scale(scale, scale);

    ctx.fillStyle = effDm ? "rgba(2, 6, 23, 0.42)" : "rgba(2, 6, 23, 0.94)";
    ctx.fillRect(0, 0, scene.width, scene.height);

    if (scene.lightingEnabled && !effDm) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 0.35;
      ctx.drawImage(memCanvas, 0, 0);
      ctx.restore();
    }

    for (const s of state.fogStrokes) {
      if (s.mode === "reveal") {
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(s.x, s.y, s.width, s.height);
        ctx.restore();
      } else {
        ctx.fillStyle = effDm ? "rgba(2, 6, 23, 0.55)" : "rgba(2, 6, 23, 0.94)";
        ctx.fillRect(s.x, s.y, s.width, s.height);
      }
    }

    if (visPolys.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      for (const v of visPolys) {
        if (v.poly.length < 3) continue;
        const grad = ctx.createRadialGradient(v.x, v.y, v.radiusPx * 0.15, v.x, v.y, v.radiusPx);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.8, "rgba(255,255,255,0.92)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(v.poly[0]![0], v.poly[0]![1]);
        for (let i = 1; i < v.poly.length; i++) ctx.lineTo(v.poly[i]![0], v.poly[i]![1]);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  };

  // Initialize PixiJS application once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let destroyed = false;
    const app = new Application();

    let isPanning = false;
    let panStart = { x: 0, y: 0, worldX: 0, worldY: 0 };
    let smartPanCandidate: {
      pointerId: number;
      clientX: number;
      clientY: number;
      startPt: { x: number; y: number };
      worldX: number;
      worldY: number;
      hitToken: Token | null;
      hitDoor: Wall | null;
      hitDemoObject: DemoWorldObject | null;
      moved: boolean;
      pingFired: boolean;
      holdTimer: number | null;
      holdStartAt: number;
    } | null = null;
    let rulerStart: { x: number; y: number } | null = null;
    let shapeStart: { x: number; y: number } | null = null;
    let freehandPoints: { x: number; y: number }[] = [];
    let spaceHeld = false;

    let draggingToken: {
      id: string;
      offsetX: number;
      offsetY: number;
      startX: number;
      startY: number;
      lastPreviewAt: number;
    } | null = null;

    const clearSmartCandidate = () => {
      if (smartPanCandidate?.holdTimer) {
        window.clearTimeout(smartPanCandidate.holdTimer);
      }
      smartPanCandidate = null;
    };

    const clearOverlay = () => {
      clearSmartCandidate();
      rulerStart = null;
      shapeStart = null;
      freehandPoints = [];
      overlayLayerRef.current?.clear();
      if (rulerTextRef.current) rulerTextRef.current.visible = false;
    };

    const resolveDoorSelection = (door: Wall, e: PointerEvent) => {
      const state = useVttStore.getState();
      const effDm = isEffectiveDm(state.me, state.viewAsPlayer);
      if (e.shiftKey && effDm) {
        const nextState = door.doorState === "locked" ? "closed" : "locked";
        void state.toggleDoor(door.id, nextState);
        return;
      }
      if (
        state.inspectedEntity?.kind === "door" &&
        state.inspectedEntity.id === door.id &&
        e.detail >= 2
      ) {
        void state.approachAndToggleDoor(door.id);
      } else {
        state.setInspectedEntity({ kind: "door", id: door.id });
      }
    };

    const resolveDemoObjectSelection = (obj: DemoWorldObject, e: PointerEvent) => {
      const state = useVttStore.getState();
      if (
        state.inspectedEntity?.kind === "demo_object" &&
        state.inspectedEntity.id === obj.id &&
        e.detail >= 2
      ) {
        void state.interactDemoObject(obj.id);
      } else {
        state.setInspectedEntity({ kind: "demo_object", id: obj.id });
      }
    };

    const resolveTokenSelection = (hitToken: Token, allowAttackToggle = false) => {
      const state = useVttStore.getState();
      const effDm = isEffectiveDm(state.me, state.viewAsPlayer);
      const controllable = canControlToken(hitToken, state.me, state.viewAsPlayer);
      const linkedActor = hitToken.actorId
        ? state.actors.find((a) => a.id === hitToken.actorId)
        : null;
      const isFriendlyPc = linkedActor?.kind === "pc" || hitToken.controlledByUserIds.length > 0;

      if (controllable && (!effDm || isFriendlyPc)) {
        state.setActiveHeroTokenId(hitToken.id);
        state.setInspectedEntity({ kind: "token", id: hitToken.id });
      } else {
        const alreadyTargeted = state.targetTokenId === hitToken.id;
        state.setInspectedEntity({ kind: "token", id: hitToken.id });
        if (!isFriendlyPc || effDm) {
          if (allowAttackToggle && alreadyTargeted && !effDm) {
            state.setTargetTokenId(hitToken.id);
            state.confirmInspectedAction();
          } else {
            state.setTargetTokenId(hitToken.id);
          }
        }
      }
      return controllable;
    };

    const drawRuler = (to: { x: number; y: number }) => {
      const overlay = overlayLayerRef.current;
      const label = rulerTextRef.current;
      const state = useVttStore.getState();
      const scene = state.activeScene;
      if (!overlay || !label || !rulerStart || !scene) return;

      overlay.clear();
      overlay.moveTo(rulerStart.x, rulerStart.y).lineTo(to.x, to.y).stroke({
        color: 0xfbbf24,
        width: 3 / (worldRef.current?.scale.x || 1),
        alpha: 0.9,
      });
      overlay.circle(rulerStart.x, rulerStart.y, 5).fill({ color: 0xfbbf24 });
      overlay.circle(to.x, to.y, 5).fill({ color: 0xfbbf24 });

      const rule = state.campaign?.settings.diagonalRule ?? "5-5-5";
      const dist = measureDistanceUnits(rulerStart, to, scene.gridSize, scene.cellDistance, rule);
      label.text = formatSceneDistance(dist, scene);
      label.position.set((rulerStart.x + to.x) / 2, (rulerStart.y + to.y) / 2 - 18);
      label.visible = true;
    };

    const findDoorAt = (pt: { x: number; y: number }, wallsList: Wall[], effDm: boolean) => {
      const threshold = 18 / (worldRef.current?.scale.x || 1);
      return wallsList.find(
        (w) =>
          (w.kind === "door" || (effDm && w.kind === "secret_door")) &&
          distanceToSegment(pt, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) <= threshold
      );
    };

    const findWallAt = (pt: { x: number; y: number }, wallsList: Wall[]) => {
      const threshold = 12 / (worldRef.current?.scale.x || 1);
      return wallsList.find(
        (w) => distanceToSegment(pt, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }) <= threshold
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl instanceof HTMLInputElement ||
        targetEl instanceof HTMLTextAreaElement ||
        targetEl instanceof HTMLSelectElement ||
        targetEl?.isContentEditable
      ) {
        return;
      }
      const state = useVttStore.getState();

      if (isOpening(state) && !state.openActorId && !state.shownHandout) {
        if (e.key === "Escape" && state.rightPanelOpen) { state.setRightPanelOpen(false); return; }
        if (e.key === "Escape" && state.selectedActionId) { state.setSelectedActionId(null); return; }
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        if (/^Digit[1-9]$/.test(e.code)) {
          useOpeningSlot(state, Number(e.code.slice(-1)));
          return;
        }
        if (e.code === "KeyC" || e.code === "KeyB") {
          const {actor} = openingCommands(state);
          if (actor) state.setOpenActorId(actor.id, e.code === "KeyC" ? "main" : "inventory");
          return;
        }
        if (state.selectedActionId && e.code === "KeyE") return;
        if (e.code === "KeyP") { state.setTool("ping"); return; }
      }
      if (e.key === "Escape") {
        clearOverlay();
        state.clearSelectionOrTopLayer();
        return;
      }

      // When a modal dialog is open, keep keyboard focus inside modal (do not move hero on WASD!)
      if (state.openActorId || state.shownHandout) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void state.undoLast();
        return;
      }

      const effDm = isEffectiveDm(state.me, state.viewAsPlayer);
      if (e.code === "Space" && e.shiftKey && effDm && state.encounter?.active) {
        e.preventDefault();
        void state.nextTurn();
        return;
      }

      if (e.code === "Space") {
        spaceHeld = true;
      } else if (e.code === "KeyE") {
        state.confirmInspectedAction();
      } else if (e.key.toLowerCase() === "m") {
        state.setTool("ruler");
      } else if (e.key.toLowerCase() === "v") {
        state.setTool("select");
      } else if (e.key.toLowerCase() === "p") {
        state.setTool("ping");
      } else if (state.activeHeroTokenId && state.activeScene) {
        let dx = 0;
        let dy = 0;
        const k = e.key.toLowerCase();
        if (k === "w" || e.key === "ArrowUp") dy = -1;
        else if (k === "s" || e.key === "ArrowDown") dy = 1;
        else if (k === "a" || e.key === "ArrowLeft") dx = -1;
        else if (k === "d" || e.key === "ArrowRight") dx = 1;
        if (dx !== 0 || dy !== 0) {
          e.preventDefault();
          const heroTok = state.tokens.find((t) => t.id === state.activeHeroTokenId);
          if (!heroTok || !canControlToken(heroTok, state.me, state.viewAsPlayer)) return;
          void state.moveToken(
            heroTok.id,
            heroTok.x + dx * state.activeScene.gridSize,
            heroTok.y + dy * state.activeScene.gridSize,
            true
          );
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeld = false;
    };

    const onPointerDown = (e: PointerEvent) => {
      const world = worldRef.current;
      if (!world) return;
      const state = useVttStore.getState();
      const scene = state.activeScene;
      const pt = getWorldPoint(e.clientX, e.clientY);
      const effDm = isEffectiveDm(state.me, state.viewAsPlayer);

      if (e.button === 1 || (e.button === 0 && spaceHeld)) {
        isPanning = true;
        panStart = { x: e.clientX, y: e.clientY, worldX: world.x, worldY: world.y };
        el.style.cursor = "grabbing";
        el.setPointerCapture(e.pointerId);
        return;
      }

      if (e.button === 2) {
        if (effDm && (state.tool === "wall" || state.tool === "door")) {
          const hitWall = findWallAt(pt, state.walls);
          if (hitWall) {
            void state.deleteWall(hitWall.id);
            return;
          }
        }
        if (e.shiftKey && effDm) {
          state.pullCamera(pt.x, pt.y);
        } else {
          state.pingCamera(pt.x, pt.y);
        }
        return;
      }

      if (e.button !== 0 || !scene) return;

      if (state.tool === "ping") {
        state.pingCamera(pt.x, pt.y);
        return;
      }

      if (state.tool === "ruler") {
        rulerStart = pt;
        drawRuler(pt);
        return;
      }

      if (effDm && (state.tool === "wall" || state.tool === "door")) {
        shapeStart = e.altKey
          ? pt
          : snapToGridCorner(pt.x, pt.y, scene.gridSize, scene.gridOffsetX, scene.gridOffsetY);
        el.setPointerCapture(e.pointerId);
        return;
      }

      if (
        state.tool === "template" ||
        (effDm && (state.tool === "fogReveal" || state.tool === "fogHide" || state.tool === "calibrate"))
      ) {
        shapeStart = pt;
        el.setPointerCapture(e.pointerId);
        return;
      }

      if (state.tool === "draw") {
        freehandPoints = [pt];
        el.setPointerCapture(e.pointerId);
        return;
      }

      // Smart default Camera ("pan") & Select ("select") token / door interaction
      const visibleTokens = state.tokens.filter((t) => effDm || !t.hidden);
      const hitToken = [...visibleTokens].reverse().find((t) => {
        const halfW = (t.widthCells * scene.gridSize) / 2;
        const halfH = (t.heightCells * scene.gridSize) / 2;
        return Math.abs(pt.x - t.x) <= halfW && Math.abs(pt.y - t.y) <= halfH;
      });
      if (isOpening(state) && state.selectedActionId) {
        const { active } = openingCommands(state);
        if (active && hitToken && hitToken.controlledByUserIds.length === 0 &&
          !state.actors.some(a => a.id === hitToken.actorId && a.kind === "pc")) {
          useOpeningSlot(state, active.key, hitToken.id);
        }
        return;
      }
      const hitDoor = !hitToken ? findDoorAt(pt, state.walls, effDm) : null;
      const hitDemoObject =
        !hitToken && !hitDoor
          ? state.demoObjects.find((o) => Math.hypot(pt.x - o.x, pt.y - o.y) <= scene.gridSize * 0.42) ?? null
          : null;

      if (state.tool === "pan") {
        // Pressing on a controllable token directly selects & drags that hero/token
        if (hitToken && canControlToken(hitToken, state.me, state.viewAsPlayer)) {
          resolveTokenSelection(hitToken);
          draggingToken = {
            id: hitToken.id,
            offsetX: pt.x - hitToken.x,
            offsetY: pt.y - hitToken.y,
            startX: hitToken.x,
            startY: hitToken.y,
            lastPreviewAt: 0,
          };
          rulerStart = { x: hitToken.x, y: hitToken.y };
          el.style.cursor = "grabbing";
          el.setPointerCapture(e.pointerId);
          return;
        }

        // Pressing on empty floor, enemy token, or door: drag > 5px pans camera, short click selects/inspects,
        // holding >= 400ms on empty floor triggers Ping!
        clearSmartCandidate();
        const startPt = { x: pt.x, y: pt.y };
        let holdTimer: number | null = null;
        if (!hitToken && !hitDoor && !hitDemoObject) {
          holdTimer = window.setTimeout(() => {
            if (!smartPanCandidate || smartPanCandidate.moved || smartPanCandidate.pingFired) return;
            smartPanCandidate.pingFired = true;
            smartPanCandidate.holdTimer = null;
            overlayLayerRef.current?.clear();
            useVttStore.getState().pingCamera(startPt.x, startPt.y);
          }, 400);
        }
        smartPanCandidate = {
          pointerId: e.pointerId,
          clientX: e.clientX,
          clientY: e.clientY,
          startPt,
          worldX: world.x,
          worldY: world.y,
          hitToken: hitToken ?? null,
          hitDoor: hitDoor ?? null,
          hitDemoObject,
          moved: false,
          pingFired: false,
          holdTimer,
          holdStartAt: performance.now(),
        };
        el.setPointerCapture(e.pointerId);
        return;
      }

      if (!hitToken && hitDoor) {
        resolveDoorSelection(hitDoor, e);
        return;
      }

      if (!hitToken && !hitDoor && hitDemoObject) {
        resolveDemoObjectSelection(hitDemoObject, e);
        return;
      }

      if (hitToken) {
        const controllable = resolveTokenSelection(hitToken);
        if (controllable) {
          draggingToken = {
            id: hitToken.id,
            offsetX: pt.x - hitToken.x,
            offsetY: pt.y - hitToken.y,
            startX: hitToken.x,
            startY: hitToken.y,
            lastPreviewAt: 0,
          };
          rulerStart = { x: hitToken.x, y: hitToken.y };
          el.setPointerCapture(e.pointerId);
        }
      } else {
        state.setInspectedEntity(null);
        state.setTargetTokenId(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const world = worldRef.current;
      if (!world) return;

      if (isPanning) {
        world.x = panStart.worldX + (e.clientX - panStart.x);
        world.y = panStart.worldY + (e.clientY - panStart.y);
        renderFogAndLighting();
        syncDomAnchor();
        return;
      }

      if (smartPanCandidate) {
        const distPx = Math.hypot(
          e.clientX - smartPanCandidate.clientX,
          e.clientY - smartPanCandidate.clientY
        );
        if (!smartPanCandidate.moved && distPx > 5) {
          if (smartPanCandidate.holdTimer) {
            window.clearTimeout(smartPanCandidate.holdTimer);
            smartPanCandidate.holdTimer = null;
          }
          overlayLayerRef.current?.clear();
          smartPanCandidate.moved = true;
        }
        if (smartPanCandidate.moved && !smartPanCandidate.pingFired) {
          world.x = smartPanCandidate.worldX + (e.clientX - smartPanCandidate.clientX);
          world.y = smartPanCandidate.worldY + (e.clientY - smartPanCandidate.clientY);
          el.style.cursor = "grabbing";
          renderFogAndLighting();
          syncDomAnchor();
          return;
        }
      }

      const pt = getWorldPoint(e.clientX, e.clientY);
      const state = useVttStore.getState();
      const scene = state.activeScene;
      const overlay = overlayLayerRef.current;
      const effDm = isEffectiveDm(state.me, state.viewAsPlayer);

      if (scene && (state.tool === "select" || state.tool === "pan") && !draggingToken) {
        const visibleTokens = state.tokens.filter((t) => effDm || !t.hidden);
        const hitTok = [...visibleTokens].reverse().find((t) => {
          const halfW = (t.widthCells * scene.gridSize) / 2;
          const halfH = (t.heightCells * scene.gridSize) / 2;
          return Math.abs(pt.x - t.x) <= halfW && Math.abs(pt.y - t.y) <= halfH;
        });
        if (isOpening(state) && state.openingHighlight !== (hitTok?.id ?? null)) {
          useVttStore.setState({ openingHighlight: hitTok?.id ?? null });
        }
        if (hitTok && !effDm) {
          const linkedActor = hitTok.actorId
            ? state.actors.find((a) => a.id === hitTok.actorId)
            : null;
          const isFriendly = linkedActor?.kind === "pc" || hitTok.controlledByUserIds.length > 0;
          const nextHoverId = !isFriendly ? hitTok.id : null;
          if (state.hoveredTargetTokenId !== nextHoverId) {
            state.setHoveredTargetTokenId(nextHoverId);
          }
        } else if (state.hoveredTargetTokenId !== null) {
          state.setHoveredTargetTokenId(null);
        }
      } else if (state.hoveredTargetTokenId !== null) {
        state.setHoveredTargetTokenId(null);
      }

      if (scene && hoverLayerRef.current) {
        const col = Math.floor((pt.x - scene.gridOffsetX) / scene.gridSize);
        const row = Math.floor((pt.y - scene.gridOffsetY) / scene.gridSize);
        const inside = pt.x >= 0 && pt.y >= 0 && pt.x <= scene.width && pt.y <= scene.height;
        const hg = hoverLayerRef.current;
        hg.clear();
        if (inside && (state.tool === "select" || state.tool === "pan")) {
          hg.rect(
            scene.gridOffsetX + col * scene.gridSize,
            scene.gridOffsetY + row * scene.gridSize,
            scene.gridSize,
            scene.gridSize
          ).fill({ color: 0xd9a441, alpha: 0.08 });
          hg.rect(
            scene.gridOffsetX + col * scene.gridSize,
            scene.gridOffsetY + row * scene.gridSize,
            scene.gridSize,
            scene.gridSize
          ).stroke({ color: 0xd9a441, width: 1.5, alpha: 0.35 });

          const hDoor = findDoorAt(pt, state.walls, effDm);
          if (hDoor) {
            el.style.cursor = "pointer";
            if (hoveredWallIdRef.current !== hDoor.id && wallLayerRef.current) {
              hoveredWallIdRef.current = hDoor.id;
              drawWallsLayer(wallLayerRef.current, state.walls, {
                isDm: effDm,
                editingWalls: false,
                lightingEnabled: Boolean(scene.lightingEnabled),
                hoveredWallId: hDoor.id,
              });
            }
          } else {
            const overToken = state.tokens.some((t) => {
              if (!effDm && t.hidden) return false;
              const halfW = (t.widthCells * scene.gridSize) / 2;
              const halfH = (t.heightCells * scene.gridSize) / 2;
              return Math.abs(pt.x - t.x) <= halfW && Math.abs(pt.y - t.y) <= halfH;
            });
            el.style.cursor = overToken ? "pointer" : "";
            if (hoveredWallIdRef.current !== null && wallLayerRef.current) {
              hoveredWallIdRef.current = null;
              drawWallsLayer(wallLayerRef.current, state.walls, {
                isDm: effDm,
                editingWalls: false,
                lightingEnabled: Boolean(scene.lightingEnabled),
                hoveredWallId: null,
              });
            }
          }
        } else if (effDm && (state.tool === "wall" || state.tool === "door")) {
          const hw = findWallAt(pt, state.walls);
          const nextId = hw?.id ?? null;
          if (hoveredWallIdRef.current !== nextId && wallLayerRef.current && scene) {
            hoveredWallIdRef.current = nextId;
            drawWallsLayer(wallLayerRef.current, state.walls, {
              isDm: true,
              editingWalls: true,
              lightingEnabled: Boolean(scene.lightingEnabled),
              hoveredWallId: nextId,
            });
          }
          el.style.cursor = "";
        } else {
          el.style.cursor = "";
        }
        const prev = state.hoverCell;
        if (!prev || prev.col !== col || prev.row !== row) {
          state.setHoverCell(inside ? { col, row } : null);
        }
      }

      if (state.tool === "ruler" && rulerStart) {
        drawRuler(pt);
        return;
      }

      if (effDm && (state.tool === "wall" || state.tool === "door") && shapeStart && scene && overlay) {
        const end = e.altKey
          ? pt
          : snapToGridCorner(pt.x, pt.y, scene.gridSize, scene.gridOffsetX, scene.gridOffsetY);
        drawWallsLayer(
          overlay,
          [
            {
              id: "__preview__",
              sceneId: scene.id,
              x1: shapeStart.x,
              y1: shapeStart.y,
              x2: end.x,
              y2: end.y,
              kind: state.tool,
              doorState: state.tool === "door" ? "closed" : null,
              blocksLight: true,
              blocksSight: true,
              blocksMovement: true,
            },
          ],
          { isDm: true, editingWalls: true, lightingEnabled: false, hoveredWallId: null }
        );
        return;
      }

      if (effDm && (state.tool === "fogReveal" || state.tool === "fogHide" || state.tool === "calibrate") && shapeStart && overlay) {
        const rx = Math.min(shapeStart.x, pt.x);
        const ry = Math.min(shapeStart.y, pt.y);
        const rw = Math.abs(pt.x - shapeStart.x);
        const rh = Math.abs(pt.y - shapeStart.y);
        overlay.clear();
        const c = state.tool === "fogReveal" ? 0x22c55e : state.tool === "calibrate" ? 0x38bdf8 : 0xef4444;
        overlay.rect(rx, ry, rw, rh).fill({ color: c, alpha: 0.25 });
        overlay.rect(rx, ry, rw, rh).stroke({ color: c, width: 2 });
        return;
      }

      if (state.tool === "template" && shapeStart && scene && overlay) {
        const colorNum = parseHexColor(state.drawColor, 0xf97316);
        overlay.clear();
        if (state.templateKind === "circle") {
          const r = Math.hypot(pt.x - shapeStart.x, pt.y - shapeStart.y);
          drawShape(overlay, "circle", { x: shapeStart.x, y: shapeStart.y, radius: r }, colorNum, 0.25);
          if (rulerTextRef.current) {
            rulerTextRef.current.text = formatSceneDistance(Math.round((r / scene.gridSize) * scene.cellDistance), scene);
            rulerTextRef.current.position.set(pt.x, pt.y - 16);
            rulerTextRef.current.visible = true;
          }
        } else if (state.templateKind === "cube") {
          const size = Math.max(Math.abs(pt.x - shapeStart.x), Math.abs(pt.y - shapeStart.y));
          const x = pt.x >= shapeStart.x ? shapeStart.x : shapeStart.x - size;
          const y = pt.y >= shapeStart.y ? shapeStart.y : shapeStart.y - size;
          drawShape(overlay, "cube", { x, y, width: size, height: size }, colorNum, 0.25);
          if (rulerTextRef.current) {
            rulerTextRef.current.text = formatSceneDistance(Math.round((size / scene.gridSize) * scene.cellDistance), scene);
            rulerTextRef.current.position.set(x + size / 2, y - 16);
            rulerTextRef.current.visible = true;
          }
        } else if (state.templateKind === "cone") {
          drawShape(overlay, "cone", { x1: shapeStart.x, y1: shapeStart.y, x2: pt.x, y2: pt.y }, colorNum, 0.25);
          const len = Math.hypot(pt.x - shapeStart.x, pt.y - shapeStart.y);
          if (rulerTextRef.current) {
            rulerTextRef.current.text = formatSceneDistance(Math.round((len / scene.gridSize) * scene.cellDistance), scene);
            rulerTextRef.current.position.set(pt.x, pt.y - 16);
            rulerTextRef.current.visible = true;
          }
        } else if (state.templateKind === "line") {
          drawShape(overlay, "line", { x1: shapeStart.x, y1: shapeStart.y, x2: pt.x, y2: pt.y, width: scene.gridSize * 0.8 }, colorNum, 0.25);
        }
        return;
      }

      if (state.tool === "draw" && freehandPoints.length > 0 && overlay) {
        freehandPoints.push(pt);
        overlay.clear();
        drawShape(overlay, "freehand", { points: freehandPoints }, parseHexColor(state.drawColor, 0xf97316), 0.9);
        return;
      }

      if (draggingToken) {
        const nx = pt.x - draggingToken.offsetX;
        const ny = pt.y - draggingToken.offsetY;
        const now = performance.now();
        if (now - draggingToken.lastPreviewAt > 40) {
          draggingToken.lastPreviewAt = now;
          state.previewMoveToken(draggingToken.id, nx, ny);
        }
        const tokNode = tokenLayerRef.current?.getChildByLabel(draggingToken.id);
        if (tokNode) {
          tokNode.position.set(nx, ny);
        }
        drawRuler({ x: nx, y: ny });
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isPanning) {
        isPanning = false;
        el.style.cursor = "";
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }

      if (smartPanCandidate) {
        const c = smartPanCandidate;
        clearSmartCandidate();
        overlayLayerRef.current?.clear();
        el.style.cursor = "";
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (c.moved || c.pingFired) {
          return;
        }
        // Short click without dragging -> resolve selection / inspection / step in combat
        const curState = useVttStore.getState();
        const curEffDm = isEffectiveDm(curState.me, curState.viewAsPlayer);
        if (c.hitDoor) {
          resolveDoorSelection(c.hitDoor, e);
        } else if (c.hitDemoObject) {
          resolveDemoObjectSelection(c.hitDemoObject, e);
        } else if (c.hitToken) {
          resolveTokenSelection(c.hitToken, e.detail >= 2);
        } else if (
          curState.targetTokenId ||
          (curState.inspectedEntity && curState.inspectedEntity.kind !== "token")
        ) {
          curState.setInspectedEntity(null);
          curState.setTargetTokenId(null);
        } else if (
          !curEffDm &&
          curState.encounter?.active &&
          curState.activeHeroTokenId &&
          curState.activeScene
        ) {
          const encView = getVisibleEncounterState(curState.encounter);
          const heroTok = curState.tokens.find((t) => t.id === curState.activeHeroTokenId);
          if (heroTok && encView.activeTokenId === heroTok.id) {
            const snapped = snapPointToGrid(
              c.startPt.x,
              c.startPt.y,
              curState.activeScene.gridSize,
              curState.activeScene.gridOffsetX,
              curState.activeScene.gridOffsetY
            );
            const insideScene =
              snapped.x >= 0 &&
              snapped.y >= 0 &&
              snapped.x <= curState.activeScene.width &&
              snapped.y <= curState.activeScene.height;
            const occupied = curState.tokens.some(
              (t) =>
                (!t.hidden || curEffDm) &&
                Math.hypot(t.x - snapped.x, t.y - snapped.y) < curState.activeScene!.gridSize * 0.45
            );
            if (insideScene && !occupied && Math.hypot(snapped.x - heroTok.x, snapped.y - heroTok.y) > 4) {
              const diagRule = curState.campaign?.settings.diagonalRule ?? "5-5-5";
              const stepDist = measureDistanceBetweenPoints(
                heroTok,
                snapped,
                curState.activeScene,
                diagRule
              );
              const actor = heroTok.actorId
                ? curState.actors.find((a) => a.id === heroTok.actorId)
                : null;
              const speed = actor?.stats.speed ?? 30;
              const used = curState.encounter.active ? heroTok.moveUsedCells * curState.activeScene.cellDistance : 0;
              if (used + stepDist <= speed) {
                void curState.moveToken(heroTok.id, snapped.x, snapped.y, true);
              }
            }
          }
        } else {
          curState.setInspectedEntity(null);
          curState.setTargetTokenId(null);
        }
        return;
      }

      const state = useVttStore.getState();
      const scene = state.activeScene;
      const pt = getWorldPoint(e.clientX, e.clientY);
      const effDm = isEffectiveDm(state.me, state.viewAsPlayer);

      if (state.tool === "ruler") {
        clearOverlay();
        return;
      }

      if (effDm && (state.tool === "wall" || state.tool === "door") && shapeStart && scene) {
        const end = e.altKey
          ? pt
          : snapToGridCorner(pt.x, pt.y, scene.gridSize, scene.gridOffsetX, scene.gridOffsetY);
        const start = shapeStart;
        clearOverlay();
        if (Math.hypot(end.x - start.x, end.y - start.y) >= 10) {
          void state.upsertWall({
            x1: start.x,
            y1: start.y,
            x2: end.x,
            y2: end.y,
            kind: state.tool,
            doorState: state.tool === "door" ? "closed" : null,
          });
        }
        return;
      }

      if (effDm && state.tool === "calibrate" && shapeStart && scene) {
        const rx = Math.min(shapeStart.x, pt.x);
        const ry = Math.min(shapeStart.y, pt.y);
        const rw = Math.abs(pt.x - shapeStart.x);
        const rh = Math.abs(pt.y - shapeStart.y);
        clearOverlay();
        const cell = Math.max(16, Math.round((rw + rh) / 2));
        if (cell >= 16) {
          void state.updateScene({
            id: scene.id,
            gridSize: cell,
            gridOffsetX: Math.round(((rx % cell) + cell) % cell),
            gridOffsetY: Math.round(((ry % cell) + cell) % cell),
          });
          state.showToast("info", `Сетка откалибрована: ${cell}px`);
          state.setTool("pan");
        }
        return;
      }

      if (effDm && (state.tool === "fogReveal" || state.tool === "fogHide") && shapeStart) {
        const rx = Math.min(shapeStart.x, pt.x);
        const ry = Math.min(shapeStart.y, pt.y);
        const rw = Math.abs(pt.x - shapeStart.x);
        const rh = Math.abs(pt.y - shapeStart.y);
        const mode = state.tool === "fogReveal" ? "reveal" : "hide";
        clearOverlay();
        if (rw >= 10 && rh >= 10) {
          void state.addFogStroke(mode, rx, ry, rw, rh);
        }
        return;
      }

      if (state.tool === "template" && shapeStart && scene) {
        const start = shapeStart;
        clearOverlay();
        let data: Record<string, unknown> = {};
        if (state.templateKind === "circle") {
          const r = Math.hypot(pt.x - start.x, pt.y - start.y);
          if (r < 12) return;
          data = { x: start.x, y: start.y, radius: r };
        } else if (state.templateKind === "cube") {
          const size = Math.max(Math.abs(pt.x - start.x), Math.abs(pt.y - start.y));
          if (size < 12) return;
          data = {
            x: pt.x >= start.x ? start.x : start.x - size,
            y: pt.y >= start.y ? start.y : start.y - size,
            width: size,
            height: size,
          };
        } else if (state.templateKind === "cone") {
          if (Math.hypot(pt.x - start.x, pt.y - start.y) < 12) return;
          data = { x1: start.x, y1: start.y, x2: pt.x, y2: pt.y };
        } else {
          if (Math.hypot(pt.x - start.x, pt.y - start.y) < 12) return;
          data = { x1: start.x, y1: start.y, x2: pt.x, y2: pt.y, width: scene.gridSize * 0.8 };
        }
        void state.createDrawing({ layer: "templates", kind: state.templateKind, data });
        return;
      }

      if (state.tool === "draw" && freehandPoints.length > 1) {
        const pts = freehandPoints.slice(0, 400);
        clearOverlay();
        void state.createDrawing({ layer: "drawings", kind: "freehand", data: { points: pts }, fillAlpha: 0 });
        return;
      }

      if (draggingToken) {
        const finalX = pt.x - draggingToken.offsetX;
        const finalY = pt.y - draggingToken.offsetY;
        const snap = !e.altKey;
        const moved = Math.hypot(finalX - draggingToken.startX, finalY - draggingToken.startY) > 4;
        const id = draggingToken.id;
        draggingToken = null;
        el.style.cursor = "";
        clearOverlay();
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        if (moved) {
          void state.moveToken(id, finalX, finalY, snap);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const world = worldRef.current;
      if (!world) return;
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const worldX = (mx - world.x) / world.scale.x;
      const worldY = (my - world.y) / world.scale.y;

      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextScale = Math.min(3.5, Math.max(0.2, world.scale.x * factor));

      world.scale.set(nextScale);
      world.x = mx - worldX * nextScale;
      world.y = my - worldY * nextScale;
      useVttStore.getState().setZoomPercent(Math.round(nextScale * 100));
      renderFogAndLighting();
      syncDomAnchor();
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    let resizeObserver: ResizeObserver | null = null;

    (async () => {
      await app.init({
        resizeTo: el,
        background: 0x070b14,
        antialias: true,
        autoDensity: true,
        resolution: window.devicePixelRatio || 1,
      });

      if (destroyed) {
        app.destroy(true);
        return;
      }

      el.appendChild(app.canvas);

      const world = new Container();
      const bgLayer = new Container();
      const gridLayer = new Graphics();
      const hoverLayer = new Graphics();
      const guideLayer = new Container();
      const guideGfx = new Graphics();
      guideLayer.addChild(guideGfx);
      const drawingLayer = new Graphics();
      const tokenLayer = new Container();
      const wallLayer = new Graphics();
      const overlayLayer = new Graphics();
      const pingLayer = new Graphics();
      const weatherLayer = new Graphics();
      const rulerText = new Text({
        text: "",
        style: {
          fontSize: 16,
          fontWeight: "bold",
          fill: 0xfef3c7,
          stroke: { color: 0x0f172a, width: 4 },
        },
      });
      rulerText.anchor.set(0.5);
      rulerText.visible = false;

      world.addChild(
        bgLayer,
        gridLayer,
        hoverLayer,
        guideLayer,
        drawingLayer,
        tokenLayer,
        wallLayer,
        overlayLayer,
        weatherLayer,
        pingLayer,
        rulerText
      );
      app.stage.addChild(world);

      appRef.current = app;
      worldRef.current = world;
      bgLayerRef.current = bgLayer;
      gridLayerRef.current = gridLayer;
      hoverLayerRef.current = hoverLayer;
      guideLayerRef.current = guideLayer;
      guideGfxRef.current = guideGfx;
      drawingLayerRef.current = drawingLayer;
      tokenLayerRef.current = tokenLayer;
      wallLayerRef.current = wallLayer;
      overlayLayerRef.current = overlayLayer;
      weatherLayerRef.current = weatherLayer;
      pingLayerRef.current = pingLayer;
      rulerTextRef.current = rulerText;

      const initRect = el.getBoundingClientRect();
      lastSizeRef.current = { width: initRect.width, height: initRect.height };

      // Preserve world center & scale whenever side panels collapse/expand or window resizes
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !worldRef.current) return;
        const { width, height } = entry.contentRect;
        if (width < 10 || height < 10) return;
        const prev = lastSizeRef.current;
        if (prev && (Math.abs(prev.width - width) > 0.5 || Math.abs(prev.height - height) > 0.5)) {
          if (cameraInitializedForSceneRef.current) {
            worldRef.current.x += (width - prev.width) / 2;
            worldRef.current.y += (height - prev.height) / 2;
          }
          app.renderer.resize(width, height);
          renderFogAndLighting();
          syncDomAnchor();
        }
        lastSizeRef.current = { width, height };
      });
      resizeObserver.observe(el);

      const particles = Array.from({ length: 120 }, () => ({
        x: Math.random() * 2400,
        y: Math.random() * 1600,
        speed: 0.7 + Math.random() * 1.4,
        size: 1.5 + Math.random() * 3,
      }));

      app.ticker.add((ticker) => {
        const dt = ticker.deltaTime;
        const g = pingLayerRef.current;
        const wg = weatherLayerRef.current;
        const overlay = overlayLayerRef.current;
        const state = useVttStore.getState();
        const scene = state.activeScene;

        // Draw subtle charging ring when holding LMB on empty floor for Ping
        if (
          overlay &&
          smartPanCandidate &&
          !smartPanCandidate.moved &&
          !smartPanCandidate.pingFired &&
          !smartPanCandidate.hitToken &&
          !smartPanCandidate.hitDoor
        ) {
          const elapsed = performance.now() - smartPanCandidate.holdStartAt;
          if (elapsed > 110) {
            const pct = Math.min(1, (elapsed - 110) / 290);
            const { x, y } = smartPanCandidate.startPt;
            overlay.clear();
            overlay.circle(x, y, 22).stroke({ color: 0xfbbf24, width: 2, alpha: 0.28 });
            overlay
              .moveTo(x, y - 22)
              .arc(x, y, 22, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2)
              .stroke({ color: 0xfbbf24, width: 3.5, alpha: 0.95 });
          }
        }

        if (wg && scene) {
          wg.clear();
          const wType = scene.weather;
          if (wType && wType !== "none") {
            for (const p of particles) {
              if (wType === "rain") {
                p.x -= 2.5 * p.speed * dt;
                p.y += 14 * p.speed * dt;
                if (p.y > scene.height) { p.y = 0; p.x = Math.random() * scene.width; }
                if (p.x < 0) p.x = scene.width;
                wg.moveTo(p.x, p.y).lineTo(p.x - 4, p.y + 18).stroke({ color: 0x93c5fd, width: 1.4, alpha: 0.45 });
              } else if (wType === "snow") {
                p.x += Math.sin((Date.now() * 0.001) + p.speed) * 0.8 * dt;
                p.y += 1.6 * p.speed * dt;
                if (p.y > scene.height) { p.y = 0; p.x = Math.random() * scene.width; }
                wg.circle(p.x, p.y, p.size).fill({ color: 0xf8fafc, alpha: 0.55 });
              } else if (wType === "embers") {
                p.x += Math.sin((Date.now() * 0.002) + p.size) * 1.0 * dt;
                p.y -= 2.2 * p.speed * dt;
                if (p.y < 0) { p.y = scene.height; p.x = Math.random() * scene.width; }
                wg.circle(p.x, p.y, p.size * 0.85).fill({ color: 0xfb923c, alpha: 0.7 });
              } else if (wType === "fog") {
                p.x += 0.35 * p.speed * dt;
                if (p.x > scene.width) p.x = 0;
                wg.circle(p.x, p.y % scene.height, 45 + p.size * 18).fill({ color: 0xcbd5e1, alpha: 0.04 });
              }
            }
          }
        }

        if (!g) return;
        g.clear();
        const now = Date.now();
        for (const p of state.pings) {
          if (p.sceneId !== state.activeScene?.id) continue;
          const age = (now - p.createdAt) / 2000;
          if (age >= 1) continue;
          const color = parseHexColor(p.color, 0xfbbf24);
          const r1 = 16 + age * 110;
          const r2 = 6 + ((age + 0.3) % 1) * 70;
          g.circle(p.x, p.y, r1).stroke({ color, width: 4, alpha: Math.max(0, 1 - age) });
          g.circle(p.x, p.y, r2).stroke({ color, width: 2, alpha: Math.max(0, 0.7 - age * 0.7) });
        }
      });

      el.addEventListener("pointerdown", onPointerDown);
      el.addEventListener("pointermove", onPointerMove);
      el.addEventListener("pointerup", onPointerUp);
      el.addEventListener("pointercancel", onPointerUp);
      el.addEventListener("wheel", onWheel, { passive: false });
      el.addEventListener("contextmenu", onContextMenu);
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      setCanvasReady(true);
    })();

    return () => {
      destroyed = true;
      clearSmartCandidate();
      resizeObserver?.disconnect();
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointermove", onPointerMove);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerUp);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      appRef.current?.destroy(true);
      appRef.current = null;
    };
  }, []);

  // Handle camera pull / local focus
  useEffect(() => {
    if (!pullRequest || !containerRef.current || !worldRef.current) return;
    if (pullRequest.sceneId !== activeScene?.id) return;
    const rect = containerRef.current.getBoundingClientRect();
    const world = worldRef.current;
    world.x = rect.width / 2 - pullRequest.x * world.scale.x;
    world.y = rect.height / 2 - pullRequest.y * world.scale.y;
    renderFogAndLighting();
    syncDomAnchor();
  }, [pullRequest, activeScene?.id]);

  // Handle recenter camera button
  useEffect(() => {
    if (!recenterNonce || !containerRef.current || !worldRef.current || !activeScene) return;
    const rect = containerRef.current.getBoundingClientRect();
    const world = worldRef.current;
    const forceSceneBg =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("bg") === "scene";
    const fit = forceSceneBg
      ? {
          scale: Math.max(rect.width / activeScene.width, rect.height / activeScene.height),
          x:
            rect.width / 2 -
            (activeScene.width / 2) *
              Math.max(rect.width / activeScene.width, rect.height / activeScene.height),
          y:
            rect.height / 2 -
            (activeScene.height / 2) *
              Math.max(rect.width / activeScene.width, rect.height / activeScene.height),
        }
      : computeAutoFitView(rect, activeScene, 1480, 940, 1020, 700);
    world.scale.set(fit.scale);
    world.x = fit.x;
    world.y = fit.y;
    useVttStore.getState().setZoomPercent(Math.round(fit.scale * 100));
    renderFogAndLighting();
    syncDomAnchor();
  }, [recenterNonce, activeScene]);

  // Render scene background + grid
  useEffect(() => {
    const bgLayer = bgLayerRef.current;
    const gridLayer = gridLayerRef.current;
    const world = worldRef.current;
    const el = containerRef.current;
    if (!canvasReady || !bgLayer || !gridLayer || !activeScene) return;

    bgLayer.removeChildren();
    gridLayer.clear();

    let cancelled = false;
    const forceSceneBg =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("bg") === "scene";
    const bgUrl = forceSceneBg ? "/maps/outpost-ref.png" : activeScene.backgroundUrl;

    if (bgUrl) {
      const frame = new Graphics();
      frame.rect(0, 0, activeScene.width, activeScene.height).fill({ color: 0x0f172a });
      frame.rect(0, 0, activeScene.width, activeScene.height).stroke({ color: 0x334155, width: 2 });
      bgLayer.addChild(frame);

      const url = bgUrl;
      const isVideo = !forceSceneBg && Boolean(activeScene.backgroundMimeType?.startsWith("video/"));
      if (isVideo) {
        const video = document.createElement("video");
        video.src = url;
        video.loop = true;
        video.muted = true;
        video.autoplay = true;
        video.playsInline = true;
        void video.play().catch(() => {});
        const tex = Texture.from(video);
        const sprite = new Sprite(tex);
        sprite.width = activeScene.width;
        sprite.height = activeScene.height;
        bgLayer.addChild(sprite);
      } else {
        void loadImageTexture(url)
          .then((tex) => {
            if (cancelled || !bgLayerRef.current) return;
            const curForceSceneBg =
              typeof window !== "undefined" &&
              new URLSearchParams(window.location.search).get("bg") === "scene";
            const expectedUrl = curForceSceneBg
              ? "/maps/outpost-ref.png"
              : useVttStore.getState().activeScene?.backgroundUrl;
            if (expectedUrl !== url) return;
            bgLayerRef.current.removeChildren();
            const sprite = new Sprite(tex);
            if (curForceSceneBg && tex.width > 0 && tex.height > 0) {
              const fitCover = Math.max(
                activeScene.width / tex.width,
                activeScene.height / tex.height
              );
              sprite.width = tex.width * fitCover;
              sprite.height = tex.height * fitCover;
              sprite.x = (activeScene.width - sprite.width) / 2;
              sprite.y = (activeScene.height - sprite.height) / 2;
            } else {
              sprite.width = activeScene.width;
              sprite.height = activeScene.height;
            }
            bgLayerRef.current.addChild(sprite);
          })
          .catch((err) => {
            if (!cancelled) {
              console.error(err);
              useVttStore.getState().showToast("error", "Не удалось загрузить изображение карты");
            }
          });
      }
    } else {
      const preset = inferPresetFromSceneName(activeScene.name);
      const mapCanvas = generatePresetMapCanvas(
        preset,
        activeScene.width,
        activeScene.height,
        activeScene.gridSize
      );
      const tex = Texture.from(mapCanvas);
      const sprite = new Sprite(tex);
      bgLayer.addChild(sprite);
    }

    const { gridSize, gridOffsetX, gridOffsetY, gridColor, gridOpacity, width, height } = activeScene;
    const colorNum = parseHexColor(gridColor, 0xcbd5e1);
    for (let x = gridOffsetX; x <= width; x += gridSize) {
      if (x < 0) continue;
      gridLayer.moveTo(x, 0).lineTo(x, height);
    }
    for (let y = gridOffsetY; y <= height; y += gridSize) {
      if (y < 0) continue;
      gridLayer.moveTo(0, y).lineTo(width, y);
    }
    if (!forceSceneBg) {
      gridLayer.stroke({
        color: colorNum,
        width: 1,
        alpha: gridOpacity,
      });
    }

    if (world && el && cameraInitializedForSceneRef.current !== activeScene.id) {
      cameraInitializedForSceneRef.current = activeScene.id;
      const rect = el.getBoundingClientRect();
      lastSizeRef.current = { width: rect.width, height: rect.height };
      const fit = forceSceneBg
        ? {
            scale: Math.max(rect.width / activeScene.width, rect.height / activeScene.height),
            x:
              rect.width / 2 -
              (activeScene.width / 2) *
                Math.max(rect.width / activeScene.width, rect.height / activeScene.height),
            y:
              rect.height / 2 -
              (activeScene.height / 2) *
                Math.max(rect.width / activeScene.width, rect.height / activeScene.height),
          }
        : computeAutoFitView(rect, activeScene, 1120, 740, 770, 665);
      world.scale.set(fit.scale);
      world.x = fit.x;
      world.y = fit.y;
      useVttStore.getState().setZoomPercent(Math.round(fit.scale * 100));
      setCameraTick((t) => (t + 1) & 0x7fffffff);
    }

    renderFogAndLighting();

    return () => {
      cancelled = true;
    };
  }, [activeScene, canvasReady]);

  // Render drawings & spell templates
  useEffect(() => {
    const g = drawingLayerRef.current;
    if (!canvasReady || !g) return;
    g.clear();
    for (const d of drawings) {
      drawShape(g, d.kind, d.data, parseHexColor(d.color, 0xf97316), d.fillAlpha);
    }
  }, [drawings, canvasReady]);

  // Render walls & interactive doors
  useEffect(() => {
    const g = wallLayerRef.current;
    if (!canvasReady || !g) return;
    const forceSceneBg =
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("bg") === "scene";
    if (forceSceneBg) {
      g.clear();
    } else {
      const editingWalls = effectiveDm && (tool === "wall" || tool === "door");
      drawWallsLayer(g, walls, {
        isDm: effectiveDm,
        editingWalls,
        lightingEnabled: Boolean(activeScene?.lightingEnabled),
        hoveredWallId: hoveredWallIdRef.current,
      });
    }
    renderFogAndLighting();
  }, [walls, activeScene?.lightingEnabled, tool, canvasReady, effectiveDm]);

  // Render tactical guide layer: hazards (with hatch pattern), approach/attack route, group route
  useEffect(() => {
    const container = guideLayerRef.current;
    const g = guideGfxRef.current;
    if (!canvasReady || !container || !g || !activeScene) return;

    // Preserve guideGfx as child 0, clear old labels
    while (container.children.length > 1) {
      container.removeChildAt(1);
    }
    g.clear();

    // 1. Hazardous terrain zones: color + diagonal warning stripes + triangle badge (accessible without color)
    for (const hz of demoHazards) {
      g.rect(hz.x, hz.y, hz.width, hz.height).fill({ color: 0xf59e0b, alpha: 0.12 });
      g.rect(hz.x, hz.y, hz.width, hz.height).stroke({ color: 0xfbbf24, width: 2, alpha: 0.75 });
      const step = 14;
      for (let d = -hz.height; d < hz.width + hz.height; d += step) {
        const xStart = Math.max(hz.x, hz.x + d);
        const yStart = Math.max(hz.y, hz.y + Math.max(0, -d));
        const xEnd = Math.min(hz.x + hz.width, hz.x + d + hz.height);
        const yEnd = Math.min(hz.y + hz.height, hz.y + hz.height - Math.max(0, d + hz.height - hz.width));
        if (xEnd > xStart && yEnd > yStart) {
          g.moveTo(xStart, yStart).lineTo(xEnd, yEnd).stroke({
            color: 0xfbbf24,
            width: 1.5,
            alpha: 0.35,
          });
        }
      }
      addContrastPillText(container, "Масло", hz.x + hz.width / 2, hz.y + hz.height - 14, 0xfef08a, 10, 0xb45309);
    }

    // 1b. Demo world interactables (blacksmith, chest, noticeboard)
    for (const obj of demoObjects) {
      const selectedObj = inspectedEntity?.kind === "demo_object" && inspectedEntity.id === obj.id;
      const badgeColor = obj.kind === "npc" ? 0x7eb8d6 : obj.kind === "chest" ? 0xe6c48b : 0xb5a795;
      if (selectedObj) {
        g.circle(obj.x, obj.y, 26).stroke({ color: 0xffdf8d, width: 2.5, alpha: 0.95 });
      }
      g.roundRect(obj.x - 16, obj.y - 16, 32, 32, 6).fill({ color: 0x131117, alpha: 0.94 });
      g.roundRect(obj.x - 16, obj.y - 16, 32, 32, 6).stroke({
        color: selectedObj ? 0xffdf8d : badgeColor,
        width: 1.8,
      });
      if (obj.kind === "npc") {
        g.moveTo(obj.x - 6, obj.y - 4).lineTo(obj.x + 2, obj.y - 4).lineTo(obj.x + 2, obj.y + 1).lineTo(obj.x - 6, obj.y + 1).closePath().stroke({ color: badgeColor, width: 1.6 });
        g.moveTo(obj.x + 2, obj.y - 1).lineTo(obj.x + 7, obj.y + 5).stroke({ color: badgeColor, width: 1.8 });
      } else if (obj.kind === "chest") {
        g.roundRect(obj.x - 7, obj.y - 2, 14, 9, 2).stroke({ color: badgeColor, width: 1.6 });
        g.moveTo(obj.x - 4, obj.y - 2).lineTo(obj.x - 4, obj.y - 6).lineTo(obj.x + 4, obj.y - 6).lineTo(obj.x + 4, obj.y - 2).stroke({ color: badgeColor, width: 1.6 });
      } else {
        g.roundRect(obj.x - 6, obj.y - 7, 12, 14, 1.5).stroke({ color: badgeColor, width: 1.5 });
        g.moveTo(obj.x - 3, obj.y - 3).lineTo(obj.x + 3, obj.y - 3).stroke({ color: badgeColor, width: 1.4 });
        g.moveTo(obj.x - 3, obj.y + 1).lineTo(obj.x + 3, obj.y + 1).stroke({ color: badgeColor, width: 1.4 });
      }
      addContrastPillText(container, obj.name, obj.x, obj.y + 26, badgeColor, 10, badgeColor);
    }

    const hero = activeHeroTokenId ? tokens.find((t) => t.id === activeHeroTokenId) : null;
    const storeSnapshot = useVttStore.getState();
    const rule = storeSnapshot.campaign?.settings.diagonalRule ?? "5-5-5";
    const playersAllowed = storeSnapshot.campaign?.settings.playersCanOpenUnlockedDoors ?? true;

    const drawGridRoute = (waypoints: { x: number; y: number }[], dest: { x: number; y: number }, dist: number, labelPrefix: string) => {
      const half = activeScene.gridSize / 2;
      g.rect(dest.x - half + 3, dest.y - half + 3, activeScene.gridSize - 6, activeScene.gridSize - 6).fill({
        color: 0xffe09c,
        alpha: 0.14,
      });
      g.rect(dest.x - half + 3, dest.y - half + 3, activeScene.gridSize - 6, activeScene.gridSize - 6).stroke({
        color: 0xffe09c,
        width: 2,
        alpha: 0.85,
      });
      if (waypoints.length >= 2) {
        for (let i = 0; i < waypoints.length - 1; i++) {
          drawDashedLine(g, waypoints[i]!.x, waypoints[i]!.y, waypoints[i + 1]!.x, waypoints[i + 1]!.y, 0xffe09c, 3, 0.9, 8, 5);
          if (i > 0) {
            g.circle(waypoints[i]!.x, waypoints[i]!.y, 4).fill({ color: 0xffe09c, alpha: 0.8 });
          }
        }
      }
      g.circle(dest.x, dest.y, 6).fill({ color: 0xffe09c });
      g.circle(dest.x, dest.y, 6).stroke({ color: 0x0f172a, width: 2 });
      const mid = waypoints.length >= 2
        ? {
            x: waypoints[0]!.x * 0.42 + dest.x * 0.58,
            y: waypoints[0]!.y * 0.42 + dest.y * 0.58 - 18,
          }
        : { x: dest.x, y: dest.y - 18 };
      addContrastPillText(
        container,
        `${labelPrefix}${formatSceneDistance(dist, activeScene)}`,
        mid.x,
        mid.y,
        0xffe09c,
        11,
        0xd9a441
      );
    };

    // 2. Active hero -> inspected door reachable approach route
    if (hero && inspectedEntity?.kind === "door") {
      const door = walls.find((w) => w.id === inspectedEntity.id);
      if (door) {
        const doorInfo = describeDoorInteraction({
          door,
          heroToken: hero,
          scene: activeScene,
          effectiveDm,
          playersAllowed,
          diagonalRule: rule,
        });
        if (doorInfo.distanceUnits !== null && doorInfo.waypoints.length >= 2) {
          drawGridRoute(
            doorInfo.waypoints,
            doorInfo.approachDestination,
            doorInfo.distanceUnits,
            doorInfo.needsApproach ? "Подход · " : ""
          );
        }
      }
    }

    // 2b. Active hero -> inspected world object reachable approach route
    if (hero && inspectedEntity?.kind === "demo_object") {
      const obj = demoObjects.find((o) => o.id === inspectedEntity.id);
      if (obj) {
        const approach = describeObjectApproach(hero, { x: obj.x, y: obj.y }, activeScene, rule);
        if (approach.route && approach.distanceUnits !== null) {
          drawGridRoute(
            approach.route.waypoints,
            approach.route.destination,
            approach.distanceUnits,
            approach.needsApproach ? "Подход · " : ""
          );
        }
      }
    }

    // 3. Active hero -> attack target range guide
    if (hero && targetTokenId && targetTokenId !== hero.id) {
      const tgt = tokens.find((t) => t.id === targetTokenId && (effectiveDm || !t.hidden));
      if (tgt) {
        drawDashedLine(g, hero.x, hero.y, tgt.x, tgt.y, 0xf8c481, 2.8, 0.85, 7, 6);
        const dist = measureDistanceBetweenPoints(hero, tgt, activeScene, rule);
        if (!opening) addContrastPillText(
          container,
          formatSceneDistance(dist, activeScene),
          (hero.x + tgt.x) / 2,
          (hero.y + tgt.y) / 2 - 16,
          0xfef08a,
          11,
          0xb45309
        );
      }
    }

    // 4. Demo group route visualization (isolated preview data)
    if (demoGroupRoute) {
      for (const m of demoGroupRoute.members) {
        const tok = tokens.find((t) => t.name === m.name);
        if (!tok) continue;
        const tx = m.cellX * activeScene.gridSize + activeScene.gridSize / 2;
        const ty = m.cellY * activeScene.gridSize + activeScene.gridSize / 2;
        drawDashedLine(g, tok.x, tok.y, tx, ty, 0x38bdf8, 2.5, 0.85, 6, 5);
        g.circle(tx, ty, 8).stroke({ color: 0x38bdf8, width: 2.5 });
      }
    }
  }, [
    canvasReady,
    activeScene,
    tokens,
    walls,
    activeHeroTokenId,
    targetTokenId,
    inspectedEntity,
    demoHazards,
    demoObjects,
    demoGroupRoute,
    effectiveDm,
  ]);

  // Render tokens
  useEffect(() => {
    const tokenLayer = tokenLayerRef.current;
    if (!canvasReady || !tokenLayer || !activeScene) return;
    tokenLayer.removeChildren();

    const visibleTokens = tokens.filter((t) => effectiveDm || !t.hidden);

    const drawToken = (t: Token) => {
      const container = new Container();
      container.label = t.id;
      const preview = previewPositions[t.id];
      container.position.set(preview?.x ?? t.x, preview?.y ?? t.y);
      container.alpha = t.hidden ? 0.56 : 1;

      const size = Math.max(t.widthCells, t.heightCells) * activeScene.gridSize;
      const radius = size * 0.44;
      const baseColor = parseHexColor(t.color, 0x3b82f6);
      const isHero = t.id === activeHeroTokenId;
      const isTarget = t.id === targetTokenId;
      const isInspected = inspectedEntity?.kind === "token" && inspectedEntity.id === t.id;
      const isActiveTurn = Boolean(activeTurnTokenId && t.id === activeTurnTokenId);

      // Crisp tabletop grounding shadow under token pedestal
      const shadow = new Graphics();
      shadow.circle(0, 4, radius + 3).fill({ color: 0x050408, alpha: 0.52 });
      shadow.ellipse(0, 7, radius * 0.94, radius * 0.86).fill({ color: 0x000000, alpha: 0.35 });
      container.addChild(shadow);

      // Single crisp highlight ring for active turn / selected hero (no overlapping halos)
      if (isActiveTurn) {
        const turnRing = new Graphics();
        turnRing.circle(0, 0, radius + 6).stroke({ color: 0xffdf8d, width: 1.5, alpha: 0.4 });
        turnRing.circle(0, 0, radius + 4).stroke({ color: 0xffc864, width: 2.5, alpha: 0.95 });
        container.addChild(turnRing);
      } else if (isHero) {
        const heroRing = new Graphics();
        heroRing.circle(0, 0, radius + 4).stroke({ color: 0xe6c48b, width: 2, alpha: 0.9 });
        container.addChild(heroRing);
      } else if (isInspected && !isTarget) {
        const inspRing = new Graphics();
        inspRing.circle(0, 0, radius + 4).stroke({ color: 0x6bd597, width: 2, alpha: 0.85 });
        container.addChild(inspRing);
      }

      if (highlight === t.id && !isTarget) {
        const focus = new Graphics();
        drawTargetBrackets(focus, radius + 5, 0x8dceaa);
        container.addChild(focus);
      }

      // Hidden enemy dashed outline (DM only)
      if (t.hidden) {
        const hidRing = new Graphics();
        drawDashedCircle(hidRing, 0, 0, radius + 5, 0xfbbf24, 2, 0.88);
        container.addChild(hidRing);
      }

      // Attack target reticle corner brackets (clean offset clearance)
      if (isTarget) {
        const tgtG = new Graphics();
        drawTargetBrackets(tgtG, radius + 3, 0xffe09c);
        container.addChild(tgtG);
      }

      const discBg = new Graphics();
      discBg.circle(0, 0, radius).fill({ color: baseColor });
      container.addChild(discBg);

      const fallbackTxt = new Text({
        text: t.hidden ? "?" : t.name.slice(0, 2).toUpperCase(),
        style: { fontSize: Math.max(12, radius * 0.62), fontWeight: "bold", fill: 0xffffff },
      });
      fallbackTxt.anchor.set(0.5);
      container.addChild(fallbackTxt);

      const rimBezel = new Graphics();
      rimBezel.circle(0, 0, radius - 2).stroke({ color: 0x0d0a0e, width: 2, alpha: 0.85 });
      rimBezel.circle(0, 0, radius).stroke({
        color: t.hidden
          ? 0xfbbf24
          : isTarget
            ? 0xc9424f
            : isHero || isActiveTurn
              ? 0xf2c977
              : 0x8f744c,
        width: t.hidden || isTarget || isHero || isActiveTurn ? 3 : 2.5,
      });
      container.addChild(rimBezel);

      if (t.imageUrl) {
        const url = t.imageUrl;
        void loadImageTexture(url)
          .then((tex) => {
            if (container.destroyed) return;
            fallbackTxt.visible = false;
            const sprite = new Sprite(tex);
            sprite.anchor.set(0.5);
            const scale = Math.max(((radius - 2) * 2) / tex.width, ((radius - 2) * 2) / tex.height);
            sprite.scale.set(scale);
            const mask = new Graphics();
            mask.circle(0, 0, radius - 2.5).fill({ color: 0xffffff });
            sprite.mask = mask;
            const rimIdx = Math.max(0, container.getChildIndex(rimBezel));
            container.addChildAt(mask, rimIdx);
            container.addChildAt(sprite, rimIdx + 1);
          })
          .catch(() => {});
      }

      // Strict HP vs status dot (never fakes numbers if hpCurrent/hpMax are null)
      if (t.hpCurrent !== null && t.hpMax !== null && t.hpMax > 0) {
        const barW = size * 0.78;
        const barH = 7;
        const ratio = Math.max(0, Math.min(1, t.hpCurrent / t.hpMax));
        const barColor = ratio > 0.6 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444;
        const bar = new Graphics();
        bar.roundRect(-barW / 2, radius - 2, barW, barH, 3).fill({ color: 0x0f172a, alpha: 0.9 });
        bar.roundRect(-barW / 2 + 1, radius - 1, Math.max(0, (barW - 2) * ratio), barH - 2, 2).fill({
          color: barColor,
        });
        container.addChild(bar);
      } else if (t.healthStatus && !opening) {
        const dot = new Graphics();
        dot.circle(radius * 0.7, -radius * 0.7, 7).fill({
          color: STATUS_COLORS[t.healthStatus] ?? 0x94a3b8,
        });
        dot.circle(radius * 0.7, -radius * 0.7, 7).stroke({ color: 0x0f172a, width: 2 });
        container.addChild(dot);
      }

      if (t.conditions.length > 0) {
        t.conditions.slice(0, 3).forEach((condId, i) => {
          const def = DND_CONDITIONS.find((c) => c.id === condId);
          if (!def) return;
          const bx = radius * 0.52 + i * 16;
          const by = -radius * 0.88;
          const badge = new Graphics();
          badge.roundRect(bx, by, 15, 11, 3).fill({ color: parseHexColor(def.color, 0xfbbf24) });
          badge.roundRect(bx, by, 15, 11, 3).stroke({ color: 0x020617, width: 1 });
          container.addChild(badge);
          const btxt = new Text({
            text: def.short.slice(0, 2),
            style: { fontSize: 7, fontWeight: "bold", fill: 0x020617 },
          });
          btxt.anchor.set(0.5);
          btxt.position.set(bx + 7.5, by + 5.5);
          container.addChild(btxt);
        });
      }

      if (encounter?.active && previewPositions[t.id] && t.moveUsedCells > 0) {
        const moveUnits = Number((t.moveUsedCells * activeScene.cellDistance).toFixed(1));
        addContrastPillText(
          container,
          formatSceneDistance(moveUnits, activeScene),
          0,
          -radius - 15,
          0xfde68a,
          10,
          0x78350f
        );
      }

      const actor = t.actorId ? actors.find((a) => a.id === t.actorId) : null;
      const isNpcOrEnemy = !actor || actor.kind !== "pc";
      const labelColor = isHero ? 0xffe09c : t.hidden ? 0xfcd34d : isNpcOrEnemy ? 0xfecaca : 0xf8fafc;
      const baseShortName =
        t.name
          .replace(/\s*\(.*?\)\s*/g, "")
          .trim()
          .split("-")[0]
          ?.split(" ")[0] ?? "";
      const compactName = t.name.includes("Дух волка")
        ? "Дух волка"
        : t.name.includes("Скрытый лучник")
          ? "Лучник"
          : baseShortName || t.name;
      const showHiddenPrefix = t.hidden && !/скрыт|лучник/i.test(compactName);
      addContrastPillText(
        container,
        showHiddenPrefix ? `Скрыт · ${compactName}` : compactName,
        0,
        radius + 14,
        labelColor,
        11,
        isHero ? 0xa88955 : 0x3b3028
      );

      tokenLayer.addChild(container);
    };

    visibleTokens.forEach(drawToken);
    renderFogAndLighting();
  }, [
    tokens,
    actors,
    previewPositions,
    highlight,
    opening,
    activeHeroTokenId,
    targetTokenId,
    inspectedEntity,
    activeScene,
    activeTurnTokenId,
    encounter?.active,
    canvasReady,
    effectiveDm,
  ]);

  // Re-render fog when manual strokes change
  useEffect(() => {
    renderFogAndLighting();
  }, [fogStrokes, viewAsPlayer]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const state = useVttStore.getState();
    if (!isEffectiveDm(state.me, state.viewAsPlayer) || !state.activeScene) return;
    const file = e.dataTransfer.files[0];
    if (!file || !file.type.startsWith("image/")) return;

    const pt = getWorldPoint(e.clientX, e.clientY);
    const snapped = snapPointToGrid(
      pt.x,
      pt.y,
      state.activeScene.gridSize,
      state.activeScene.gridOffsetX,
      state.activeScene.gridOffsetY
    );
    const asset = await state.uploadAsset(file, "token");
    if (!asset) return;
    const baseName = file.name.replace(/\.[^.]+$/, "").slice(0, 32) || "Токен";
    await state.createToken({
      name: baseName,
      x: snapped.x,
      y: snapped.y,
      assetId: asset.id,
      hpCurrent: 15,
      hpMax: 15,
    });
  };

  // Compute compact target/door callout anchored next to enemy token or closed door (Player HUD)
  type CalloutModel = {
    left: number;
    top: number;
    placeAbove: boolean;
    keyLabel: string;
    title: string;
    subtitle: string;
    disabledReason: string | null;
    available: boolean;
    onClick: () => void;
  };
  let callout: CalloutModel | null = null;
  const world = worldRef.current;
  const containerEl = containerRef.current;
  if (!effectiveDm && world && containerEl && activeScene) {
    const rect = containerEl.getBoundingClientRect();
    const scale = world.scale.x || 1;
    const cellPx = activeScene.gridSize * scale;
    const diagonalRule = campaign?.settings.diagonalRule ?? "5-5-5";
    const heroTok =
      (activeHeroTokenId ? tokens.find((t) => t.id === activeHeroTokenId) : null) ?? null;
    const heroActor = heroTok?.actorId
      ? actors.find((a) => a.id === heroTok.actorId) ?? null
      : null;

    const candidateEnemyId = targetTokenId ?? hoveredTargetTokenId;
    const enemyTok = candidateEnemyId
      ? tokens.find((t) => t.id === candidateEnemyId && !t.hidden) ?? null
      : null;
    const enemyActor = enemyTok?.actorId
      ? actors.find((a) => a.id === enemyTok.actorId) ?? null
      : null;
    const isEnemyTarget =
      Boolean(enemyTok) &&
      enemyActor?.kind !== "pc" &&
      (enemyTok?.controlledByUserIds.length ?? 0) === 0;

    let anchorX: number | null = null;
    let anchorY: number | null = null;
    let anchorHalfH = Math.max(42, cellPx * 0.62);

    const clampCallout = (
      sx: number,
      sy: number,
      halfH: number
    ): { left: number; top: number; placeAbove: boolean } => {
      const boxH = 74;
      const topLimit = Math.abs(sx - rect.width / 2) < 280 ? 90 : 76;
      const bottomLimit = rect.height - 146;
      const aboveTop = sy - halfH - boxH;
      const placeAbove = aboveTop >= topLimit;
      const rawTop = placeAbove ? sy - halfH : sy + halfH;
      const clampedTop = placeAbove
        ? Math.max(topLimit + boxH, Math.min(bottomLimit, rawTop))
        : Math.max(topLimit, Math.min(bottomLimit - boxH, rawTop));
      const minLeft = sy < 680 ? 256 : 154;
      const maxLeft = Math.max(minLeft, rect.width - 154);
      return {
        left: Math.max(minLeft, Math.min(maxLeft, sx)),
        top: clampedTop,
        placeAbove,
      };
    };

    const getVerb = (action: ActorAction) => {
      const lower = action.name.toLowerCase();
      if (lower.includes("лук") || lower.includes("арбалет")) return "Стрелять";
      if (lower.includes("метка")) return "Пометить";
      if (action.attackBonus !== null || action.damageFormula) return "Ударить";
      return action.name;
    };

    if (enemyTok && isEnemyTarget) {
      anchorX = world.x + enemyTok.x * scale;
      anchorY = world.y + enemyTok.y * scale;
      anchorHalfH = Math.max(54, (enemyTok.heightCells * cellPx) / 2 + 24);
      const pos = clampCallout(anchorX, anchorY, anchorHalfH);
      const actions = heroActor?.stats.actions ?? [];
      const activeAction = actions.find((a) => a.id === selectedActionId) ?? actions[0] ?? null;
      if (activeAction && heroTok) {
        const isTurnBlocked = encounter?.active && activeTurnTokenId !== heroTok.id;
        const isActionSpent =
          demoMode && demoActionUsed && inferActionCostLabel(activeAction) !== "Бонус";
        const blockedReason = isTurnBlocked
          ? "Сейчас не ваш ход"
          : isActionSpent
            ? "Действие потрачено"
            : null;
        const evalRes = evaluateCombatAction({
          action: activeAction,
          heroToken: heroTok,
          targetToken: enemyTok,
          scene: activeScene,
          diagonalRule,
          blockedReason,
        });
        const distUnits =
          evalRes.distanceUnits ??
          measureDistanceBetweenPoints(heroTok, enemyTok, activeScene, diagonalRule);
        const rangeText = activeAction.range?.trim() || "";
        const disabledReason = !evalRes.available
          ? isTurnBlocked
            ? "Не ваш ход"
            : isActionSpent
              ? "Действие потрачено"
              : rangeText
                ? `Вне дальности · ${rangeText}`
                : evalRes.reason
          : null;
        callout = {
          ...pos,
          keyLabel: opening ? String(openingCommands(useVttStore.getState()).active?.key ?? "") : "E",
          title: getVerb(activeAction),
          subtitle: `${enemyTok.name} · ${formatSceneDistance(distUnits, activeScene)}`,
          disabledReason,
          available: evalRes.available,
          onClick: () => {
            if (!evalRes.available || !heroActor) return;
            const state = useVttStore.getState();
            if (opening) {
              const slot = openingCommands(state).active;
              if (slot) useOpeningSlot(state, slot.key, enemyTok.id);
            } else void state.attackTarget(heroActor.id, activeAction.id, enemyTok.id);
          },
        };
      }
    } else if (inspectedEntity?.kind === "door") {
      const door = walls.find((w) => w.id === inspectedEntity.id);
      if (door && door.doorState !== "open") {
        anchorX = world.x + ((door.x1 + door.x2) / 2) * scale;
        anchorY = world.y + ((door.y1 + door.y2) / 2) * scale;
        anchorHalfH = 34;
        const pos = clampCallout(anchorX, anchorY, anchorHalfH);
        const info = describeDoorInteraction({
          door,
          heroToken: heroTok,
          scene: activeScene,
          effectiveDm,
          playersAllowed: campaign?.settings.playersCanOpenUnlockedDoors ?? true,
          diagonalRule,
        });
        callout = {
          ...pos,
          keyLabel: "E",
          title: info.buttonLabel,
          subtitle: `${formatSceneDistance(info.distanceUnits ?? 0, activeScene)} · ${info.isLocked ? "Заперта" : "Закрыта"}`,
          disabledReason: info.blockedReason,
          available: !info.blockedReason,
          onClick: () => useVttStore.getState().confirmInspectedAction(),
        };
      }
    } else if (inspectedEntity?.kind === "demo_object") {
      const obj = demoObjects.find((o) => o.id === inspectedEntity.id);
      if (obj) {
        anchorX = world.x + obj.x * scale;
        anchorY = world.y + obj.y * scale;
        anchorHalfH = 38;
        const pos = clampCallout(anchorX, anchorY, anchorHalfH);
        const info = describeObjectApproach(heroTok, obj, activeScene, diagonalRule);
        callout = {
          ...pos,
          keyLabel: "E",
          title: obj.actionLabel,
          subtitle: `${obj.name} · ${formatSceneDistance(info.distanceUnits ?? 0, activeScene)}`,
          disabledReason: null,
          available: true,
          onClick: () => useVttStore.getState().confirmInspectedAction(),
        };
      }
    }
  }

  // Compute screen coordinates for target-anchored brief feedback pill
  let feedbackPos: { left: number; top: number } | null = null;
  if (actionFeedback && worldRef.current && containerRef.current) {
    let wx: number | null = null;
    let wy: number | null = null;
    const anchorTokenId = actionFeedback.targetTokenId ?? activeHeroTokenId;
    if (actionFeedback.wallId) {
      const w = walls.find((wl) => wl.id === actionFeedback.wallId);
      if (w) {
        wx = (w.x1 + w.x2) / 2;
        wy = (w.y1 + w.y2) / 2 - 28;
      }
    } else if (anchorTokenId) {
      const t = tokens.find((tok) => tok.id === anchorTokenId);
      if (t) {
        wx = t.x;
        wy = t.y - 44;
      }
    }
    if (wx !== null && wy !== null) {
      const sx = worldRef.current.x + wx * worldRef.current.scale.x;
      const sy = worldRef.current.y + wy * worldRef.current.scale.y;
      const rect = containerRef.current.getBoundingClientRect();
      feedbackPos = {
        left: Math.max(120, Math.min(rect.width - 120, sx)),
        top: Math.max(48, Math.min(rect.height - 140, sy)),
      };
    }
  }

  const cursorClass =
    tool === "pan"
      ? "cursor-default"
      : tool !== "select"
      ? "cursor-crosshair"
      : "cursor-default";

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-slate-950 ${cursorClass}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      data-zoom-percent={zoomPercent}
    >
      <div ref={containerRef} className="h-full w-full" />
      <canvas
        ref={fogCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      {callout && !(opening && actionFeedback && actionFeedback.targetTokenId) && (
        <div
          style={{
            left: callout.left,
            top: callout.top,
            transform: callout.placeAbove ? "translate(-50%, -100%)" : "translate(-50%, 0)",
          }}
          className="pointer-events-none absolute z-26"
        >
          <button
            type="button"
            data-testid="map-target-callout"
            onClick={callout.onClick}
            disabled={!callout.available}
            className={`vtt-metal pointer-events-auto relative flex max-w-[270px] max-h-[84px] min-w-[196px] flex-col items-start gap-0.5 rounded-md px-3.5 py-2 text-left transition ${
              callout.available
                ? "hover:brightness-110 cursor-pointer"
                : "opacity-85 cursor-not-allowed"
            }`}
          >
            <div className="flex w-full items-center gap-2">
              <kbd className="inline-flex h-6 min-w-[24px] items-center justify-center rounded border border-[#a88955] bg-[#1e1821] px-1.5 font-sans text-[12px] font-bold text-[#ffdf8d]">
                {callout.keyLabel}
              </kbd>
              <span
                className={`vtt-serif truncate text-[16px] leading-tight font-semibold ${
                  callout.available ? "text-[#ffdf8f]" : "text-[#e4a6a6]"
                }`}
              >
                {callout.disabledReason ?? callout.title}
              </span>
            </div>
            <div className="w-full truncate pl-8 text-[12px] font-medium text-[#e8dcc8] tabular-nums">
              {callout.subtitle}
            </div>
            {callout.placeAbove && (
              <span
                aria-hidden="true"
                className="absolute -bottom-[5px] left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r border-b border-[#a88955] bg-[#130e13]"
              />
            )}
          </button>
        </div>
      )}
      {actionFeedback && feedbackPos && (
        <div
          style={{
            left: feedbackPos.left,
            top: opening && callout?.placeAbove ? callout.top : callout?.placeAbove ? Math.max(46, callout.top - 82) : feedbackPos.top,
          }}
          className={`vtt-pop pointer-events-none absolute -translate-x-1/2 -translate-y-full z-27 whitespace-nowrap rounded-md border px-3 py-1.5 text-xs font-medium shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
            actionFeedback.tone === "hit"
              ? "border-[#6bd597]/60 bg-[#142019] text-[#b8dfc7]"
              : actionFeedback.tone === "error"
              ? "border-[#b83244]/70 bg-[#231217] text-red-200"
              : actionFeedback.tone === "miss"
              ? "border-[#6f5c48] bg-[#19161d] text-[#cab6ce]"
              : "border-[#d6b77f]/60 bg-[#19161d] text-[#ffdf8d]"
          }`}
        >
          {actionFeedback.text}
        </div>
      )}
    </div>
  );
}
