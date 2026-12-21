import {
  breakIntersections,
  computeViewport,
  type Segment,
  type Vec2,
} from "visibility-polygon";
import type { Wall } from "@vtt/shared";

/**
 * Computes a 2D raycasted visibility polygon around `origin` using blocking walls & closed doors.
 * Uses the `visibility-polygon` library clipped to the scene bounds.
 */
export function computeVisibilityPolygon(
  origin: { x: number; y: number },
  walls: Wall[],
  sceneWidth: number,
  sceneHeight: number,
  maxRadiusPx?: number
): Vec2[] {
  const pad = 2;
  const minX = maxRadiusPx ? Math.max(0, origin.x - maxRadiusPx) : 0;
  const minY = maxRadiusPx ? Math.max(0, origin.y - maxRadiusPx) : 0;
  const maxX = maxRadiusPx ? Math.min(sceneWidth, origin.x + maxRadiusPx) : sceneWidth;
  const maxY = maxRadiusPx ? Math.min(sceneHeight, origin.y + maxRadiusPx) : sceneHeight;

  const segments: Segment[] = [
    [
      [minX - pad, minY - pad],
      [maxX + pad, minY - pad],
    ],
    [
      [maxX + pad, minY - pad],
      [maxX + pad, maxY + pad],
    ],
    [
      [maxX + pad, maxY + pad],
      [minX - pad, maxY + pad],
    ],
    [
      [minX - pad, maxY + pad],
      [minX - pad, minY - pad],
    ],
  ];

  for (const w of walls) {
    if (!w.blocksSight) continue;
    if ((w.kind === "door" || w.kind === "secret_door") && w.doorState === "open") {
      continue;
    }
    if (w.kind === "window") continue;
    if (Math.hypot(w.x2 - w.x1, w.y2 - w.y1) < 1) continue;
    segments.push([
      [w.x1, w.y1],
      [w.x2, w.y2],
    ]);
  }

  try {
    const broken = breakIntersections(segments);
    const pt: Vec2 = [origin.x, origin.y];
    const poly = computeViewport(
      pt,
      broken,
      [minX, minY],
      [maxX, maxY]
    );
    return poly;
  } catch {
    return [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ];
  }
}
