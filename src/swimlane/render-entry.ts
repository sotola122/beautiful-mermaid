import type { RenderOptions } from "../types.js";
import { DiagramRenderError } from "../errors.js";
import { assertFiniteGeometry } from "../geometry-guard.js";
import { layoutSwimlane } from "./layout.js";
import { parseSwimlane } from "./parser.js";
import { renderSwimlaneSvg } from "./renderer.js";
import type { DiagramColors } from "../theme.js";
import { withFontMetrics } from "../text-metrics.js";

export function renderSwimlaneSVG(
  source: string,
  colors: DiagramColors,
  font: string,
  transparent: boolean,
  idPrefix = "",
  options: RenderOptions = {},
): string {
  const parsed = parseSwimlane(source);
  const errors = parsed.diagnostics.filter((item) => item.severity === "error");
  if (errors.length) {
    throw new DiagramRenderError(errors[0]?.message ?? "swimlane parse failed", errors);
  }
  return withFontMetrics(font, () => {
    const layout = layoutSwimlane(parsed.diagram, { ...options, font, idPrefix });
    assertFiniteGeometry(layout, "swimlane");
    return renderSwimlaneSvg(
      layout,
      { ...colors, swimlane: options.swimlane ?? colors.swimlane },
      font,
      transparent,
      idPrefix,
      parsed.diagram.accessibility,
    );
  });
}
