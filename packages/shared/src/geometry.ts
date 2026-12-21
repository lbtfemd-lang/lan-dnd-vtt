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
