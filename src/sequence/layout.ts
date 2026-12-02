import type { SequenceDiagram, PositionedSequenceDiagram, PositionedActor, Lifeline, PositionedMessage, Activation, PositionedBlock, PositionedNote } from './types.js'
import type { RenderOptions } from '../types.js'
import { estimateTextWidth, FONT_SIZES, FONT_WEIGHTS } from '../styles.js'
import { LINE_HEIGHT_RATIO } from '../text-metrics.js'

/**
 * Widest rendered line of a (possibly multi-line) label.
 *
 * `renderMultilineText` splits on newlines and draws each line separately, so
 * measuring the whole string would sum the lines and overestimate.
 */
function maxLabelLineWidth(label: string, fontSize: number, fontWeight: number): number {
  return Math.max(
    0,
    ...label.split('\n').map((line) => estimateTextWidth(line, fontSize, fontWeight)),
  )
}

// ============================================================================
// Sequence diagram layout engine
//
// Custom timeline-based layout (no ELK — sequence diagrams aren't graphs).
//
// Layout strategy:
//   1. Space actors horizontally based on label widths + min gap
//   2. Stack messages vertically in chronological order
//   3. Track activation boxes via a stack
//   4. Position blocks (loop/alt/opt) as background rectangles
//   5. Position notes next to their target actors
// ============================================================================

/** Layout constants specific to sequence diagrams */
const SEQ = {
  /** Padding around the entire diagram */
  padding: 30,
  /** Minimum gap between actor centers */
  actorGap: 140,
  /** Actor box height */
  actorHeight: 40,
  /** Horizontal padding inside actor boxes */
  actorPadX: 16,
  /** Vertical space between actor boxes and first message */
  headerGap: 20,
  /** Vertical space per message row */
  messageRowHeight: 40,
  /** Extra vertical space for self-messages (they loop back) */
  selfMessageHeight: 30,
  /** Activation box width (narrow rectangle on lifeline) */
  activationWidth: 10,
  /** Block padding (loop/alt borders) */
  blockPadX: 10,
  blockPadTop: 40,
  blockPadBottom: 8,
  /** Extra vertical space before the first message in a block (room for the header label) */
  blockHeaderExtra: 28,
  /** Extra vertical space before a message at a divider boundary (room for else/and label) */
  dividerExtra: 24,
  /** Note dimensions */
  noteWidth: 60,
  notePadX: 12,
  notePadY: 6,
  noteGap: 10,
} as const

/**
 * Lay out a parsed sequence diagram.
 * Returns a fully positioned diagram ready for SVG rendering.
 */
