import { useEffect, useRef } from "react";
import { Application, Assets, Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import { DND_CONDITIONS, measureDistanceUnits, snapPointToGrid, type Token } from "@vtt/shared";
import { useVttStore } from "../store";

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

export function VttCanvas() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const worldRef = useRef<Container | null>(null);
  const bgLayerRef = useRef<Container | null>(null);
  const gridLayerRef = useRef<Graphics | null>(null);
  const tokenLayerRef = useRef<Container | null>(null);
  const overlayLayerRef = useRef<Graphics | null>(null);
  const rulerTextRef = useRef<Text | null>(null);
  const pingLayerRef = useRef<Graphics | null>(null);
  const textureCacheRef = useRef<Map<string, Texture>>(new Map());
  const cameraInitializedForSceneRef = useRef<string | null>(null);

  const activeScene = useVttStore((s) => s.activeScene);
  const tokens = useVttStore((s) => s.tokens);
  const encounter = useVttStore((s) => s.encounter);
  const previewPositions = useVttStore((s) => s.previewPositions);
  const selectedTokenId = useVttStore((s) => s.selectedTokenId);
  const tool = useVttStore((s) => s.tool);
  const pullRequest = useVttStore((s) => s.pullRequest);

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

  // Initialize PixiJS application once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let destroyed = false;
    const app = new Application();

    let isPanning = false;
    let panStart = { x: 0, y: 0, worldX: 0, worldY: 0 };
    let rulerStart: { x: number; y: number } | null = null;
    let spaceHeld = false;

    let draggingToken: {
      id: string;
      offsetX: number;
      offsetY: number;
      startX: number;
      startY: number;
      lastPreviewAt: number;
    } | null = null;

    const clearRuler = () => {
      rulerStart = null;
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

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const state = useVttStore.getState();

      // Shift+Space advances combat turn for DM
      if (e.code === "Space" && e.shiftKey && state.me?.role === "dm" && state.encounter?.active) {
        e.preventDefault();
        void state.nextTurn();
        return;
      }

      if (e.code === "Space") {
        spaceHeld = true;
      } else if (e.key === "Escape") {
        clearRuler();
        state.setTool("select");
      } else if (e.key.toLowerCase() === "m") {
        state.setTool("ruler");
      } else if (e.key.toLowerCase() === "v") {
        state.setTool("select");
      } else if (e.key.toLowerCase() === "p") {
        state.setTool("ping");
      } else if (state.selectedTokenId && state.activeScene && !state.openActorId) {
        // WASD / Arrow keys move selected token by 1 grid cell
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

      // Middle click or Space+Left or Pan tool => pan map
      if (e.button === 1 || (e.button === 0 && (spaceHeld || state.tool === "pan"))) {
        isPanning = true;
        panStart = { x: e.clientX, y: e.clientY, worldX: world.x, worldY: world.y };
        el.setPointerCapture(e.pointerId);
        return;
      }

      // Right click => ping (Shift+Right for DM pulls everyone's camera)
      if (e.button === 2) {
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

      // Select / drag token hit-test (top-most first)
      const hit = [...state.tokens].reverse().find((t) => {
        const halfW = (t.widthCells * scene.gridSize) / 2;
        const halfH = (t.heightCells * scene.gridSize) / 2;
        return Math.abs(pt.x - t.x) <= halfW && Math.abs(pt.y - t.y) <= halfH;
      });

      if (hit) {
        state.setSelectedTokenId(hit.id);
        const canDrag =
          state.me?.role === "dm" ||
          (!hit.locked &&
            !hit.hidden &&
            (hit.controlledByUserIds.length === 0 ||
              hit.controlledByUserIds.includes(state.me?.id ?? "")));
        if (canDrag) {
          draggingToken = {
            id: hit.id,
            offsetX: pt.x - hit.x,
            offsetY: pt.y - hit.y,
            startX: hit.x,
            startY: hit.y,
            lastPreviewAt: 0,
          };
          rulerStart = { x: hit.x, y: hit.y };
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
        return;
      }

      const pt = getWorldPoint(e.clientX, e.clientY);
      const state = useVttStore.getState();

      if (state.tool === "ruler" && rulerStart) {
        drawRuler(pt);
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
        // Optimistic local position for silky 60 FPS drag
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
      if (state.tool === "ruler") {
        clearRuler();
        return;
      }

      if (draggingToken) {
        const pt = getWorldPoint(e.clientX, e.clientY);
        const finalX = pt.x - draggingToken.offsetX;
        const finalY = pt.y - draggingToken.offsetY;
        const snap = !e.altKey;
        const moved = Math.hypot(finalX - draggingToken.startX, finalY - draggingToken.startY) > 4;
        const id = draggingToken.id;
        draggingToken = null;
        clearRuler();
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

      el.innerHTML = "";
      el.appendChild(app.canvas);

      const world = new Container();
      const bgLayer = new Container();
      const gridLayer = new Graphics();
      const tokenLayer = new Container();
      const overlayLayer = new Graphics();
      const pingLayer = new Graphics();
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

      world.addChild(bgLayer, gridLayer, tokenLayer, overlayLayer, pingLayer, rulerText);
      app.stage.addChild(world);

      appRef.current = app;
      worldRef.current = world;
      bgLayerRef.current = bgLayer;
      gridLayerRef.current = gridLayer;
      tokenLayerRef.current = tokenLayer;
      overlayLayerRef.current = overlayLayer;
      pingLayerRef.current = pingLayer;
      rulerTextRef.current = rulerText;

      // Animate camera pings
      app.ticker.add(() => {
        const g = pingLayerRef.current;
        if (!g) return;
        g.clear();
        const state = useVttStore.getState();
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

  // Handle DM camera pull
  useEffect(() => {
    if (!pullRequest || !containerRef.current || !worldRef.current) return;
    if (pullRequest.sceneId !== activeScene?.id) return;
    const rect = containerRef.current.getBoundingClientRect();
    const world = worldRef.current;
    world.x = rect.width / 2 - pullRequest.x * world.scale.x;
    world.y = rect.height / 2 - pullRequest.y * world.scale.y;
  }, [pullRequest, activeScene?.id]);

  // Render scene background + grid
  useEffect(() => {
    const bgLayer = bgLayerRef.current;
    const gridLayer = gridLayerRef.current;
    const world = worldRef.current;
    const el = containerRef.current;
    if (!bgLayer || !gridLayer || !activeScene) return;

    bgLayer.removeChildren();
    gridLayer.clear();

    const frame = new Graphics();
    frame.rect(0, 0, activeScene.width, activeScene.height).fill({ color: 0x0f172a });
    frame.rect(0, 0, activeScene.width, activeScene.height).stroke({ color: 0x334155, width: 2 });
    bgLayer.addChild(frame);

    if (activeScene.backgroundUrl) {
      const url = activeScene.backgroundUrl;
      const loadBg = async () => {
        let tex = textureCacheRef.current.get(url);
        if (!tex) {
          tex = await Assets.load<Texture>(url);
          textureCacheRef.current.set(url, tex);
        }
        if (bgLayerRef.current && useVttStore.getState().activeScene?.backgroundUrl === url) {
          const sprite = new Sprite(tex);
          sprite.width = activeScene.width;
          sprite.height = activeScene.height;
          bgLayerRef.current.addChild(sprite);
        }
      };
      void loadBg();
    }

    // Draw grid lines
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

    // Center camera on first load of a scene
    if (world && el && cameraInitializedForSceneRef.current !== activeScene.id) {
      cameraInitializedForSceneRef.current = activeScene.id;
      const rect = el.getBoundingClientRect();
      const fitScale = Math.min(rect.width / activeScene.width, rect.height / activeScene.height, 1);
      const scale = Math.max(0.45, Math.min(1.0, fitScale * 1.15));
      world.scale.set(scale);
      world.x = rect.width / 2 - (activeScene.width * scale) / 2;
      world.y = rect.height / 2 - (activeScene.height * scale) / 2;
    }
  }, [activeScene]);

  // Render tokens
  useEffect(() => {
    const tokenLayer = tokenLayerRef.current;
    if (!tokenLayer || !activeScene) return;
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

      // Active combat turn glow ring
      if (isActiveTurn) {
        const turnRing = new Graphics();
        turnRing.circle(0, 0, radius + 11).fill({ color: 0xf59e0b, alpha: 0.22 });
        turnRing.circle(0, 0, radius + 9).stroke({ color: 0xfbbf24, width: 3.5, alpha: 0.95 });
        container.addChild(turnRing);
      }

      // Selection ring
      if (isSelected) {
        const ring = new Graphics();
        ring.circle(0, 0, radius + 5).stroke({ color: 0x38bdf8, width: 3 });
        container.addChild(ring);
      }

      // Base token disc
      const disc = new Graphics();
      disc.circle(0, 0, radius).fill({ color: baseColor });
      disc.circle(0, 0, radius).stroke({
        color: t.hidden ? 0xef4444 : 0xe2e8f0,
        width: t.hidden ? 3 : 2.5,
      });
      container.addChild(disc);

      // Token image sprite masked as circle
      if (t.imageUrl) {
        const url = t.imageUrl;
        const applySprite = (tex: Texture) => {
          const sprite = new Sprite(tex);
          sprite.anchor.set(0.5);
          const scale = Math.max((radius * 2) / tex.width, (radius * 2) / tex.height);
          sprite.scale.set(scale);
          const mask = new Graphics();
          mask.circle(0, 0, radius - 2).fill({ color: 0xffffff });
          sprite.mask = mask;
          container.addChild(mask, sprite);
        };
        const cached = textureCacheRef.current.get(url);
        if (cached) {
          applySprite(cached);
        } else {
          void Assets.load<Texture>(url).then((tex) => {
            textureCacheRef.current.set(url, tex);
            applySprite(tex);
          });
        }
      } else {
        // Initials
        const initials = t.name.slice(0, 2).toUpperCase();
        const txt = new Text({
          text: initials,
          style: { fontSize: Math.max(12, radius * 0.65), fontWeight: "bold", fill: 0xffffff },
        });
        txt.anchor.set(0.5);
        container.addChild(txt);
      }

      // HP bar (exact if allowed, else status color pill)
      if (t.hpCurrent !== null && t.hpMax !== null && t.hpMax > 0) {
        const barW = size * 0.78;
        const barH = 7;
        const ratio = Math.max(0, Math.min(1, t.hpCurrent / t.hpMax));
        const barColor =
          ratio > 0.6 ? 0x22c55e : ratio > 0.25 ? 0xf59e0b : 0xef4444;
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

      // Condition badges around top edge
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

      // Movement used pill during active combat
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

      // Token nameplate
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
  }, [tokens, previewPositions, selectedTokenId, activeScene, activeTurnTokenId, encounter?.active]);

  // Drag-and-drop image from Windows Explorer onto canvas => upload & create token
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
      : tool === "ruler" || tool === "ping"
      ? "cursor-crosshair"
      : "cursor-default";

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className={`relative h-full w-full overflow-hidden bg-slate-950 ${cursorClass}`}
    />
  );
}
