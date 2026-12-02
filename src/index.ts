// ============================================================================
// beautiful-mermaid — public API
//
// Renders Mermaid diagrams to styled SVG strings.
// Framework-agnostic, no DOM required. Pure TypeScript.
//
// Supported diagram types:
//   - Flowcharts (graph TD / flowchart LR)
//   - State diagrams (stateDiagram-v2)
//   - Sequence diagrams (sequenceDiagram)
//   - Class diagrams (classDiagram)
//   - ER diagrams (erDiagram)
//   - XY charts (xychart-beta)
//   - Swimlanes (swimlane / swimlane-beta)
//
// Theming uses CSS custom properties (--bg, --fg, + optional enrichment).
// See src/theme.ts for the full variable system.
//
// Usage:
//   import { renderMermaidSVG } from 'beautiful-mermaid'
//   const svg = renderMermaidSVG('graph TD\n  A --> B')
// ============================================================================

export type { RenderOptions, MermaidGraph, PositionedGraph } from './types.js'
export type { DiagramColors, ThemeName, SwimlaneTheme } from './theme.js'
export { fromShikiTheme, THEMES, DEFAULTS } from './theme.js'
export { parseMermaid } from './parser.js'
export { renderMermaidASCII, renderMermaidAscii } from './ascii/index.js'
export type { AsciiRenderOptions } from './ascii/index.js'

import { decodeXML } from 'entities'
import { parseMermaid } from './parser.js'
import { layoutGraphSync } from './layout.js'
import { renderSvg } from './renderer.js'
import type { RenderOptions } from './types.js'
import type { DiagramColors } from './theme.js'
import { DEFAULTS } from './theme.js'

import { parseSequenceDiagram } from './sequence/parser.js'
import { layoutSequenceDiagram } from './sequence/layout.js'
import { renderSequenceSvg } from './sequence/renderer.js'
import { parseClassDiagram } from './class/parser.js'
import { layoutClassDiagramSync } from './class/layout.js'
import { renderClassSvg } from './class/renderer.js'
import { parseErDiagram } from './er/parser.js'
import { layoutErDiagramSync } from './er/layout.js'
import { renderErSvg } from './er/renderer.js'
import { parseXYChart } from './xychart/parser.js'
import { layoutXYChart } from './xychart/layout.js'
import { renderXYChartSvg } from './xychart/renderer.js'
import { detectExtendedKind, isWireglyphSource } from './detect.js'
import { detectRegistered, registerDiagram } from './diagram-registry.js'
import { swimlaneDiagramModule } from './swimlane/module.js'
import { DiagramRenderError } from './errors.js'
import { assertFiniteGeometry } from './geometry-guard.js'
import { withFontMetrics } from './text-metrics.js'
import { defaultIdPrefix } from './shared/svg-ids.js'

registerDiagram(swimlaneDiagramModule)

export { DiagramRenderError } from './errors.js'
export { registerDiagram } from './diagram-registry.js'
export type { DiagramDiagnostic } from './errors.js'
export { detectExtendedKind, isWireglyphSource, firstKeywordLine } from './detect.js'

/**
 * Detect the diagram type from the mermaid source text.
 * Returns the type keyword used for routing to the correct pipeline.
 */
function detectDiagramType(text: string): 'flowchart' | 'sequence' | 'class' | 'er' | 'xychart' {
  const firstLine = text.trim().split(/[\n;]/)[0]?.trim().toLowerCase() ?? ''

  if (/^xychart(-beta)?\b/.test(firstLine)) return 'xychart'
  if (/^sequencediagram\s*$/.test(firstLine)) return 'sequence'
  if (/^classdiagram\s*$/.test(firstLine)) return 'class'
  if (/^erdiagram\s*$/.test(firstLine)) return 'er'

  // Default: flowchart/state (handled by parseMermaid internally)
  return 'flowchart'
}

/**
 * Build a DiagramColors object from render options.
 * Uses DEFAULTS for bg/fg when not provided, and passes through
 * optional enrichment colors (line, accent, muted, surface, border).
 */
function buildColors(options: RenderOptions): DiagramColors {
  return {
    bg: options.bg ?? DEFAULTS.bg,
    fg: options.fg ?? DEFAULTS.fg,
    line: options.line,
    accent: options.accent,
    muted: options.muted,
    surface: options.surface,
    border: options.border,
    swimlane: options.swimlane,
  }
}