export function layoutSequenceDiagram(
  diagram: SequenceDiagram,
  _options: RenderOptions = {}
): PositionedSequenceDiagram {
  if (diagram.actors.length === 0) {
    return { width: 0, height: 0, actors: [], lifelines: [], messages: [], activations: [], blocks: [], notes: [] }
  }

  // 1. Calculate actor widths and assign horizontal positions (center X)
  const actorWidths = diagram.actors.map(a => {
    const textW = estimateTextWidth(a.label, FONT_SIZES.nodeLabel, FONT_WEIGHTS.nodeLabel)
    return Math.max(textW + SEQ.actorPadX * 2, 80)
  })

  // Build actor ID → index lookup
  const actorIndex = new Map<string, number>()
  for (let i = 0; i < diagram.actors.length; i++) {
    actorIndex.set(diagram.actors[i]!.id, i)
  }

  // A message label between neighbouring actors must fit between their
  // lifelines, or it runs across the next lifeline.
  const labelGap = new Array<number>(diagram.actors.length).fill(0)
  for (const msg of diagram.messages) {
    const a = actorIndex.get(msg.from) ?? 0
    const b = actorIndex.get(msg.to) ?? 0
    if (Math.abs(a - b) !== 1) continue
    const right = Math.max(a, b)
    labelGap[right] = Math.max(labelGap[right]!, maxLabelLineWidth(msg.label, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel) + 24)
  }

  // Build actor center X positions with minimum gap
  const actorCenterX: number[] = []
  let currentX = SEQ.padding + actorWidths[0]! / 2
  for (let i = 0; i < diagram.actors.length; i++) {
    if (i > 0) {
      const minGap = Math.max(SEQ.actorGap, (actorWidths[i - 1]! + actorWidths[i]!) / 2 + 40, labelGap[i]!)
      currentX += minGap
    }
    actorCenterX.push(currentX)
  }

  // 2. Position actors at the top
  const actorY = SEQ.padding
  const actors: PositionedActor[] = diagram.actors.map((a, i) => ({
    id: a.id,
    label: a.label,
    type: a.type,
    x: actorCenterX[i]!,
    y: actorY,
    width: actorWidths[i]!,
    height: SEQ.actorHeight,
  }))

  // 3. Stack messages vertically
  // A stick-figure actor paints its label below the actor box (renderer:
  // centred at y + height + 14), so the first message label must start below it.
  const actorLabelDrop = diagram.actors.some(a => a.type === 'actor')
    ? 14 + (FONT_SIZES.nodeLabel * LINE_HEIGHT_RATIO) / 2
    : 0
  let messageY = actorY + SEQ.actorHeight + SEQ.headerGap + actorLabelDrop
  const edgeLineHeight = FONT_SIZES.edgeLabel * LINE_HEIGHT_RATIO
  // How far a message label reaches above where a one-line label would. The
  // renderer grows a normal label upwards from msg.y - 10 and centres a
  // self-message label beside its loop, so extra lines rise by a full or a
  // half line height respectively.
  const labelRise = (label: string, isSelf: boolean) =>
    ((label.split('\n').length - 1) * edgeLineHeight) / (isSelf ? 2 : 1)
  const messages: PositionedMessage[] = []

  // Nesting: the parser pushes a block on its `end`, so blocks arrive in
  // post-order and a block's nested blocks are exactly the latest still
  // unclaimed blocks that open at or after its first message. A stack of
  // unclaimed blocks rebuilds the tree in one pass; earlier siblings stay on
  // the stack for the enclosing block. `innerLevels` is how many levels of
  // blocks a block wraps; `headerRank` counts the nested blocks that open at
  // the same message, whose header tabs stack inside this one.
  const innerLevels: number[] = []
  const headerRank: number[] = []
  const unclaimed: number[] = []
  diagram.blocks.forEach((block, i) => {
    let levels = 0
    let rank = 0
    while (unclaimed.length > 0 && diagram.blocks[unclaimed[unclaimed.length - 1]!]!.startIndex >= block.startIndex) {
      const inner = unclaimed.pop()!
      levels = Math.max(levels, innerLevels[inner]! + 1)
      if (diagram.blocks[inner]!.startIndex === block.startIndex) rank += headerRank[inner]! + 1
    }
    innerLevels.push(levels)
    headerRank.push(rank)
    unclaimed.push(i)
  })

  // Pre-scan blocks to determine which message indices need extra vertical
  // space for block headers (e.g. "alt [Valid credentials]") or divider
  // labels (e.g. "[else Invalid]"). Without this, messages inside blocks
  // overlap with the header/divider text that sits above them.
  const extraSpaceBefore = new Map<number, number>()
  const addSpaceBefore = (index: number, space: number) =>
    extraSpaceBefore.set(index, (extraSpaceBefore.get(index) ?? 0) + space)
  diagram.blocks.forEach((block, i) => {
    // First message in the block needs room for the block header label;
    // nested blocks opening at the same message each add their own tab.
    addSpaceBefore(block.startIndex, SEQ.blockHeaderExtra)

    // Each divider (else/and) needs room for the divider label
    for (const div of block.dividers) addSpaceBefore(div.index, SEQ.dividerExtra)

    // An outer block's bottom edge sits below its nested blocks' edges.
    if (innerLevels[i]! > 0) addSpaceBefore(block.endIndex + 1, innerLevels[i]! * SEQ.blockPadBottom)
  })

  // Pre-group notes by the message index they follow, so we can position
  // them inline during the message stacking loop (avoids overlap bugs).
  const notesByAfterIndex = new Map<number, typeof diagram.notes>()
  for (const note of diagram.notes) {
    const list = notesByAfterIndex.get(note.afterIndex) ?? []
    list.push(note)
    notesByAfterIndex.set(note.afterIndex, list)
  }
  const positionedNotes: PositionedNote[] = []

  // Track activation stack per actor: array of { startY, depth } objects
  // Depth is used to offset nested activations horizontally for visual clarity
  const activationStacks = new Map<string, { startY: number; depth: number }[]>()
  const activations: Activation[] = []
  const nestingOffset = 4 // Horizontal offset per nesting level

  for (let msgIdx = 0; msgIdx < diagram.messages.length; msgIdx++) {
    const msg = diagram.messages[msgIdx]!
    const fromIdx = actorIndex.get(msg.from) ?? 0
    const toIdx = actorIndex.get(msg.to) ?? 0
    const isSelf = msg.from === msg.to

    // Add extra vertical space if this message sits below a block header or divider
    const extra = extraSpaceBefore.get(msgIdx) ?? 0
    if (extra > 0) messageY += extra
    // A multi-line label reaches above the arrow by its extra lines.
    messageY += labelRise(msg.label, isSelf)

    const x1 = actorCenterX[fromIdx]!
    const x2 = actorCenterX[toIdx]!

    messages.push({
      from: msg.from,
      to: msg.to,
      label: msg.label,
      lineStyle: msg.lineStyle,
      arrowHead: msg.arrowHead,
      x1, x2,
      y: messageY,
      isSelf,
    })

    // Handle activation - track nesting depth for visual offset
    if (msg.activate) {
      if (!activationStacks.has(msg.to)) {
        activationStacks.set(msg.to, [])
      }
      const stack = activationStacks.get(msg.to)!
      const depth = stack.length // Current depth before pushing
      stack.push({ startY: messageY, depth })
    }

    if (msg.deactivate) {
      const stack = activationStacks.get(msg.from)
      if (stack && stack.length > 0) {
        const { startY, depth } = stack.pop()!
        const idx = actorIndex.get(msg.from) ?? 0
        // Offset nested activations to the right for visual distinction
        const xOffset = depth * nestingOffset
        activations.push({
          actorId: msg.from,
          x: actorCenterX[idx]! - SEQ.activationWidth / 2 + xOffset,
          topY: startY,
          bottomY: messageY,
          width: SEQ.activationWidth,
        })
      }
    }

    // Advance messageY past the message itself
    messageY += isSelf ? SEQ.selfMessageHeight + SEQ.messageRowHeight : SEQ.messageRowHeight

    // Position notes that appear after this message.
    // Notes start below the self-message loop (if self) or below the arrow,
    // and consecutive notes stack vertically. If notes extend beyond the
    // normal message advance, push messageY further so subsequent messages
    // don't overlap.
    const notesForMsg = notesByAfterIndex.get(msgIdx)
    if (notesForMsg && notesForMsg.length > 0) {
      // Self-message loops extend selfMessageHeight below msg.y;
      // normal arrows sit at msg.y with no extension below.
      const selfLoopExtra = isSelf ? SEQ.selfMessageHeight : 0
      let noteY = messages[msgIdx]!.y + selfLoopExtra + 8

      for (const note of notesForMsg) {
        const noteW = Math.max(
          SEQ.noteWidth,
          maxLabelLineWidth(note.text, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel) + SEQ.notePadX * 2
        )
        const noteH = note.text.split('\n').length * edgeLineHeight + SEQ.notePadY * 2

        // X positioning based on actor position and note type
        const firstActorIdx = actorIndex.get(note.actorIds[0] ?? '') ?? 0
        let noteX: number
        if (note.position === 'left') {
          noteX = actorCenterX[firstActorIdx]! - actorWidths[firstActorIdx]! / 2 - noteW - SEQ.noteGap
        } else if (note.position === 'right') {
          noteX = actorCenterX[firstActorIdx]! + actorWidths[firstActorIdx]! / 2 + SEQ.noteGap
        } else {
          // over — center between first and last actor
          if (note.actorIds.length > 1) {
            const lastActorIdx = actorIndex.get(note.actorIds[note.actorIds.length - 1] ?? '') ?? firstActorIdx
            noteX = (actorCenterX[firstActorIdx]! + actorCenterX[lastActorIdx]!) / 2 - noteW / 2
          } else {
            noteX = actorCenterX[firstActorIdx]! - noteW / 2
          }
        }

        positionedNotes.push({
          text: note.text,
          x: noteX,
          y: noteY,
          width: noteW,
          height: noteH,
          position: note.position,
          actors: note.actorIds,
        })

        noteY += noteH + 4 // Stack next note below with gap
      }

      // Push messageY forward if notes extended beyond the normal advance.
      // Add half a row height so the next message's label (rendered at msg.y - 6)
      // has clearance from the last note's bottom edge.
      messageY = Math.max(messageY, noteY + SEQ.messageRowHeight / 2)
    }
  }

  // Close any unclosed activations (preserving depth for offset)
  for (const [actorId, stack] of activationStacks) {
    for (const { startY, depth } of stack) {
      const idx = actorIndex.get(actorId) ?? 0
      const xOffset = depth * nestingOffset
      activations.push({
        actorId,
        x: actorCenterX[idx]! - SEQ.activationWidth / 2 + xOffset,
        topY: startY,
        bottomY: messageY - SEQ.messageRowHeight / 2,
        width: SEQ.activationWidth,
      })
    }
  }

  // 4. Position blocks (loop/alt/opt)
  const blocks: PositionedBlock[] = diagram.blocks.map((block, blockIdx) => {
    // Block spans from the Y of startIndex to endIndex messages; an outer
    // block keeps a margin around the blocks nested inside it. The header
    // sits above the full extent of the first message label.
    const levels = innerLevels[blockIdx]!
    const startMsg = messages[block.startIndex]
    const endMsg = messages[block.endIndex]
    const contentTop = startMsg ? startMsg.y - labelRise(startMsg.label, startMsg.isSelf) : messageY
    const blockTop = contentTop - SEQ.blockPadTop - headerRank[blockIdx]! * SEQ.blockHeaderExtra
    const blockBottom = (endMsg?.y ?? messageY) + SEQ.blockPadBottom + 12 + levels * SEQ.blockPadBottom

    // Block width spans all actors involved in its messages
    const involvedActors = new Set<number>()
    for (let mi = block.startIndex; mi <= block.endIndex; mi++) {
      const m = diagram.messages[mi]
      if (m) {
        involvedActors.add(actorIndex.get(m.from) ?? 0)
        involvedActors.add(actorIndex.get(m.to) ?? 0)
      }
    }
    // Fallback: span all actors if none involved
    if (involvedActors.size === 0) {
      for (let ai = 0; ai < diagram.actors.length; ai++) involvedActors.add(ai)
    }
    const minIdx = Math.min(...involvedActors)
    const maxIdx = Math.max(...involvedActors)
    const padX = SEQ.blockPadX * (1 + levels)
    const blockLeft = actorCenterX[minIdx]! - actorWidths[minIdx]! / 2 - padX
    const blockRight = actorCenterX[maxIdx]! + actorWidths[maxIdx]! / 2 + padX

    // Position dividers above their first message. The renderer centres the
    // divider label at divider.y + 14 and the message label at msg.y - 10.
    // Offset 28 suffices when the left-aligned divider label and the message
    // label do not share horizontal space; when they do (e.g. "[Account
    // locked]" next to "403 Forbidden"), the divider moves up until its label
    // bottom clears the message label top by 2px.
    const dividers = block.dividers.map(d => {
      const msg = messages[d.index]
      const msgY = msg?.y ?? messageY
      let offset = 28

      if (d.label && msg?.label) {
        const divLabelText = `[${d.label}]`
        const divLabelW = maxLabelLineWidth(divLabelText, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel)
        const divLabelLeft = blockLeft + 8
        const divLabelRight = divLabelLeft + divLabelW

        const msgLabelW = maxLabelLineWidth(msg.label, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel)
        // Self-messages render labels at x1 + 38 (left-aligned); normal
        // messages center the label between the two actor lifelines.
        const msgLabelLeft = msg.isSelf
          ? msg.x1 + 38
          : (msg.x1 + msg.x2) / 2 - msgLabelW / 2
        const msgLabelRight = msgLabelLeft + msgLabelW

        if (divLabelRight > msgLabelLeft && divLabelLeft < msgLabelRight) {
          // Divider label centred at divider.y + 14; message label lines stack
          // upwards from a last line centred at msg.y - 10.
          const divLines = d.label.split('\n').length
          const msgLines = msg.label.split('\n').length
          offset = Math.max(offset, 10 + 14 + 2 + ((divLines + 1) * edgeLineHeight) / 2 + (msgLines - 1) * edgeLineHeight)
        }
      }

      return { y: msgY - offset, label: d.label }
    })

    return {
      type: block.type,
      label: block.label,
      x: blockLeft,
      y: blockTop,
      width: blockRight - blockLeft,
      height: blockBottom - blockTop,
      dividers,
    }
  })

  // 5. Notes — already positioned inline during the message stacking loop
  //    (step 3) to properly account for self-message loops and vertical stacking.
  const notes = positionedNotes

  // 6. Bounding-box post-processing
  //
  // Notes positioned "left of" the first actor or "right of" the last actor
  // can extend beyond the actor-based viewport. Compute the true bounding box
  // across all positioned elements, then shift everything right if anything
  // extends left of the desired padding margin and expand the width to fit.
  // Blocks closing on the final arrow keep a margin per nesting level below
  // it, which no following row reserves. Keep the gap a single block closing
  // on the final arrow leaves (row height minus its bottom margin) under the
  // lowest block as well.
  const blockBottomGap = SEQ.messageRowHeight - (SEQ.blockPadBottom + 12)
  const contentBottom = blocks.reduce((bottom, b) => Math.max(bottom, b.y + b.height + blockBottomGap), messageY)
  const diagramBottom = contentBottom + SEQ.padding

  // Find global X extents across actors, blocks, notes, and message labels
  let globalMinX: number = SEQ.padding // actors already start at SEQ.padding
  let globalMaxX = 0
  for (const a of actors) {
    globalMinX = Math.min(globalMinX, a.x - a.width / 2)
    globalMaxX = Math.max(globalMaxX, a.x + a.width / 2)
  }
  for (const b of blocks) {
    globalMinX = Math.min(globalMinX, b.x)
    globalMaxX = Math.max(globalMaxX, b.x + b.width)
  }
  for (const n of notes) {
    globalMinX = Math.min(globalMinX, n.x)
    globalMaxX = Math.max(globalMaxX, n.x + n.width)
  }
  // Labels are painted with text-anchor rules that the actor boxes do not
  // imply: a centred message label can stick out past both participants, and a
  // block tab is left-aligned at the block edge with its own measured width.
  // Without accounting for them the SVG clips the text at the viewBox edge.
  for (const m of messages) {
    if (!m.label) continue
    const labelWidth = maxLabelLineWidth(m.label, FONT_SIZES.edgeLabel, FONT_WEIGHTS.edgeLabel)
    if (m.isSelf) {
      const loopW = 30 // matches renderer loopW
      const labelPadding = 8
      const labelLeft = m.x1 + loopW + labelPadding
      globalMaxX = Math.max(globalMaxX, labelLeft + labelWidth + 8) // +8 for safety margin
      continue
    }
    const midX = (m.x1 + m.x2) / 2
    globalMinX = Math.min(globalMinX, midX - labelWidth / 2)
    globalMaxX = Math.max(globalMaxX, midX + labelWidth / 2)
  }
  for (const b of blocks) {
    // The renderer draws `${type} [${label}]` in a left-aligned tab.
    const tabText = `${b.type}${b.label ? ` [${b.label}]` : ''}`.split('\n')[0] ?? ''
    const tabWidth = maxLabelLineWidth(tabText, FONT_SIZES.edgeLabel, FONT_WEIGHTS.groupHeader) + 16
    globalMaxX = Math.max(globalMaxX, b.x + Math.max(b.width, tabWidth))
  }

  // If elements extend left of the desired padding, shift everything right
  const shiftX = globalMinX < SEQ.padding ? SEQ.padding - globalMinX : 0
  if (shiftX > 0) {
    for (const a of actors) a.x += shiftX
    for (const m of messages) { m.x1 += shiftX; m.x2 += shiftX }
    for (const act of activations) act.x += shiftX
    for (const b of blocks) { b.x += shiftX; }
    for (const n of notes) n.x += shiftX
    // Also shift actor center X array (used for lifelines below)
    for (let i = 0; i < actorCenterX.length; i++) actorCenterX[i]! += shiftX
  }

  // 7. Calculate final lifelines (after shift so X positions are correct)
  const lifelines: Lifeline[] = diagram.actors.map((a, i) => ({
    actorId: a.id,
    x: actorCenterX[i]!,
    topY: actorY + SEQ.actorHeight,
    bottomY: diagramBottom - SEQ.padding,
  }))

  // 8. Calculate diagram dimensions from the bounding box
  const diagramWidth = globalMaxX + shiftX + SEQ.padding
  const diagramHeight = diagramBottom

  return {
    width: Math.max(diagramWidth, 200),
    height: Math.max(diagramHeight, 100),
    actors,
    lifelines,
    messages,
    activations,
    blocks,
    notes,
  }
}
