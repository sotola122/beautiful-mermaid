/** Planar helpers shared by swimlane layout, port placement, routing and labels. */
import type { Box } from "./types.ts";

export type Point = { x: number; y: number };

/** Default clearance (px) kept between a route and a node outline. */
export const CLEAR = 8;
/** Clearance (px) around the source and target box of an edge. */
export const ENDPOINT_PAD = 3;

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function roundPoint(point: Point): Point {
  return { x: round(point.x), y: round(point.y) };
}

export function inflate(box: Box, pad = CLEAR): Box {
  return {
    x: box.x - pad,
    y: box.y - pad,
    width: box.width + pad * 2,
    height: box.height + pad * 2,
  };
}

export function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function overlapArea(a: Box, b: Box): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (width <= 0 || height <= 0) return 0;
  return width * height;
}

export function containsPoint(box: Box, point: Point, pad = 0.5): boolean {
  return (
    point.x > box.x + pad &&
    point.x < box.x + box.width - pad &&
    point.y > box.y + pad &&
    point.y < box.y + box.height - pad
  );
}

export function segmentBox(p: Point, q: Point): Box {
  return {
    x: Math.min(p.x, q.x) - 0.75,
    y: Math.min(p.y, q.y) - 0.75,
    width: Math.abs(q.x - p.x) + 1.5,
    height: Math.abs(q.y - p.y) + 1.5,
  };
}

export function segmentHits(obstacles: readonly Box[], p: Point, q: Point): boolean {
  const seg = segmentBox(p, q);
  return obstacles.some((box) => overlaps(box, seg));
}

export function pathHits(obstacles: readonly Box[], points: readonly Point[]): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    if (segmentHits(obstacles, points[i]!, points[i + 1]!)) return true;
  }
  return false;
}

export function uniqueSorted(values: number[]): number[] {
  return [...new Set(values.map(round))].sort((a, b) => a - b);
}

export function clamp(value: number, min: number, max: number): number {
  if (max <= min) return (min + max) / 2;
  return Math.max(min, Math.min(max, value));
}

export function collapse(points: readonly Point[]): Point[] {
  if (points.length < 3) return points.map((point) => ({ ...point }));
  const out: Point[] = [{ ...points[0]! }];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = out[out.length - 1]!;
    const cur = points[i]!;
    const next = points[i + 1]!;
    const colinearX =
      Math.abs(prev.x - cur.x) < 0.05 && Math.abs(cur.x - next.x) < 0.05;
    const colinearY =
      Math.abs(prev.y - cur.y) < 0.05 && Math.abs(cur.y - next.y) < 0.05;
    const between =
      (colinearX &&
        cur.y >= Math.min(prev.y, next.y) - 0.05 &&
        cur.y <= Math.max(prev.y, next.y) + 0.05) ||
      (colinearY &&
        cur.x >= Math.min(prev.x, next.x) - 0.05 &&
        cur.x <= Math.max(prev.x, next.x) + 0.05);
    if (!between) out.push({ ...cur });
  }
  out.push({ ...points[points.length - 1]! });
  // Remove spikes: a point that doubles back over the segment it came from is
  // never needed and would draw a visible hook at the arrowhead.
  let changed = true;
  while (changed && out.length > 2) {
    changed = false;
    for (let i = 1; i < out.length - 1; i += 1) {
      const prev = out[i - 1]!;
      const cur = out[i]!;
      const next = out[i + 1]!;
      const colinearX =
        Math.abs(prev.x - cur.x) < 0.05 && Math.abs(cur.x - next.x) < 0.05;
      const colinearY =
        Math.abs(prev.y - cur.y) < 0.05 && Math.abs(cur.y - next.y) < 0.05;
      const between =
        (colinearX &&
          cur.y >= Math.min(prev.y, next.y) - 0.05 &&
          cur.y <= Math.max(prev.y, next.y) + 0.05) ||
        (colinearY &&
          cur.x >= Math.min(prev.x, next.x) - 0.05 &&
          cur.x <= Math.max(prev.x, next.x) + 0.05);
      if ((colinearX || colinearY) && !between) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}
