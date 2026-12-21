import type { Graphics } from "pixi.js";
import type { Wall } from "@vtt/shared";

interface RenderWallOptions {
  isDm: boolean;
  editingWalls: boolean;
  lightingEnabled: boolean;
  hoveredWallId?: string | null;
}

/**
 * Draws a rich architectural wall or interactive door onto a PixiJS v8 Graphics layer.
 * - Regular walls have depth (drop shadow + stone rim + core + subtle DM technical line).
 * - Doors show real wooden leaf panels, jambs, swing-open angle (75°), lock padlock icon,
 *   and secret-door indicator visible only to the DM.
 */
export function drawWallsLayer(g: Graphics, walls: Wall[], opts: RenderWallOptions) {
  g.clear();

  for (const w of walls) {
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) continue;

    const angle = Math.atan2(dy, dx);
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy; // perpendicular unit normal
    const ny = ux;
    const mx = (w.x1 + w.x2) / 2;
    const my = (w.y1 + w.y2) / 2;
    const isHovered = opts.hoveredWallId === w.id;

    if (w.kind === "door" || w.kind === "secret_door") {
      const isSecret = w.kind === "secret_door";
      const isOpen = w.doorState === "open";
      const isLocked = w.doorState === "locked";

      // Stone door jamb posts at both ends
      for (const [px, py] of [
        [w.x1, w.y1],
        [w.x2, w.y2],
      ] as [number, number][]) {
        g.circle(px, py, 6.5).fill({ color: 0x161920 });
        g.circle(px, py, 6.5).stroke({ color: 0x4b5563, width: 1.8 });
      }

      if (isOpen) {
        // Subtle open threshold guide line
        g.moveTo(w.x1, w.y1)
          .lineTo(w.x2, w.y2)
          .stroke({ color: 0x22c55e, width: 2, alpha: 0.35 });

        // Swung-open wooden door leaf anchored at (x1, y1), rotated ~72°
        const swingAngle = angle - 1.25;
        const leafLen = len * 0.88;
        const lx = w.x1 + Math.cos(swingAngle) * leafLen;
        const ly = w.y1 + Math.sin(swingAngle) * leafLen;
        const lnx = -Math.sin(swingAngle);
        const lny = Math.cos(swingAngle);
        const thick = 5;

        // Leaf drop shadow
        g.moveTo(w.x1 + 3, w.y1 + 4)
          .lineTo(lx + 3, ly + 4)
          .stroke({ color: 0x000000, width: thick + 4, alpha: 0.35, cap: "butt" });

        // Door leaf body
        g.poly([
          w.x1 + lnx * thick,
          w.y1 + lny * thick,
          lx + lnx * thick,
          ly + lny * thick,
          lx - lnx * thick,
          ly - lny * thick,
          w.x1 - lnx * thick,
          w.y1 - lny * thick,
        ]).fill({ color: isSecret ? 0x6d28d9 : 0x7c4a21 });
        g.poly([
          w.x1 + lnx * thick,
          w.y1 + lny * thick,
          lx + lnx * thick,
          ly + lny * thick,
          lx - lnx * thick,
          ly - lny * thick,
          w.x1 - lnx * thick,
          w.y1 - lny * thick,
        ]).stroke({ color: isHovered ? 0xfef08a : 0x22c55e, width: isHovered ? 2.5 : 1.5 });
      } else {
        // Closed or locked wooden door slab
        const thick = 6.5;

        // Hover glow halo
        if (isHovered) {
          g.moveTo(w.x1, w.y1)
            .lineTo(w.x2, w.y2)
            .stroke({
              color: isLocked ? 0xf87171 : 0xfde047,
              width: 22,
              alpha: 0.25,
              cap: "round",
            });
        }

        // Cast shadow
        g.moveTo(w.x1 + 3, w.y1 + 4)
          .lineTo(w.x2 + 3, w.y2 + 4)
          .stroke({ color: 0x000000, width: 15, alpha: 0.45, cap: "butt" });

        const polyPts = [
          w.x1 + nx * thick,
          w.y1 + ny * thick,
          w.x2 + nx * thick,
          w.y2 + ny * thick,
          w.x2 - nx * thick,
          w.y2 - ny * thick,
          w.x1 - nx * thick,
          w.y1 - ny * thick,
        ];

        // Wood body
        g.poly(polyPts).fill({ color: isSecret ? 0x4c1d95 : 0x6e3f1d });
        // Outer iron/brass trim
        g.poly(polyPts).stroke({
          color: isLocked ? 0xef4444 : isSecret ? 0xc084fc : isHovered ? 0xfef08a : 0xd9a441,
          width: isHovered ? 2.8 : 2,
        });

        // Subtle plank center seam
        g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
          color: 0x2a180a,
          width: 1.2,
          alpha: 0.7,
        });

        // Iron reinforcement bands at 25% and 75%
        for (const t of [0.25, 0.75]) {
          const bx = w.x1 + dx * t;
          const by = w.y1 + dy * t;
          g.moveTo(bx + nx * (thick - 1), by + ny * (thick - 1))
            .lineTo(bx - nx * (thick - 1), by - ny * (thick - 1))
            .stroke({ color: 0x1f2937, width: 3 });
        }

        // Center badge: padlock (locked), secret diamond (secret), or brass handle (closed)
        if (isLocked) {
          g.circle(mx, my, 10).fill({ color: 0x1f1114, alpha: 0.95 });
          g.circle(mx, my, 10).stroke({ color: 0xef4444, width: 1.8 });
          // Padlock shackle (moveTo avoids Pixi v8 connecting from (0,0) before arc)
          g.moveTo(mx - 3.2, my - 2)
            .arc(mx, my - 2, 3.2, Math.PI, 0)
            .stroke({ color: 0xfca5a5, width: 1.6 });
          // Padlock body
          g.roundRect(mx - 4.2, my - 1.5, 8.4, 6.8, 1.5).fill({ color: 0xef4444 });
        } else if (isSecret && opts.isDm) {
          g.circle(mx, my, 9).fill({ color: 0x1f1635, alpha: 0.95 });
          g.circle(mx, my, 9).stroke({ color: 0xc084fc, width: 1.6 });
          g.poly([mx, my - 4, mx + 4, my, mx, my + 4, mx - 4, my]).fill({ color: 0xd8b4fe });
        } else {
          // Brass knob / interactive indicator
          g.circle(mx, my, 8.5).fill({ color: 0x1c1712, alpha: 0.9 });
          g.circle(mx, my, 8.5).stroke({
            color: isHovered ? 0xfef08a : 0xd9a441,
            width: 1.6,
          });
          g.circle(mx, my, 3.2).fill({ color: isHovered ? 0xfef08a : 0xfbbf24 });
        }
      }
      continue;
    }

    // === Regular Wall / Window ===
    const showWall = opts.isDm || opts.editingWalls || !opts.lightingEnabled;
    if (!showWall) continue;

    if (w.kind === "window") {
      g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
        color: isHovered ? 0xf87171 : 0x38bdf8,
        width: 7,
        alpha: 0.35,
      });
      g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
        color: 0xbae6fd,
        width: 2,
        alpha: 0.9,
      });
      continue;
    }

    const wallThick = opts.editingWalls ? 12 : 9;

    // Hover highlight for DM delete hint
    if (isHovered && opts.editingWalls) {
      g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
        color: 0xef4444,
        width: 20,
        alpha: 0.32,
        cap: "round",
      });
    }

    // Grounded drop shadow
    g.moveTo(w.x1 + 3, w.y1 + 4).lineTo(w.x2 + 3, w.y2 + 4).stroke({
      color: 0x000000,
      width: wallThick + 4,
      alpha: opts.editingWalls ? 0.5 : 0.35,
      cap: "round",
    });

    // Dark outer stone bevel
    g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
      color: isHovered && opts.editingWalls ? 0xef4444 : 0x161920,
      width: wallThick + 2,
      alpha: opts.editingWalls ? 0.95 : 0.85,
      cap: "round",
    });

    // Inner stone core
    g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
      color: isHovered && opts.editingWalls ? 0xfca5a5 : 0x47505c,
      width: wallThick - 3,
      alpha: opts.editingWalls ? 0.95 : 0.72,
      cap: "round",
    });

    // Subtle glowing technical seam only when DM is actively editing walls/doors
    if (opts.editingWalls && opts.isDm) {
      g.moveTo(w.x1, w.y1).lineTo(w.x2, w.y2).stroke({
        color: isHovered ? 0xfef08a : 0x38bdf8,
        width: 1.5,
        alpha: 0.85,
      });

      // Corner anchor pins
      g.circle(w.x1, w.y1, 3.8).fill({ color: 0x38bdf8 });
      g.circle(w.x1, w.y1, 3.8).stroke({ color: 0x020617, width: 1.2 });
      g.circle(w.x2, w.y2, 3.8).fill({ color: 0x38bdf8 });
      g.circle(w.x2, w.y2, 3.8).stroke({ color: 0x020617, width: 1.2 });
    }
  }
}
