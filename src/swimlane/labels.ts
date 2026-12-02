/** Edge label placement next to a routed swimlane edge. */
import { FONT_SIZES } from "../styles.js";
import { measureMultilineText } from "../text-metrics.js";
import type { Box } from "./types.js";
import { inflate, overlapArea, segmentBox, type Point } from "./geometry.js";

/** Gap kept between an edge label and the stroke of another edge. */
const LABEL_EDGE_CLEARANCE = 2;

function labelCandidates(points: readonly Point[], label: string): Box[] {
  const metrics = measureMultilineText(label, FONT_SIZES.edgeLabel, 500);
  const width = metrics.width + 16;
  const height = metrics.height + 16;
  const count = points.length - 1;
  const order = Array.from({ length: count }, (_, index) => index).sort(
    (a, b) => Math.abs(a - (count - 1) / 2) - Math.abs(b - (count - 1) / 2),
  );
  const boxes: Box[] = [];
  for (const index of order) {
    const a = points[index]!;
    const b = points[index + 1]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const horizontal = Math.abs(a.y - b.y) < 0.5;
    for (const t of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t;
      boxes.push({ x: cx - width / 2, y: cy - height - 4, width, height });
      boxes.push({ x: cx - width / 2, y: cy + 4, width, height });
      if (!horizontal) {
        boxes.push({ x: cx - width - 4, y: cy - height / 2, width, height });
        boxes.push({ x: cx + 4, y: cy - height / 2, width, height });
      }
      if (length < width + 8) break;
    }
  }
  if (!boxes.length) {
    const mid = points[Math.floor(points.length / 2)]!;
    boxes.push({ x: mid.x - width / 2, y: mid.y - height - 4, width, height });
  }
  return boxes;
}

/**
 * Place a label next to the segment closest to the middle of the route that
 * does not overlap an obstacle. Always returns a box (the least overlapping one
 * as a last resort) so the renderer never falls back to an unconstrained spot.
 */
/** Boxes around a route's segments, padded by the label-to-edge clearance. */
export function segmentBoxes(points: readonly Point[]): Box[] {
  const boxes: Box[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    boxes.push(inflate(segmentBox(points[i]!, points[i + 1]!), LABEL_EDGE_CLEARANCE));
  }
  return boxes;
}

export function placeLabel(
  points: readonly Point[],
  label: string | undefined,
  obstacles: readonly Box[],
): Box | undefined {
  if (!label) return undefined;
  const candidates = labelCandidates(points, label);
  // The label must not hide its own route where it bends away from the anchor segment.
  const ownSegments = segmentBoxes(points);
  let best = candidates[0]!;
  let bestPenalty = Infinity;
  for (const box of candidates) {
    let penalty = 0;
    for (const obstacle of obstacles) penalty += overlapArea(obstacle, box);
    for (const segment of ownSegments) penalty += overlapArea(segment, box);
    if (penalty < bestPenalty - 1e-9) {
      best = box;
      bestPenalty = penalty;
      if (penalty === 0) break;
    }
  }
  return best;
}
