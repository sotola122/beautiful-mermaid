/**
 * Regressions found by the SVG audit (adversarial inputs, inline embedding,
 * rasterized review). Each test pins one defect at the layout or SVG level.
 */
import { describe, expect, test } from 'bun:test'
import { renderMermaidSVG } from '../index.ts'
import { parseSequenceDiagram } from '../sequence/parser.ts'
import { layoutSequenceDiagram } from '../sequence/layout.ts'
import { parseXYChart } from '../xychart/parser.ts'
import { parseClassDiagram } from '../class/parser.ts'
import { layoutXYChart } from '../xychart/layout.ts'
import { parseSwimlane } from '../swimlane/parser.ts'
import { layoutSwimlane } from '../swimlane/layout.ts'
import { DiagramRenderError } from '../errors.ts'
import { measureTextWidth, LINE_HEIGHT_RATIO } from '../text-metrics.ts'
import { FONT_SIZES, FONT_WEIGHTS } from '../styles.ts'
import { renderedLabelBox, segmentBoxDistance } from './support/swimlane-geometry.ts'

const lines = (source: string) =>
  source.split('\n').map((line) => line.trim()).filter((line) => line.length > 0)

describe('SVG ids of diagrams inlined in one page', () => {
  const sources = [
    'graph LR\n  A --> B',
    'sequenceDiagram\n  A->>B: hi\n  B-->>A: ok',
    'classDiagram\n  A <|-- B\n  B --> C\n  C *-- D\n  D o-- E',
    'swimlane LR\nlane a\n  x\nlane b\n  y\nx -> y',
  ]
  const ids = (svg: string) => [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!)
  const refs = (svg: string) => [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!)

  test('different diagrams rendered without idPrefix share no id', () => {
    for (const source of sources) {
      const light = renderMermaidSVG(source, { accent: '#ff0000' })
      const dark = renderMermaidSVG(source, { accent: '#00cc00' })
      expect(ids(light).length).toBeGreaterThan(0)
      expect(ids(light).filter((id) => ids(dark).includes(id))).toEqual([])
    }
  })

  test('every marker reference resolves inside its own SVG and carries the idPrefix', () => {
    for (const source of sources) {
      const svg = renderMermaidSVG(source, { idPrefix: 'fig7-' })
      const defined = ids(svg)
      expect(refs(svg).length).toBeGreaterThan(0)
      for (const ref of refs(svg)) expect(defined).toContain(ref)
      for (const id of defined) expect(id.startsWith('fig7-')).toBe(true)
    }
  })

  test('the default prefix is deterministic', () => {
    expect(renderMermaidSVG(sources[0]!)).toBe(renderMermaidSVG(sources[0]!))
  })
})

describe('render options that reach the SVG root', () => {
  test('font and colour values with XML/CSS metacharacters stay well-formed', () => {
    const svg = renderMermaidSVG('graph LR\n  A --> B', {
      font: "Tom & Jerry's <Sans>",
      bg: 'var(--x, "#fff")',
    })
    const head = svg.slice(0, svg.indexOf('</style>'))
    expect(head).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/)
    expect(head).not.toContain('<Sans>')
    expect(head).toContain("font-family: 'Tom &amp; Jerry\\&#39;s &lt;Sans&gt;'")
    expect(head).toContain('--bg:var(--x, &quot;#fff&quot;)')
  })
})

describe('sequence layout', () => {
  const edgeLineHeight = FONT_SIZES.edgeLabel * LINE_HEIGHT_RATIO

  test('a block nested at the same message gets its own header tab inside the outer block', () => {
    const diagram = layoutSequenceDiagram(parseSequenceDiagram(lines(`sequenceDiagram
      participant A
      participant B
      opt telemetry continues
        loop every 5s
          A->>B: tick
        end
      end`)))
    const loop = diagram.blocks.find((block) => block.type === 'loop')!
    const opt = diagram.blocks.find((block) => block.type === 'opt')!
    const tabHeight = 18
    expect(loop.y).toBeGreaterThanOrEqual(opt.y + tabHeight)
    expect(loop.x).toBeGreaterThan(opt.x)
    expect(loop.x + loop.width).toBeLessThan(opt.x + opt.width)
    expect(loop.y + loop.height).toBeLessThan(opt.y + opt.height)
    // The tick message label stays below the inner tab.
    const tick = diagram.messages[0]!
    expect(tick.y - 10 - edgeLineHeight / 2).toBeGreaterThan(loop.y + tabHeight)
  })

  test('an else label sharing columns with the next message label sits above it', () => {
    const diagram = layoutSequenceDiagram(parseSequenceDiagram(lines(`sequenceDiagram
      participant C as Client
      participant S as Server
      C->>S: login
      alt Valid credentials
        S-->>C: 200 OK
      else Account locked
        S-->>C: 403 Forbidden
      end`)))
    const block = diagram.blocks[0]!
    const divider = block.dividers[0]!
    const message = diagram.messages[2]!
    const dividerLabelBottom = divider.y + 14 + edgeLineHeight / 2
    const messageLabelTop = message.y - 10 - edgeLineHeight / 2
    // Precondition: the two labels overlap horizontally.
    const dividerRight =
      block.x + 8 + measureTextWidth(`[${divider.label}]`, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel)
    const messageLeft =
      (message.x1 + message.x2) / 2 -
      measureTextWidth(message.label, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel) / 2
    expect(dividerRight).toBeGreaterThan(messageLeft)
    expect(dividerLabelBottom).toBeLessThanOrEqual(messageLabelTop)
  })

  test('a stick-figure actor label does not overlap the first message label', () => {
    const diagram = layoutSequenceDiagram(parseSequenceDiagram(lines(`sequenceDiagram
      actor Tech as Field tech
      participant UI as Fleet UI
      Tech->>UI: scan QR (serial)`)))
    const actor = diagram.actors[0]!
    const actorLabelBottom =
      actor.y + actor.height + 14 + (FONT_SIZES.nodeLabel * LINE_HEIGHT_RATIO) / 2
    const message = diagram.messages[0]!
    expect(message.y - 10 - edgeLineHeight / 2).toBeGreaterThan(actorLabelBottom)
  })
})

