import { DiagramRenderError, type DiagramDiagnostic } from './errors.ts'

export const BM_E_NONFINITE_GEOMETRY = 'BM_E_NONFINITE_GEOMETRY'
/** The layout has no positive size: the source declares no drawable element. */
export const BM_E_EMPTY_DIAGRAM = 'BM_E_EMPTY_DIAGRAM'

const MAX_PROBLEMS = 8

/**
 * Walk a layout result and throw `DiagramRenderError` when any numeric
 * value is non-finite (`BM_E_NONFINITE_GEOMETRY`), or when the top-level
 * `width`/`height` is not positive (`BM_E_EMPTY_DIAGRAM`).
 *
 * Layout engines (ELK, sequence, xychart, swimlane) all produce plain
 * objects, arrays and Maps of numbers, so a single structural walk is
 * enough for every diagram type. Strings, booleans, functions and
 * `undefined` are ignored.
 */
export function assertFiniteGeometry(layout: unknown, kind: string): void {
  const problems: DiagramDiagnostic[] = []
  const seen = new WeakSet<object>()

  const visit = (value: unknown, path: string, root: boolean): void => {
    if (problems.length >= MAX_PROBLEMS) return
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        problems.push({ code: BM_E_NONFINITE_GEOMETRY, severity: 'error', message: `${path} = ${value}`, path })
      }
      return
    }
    if (value === null || typeof value !== 'object') return
    if (seen.has(value)) return
    seen.add(value)

    if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}[${index}]`, false))
      return
    }
    if (value instanceof Map) {
      for (const [k, v] of value) visit(v, `${path}[${String(k)}]`, false)
      return
    }
    if (value instanceof Set) {
      let index = 0
      for (const v of value) visit(v, `${path}[${index++}]`, false)
      return
    }
    for (const [k, v] of Object.entries(value)) {
      const childPath = `${path}.${k}`
      if (root && (k === 'width' || k === 'height') && typeof v === 'number' && v <= 0) {
        problems.push({
          code: BM_E_EMPTY_DIAGRAM,
          severity: 'error',
          message: `${childPath} = ${v} (must be > 0)`,
          path: childPath,
        })
        continue
      }
      visit(v, childPath, false)
    }
  }

  visit(layout, kind, true)

  const first = problems[0]
  if (!first) return
  const summary = first.code === BM_E_EMPTY_DIAGRAM
    ? `${kind}: diagram has nothing to draw (${first.message})`
    : `${kind}: layout produced non-finite geometry (${first.message})`
  throw new DiagramRenderError(summary, problems)
}
