/**
 * Tests for the text-metrics module: per-character advance tables checked
 * against string widths Chrome measured for the two font stacks the
 * renderers emit (fixture data, no browser at test time).
 */
import { describe, it, expect } from 'bun:test'
import { measureTextWidth, measureMultilineText, withFontMetrics } from '../text-metrics'
import { renderMermaidSVG } from '../index'
import chrome from './testdata/text-metrics-chrome.json'

interface MeasuredRow {
  text: string
  size: number
  weight: number
  inter: number
  noto: number
}

const rows: MeasuredRow[] = chrome.rows
const TOLERANCE = 0.02

function relativeError(estimate: number, measured: number): number {
  return estimate / measured - 1
}

describe('measureTextWidth against Chrome-measured widths', () => {
  it('has a corpus covering Latin, Japanese, half-width kana, digits/hex and long labels', () => {
    const texts = new Set(rows.map((row) => row.text))
    expect(texts.has('ﾊﾝｶｸｶﾀｶﾅ ﾃｽﾄ')).toBe(true)
    expect(texts.has('条件分岐を判定する')).toBe(true)
    expect(texts.has('0xDEADBEEF')).toBe(true)
    expect([...texts].some((text) => text.length > 70)).toBe(true)
  })

  for (const [stack, font] of [
    ['inter', 'Inter'],
    ['noto', 'Noto Sans CJK JP'],
  ] as const) {
    it(`stays within ±2% for the ${font} stack`, () => {
      const outliers = rows
        .map((row) => ({
          row,
          error: relativeError(
            withFontMetrics(font, () => measureTextWidth(row.text, row.size, row.weight)),
            row[stack],
          ),
        }))
        .filter(({ error }) => Math.abs(error) > TOLERANCE)
        .map(({ row, error }) => `${row.size}px/${row.weight} ${(error * 100).toFixed(1)}% "${row.text}"`)
      expect(outliers).toEqual([])
    })
  }

  it('is the Inter table outside any render scope', () => {
    for (const row of rows) {
      expect(measureTextWidth(row.text, row.size, row.weight)).toBe(
        withFontMetrics('Inter', () => measureTextWidth(row.text, row.size, row.weight)),
      )
    }
  })

  it('fits both stacks for a font family without a table', () => {
    for (const row of rows) {
      const width = withFontMetrics("'Some Other Sans', sans-serif", () =>
        measureTextWidth(row.text, row.size, row.weight),
      )
      expect(relativeError(width, Math.max(row.inter, row.noto))).toBeGreaterThan(-TOLERANCE)
    }
  })
})

describe('measureTextWidth character classes', () => {
  it('gives combining marks zero width', () => {
    expect(measureTextWidth('cafe\u0301', 13, 500)).toBe(measureTextWidth('café', 13, 500))
  })

  it('measures precomposed letters outside Latin-1 like their base letter', () => {
    expect(measureTextWidth('Ő', 13, 500)).toBe(measureTextWidth('O', 13, 500))
  })

  it('measures full-width forms at 1 em and half-width kana at 1/2 em', () => {
    expect(measureTextWidth('データ', 10, 400)).toBe(30)
    expect(measureTextWidth('ﾃﾞｰﾀ', 10, 400)).toBe(20)
  })

  it('returns 0 for empty text', () => {
    expect(measureTextWidth('', 13, 500)).toBe(0)
  })
})

describe('measureMultilineText', () => {
  it('uses the widest line and one line height per line', () => {
    const metrics = measureMultilineText('short\na much longer line', 11, 400)
    expect(metrics.width).toBe(measureTextWidth('a much longer line', 11, 400))
    expect(metrics.height).toBeCloseTo(2 * 11 * 1.3)
  })
})

describe('withFontMetrics scope', () => {
  it('restores the previous table when the render throws', () => {
    const before = measureTextWidth('Validate Request', 13, 500)
    expect(() =>
      withFontMetrics('Noto Sans CJK JP', () => {
        throw new Error('boom')
      }),
    ).toThrow('boom')
    expect(measureTextWidth('Validate Request', 13, 500)).toBe(before)
  })

  it('unwinds nested scopes in order', () => {
    const outer = withFontMetrics('Noto Sans CJK JP', () => {
      withFontMetrics('Inter', () => measureTextWidth('Hello World', 13, 500))
      return measureTextWidth('Hello World', 13, 500)
    })
    expect(outer).toBe(withFontMetrics('Noto Sans CJK JP', () => measureTextWidth('Hello World', 13, 500)))
  })

  it('a failed render with another font does not change the next render', () => {
    const source = 'graph LR\n  A[Validate Request] -->|grant pub tel/v1/{id}/#| B[Process Request]'
    const first = renderMermaidSVG(source, { font: 'Inter' })
    // An empty flowchart fails inside the render scope (no positive size).
    expect(() => renderMermaidSVG('graph TD', { font: 'Noto Sans CJK JP' })).toThrow()
    expect(renderMermaidSVG(source, { font: 'Inter' })).toBe(first)
  })

  it('sizes labels for the requested font', () => {
    const source = 'graph LR\n  A[Validate Request] --> B[Process Request]'
    const inter = renderMermaidSVG(source, { font: 'Inter' })
    const noto = renderMermaidSVG(source, { font: 'Noto Sans CJK JP' })
    const width = (svg: string) => Number(/viewBox="0 0 ([\d.]+)/.exec(svg)![1])
    expect(width(noto)).toBeLessThan(width(inter))
  })
})