/**
 * Render Mermaid diagram text to an SVG string — synchronously.
 *
 * Uses elk.bundled.js with a direct FakeWorker bypass (no setTimeout(0) delay).
 * The ELK singleton is created lazily on first use and cached forever.
 *
 * Use this in React components with useMemo() to avoid flash:
 *   const svg = useMemo(() => renderMermaidSVG(code, opts), [code])
 *
 * @param text - Mermaid source text
 * @param options - Rendering options (colors, font, spacing)
 * @returns A self-contained SVG string
 *
 * @example
 * ```ts
 * const svg = renderMermaidSVG('graph TD\n  A --> B')
 *
 * // With theme
 * const svg = renderMermaidSVG('graph TD\n  A --> B', {
 *   bg: '#1a1b26', fg: '#a9b1d6'
 * })
 *
 * // With CSS variables (for live theme switching)
 * const svg = renderMermaidSVG('graph TD\n  A --> B', {
 *   bg: 'var(--background)', fg: 'var(--foreground)', transparent: true
 * })
 * ```
 */
export function renderMermaidSVG(
  text: string,
  options: RenderOptions = {}
): string {
  return withFontMetrics(options.font ?? 'Inter', () => renderInFontScope(text, options))
}

function renderInFontScope(text: string, options: RenderOptions): string {
  // Decode XML entities that may leak from markdown parsers (e.g. rehype-raw).
  // Without this, escapeXml() double-encodes them: &lt; → &amp;lt; → literal "&lt;" in SVG.
  text = decodeXML(text)

  if (isWireglyphSource(text)) {
    const kind = detectExtendedKind(text) ?? 'packet'
    throw new DiagramRenderError(
      `${kind} diagrams are rendered by @sotola122/wireglyph, not beautiful-mermaid`,
      [
        {
          code: 'BM_E_ROUTE_WIREGYPH',
          severity: 'error',
          message: `${kind} diagrams are rendered by @sotola122/wireglyph`,
        },
      ],
    )
  }

  const colors = buildColors(options)
  const font = options.font ?? 'Inter'
  const transparent = options.transparent ?? false
  const idPrefix = options.idPrefix ?? defaultIdPrefix(text, options)
  const registered = detectRegistered(text)
  if (registered) {
    return registered.render(text, colors, font, transparent, { ...options, idPrefix })
  }
  const diagramType = detectDiagramType(text)

  const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith('%%'))

  switch (diagramType) {
    case 'sequence': {
      const diagram = parseSequenceDiagram(lines)
      const positioned = layoutSequenceDiagram(diagram, options)
      assertFiniteGeometry(positioned, 'sequence')
      return renderSequenceSvg(positioned, colors, font, transparent, idPrefix)
    }
    case 'class': {
      const diagram = parseClassDiagram(lines)
      const positioned = layoutClassDiagramSync(diagram, options)
      assertFiniteGeometry(positioned, 'class')
      return renderClassSvg(positioned, colors, font, transparent, idPrefix)
    }
    case 'er': {
      const diagram = parseErDiagram(lines)
      const positioned = layoutErDiagramSync(diagram, options)
      assertFiniteGeometry(positioned, 'er')
      return renderErSvg(positioned, colors, font, transparent)
    }
    case 'xychart': {
      const chart = parseXYChart(lines)
      const positioned = layoutXYChart(chart, options)
      assertFiniteGeometry(positioned, 'xychart')
      return renderXYChartSvg(positioned, colors, font, transparent, options.interactive ?? false)
    }
    case 'flowchart':
    default: {
      const graph = parseMermaid(text)
      const positioned = layoutGraphSync(graph, options)
      assertFiniteGeometry(positioned, 'flowchart')
      return renderSvg(positioned, colors, font, transparent, idPrefix)
    }
  }
}

/**
 * Render Mermaid diagram text to an SVG string — async.
 *
 * Same result as renderMermaidSVG() but returns a Promise.
 * Useful in async contexts (server handlers, data loaders, etc.)
 */
export async function renderMermaidSVGAsync(
  text: string,
  options: RenderOptions = {}
): Promise<string> {
  return renderMermaidSVG(text, options)
}

// ---------------------------------------------------------------------------
// Backward-compatible aliases
// ---------------------------------------------------------------------------

/** @deprecated Use `renderMermaidSVG` */
export const renderMermaidSync = renderMermaidSVG

/** @deprecated Use `renderMermaidSVGAsync` */
export const renderMermaid = renderMermaidSVGAsync
