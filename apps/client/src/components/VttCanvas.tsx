import { useEffect, useRef, useState } from "react";
import { Application, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import {
  DND_CONDITIONS,
  distanceToSegment,
  measureDistanceUnits,
  snapPointToGrid,
  type Drawing,
  type Token,
  type Wall,
} from "@vtt/shared";
import { useVttStore } from "../store";
import { generatePresetMapCanvas, inferPresetFromSceneName } from "../lib/starterMap";
import { loadImageTexture } from "../lib/textures";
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
    const halfSpread = 0.4636; // ~53.1° standard D&D 5e cone (width = length)
    g.poly([
      x1,
      y1,
      x1 + Math.cos(angle - halfSpread) * len,
      y1 + Math.sin(angle - halfSpread) * len,
      x1 + Math.cos(angle + halfSpread) * len,
      y1 + Math.sin(angle + halfSpread) * len,
    ]).fill({ color, alpha: fillAlpha });
    g.poly([
      x1,
      y1,
      x1 + Math.cos(angle - halfSpread) * len,
      y1 + Math.sin(angle - halfSpread) * len,
      x1 + Math.cos(angle + halfSpread) * len,
      y1 + Math.sin(angle + halfSpread) * len,
    ]).stroke({ color, width: 2.5, alpha: 0.9 });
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

export function VttCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fogCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exploredCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const exploredSceneRef = useRef<string | null>(null);

  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const bgLayerRef = useRef<Container | null>(null);
  const gridLayerRef = useRef<Graphics | null>(null);
  const hoverLayerRef = useRef<Graphics | null>(null);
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

  const activeScene = useVttStore((s) => s.activeScene);
  const tokens = useVttStore((s) => s.tokens);
  const walls = useVttStore((s) => s.walls);
  const drawings = useVttStore((s) => s.drawings);
  const fogStrokes = useVttStore((s) => s.fogStrokes);
  const encounter = useVttStore((s) => s.encounter);
  const previewPositions = useVttStore((s) => s.previewPositions);
  const selectedTokenId = useVttStore((s) => s.selectedTokenId);
  const tool = useVttStore((s) => s.tool);
  const pullRequest = useVttStore((s) => s.pullRequest);
  const recenterNonce = useVttStore((s) => s.recenterNonce);

  const activeTurnTokenId =
    encounter?.active ? (encounter.entries[encounter.turnIndex]?.tokenId ?? null) : null;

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

    const needsFog = scene.fogEnabled || (scene.lightingEnabled && !scene.globalLight);
    if (!needsFog) return;

    const isDm = state.me?.role === "dm";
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

    // Compute visibility polygons for light/vision tokens
    const visPolys: { x: number; y: number; poly: [number, number][]; radiusPx: number }[] = [];
    if (scene.lightingEnabled) {
      const viewerTokens = state.tokens.filter((t) => {
        if (t.layer !== "tokens") return false;
        const hasSight = t.visionRange > 0 || t.darkvisionRange > 0 || t.lightBrightRange > 0 || t.lightDimRange > 0;
        if (!hasSight) return false;
        if (isDm) return true;
        return t.controlledByUserIds.length === 0 || t.controlledByUserIds.includes(state.me?.id ?? "");
      });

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

    // Apply camera transform
    ctx.save();
    ctx.translate(world.x, world.y);
    ctx.scale(scale, scale);

    // Base darkness veil covering the scene
    ctx.fillStyle = isDm ? "rgba(2, 6, 23, 0.42)" : "rgba(2, 6, 23, 0.96)";
    ctx.fillRect(0, 0, scene.width, scene.height);

    // Memory of explored rooms (semi-transparent cut)
    if (scene.lightingEnabled && !isDm) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.globalAlpha = 0.35;
      ctx.drawImage(memCanvas, 0, 0);
      ctx.restore();
    }

    // Manual fog strokes (reveal / hide)
    for (const s of state.fogStrokes) {
      if (s.mode === "reveal") {
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(s.x, s.y, s.width, s.height);
        ctx.restore();
      } else {
        ctx.fillStyle = isDm ? "rgba(2, 6, 23, 0.55)" : "rgba(2, 6, 23, 0.96)";
        ctx.fillRect(s.x, s.y, s.width, s.height);
      }
    }

    // Dynamic line-of-sight cutouts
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

    const clearOverlay = () => {
      rulerStart = null;
      shapeStart = null;
      freehandPoints = [];
      overlayLayerRef.current?.clear();
      if (rulerTextRef.current) rulerTextRef.current.visible = false;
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
      label.text = `${dist} ${scene.gridUnit}`;
      label.position.set((rulerStart.x + to.x) / 2, (rulerStart.y + to.y) / 2 - 18);
      label.visible = true;
    };

    const findDoorAt = (pt: { x: number; y: number }, wallsList: Wall[]) => {
      const threshold = 16 / (worldRef.current?.scale.x || 1);
      return wallsList.find(
        (w) =>
          (w.kind === "door" || w.kind === "secret_door") &&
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
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const state = useVttStore.getState();

      // Ctrl+Z => undo last action
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        void state.undoLast();
        return;
      }

      if (e.code === "Space" && e.shiftKey && state.me?.role === "dm" && state.encounter?.active) {
        e.preventDefault();
        void state.nextTurn();
        return;
      }

      if (e.code === "Space") {
        spaceHeld = true;
      } else if (e.key === "Escape") {
        clearOverlay();
        state.setTool("select");
      } else if (e.key.toLowerCase() === "m") {
        state.setTool("ruler");
      } else if (e.key.toLowerCase() === "v") {
        state.setTool("select");
      } else if (e.key.toLowerCase() === "p") {
        state.setTool("ping");
      } else if (state.selectedTokenId && state.activeScene && !state.openActorId) {
        let dx = 0;
        let dy = 0;
        const k = e.key.toLowerCase();
        if (k === "w" || e.key === "ArrowUp") dy = -1;
        else if (k === "s" || e.key === "ArrowDown") dy = 1;
        else if (k === "a" || e.key === "ArrowLeft") dx = -1;
        else if (k === "d" || e.key === "ArrowRight") dx = 1;
        if (dx !== 0 || dy !== 0) {
          e.preventDefault();
          const tok = state.tokens.find((t) => t.id === state.selectedTokenId);
          if (!tok) return;
          void state.moveToken(
            tok.id,
            tok.x + dx * state.activeScene.gridSize,
            tok.y + dy * state.activeScene.gridSize,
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

      if (e.button === 1 || (e.button === 0 && (spaceHeld || state.tool === "pan"))) {
        isPanning = true;
        panStart = { x: e.clientX, y: e.clientY, worldX: world.x, worldY: world.y };
        el.setPointerCapture(e.pointerId);
        return;
      }

      if (e.button === 2) {
        // Right-click on wall/door in wall/door tool deletes it for DM
        if (state.me?.role === "dm" && (state.tool === "wall" || state.tool === "door")) {
          const hitWall = findWallAt(pt, state.walls);
          if (hitWall) {
            void state.deleteWall(hitWall.id);
            return;
          }
        }
        if (e.shiftKey && state.me?.role === "dm") {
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

      if (state.tool === "wall" || state.tool === "door") {
        shapeStart = e.altKey
          ? pt
          : snapToGridCorner(pt.x, pt.y, scene.gridSize, scene.gridOffsetX, scene.gridOffsetY);
        el.setPointerCapture(e.pointerId);
        return;
      }

      if (
        state.tool === "template" ||
        state.tool === "fogReveal" ||
        state.tool === "fogHide" ||
        state.tool === "calibrate"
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

      // Select tool: check interactive doors first (only if not clicking directly on a token)
      const hitToken = [...state.tokens].reverse().find((t) => {
        const halfW = (t.widthCells * scene.gridSize) / 2;
        const halfH = (t.heightCells * scene.gridSize) / 2;
        return Math.abs(pt.x - t.x) <= halfW && Math.abs(pt.y - t.y) <= halfH;
      });

      if (!hitToken) {
        const hitDoor = findDoorAt(pt, state.walls);
        if (hitDoor) {
          const nextState =
            e.shiftKey && state.me?.role === "dm"
              ? hitDoor.doorState === "locked"
                ? "closed"
                : "locked"
              : undefined;
          void state.toggleDoor(hitDoor.id, nextState);
          return;
        }
      }

      if (hitToken) {
        state.setSelectedTokenId(hitToken.id);
        const canDrag =
          state.me?.role === "dm" ||
          (!hitToken.locked &&
            !hitToken.hidden &&
            (hitToken.controlledByUserIds.length === 0 ||
              hitToken.controlledByUserIds.includes(state.me?.id ?? "")));
        if (canDrag) {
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
        state.setSelectedTokenId(null);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const world = worldRef.current;
      if (!world) return;

      if (isPanning) {
        world.x = panStart.worldX + (e.clientX - panStart.x);
        world.y = panStart.worldY + (e.clientY - panStart.y);
        renderFogAndLighting();
        return;
      }

      const pt = getWorldPoint(e.clientX, e.clientY);
      const state = useVttStore.getState();
      const scene = state.activeScene;
      const overlay = overlayLayerRef.current;

      // Update hover cell highlight & coordinates readout
      if (scene && hoverLayerRef.current) {
        const col = Math.floor((pt.x - scene.gridOffsetX) / scene.gridSize);
        const row = Math.floor((pt.y - scene.gridOffsetY) / scene.gridSize);
        const inside = pt.x >= 0 && pt.y >= 0 && pt.x <= scene.width && pt.y <= scene.height;
        const hg = hoverLayerRef.current;
        hg.clear();
        if (inside && state.tool === "select") {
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
          // Highlight interactive door on hover
          const hDoor = findDoorAt(pt, state.walls);
          if (hDoor) {
            el.style.cursor = "pointer";
            if (hoveredWallIdRef.current !== hDoor.id && wallLayerRef.current) {
              hoveredWallIdRef.current = hDoor.id;
              drawWallsLayer(wallLayerRef.current, state.walls, {
                isDm: state.me?.role === "dm",
                editingWalls: false,
                lightingEnabled: Boolean(scene.lightingEnabled),
                hoveredWallId: hDoor.id,
              });
            }
          } else {
            el.style.cursor = "";
            if (hoveredWallIdRef.current !== null && wallLayerRef.current) {
              hoveredWallIdRef.current = null;
              drawWallsLayer(wallLayerRef.current, state.walls, {
                isDm: state.me?.role === "dm",
                editingWalls: false,
                lightingEnabled: Boolean(scene.lightingEnabled),
                hoveredWallId: null,
              });
            }
          }
        } else if (state.me?.role === "dm" && (state.tool === "wall" || state.tool === "door")) {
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

      if ((state.tool === "wall" || state.tool === "door") && shapeStart && scene && overlay) {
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

      if ((state.tool === "fogReveal" || state.tool === "fogHide" || state.tool === "calibrate") && shapeStart && overlay) {
        const rx = Math.min(shapeStart.x, pt.x);
        const ry = Math.min(shapeStart.y, pt.y);
        const rw = Math.abs(pt.x - shapeStart.x);
        const rh = Math.abs(pt.y - shapeStart.y);
        overlay.clear();
        const c = state.tool === "fogReveal" ? 0x22c55e : state.tool === "calibrate" ? 0x38bdf8 : 0xef4444;
        overlay.rect(rx, ry, rw, rh).fill({
          color: c,
          alpha: 0.25,
        });
        overlay.rect(rx, ry, rw, rh).stroke({
          color: c,
          width: 2,
        });
        return;
      }

      if (state.tool === "template" && shapeStart && scene && overlay) {
        const colorNum = parseHexColor(state.drawColor, 0xf97316);
        overlay.clear();
        if (state.templateKind === "circle") {
          const r = Math.hypot(pt.x - shapeStart.x, pt.y - shapeStart.y);
          drawShape(overlay, "circle", { x: shapeStart.x, y: shapeStart.y, radius: r }, colorNum, 0.25);
          if (rulerTextRef.current) {
            rulerTextRef.current.text = `${Math.round((r / scene.gridSize) * scene.cellDistance)} ${scene.gridUnit}`;
            rulerTextRef.current.position.set(pt.x, pt.y - 16);
            rulerTextRef.current.visible = true;
          }
        } else if (state.templateKind === "cube") {
          const size = Math.max(Math.abs(pt.x - shapeStart.x), Math.abs(pt.y - shapeStart.y));
          const x = pt.x >= shapeStart.x ? shapeStart.x : shapeStart.x - size;
          const y = pt.y >= shapeStart.y ? shapeStart.y : shapeStart.y - size;
          drawShape(overlay, "cube", { x, y, width: size, height: size }, colorNum, 0.25);
          if (rulerTextRef.current) {
            rulerTextRef.current.text = `${Math.round((size / scene.gridSize) * scene.cellDistance)} ${scene.gridUnit}`;
            rulerTextRef.current.position.set(x + size / 2, y - 16);
            rulerTextRef.current.visible = true;
          }
        } else if (state.templateKind === "cone") {
          drawShape(overlay, "cone", { x1: shapeStart.x, y1: shapeStart.y, x2: pt.x, y2: pt.y }, colorNum, 0.25);
          const len = Math.hypot(pt.x - shapeStart.x, pt.y - shapeStart.y);
          if (rulerTextRef.current) {
            rulerTextRef.current.text = `${Math.round((len / scene.gridSize) * scene.cellDistance)} ${scene.gridUnit}`;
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
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        return;
      }

      const state = useVttStore.getState();
      const scene = state.activeScene;
      const pt = getWorldPoint(e.clientX, e.clientY);

      if (state.tool === "ruler") {
        clearOverlay();
        return;
      }

      if ((state.tool === "wall" || state.tool === "door") && shapeStart && scene) {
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

      if (state.tool === "calibrate" && shapeStart && scene) {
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
          state.setTool("select");
        }
        return;
      }

      if ((state.tool === "fogReveal" || state.tool === "fogHide") && shapeStart) {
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
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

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

      world.addChild(bgLayer, gridLayer, hoverLayer, drawingLayer, tokenLayer, wallLayer, overlayLayer, weatherLayer, pingLayer, rulerText);
      app.stage.addChild(world);

      appRef.current = app;
      worldRef.current = world;
      bgLayerRef.current = bgLayer;
      gridLayerRef.current = gridLayer;
      hoverLayerRef.current = hoverLayer;
      drawingLayerRef.current = drawingLayer;
      tokenLayerRef.current = tokenLayer;
      wallLayerRef.current = wallLayer;
      overlayLayerRef.current = overlayLayer;
      weatherLayerRef.current = weatherLayer;
      pingLayerRef.current = pingLayer;
      rulerTextRef.current = rulerText;

      // Weather particles buffer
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
        const state = useVttStore.getState();
        const scene = state.activeScene;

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
  }, [pullRequest, activeScene?.id]);

  // Handle recenter camera button
  useEffect(() => {
    if (!recenterNonce || !containerRef.current || !worldRef.current || !activeScene) return;
    const rect = containerRef.current.getBoundingClientRect();
    const world = worldRef.current;
    const focusW = activeScene.backgroundUrl ? activeScene.width : 1480;
    const focusH = activeScene.backgroundUrl ? activeScene.height : 940;
    const scale = Math.max(0.45, Math.min(1.05, Math.min(rect.width / focusW, rect.height / focusH) * 0.94));
    world.scale.set(scale);
    const centerX = activeScene.backgroundUrl ? activeScene.width / 2 : 1020;
    const centerY = activeScene.backgroundUrl ? activeScene.height / 2 : 700;
    world.x = rect.width / 2 - centerX * scale;
    world.y = rect.height / 2 - centerY * scale;
    useVttStore.getState().setZoomPercent(Math.round(scale * 100));
    renderFogAndLighting();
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

    if (activeScene.backgroundUrl) {
      const frame = new Graphics();
      frame.rect(0, 0, activeScene.width, activeScene.height).fill({ color: 0x0f172a });
      frame.rect(0, 0, activeScene.width, activeScene.height).stroke({ color: 0x334155, width: 2 });
      bgLayer.addChild(frame);

      const url = activeScene.backgroundUrl;
      const isVideo = Boolean(activeScene.backgroundMimeType?.startsWith("video/"));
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
            if (useVttStore.getState().activeScene?.backgroundUrl !== url) return;
            bgLayerRef.current.removeChildren();
            const sprite = new Sprite(tex);
            sprite.width = activeScene.width;
            sprite.height = activeScene.height;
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
      // Render atmospheric built-in procedural battlemap based on scene name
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
    gridLayer.stroke({ color: colorNum, width: 1, alpha: gridOpacity });

    if (world && el && cameraInitializedForSceneRef.current !== activeScene.id) {
      cameraInitializedForSceneRef.current = activeScene.id;
      const rect = el.getBoundingClientRect();
      const focusW = activeScene.backgroundUrl ? activeScene.width : 1120;
      const focusH = activeScene.backgroundUrl ? activeScene.height : 740;
      const scale = Math.max(0.45, Math.min(1.05, Math.min(rect.width / focusW, rect.height / focusH) * 0.92));
      world.scale.set(scale);
      const centerX = activeScene.backgroundUrl ? activeScene.width / 2 : 770;
      const centerY = activeScene.backgroundUrl ? activeScene.height / 2 : 665;
      world.x = rect.width / 2 - centerX * scale;
      world.y = rect.height / 2 - centerY * scale;
      useVttStore.getState().setZoomPercent(Math.round(scale * 100));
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
    const isDm = useVttStore.getState().me?.role === "dm";
    const editingWalls = isDm && (tool === "wall" || tool === "door");
    drawWallsLayer(g, walls, {
      isDm,
      editingWalls,
      lightingEnabled: Boolean(activeScene?.lightingEnabled),
      hoveredWallId: hoveredWallIdRef.current,
    });
    renderFogAndLighting();
  }, [walls, activeScene?.lightingEnabled, tool, canvasReady]);

  // Render tokens
  useEffect(() => {
    const tokenLayer = tokenLayerRef.current;
    if (!canvasReady || !tokenLayer || !activeScene) return;
    tokenLayer.removeChildren();

    const drawToken = (t: Token) => {
      const container = new Container();
      container.label = t.id;
      const preview = previewPositions[t.id];
      container.position.set(preview?.x ?? t.x, preview?.y ?? t.y);
      container.alpha = t.hidden ? 0.45 : 1;

      const size = Math.max(t.widthCells, t.heightCells) * activeScene.gridSize;
      const radius = size * 0.44;
      const baseColor = parseHexColor(t.color, 0x3b82f6);
      const isSelected = t.id === selectedTokenId;
      const isActiveTurn = t.id === activeTurnTokenId;

      // Soft grounding drop shadow under token
      const shadow = new Graphics();
      shadow.ellipse(0, 6, radius * 0.96, radius * 0.9).fill({ color: 0x000000, alpha: 0.45 });
      container.addChild(shadow);

      if (isActiveTurn) {
        const turnRing = new Graphics();
        turnRing.circle(0, 0, radius + 12).fill({ color: 0xd9a441, alpha: 0.24 });
        turnRing.circle(0, 0, radius + 9).stroke({ color: 0xfbbf24, width: 3.5, alpha: 0.95 });
        container.addChild(turnRing);
      }

      if (isSelected) {
        const ring = new Graphics();
        ring.circle(0, 0, radius + 5).stroke({ color: 0x38bdf8, width: 3 });
        container.addChild(ring);
      }

      const disc = new Graphics();
      disc.circle(0, 0, radius).fill({ color: baseColor });
      disc.circle(0, 0, radius - 2).stroke({ color: 0xffffff, width: 1, alpha: 0.18 });
      disc.circle(0, 0, radius).stroke({
        color: t.hidden ? 0xef4444 : 0xd9a441,
        width: t.hidden ? 3 : 2.5,
      });
      container.addChild(disc);

      if (t.imageUrl) {
        const url = t.imageUrl;
        void loadImageTexture(url)
          .then((tex) => {
            if (container.destroyed) return;
            const sprite = new Sprite(tex);
            sprite.anchor.set(0.5);
            const scale = Math.max((radius * 2) / tex.width, (radius * 2) / tex.height);
            sprite.scale.set(scale);
            const mask = new Graphics();
            mask.circle(0, 0, radius - 2).fill({ color: 0xffffff });
            sprite.mask = mask;
            container.addChild(mask, sprite);
          })
          .catch(() => {});
      } else {
        const txt = new Text({
          text: t.name.slice(0, 2).toUpperCase(),
          style: { fontSize: Math.max(12, radius * 0.65), fontWeight: "bold", fill: 0xffffff },
        });
        txt.anchor.set(0.5);
        container.addChild(txt);
      }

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
      } else if (t.healthStatus) {
        const dot = new Graphics();
        dot.circle(radius * 0.7, -radius * 0.7, 7).fill({
          color: STATUS_COLORS[t.healthStatus] ?? 0x94a3b8,
        });
        dot.circle(radius * 0.7, -radius * 0.7, 7).stroke({ color: 0x0f172a, width: 2 });
        container.addChild(dot);
      }

      if (t.conditions.length > 0) {
        t.conditions.slice(0, 4).forEach((condId, i) => {
          const def = DND_CONDITIONS.find((c) => c.id === condId);
          if (!def) return;
          const bx = -radius + i * 16;
          const by = -radius - 6;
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

      if (encounter?.active && t.moveUsedCells > 0 && (isSelected || isActiveTurn)) {
        const moveUnits = Number((t.moveUsedCells * activeScene.cellDistance).toFixed(1));
        const mvText = new Text({
          text: `${moveUnits} ${activeScene.gridUnit}`,
          style: {
            fontSize: 10,
            fontWeight: "bold",
            fill: 0xfde68a,
            stroke: { color: 0x020617, width: 3 },
          },
        });
        mvText.anchor.set(0.5, 1);
        mvText.position.set(0, -radius - 10);
        container.addChild(mvText);
      }

      const nameTag = new Text({
        text: t.hidden ? `👁 ${t.name}` : t.name,
        style: {
          fontSize: 12,
          fontWeight: "600",
          fill: 0xf8fafc,
          stroke: { color: 0x020617, width: 3.5 },
        },
      });
      nameTag.anchor.set(0.5, 0);
      nameTag.position.set(0, radius + 7);
      container.addChild(nameTag);

      tokenLayer.addChild(container);
    };

    tokens.forEach(drawToken);
    renderFogAndLighting();
  }, [tokens, previewPositions, selectedTokenId, activeScene, activeTurnTokenId, encounter?.active, canvasReady]);

  // Re-render fog when manual strokes change
  useEffect(() => {
    renderFogAndLighting();
  }, [fogStrokes]);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const state = useVttStore.getState();
    if (state.me?.role !== "dm" || !state.activeScene) return;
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

  const cursorClass =
    tool === "pan"
      ? "cursor-grab active:cursor-grabbing"
      : tool !== "select"
      ? "cursor-crosshair"
      : "cursor-default";

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-slate-950 ${cursorClass}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div ref={containerRef} className="h-full w-full" />
      <canvas
        ref={fogCanvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
    </div>
  );
}
