import type { DiagonalRule } from "./schemas.js";

export interface Point {
  x: number;
  y: number;
}

export function snapPointToGrid(
  x: number,
  y: number,
  gridSize: number,
  offsetX = 0,
  offsetY = 0,
  widthCells = 1,
  heightCells = 1
): Point {
  const halfW = (widthCells * gridSize) / 2;
  const halfH = (heightCells * gridSize) / 2;
  const col = Math.floor((x - offsetX) / gridSize);
  const row = Math.floor((y - offsetY) / gridSize);
  return {
    x: offsetX + col * gridSize + halfW,
    y: offsetY + row * gridSize + halfH,
  };
}

export function measureDistanceCells(
  from: Point,
  to: Point,
  gridSize: number,
  rule: DiagonalRule = "5-5-5"
): number {
  const dx = Math.abs(to.x - from.x) / gridSize;
  const dy = Math.abs(to.y - from.y) / gridSize;

  if (rule === "5-10-5") {
    const diag = Math.floor(Math.min(dx, dy) + 0.001);
    const straight = Math.abs(dx - dy);
    const diagCost = diag + Math.floor(diag / 2);
    return Number((straight + diagCost).toFixed(1));
  }

  // Standard 5-5-5 (Chebyshev distance)
  return Number(Math.max(dx, dy).toFixed(1));
}

export function measureDistanceUnits(
  from: Point,
  to: Point,
  gridSize: number,
  cellDistance: number,
  rule: DiagonalRule = "5-5-5"
): number {
  return Number((measureDistanceCells(from, to, gridSize, rule) * cellDistance).toFixed(1));
}

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

export function segmentsIntersect(a1: Point, a2: Point, b1: Point, b2: Point): boolean {
  const d1 = cross(b1.x, b1.y, b2.x, b2.y, a1.x, a1.y);
  const d2 = cross(b1.x, b1.y, b2.x, b2.y, a2.x, a2.y);
  const d3 = cross(a1.x, a1.y, a2.x, a2.y, b1.x, b1.y);
  const d4 = cross(a1.x, a1.y, a2.x, a2.y, b2.x, b2.y);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
