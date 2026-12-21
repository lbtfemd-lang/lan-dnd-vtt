declare module "visibility-polygon" {
  export type Vec2 = [number, number];
  export type Segment = [Vec2, Vec2];
  export function convertToSegments(polygons: Vec2[][]): Segment[];
  export function breakIntersections(segments: Segment[]): Segment[];
  export function compute(position: Vec2, segments: Segment[]): Vec2[];
  export function computeViewport(
    position: Vec2,
    segments: Segment[],
    viewportMinCorner: Vec2,
    viewportMaxCorner: Vec2
  ): Vec2[];
  export function inPolygon(position: Vec2, polygon: Vec2[]): boolean;
  export function inViewport(
    position: Vec2,
    viewportMinCorner: Vec2,
    viewportMaxCorner: Vec2
  ): boolean;
}
