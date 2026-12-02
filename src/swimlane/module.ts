import { detectExtendedKind } from "../detect.js";
import type { RegisteredDiagram } from "../diagram-registry.js";
import { parseSwimlane } from "./parser.js";
import { layoutSwimlane } from "./layout.js";
import { renderSwimlaneSVG } from "./render-entry.js";

export const swimlaneDiagramModule: RegisteredDiagram = {
  id: "swimlane",
  detect: (text) => detectExtendedKind(text) === "swimlane",
  parse: (text) => parseSwimlane(text).diagram,
  layout: (parsed, options) => layoutSwimlane(parsed as Parameters<typeof layoutSwimlane>[0], options),
  render: (text, colors, font, transparent, options) =>
    renderSwimlaneSVG(text, colors, font, transparent, options.idPrefix ?? "", options),
};