describe('xychart', () => {
  test('bars stay inside the plot when zero is outside the value range', () => {
    for (const header of ['xychart-beta', 'xychart-beta horizontal']) {
      const chart = layoutXYChart(parseXYChart(lines(`${header}
        x-axis [t0, t1, t2]
        y-axis "dBm" -100 --> -30
        bar [-90, -60, -40]`)))
      const plot = chart.plotArea
      for (const bar of chart.bars) {
        expect(bar.x).toBeGreaterThanOrEqual(plot.x - 0.01)
        expect(bar.y).toBeGreaterThanOrEqual(plot.y - 0.01)
        expect(bar.x + bar.width).toBeLessThanOrEqual(plot.x + plot.width + 0.01)
        expect(bar.y + bar.height).toBeLessThanOrEqual(plot.y + plot.height + 0.01)
      }
    }
  })

  test('quoted categories may contain commas and lose their quotes', () => {
    const chart = parseXYChart(lines(`xychart-beta
      x-axis [jan, "feb, march", "四 & 月"]
      bar [1, 2, 3]`))
    expect(chart.xAxis.categories).toEqual(['jan', 'feb, march', '四 & 月'])
  })
})

describe('swimlane', () => {
  test('a trailing |label| after the target is a syntax error, not a silently dropped label', () => {
    try {
      parseSwimlane('swimlane LR\nlane a\n  p\nlane b\n  q\np -> q |dropped|')
      throw new Error('expected DiagramRenderError')
    } catch (error) {
      expect(error).toBeInstanceOf(DiagramRenderError)
      expect((error as DiagramRenderError).diagnostics[0]?.code).toBe('SWL_E_SYNTAX')
    }
  })

  test('edge labels do not cover other edges', () => {
    const source = `swimlane LR
lane user "利用者 & <client>"
  start "開始"
  submit "送信する（全角）"
lane api "Backend API"
  validate "Validate a very long request label that should wrap or grow"
  process "Process"
start -> submit
submit ->|送信| validate
validate ->|ok & <done>| process
validate ->|retry| submit
process ->|loop| process`
    const layout = layoutSwimlane(parseSwimlane(source).diagram)
    const covered: string[] = []
    for (const edge of layout.edges) {
      const label = renderedLabelBox(edge)
      if (!label) continue
      for (const other of layout.edges) {
        if (other === edge) continue
        for (let i = 0; i < other.points.length - 1; i += 1) {
          if (segmentBoxDistance(other.points[i]!, other.points[i + 1]!, label) === 0) {
            covered.push(`${edge.label} covers ${other.id}`)
          }
        }
      }
    }
    expect(layout.edges.filter((edge) => edge.label).length).toBe(4)
    expect(covered).toEqual([])
  })
})

describe('class members', () => {
  test('free-text attributes stay verbatim; only Type name / name: Type are structured', () => {
    const cls = parseClassDiagram(lines(`classDiagram
      class A {
        coordinates coin workflow
        TG / CCU workflow
        UART command API
        +name: string
        String id
        -age: Map~string, List~int~~
      }`)).classes[0]!
    expect(cls.attributes.map((m) => [m.visibility, m.name, m.type ?? null])).toEqual([
      ['', 'coordinates coin workflow', null],
      ['', 'TG / CCU workflow', null],
      ['', 'UART command API', null],
      ['+', 'name', 'string'],
      ['', 'id', 'String'],
      ['-', 'age', 'Map~string, List~int~~'],
    ])
  })
})

describe('sequence multi-line text', () => {
  const lh = FONT_SIZES.edgeLabel * LINE_HEIGHT_RATIO
  const diagram = layoutSequenceDiagram(parseSequenceDiagram(lines(`sequenceDiagram
    participant A
    participant B
    participant C
    A->>B: decode decrypt<br/>validate
    Note over A,B: 受信したフレームを復号して検証し、結果を上位層へ通知する長い説明文です
    loop retry
      B->>C: send command<br/>frame
    end`)))

  test('a two-line message label sits wholly above its arrow and below the actor boxes', () => {
    const msg = diagram.messages[0]!
    const actorBottom = diagram.actors[0]!.y + diagram.actors[0]!.height
    const bottom = msg.y - 10 + lh / 2
    const top = msg.y - 10 - lh / 2 - lh
    expect(bottom).toBeLessThan(msg.y)
    expect(top).toBeGreaterThan(actorBottom)
  })

  test('a long note fits its text and a label fits between neighbouring lifelines', () => {
    const note = diagram.notes[0]!
    const textW = measureTextWidth(note.text, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel)
    expect(note.width).toBeGreaterThanOrEqual(textW)
    const msg = diagram.messages[1]!
    const labelW = measureTextWidth('send command', FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel)
    expect(Math.abs(msg.x2 - msg.x1)).toBeGreaterThan(labelW)
  })

  test('the next message clears the previous two-line label', () => {
    const [first, second] = diagram.messages
    // second label top must be below the first arrow
    expect(second!.y - 10 - lh / 2 - lh).toBeGreaterThan(first!.y)
  })
})

