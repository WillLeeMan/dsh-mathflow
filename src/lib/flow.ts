/** Flow <-> paragraph helpers. Shared by the Lexical editor and tests. */
import { normalizeTex } from './tex'
import type { FlowPart } from './types'

/** Group flow tokens into paragraph-sized inline blocks separated by newlines. */
export function partsToBlocks(parts: readonly FlowPart[]): FlowPart[][] {
  const blocks: FlowPart[][] = []
  let current: FlowPart[] = []
  const close = (): void => { blocks.push(current); current = [] }
  for (const part of parts) {
    if (part.type === 'text') {
      const lines = part.value.split('\n')
      for (let i = 0; i < lines.length; i += 1) {
        if (lines[i] !== '') current.push({ type: 'text', value: lines[i] })
        if (i < lines.length - 1) close()
      }
    } else {
      const clean = normalizeTex(part.tex)
      if (clean !== '') current.push({ ...part, tex: clean })
    }
  }
  if (current.length > 0 || blocks.length === 0) blocks.push(current)
  return blocks
}

function serializeBlock(block: readonly FlowPart[]): string {
  if (block.length === 1 && block[0].type === 'math' && block[0].display) {
    return `$$\n${block[0].tex}\n$$`
  }
  let out = ''
  for (const part of block) {
    if (part.type === 'text') out += part.value
    else if (part.display) out += `\n$$\n${part.tex}\n$$\n`
    else {
      // Two adjacent inline formulas would serialize as `$a$$b$`, whose `$$`
      // boundary Markdown then reads as display math. A separating space keeps
      // both formulas independent and preserves their order/meaning.
      if (out.endsWith('$')) out += ' '
      out += `$${part.tex}$`
    }
  }
  return out
}

/** Serialize paragraph blocks back to the Markdown that DSH sends to the model. */
export function serializeBlocks(blocks: readonly (readonly FlowPart[])[]): string {
  return blocks.map(serializeBlock).join('\n')
}

/** Convenience form for flat flow tokens. */
export function serializeFlow(parts: readonly FlowPart[]): string {
  return serializeBlocks(partsToBlocks(parts))
}
