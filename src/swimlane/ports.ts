/** Node faces and attachment points for swimlane edges. */
import type { Box, PositionedNode, SwimlaneLayout, SwimlaneSide } from "./types.js";
import { CLEAR, ENDPOINT_PAD, clamp, type Point } from "./geometry.js";

type Side = SwimlaneSide;

export function flowSides(direction: SwimlaneLayout["direction"]): { from: Side; to: Side } {
  switch (direction) {
    case "RL":
      return { from: "W", to: "E" };
    case "BT":
      return { from: "N", to: "S" };
    case "TB":
      return { from: "S", to: "N" };
    default:
      return { from: "E", to: "W" };
  }
}

function facingSides(from: Box, to: Box): { from: Side; to: Side } {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { from: "E", to: "W" } : { from: "W", to: "E" };
  }
  return dy >= 0 ? { from: "S", to: "N" } : { from: "N", to: "S" };
}

export function chainSides(
  direction: SwimlaneLayout["direction"],
  source: PositionedNode,
  target: PositionedNode,
  feedback: boolean,
): { from: Side; to: Side } {
  const flow = flowSides(direction);
  if (feedback) return { from: flow.to, to: flow.from };
  if (source.laneId === target.laneId) return flow;
  return facingSides(source.box, target.box);
}

function sideSpan(box: Box, side: Side): number {
  return side === "E" || side === "W" ? box.height : box.width;
}

/**
 * Port on a node face. `shift` moves the port along the face so several edges
 * sharing a side stay visually distinct. Diamond and circle shapes apply the
 * same shift along their real outline instead of collapsing onto a vertex.
 */
export function sidePort(box: Box, side: Side, shape: string, shift = 0): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const inset = Math.min(6, box.width / 4, box.height / 4);

  if (shape === "diamond") {
    const hw = box.width / 2;
    const hh = box.height / 2;
    const along = (span: number): number => clamp(0.5 + shift / Math.max(1, span), 0.05, 0.95);
    switch (side) {
      case "E": {
        const t = along(box.height);
        return { x: cx + hw * (1 - 2 * Math.abs(t - 0.5)), y: box.y + box.height * t };
      }
      case "W": {
        const t = along(box.height);
        return { x: cx - hw * (1 - 2 * Math.abs(t - 0.5)), y: box.y + box.height * t };
      }
      case "S": {
        const t = along(box.width);
        return { x: box.x + box.width * t, y: cy + hh * (1 - 2 * Math.abs(t - 0.5)) };
      }
      case "N": {
        const t = along(box.width);
        return { x: box.x + box.width * t, y: cy - hh * (1 - 2 * Math.abs(t - 0.5)) };
      }
    }
  }

  if (shape === "circle") {
    const rx = box.width / 2;
    const ry = box.height / 2;
    switch (side) {
      case "E": {
        const dy = clamp(shift, -ry * 0.85, ry * 0.85);
        return { x: cx + rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)), y: cy + dy };
      }
      case "W": {
        const dy = clamp(shift, -ry * 0.85, ry * 0.85);
        return { x: cx - rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2)), y: cy + dy };
      }
      case "S": {
        const dx = clamp(shift, -rx * 0.85, rx * 0.85);
        return { x: cx + dx, y: cy + ry * Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2)) };
      }
      case "N": {
        const dx = clamp(shift, -rx * 0.85, rx * 0.85);
        return { x: cx + dx, y: cy - ry * Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2)) };
      }
    }
  }

  if (shape === "stadium") {
    const r = box.height / 2;
    if (side === "E" || side === "W") {
      const y = clamp(cy + shift, box.y + 2, box.y + box.height - 2);
      const dy = y - cy;
      const dx = Math.sqrt(Math.max(0, r * r - dy * dy));
      return side === "W"
        ? { x: box.x + r - dx, y }
        : { x: box.x + box.width - r + dx, y };
    }
    const x = clamp(cx + shift, box.x + r, box.x + box.width - r);
    return { x, y: side === "N" ? box.y : box.y + box.height };
  }

  if (side === "E" || side === "W") {
    const y = clamp(cy + shift, box.y + inset, box.y + box.height - inset);
    return { x: side === "W" ? box.x : box.x + box.width, y };
  }
  const x = clamp(cx + shift, box.x + inset, box.x + box.width - inset);
  return { x, y: side === "N" ? box.y : box.y + box.height };
}

/** Evenly spread port offsets for `count` attachments on one node face. */
export function sidePortOffsets(count: number, box: Box, side: Side): number[] {
  if (count <= 0) return [];
  const span = sideSpan(box, side);
  const inset = Math.min(6, span / 4);
  const usable = Math.max(0, span - inset * 2);
  const step = count > 1 ? usable / count : 0;
  return Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * step);
}

/**
 * Project a port that ELK placed on a node's bounding box onto the real shape
 * outline, keeping the approach axis so orthogonality is preserved.
 */
export function projectPort(box: Box, side: Side, shape: string, point: Point): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  switch (shape) {
    case "diamond": {
      const hw = box.width / 2;
      const hh = box.height / 2;
      if (side === "E" || side === "W") {
        const t = clamp(0.5 + (point.y - cy) / box.height, 0.05, 0.95);
        const reach = hw * (1 - 2 * Math.abs(t - 0.5));
        return { x: side === "E" ? cx + reach : cx - reach, y: box.y + box.height * t };
      }
      const t = clamp(0.5 + (point.x - cx) / box.width, 0.05, 0.95);
      const reach = hh * (1 - 2 * Math.abs(t - 0.5));
      return { x: box.x + box.width * t, y: side === "S" ? cy + reach : cy - reach };
    }
    case "circle": {
      const rx = box.width / 2;
      const ry = box.height / 2;
      if (side === "E" || side === "W") {
        const dy = clamp(point.y - cy, -ry * 0.98, ry * 0.98);
        const reach = rx * Math.sqrt(Math.max(0, 1 - (dy / ry) ** 2));
        return { x: side === "E" ? cx + reach : cx - reach, y: cy + dy };
      }
      const dx = clamp(point.x - cx, -rx * 0.98, rx * 0.98);
      const reach = ry * Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2));
      return { x: cx + dx, y: side === "S" ? cy + reach : cy - reach };
    }
    case "stadium":
    case "rounded": {
      const radius = shape === "stadium" ? box.height / 2 : 6;
      const straight =
        side === "E" || side === "W"
          ? Math.max(0, box.height / 2 - radius)
          : Math.max(0, box.width / 2 - radius);
      if (side === "E" || side === "W") {
        const dy = clamp(point.y - cy, -box.height / 2, box.height / 2);
        const beyond = Math.max(0, Math.abs(dy) - straight);
        const dx = Math.sqrt(Math.max(0, radius * radius - beyond * beyond));
        return {
          x: side === "E" ? box.x + box.width - radius + dx : box.x + radius - dx,
          y: cy + dy,
        };
      }
      const dx = clamp(point.x - cx, -box.width / 2, box.width / 2);
      const beyond = Math.max(0, Math.abs(dx) - straight);
      const dyArc = Math.sqrt(Math.max(0, radius * radius - beyond * beyond));
      return {
        x: cx + dx,
        y: side === "S" ? box.y + box.height - radius + dyArc : box.y + radius - dyArc,
      };
    }
    default: {
      if (side === "E" || side === "W") {
        const y = clamp(point.y, box.y + 0.5, box.y + box.height - 0.5);
        return { x: side === "E" ? box.x + box.width : box.x, y };
      }
      const x = clamp(point.x, box.x + 0.5, box.x + box.width - 0.5);
      return { x, y: side === "S" ? box.y + box.height : box.y };
    }
  }
}

export function outerStub(portPoint: Point, side: Side, dist = CLEAR): Point {
  switch (side) {
    case "E":
      return { x: portPoint.x + dist, y: portPoint.y };
    case "W":
      return { x: portPoint.x - dist, y: portPoint.y };
    case "S":
      return { x: portPoint.x, y: portPoint.y + dist };
    case "N":
      return { x: portPoint.x, y: portPoint.y - dist };
  }
}

/**
 * Distance the search stub must travel to clear the node's own padded bounding
 * box. Diamond, circle and stadium ports sit inside their bounding box, so a
 * fixed 8px stub would start the A* search inside the node itself.
 */
export function stubDistance(point: Point, side: Side, box: Box): number {
  switch (side) {
    case "E":
      return Math.max(CLEAR, box.x + box.width + ENDPOINT_PAD + CLEAR - point.x);
    case "W":
      return Math.max(CLEAR, point.x - (box.x - ENDPOINT_PAD - CLEAR));
    case "S":
      return Math.max(CLEAR, box.y + box.height + ENDPOINT_PAD + CLEAR - point.y);
    case "N":
      return Math.max(CLEAR, point.y - (box.y - ENDPOINT_PAD - CLEAR));
  }
}
