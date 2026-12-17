/**
 * Local clipboard importer for MathFlow.
 *
 * Priority: MathML/KaTeX/MathJax preserved source, then HTML structure,
 * then Markdown/LaTeX text, then recognizable Unicode math. Anything that
 * cannot be proven to parse is deliberately left as literal text.
 */
import { isValidTex, normalizeTex } from './tex'
import type { FlowPart } from './types'

const GREEK_UNICODE: Record<string, string> = {
  'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'epsilon', 'ϵ': 'epsilon',
  'ζ': 'zeta', 'η': 'eta', 'θ': 'theta', 'ϑ': 'vartheta', 'ι': 'iota', 'κ': 'kappa',
  'λ': 'lambda', 'μ': 'mu', 'µ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'ο': 'omicron',
  'π': 'pi', 'ϖ': 'varpi', 'ρ': 'rho', 'ϱ': 'varrho', 'σ': 'sigma', 'ς': 'varsigma',
  'τ': 'tau', 'υ': 'upsilon', 'φ': 'phi', 'ϕ': 'varphi', 'χ': 'chi', 'ψ': 'psi',
  'ω': 'omega', 'Γ': 'Gamma', 'Δ': 'Delta', 'Θ': 'Theta', 'Λ': 'Lambda', 'Ξ': 'Xi',
  'Π': 'Pi', 'Σ': 'Sigma', 'Υ': 'Upsilon', 'Φ': 'Phi', 'Ψ': 'Psi', 'Ω': 'Omega',
}

const SUPERSCRIPT: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7',
  '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')', 'ⁿ': 'n', 'ⁱ': 'i',
}

const SUBSCRIPT: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7',
  '₈': '8', '₉': '9', '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
  'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm',
  'ₙ': 'n', 'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ₓ': 'x',
}

const SIMPLE_UNICODE: Record<string, string> = {
  '−': '-', '–': '-', '—': '-', '×': '*', '·': '*', '⋅': '*', '÷': '/', '∕': '/', '⁄': '/',
  '±': '\\pm ', '∓': '\\mp ', '∞': '\\infty ', '≤': '\\leq ', '≥': '\\geq ', '⩽': '\\leq ',
  '⩾': '\\geq ', '≠': '\\neq ', '≈': '\\approx ', '≡': '\\equiv ', '≪': '\\ll ', '≫': '\\gg ',
  '∝': '\\propto ', '→': '\\to ', '←': '\\leftarrow ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ',
  '∈': '\\in ', '∉': '\\notin ', '⊂': '\\subset ', '⊆': '\\subseteq ', '∪': '\\cup ', '∩': '\\cap ',
  '∑': '\\sum ', '∏': '\\prod ', '∫': '\\int ', '∬': '\\iint ', '∭': '\\iiint ', '∮': '\\oint ',
  '∂': '\\partial ', '∇': '\\nabla ', '√': '\\sqrt ', '′': "'", '″': "''", '°': '^{\\circ}',
  '½': '\\frac{1}{2}', '⅓': '\\frac{1}{3}', '¼': '\\frac{1}{4}', '¾': '\\frac{3}{4}',
}

/** Characters strong enough to identify an un-delimited run as a math expression. */
const STRONG_UNICODE = /[α-ωΑ-Ω∞≤≥≠≈≡±∓×÷∑∏∫∮√∂∇→⇒⇔∈∉⊂⊆²³¹⁰⁴⁵⁶⁷⁸⁹ⁿⁱ⁺⁻₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜₓ½⅓¼¾°]/

function isEscaped(text: string, index: number): boolean {
  let slashes = 0
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i -= 1) slashes += 1
  return slashes % 2 === 1
}

function findUnescaped(text: string, from: number, token: string): number {
  let at = text.indexOf(token, from)
  while (at >= 0) {
    if (!isEscaped(text, at)) return at
    at = text.indexOf(token, at + 1)
  }
  return -1
}

function pushText(parts: FlowPart[], value: string): void {
  if (value === '') return
  const last = parts[parts.length - 1]
  if (last?.type === 'text') parts[parts.length - 1] = { type: 'text', value: last.value + value }
  else parts.push({ type: 'text', value })
}

function pushMath(parts: FlowPart[], tex: string, display: boolean): boolean {
  const clean = normalizeTex(tex)
  if (clean === '' || !isValidTex(clean, display)) return false
  parts.push({ type: 'math', tex: clean, display })
  return true
}

/** Split fenced code blocks so math delimiters and Unicode inside code stay literal. */
function splitFences(text: string): { code: boolean; value: string }[] {
  const lines = text.split('\n')
  const pieces: { code: boolean; value: string }[] = []
  let buffer: string[] = []
  let fence: { char: string; length: number } | null = null
  let fenceBuffer: string[] = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    if (fence === null) {
      const open = /^\s{0,3}(`{3,}|~{3,})/.exec(line)
      if (open !== null) {
        if (buffer.length > 0) {
          // Keep the newline that separated the prose from the fence.
          pieces.push({ code: false, value: buffer.join('\n') + (i > 0 ? '\n' : '') })
          buffer = []
        }
        fence = { char: open[1][0], length: open[1].length }
        fenceBuffer = [line]
      } else {
        buffer.push(line)
      }
    } else {
      fenceBuffer.push(line)
      const close = new RegExp(`^\\s{0,3}${fence.char}{${fence.length},}\\s*$`).exec(line)
      if (close !== null) {
        pieces.push({ code: true, value: fenceBuffer.join('\n') + (i < lines.length - 1 ? '\n' : '') })
        fenceBuffer = []
        fence = null
      }
    }
  }
  if (fence !== null) {
    pieces.push({ code: true, value: fenceBuffer.join('\n') })
  } else if (buffer.length > 0) {
    pieces.push({ code: false, value: buffer.join('\n') })
  }
  return pieces
}

/**
 * Scan a text segment for Markdown/LaTeX delimiters while leaving inline code
 * untouched. Invalid or unbalanced candidate formulas remain literal text.
 */
function scanDelimitedText(text: string): FlowPart[] {
  const parts: FlowPart[] = []
  let buffer = ''
  let i = 0
  const flush = (): void => { pushText(parts, buffer); buffer = '' }
  while (i < text.length) {
    const ch = text[i]
    if (ch === '`') {
      let run = 1
      while (text[i + run] === '`') run += 1
      const marker = '`'.repeat(run)
      const close = text.indexOf(marker, i + run)
      if (close >= 0) {
        buffer += text.slice(i, close + run)
        i = close + run
        continue
      }
      buffer += marker
      i += run
      continue
    }
    if (ch === '\\') {
      const next = text[i + 1]
      if (next === '(' || next === '[' || next === '$') {
        if (next === '$') { buffer += '\\$'; i += 2; continue }
        const closer = next === '(' ? '\\)' : '\\]'
        const close = findUnescaped(text, i + 2, closer)
        if (close >= 0) {
          const tex = text.slice(i + 2, close).trim()
          const display = next === '['
          const clean = normalizeTex(tex)
          if (clean !== '' && isValidTex(clean, display)) {
            flush()
            parts.push({ type: 'math', tex: clean, display })
            i = close + 2
            continue
          }
        }
      }
      buffer += ch
      i += 1
      continue
    }
    if (ch === '$') {
      if (text[i + 1] === '$') {
        const close = findUnescaped(text, i + 2, '$$')
        if (close >= 0) {
          const tex = text.slice(i + 2, close).trim()
          const clean = normalizeTex(tex)
          if (clean !== '' && isValidTex(clean, true)) {
            flush()
            parts.push({ type: 'math', tex: clean, display: true })
            i = close + 2
            continue
          }
        }
        buffer += '$$'
        i += 2
        continue
      }
      // Single-dollar opener rules mirror CommonMark-style protections used by
      // DSH's renderer: no opening next to a word character or backtick.
      const prev = i > 0 ? text[i - 1] : ''
      const first = text[i + 1] ?? ''
      if (/[A-Za-z0-9`\\]/.test(prev) || first === '' || /\s/.test(first)) {
        buffer += '$'
        i += 1
        continue
      }
      let close = -1
      for (let j = i + 1; j < text.length; j += 1) {
        if (text[j] !== '$' || isEscaped(text, j) || text[j + 1] === '$') continue
        if (/\s/.test(text[j - 1] ?? '')) continue
        const after = text[j + 1] ?? ''
        if (/[A-Za-z0-9]/.test(after)) continue
        const inner = text.slice(i + 1, j)
        if (/\n\s*\n/.test(inner)) break
        close = j
        break
      }
      if (close > i + 1) {
        const tex = normalizeTex(text.slice(i + 1, close))
        if (tex !== '' && isValidTex(tex, false)) {
          flush()
          parts.push({ type: 'math', tex, display: false })
          i = close + 1
          continue
        }
      }
      buffer += '$'
      i += 1
      continue
    }
    buffer += ch
    i += 1
  }
  flush()
  return parts
}

function isMathish(codePoint: string): boolean {
  if (/[A-Za-z0-9\s+\-−–—×÷·⋅=≠≈≡≤≥<>±∓∞∑∏∫∬∭∮√∂∇→←⇒⇔∈∉⊂⊆∪∩^_(){}\[\]|,.;:%′″°]/.test(codePoint)) return true
  return GREEK_UNICODE[codePoint] !== undefined || SUPERSCRIPT[codePoint] !== undefined
    || SUBSCRIPT[codePoint] !== undefined || SIMPLE_UNICODE[codePoint] !== undefined
}

function mapSuperSub(value: string): string {
  let out = ''
  let i = 0
  while (i < value.length) {
    const sup = SUPERSCRIPT[value[i]]
    if (sup !== undefined) {
      let group = ''
      while (i < value.length && SUPERSCRIPT[value[i]] !== undefined) { group += SUPERSCRIPT[value[i]]; i += 1 }
      out += `^{${group}}`
      continue
    }
    const sub = SUBSCRIPT[value[i]]
    if (sub !== undefined) {
      let group = ''
      while (i < value.length && SUBSCRIPT[value[i]] !== undefined) { group += SUBSCRIPT[value[i]]; i += 1 }
      out += `_{${group}}`
      continue
    }
    out += value[i]
    i += 1
  }
  return out
}

export function unicodeExpressionToLinear(value: string): string {
  let out = mapSuperSub(value)
  // Radical signs become the same natural `sqrt(...)` form users can type.
  out = out.replace(/√\s*\(([^()]*)\)/g, 'sqrt($1)')
  out = out.replace(/√\s*([A-Za-z0-9]+)/g, 'sqrt($1)')
  out = out.replace(/√/g, 'sqrt')
  for (const [symbol, replacement] of Object.entries(SIMPLE_UNICODE)) {
    if (symbol === '√') continue
    out = out.split(symbol).join(replacement)
  }
  for (const [symbol, replacement] of Object.entries(GREEK_UNICODE)) {
    out = out.split(symbol).join(`\\${replacement} `)
  }
  return out
}

/** Dynamically imported to avoid a static import cycle with the natural-input parser. */
let linearParser: ((input: string) => string | null) | null = null

/** Install the natural-input parser (done by linear.ts on module evaluation). */
export function installLinearParser(parser: (input: string) => string | null): void {
  linearParser = parser
}

function convertUnicodeRuns(value: string): FlowPart[] {
  const parts: FlowPart[] = []
  let textStart = 0
  let i = 0
  const flushText = (end: number): void => { pushText(parts, value.slice(textStart, end)) }
  while (i < value.length) {
    // Inline code inside a text part is never scanned for Unicode math.
    if (value[i] === '`') {
      let run = 1
      while (value[i + run] === '`') run += 1
      const close = value.indexOf('`'.repeat(run), i + run)
      if (close >= 0) { i = close + run; continue }
    }
    // Newlines are run separators, not candidates: the inner scan below
    // deliberately stops at them, so advancing here avoids a zero-width run.
    if (value[i] === '\n' || value[i] === '\r') { i += 1; continue }
    if (!isMathish(value[i])) { i += 1; continue }
    let end = i
    while (end < value.length && value[end] !== '\n' && isMathish(value[end])) end += 1
    let start = i
    let finish = end
    while (start < finish && /\s/.test(value[start])) start += 1
    while (finish > start && /\s/.test(value[finish - 1])) finish -= 1
    const candidate = value.slice(start, finish)
    if (candidate.length > 0 && STRONG_UNICODE.test(candidate)) {
      const converted = linearParser?.(unicodeExpressionToLinear(candidate)) ?? null
      if (converted !== null && converted !== '' && isValidTex(converted, false)) {
        flushText(start)
        parts.push({ type: 'math', tex: normalizeTex(converted), display: false })
        textStart = finish
      }
    }
    i = end
  }
  flushText(value.length)
  return parts
}

function applyUnicodeParts(parts: FlowPart[]): FlowPart[] {
  const out: FlowPart[] = []
  for (const part of parts) {
    if (part.type === 'math') { out.push(part); continue }
    for (const piece of convertUnicodeRuns(part.value)) {
      if (piece.type === 'text') pushText(out, piece.value)
      else out.push(piece)
    }
  }
  return out
}

function looksLikeBareTex(trimmed: string): boolean {
  if (trimmed === '' || /[\r\n]/.test(trimmed)) return false
  if (/^[$]|\\[([]/.test(trimmed)) return false
  if (/[\u3400-\u9fff]/.test(trimmed)) return false
  if (!/\\(?:[A-Za-z]+|begin\b)/.test(trimmed) && !/[A-Za-z0-9)}\]]\s*[_^]\s*[{A-Za-z0-9(]/.test(trimmed)) return false
  return /^[\sA-Za-z0-9+\-*/=<>^_.,:;|()[\]{}\\'!&]+$/.test(trimmed)
}

/**
 * Import arbitrary plain text into ordered text/math parts.
 * @param text - Clipboard text or persisted raw draft.
 */
export function importPlainText(text: string): FlowPart[] {
  const normalized = text.replace(/\r\n?/g, '\n')
  const trimmed = normalized.trim()
  if (looksLikeBareTex(trimmed)) {
    const clean = normalizeTex(trimmed)
    const inline = isValidTex(clean, false)
    const display = isValidTex(clean, true)
    if (inline || display) return [{ type: 'math', tex: clean, display: !inline && display }]
  }
  const pieces = splitFences(normalized)
  const out: FlowPart[] = []
  let sawMath = false
  for (const piece of pieces) {
    if (piece.code) {
      pushText(out, piece.value)
      continue
    }
    for (const part of scanDelimitedText(piece.value)) {
      if (part.type === 'text') pushText(out, part.value)
      else { out.push(part); sawMath = true }
    }
  }
  if (!sawMath) return applyUnicodeParts(out)
  // Mixed content: preserve the original text chunks, applying Unicode
  // recognition only inside each remaining prose chunk.
  return applyUnicodeParts(out)
}

function extractMathElement(el: Element): { tex: string; display: boolean } | null {
  const katex = el.matches('.katex') ? el : el.querySelector('.katex')
  if (katex !== null) {
    const annotation = katex.querySelector('annotation[encoding="application/x-tex"]')
    const tex = annotation?.textContent?.trim() ?? katex.getAttribute('data-tex')?.trim() ?? ''
    if (tex !== '') return { tex, display: el.matches('.katex-display') || el.closest('.katex-display') !== null }
  }
  const annotation = el.querySelector('annotation[encoding="application/x-tex"], annotation[encoding="application/x-latex"]')
  if (annotation?.textContent?.trim() !== undefined && annotation.textContent.trim() !== '') {
    return {
      tex: annotation.textContent.trim(),
      display: el.getAttribute('display') === 'block' || el.getAttribute('display') === 'true'
        || el.closest('[display="true"], [display="block"]') !== null,
    }
  }
  if (el.matches('math')) {
    const alt = el.getAttribute('alttext')?.trim()
    if (alt !== undefined && alt !== '') return { tex: alt, display: el.getAttribute('display') === 'block' }
    const converted = mathmlToLatex(el)
    if (converted !== null && converted !== '') return { tex: converted, display: el.getAttribute('display') === 'block' }
  }
  return null
}

const MATHML_OPERATORS: Record<string, string> = {
  '−': '-', '–': '-', '×': '\\times ', '·': '\\cdot ', '⋅': '\\cdot ', '÷': '\\div ', '±': '\\pm ',
  '≤': '\\leq ', '≥': '\\geq ', '≠': '\\neq ', '≈': '\\approx ', '≡': '\\equiv ', '∞': '\\infty ',
  '→': '\\to ', '←': '\\leftarrow ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ',
  '∈': '\\in ', '∉': '\\notin ', '⊂': '\\subset ', '⊆': '\\subseteq ', '∪': '\\cup ', '∩': '\\cap ',
  '∑': '\\sum ', '∏': '\\prod ', '∫': '\\int ', '∬': '\\iint ', '∭': '\\iiint ', '∮': '\\oint ',
  '∂': '\\partial ', '∇': '\\nabla ', '√': '\\sqrt ',
}

function mtext(el: Element): string {
  return (el.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function joinChildren(el: Element): string {
  return Array.from(el.children).map(child => mathmlToLatex(child) ?? '').join('')
}

/**
 * Conservative MathML → LaTeX fallback for MathML without a TeX annotation.
 * Handles the structural elements a browser copy normally emits.
 */
export function mathmlToLatex(el: Element): string | null {
  const tag = el.localName.toLowerCase()
  switch (tag) {
    case 'math': case 'mrow': case 'mstyle': case 'mpadded': case 'merror': case 'mphantom': case 'mprescripts':
      return joinChildren(el)
    case 'semantics': {
      const first = el.children[0]
      return first === undefined ? null : mathmlToLatex(first)
    }
    case 'annotation': case 'annotation-xml': case 'none': return null
    case 'mi': {
      const value = mtext(el)
      if (GREEK_UNICODE[value] !== undefined) return `\\${GREEK_UNICODE[value]} `
      if (/^[A-Za-z]$/.test(value)) return value
      if (/^(sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|exp|ln|log|lim|max|min|det|gcd)$/.test(value)) return `\\${value} `
      return value === '' ? '' : `\\mathrm{${value.replace(/[{}]/g, '')}}`
    }
    case 'mn': return mtext(el)
    case 'mo': {
      const value = mtext(el)
      return MATHML_OPERATORS[value] ?? value.replace(/&/g, '\\&').replace(/%/g, '\\%').replace(/#/g, '\\#')
    }
    case 'mtext': return `\\text{${mtext(el).replace(/[{}]/g, '')}}`
    case 'mspace': return '\\,'
    case 'mfrac': {
      const [num, den] = Array.from(el.children)
      if (num === undefined || den === undefined) return null
      return `\\frac{${mathmlToLatex(num) ?? ''}}{${mathmlToLatex(den) ?? ''}}`
    }
    case 'msqrt': return `\\sqrt{${joinChildren(el)}}`
    case 'mroot': {
      const [base, index] = Array.from(el.children)
      if (base === undefined || index === undefined) return null
      return `\\sqrt[${mathmlToLatex(index) ?? ''}]{${mathmlToLatex(base) ?? ''}}`
    }
    case 'msup': case 'msub': case 'msubsup': {
      const kids = Array.from(el.children)
      if (kids.length < 2) return null
      const base = mathmlToLatex(kids[0]) ?? ''
      if (tag === 'msup') return `{${base}}^{${mathmlToLatex(kids[1]) ?? ''}}`
      if (tag === 'msub') return `{${base}}_{${mathmlToLatex(kids[1]) ?? ''}}`
      return `{${base}}_{${mathmlToLatex(kids[1]) ?? ''}}^{${mathmlToLatex(kids[2]) ?? ''}}`
    }
    case 'munderover': case 'munder': case 'mover': {
      const kids = Array.from(el.children)
      if (kids.length < 2) return null
      const base = mathmlToLatex(kids[0]) ?? ''
      const under = mathmlToLatex(kids[1]) ?? ''
      const over = kids[2] === undefined ? undefined : mathmlToLatex(kids[2]) ?? ''
      if (/^\\?(?:sum|prod|int|iint|iiint|oint|lim|max|min|bigcup|bigcap)\b/.test(base.trim())) {
        if (tag === 'munder') return `${base.trim()}_{${under}}`
        if (tag === 'mover') return `${base.trim()}^{${under}}`
        return `${base.trim()}_{${under}}^{${over ?? ''}}`
      }
      if (tag === 'munder') return `\\underset{${under}}{${base}}`
      if (tag === 'mover') return `\\overset{${under}}{${base}}`
      return `\\underset{${under}}{\\overset{${over ?? ''}}{${base}}}`
    }
    case 'mfenced': {
      const open = el.getAttribute('open') ?? '('
      const close = el.getAttribute('close') ?? ')'
      const separators = el.getAttribute('separators') ?? ','
      const kids = Array.from(el.children).map(child => mathmlToLatex(child) ?? '')
      const sep = separators[0] ?? ','
      const body = kids.join(sep === ' ' ? '\\ ' : sep)
      return `\\left${open}${body}\\right${close}`
    }
    case 'mtable': {
      const rows = Array.from(el.children).filter(row => row.localName.toLowerCase() === 'mtr')
      if (rows.length === 0) return null
      return `\\begin{matrix}${rows.map(row => Array.from(row.children).map(cell => mathmlToLatex(cell) ?? '').join('&')).join('\\\\')}\\end{matrix}`
    }
    case 'mtr': case 'mtd': return Array.from(el.children).map(child => mathmlToLatex(child) ?? '').join('')
    case 'menclose': return `\\boxed{${joinChildren(el)}}`
    case 'mmultiscripts': return joinChildren(el)
    default: return el.children.length > 0 ? joinChildren(el) : (mtext(el) || null)
  }
}

function parseHtml(html: string): FlowPart[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const parts: FlowPart[] = []
  let buffer = ''

  const flush = (): void => {
    if (buffer === '') return
    for (const part of scanDelimitedText(buffer)) {
      if (part.type === 'text') pushText(parts, part.value)
      else parts.push(part)
    }
    buffer = ''
  }
  const pushMathPart = (tex: string, display: boolean): void => {
    const clean = normalizeTex(tex)
    if (clean === '' || !isValidTex(clean, display)) return
    flush()
    parts.push({ type: 'math', tex: clean, display })
  }
  const text = (value: string): void => { buffer += value }
  const newline = (count = 1): void => {
    const value = buffer + parts.map(p => p.type === 'text' ? p.value : '').join('')
    const lastPart = parts[parts.length - 1]
    const tail = buffer !== '' ? buffer : lastPart?.type === 'text' ? lastPart.value : ''
    if (tail === '') return
    const already = /\n+$/.exec(tail)?.[0].length ?? 0
    if (already < count) buffer += '\n'.repeat(count - already)
  }

  const walkInline = (node: Node): void => {
    if (node.nodeType === 3) { text(node.nodeValue ?? ''); return }
    if (node.nodeType !== 1) return
    const el = node as Element
    const tag = el.localName.toLowerCase()
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template') return
    if (el.matches('.katex')) {
      const found = extractMathElement(el)
      if (found !== null) pushMathPart(found.tex, found.display)
      return
    }
    if (tag === 'math' || tag === 'mjx-container') {
      const found = extractMathElement(el)
      if (found !== null) pushMathPart(found.tex, found.display)
      return
    }
    if (tag === 'br') { text('\n'); return }
    if (tag === 'code') { text(`\`${el.textContent ?? ''}\``); return }
    if (tag === 'strong' || tag === 'b') { text('**'); for (const child of el.childNodes) walkInline(child); text('**'); return }
    if (tag === 'em' || tag === 'i') { text('*'); for (const child of el.childNodes) walkInline(child); text('*'); return }
    if (tag === 'del' || tag === 's') { text('~~'); for (const child of el.childNodes) walkInline(child); text('~~'); return }
    if (tag === 'a') {
      const href = el.getAttribute('href')
      if (href !== null && !href.toLowerCase().startsWith('javascript:')) {
        text('['); for (const child of el.childNodes) walkInline(child); text(`](${href})`); return
      }
    }
    for (const child of el.childNodes) walkInline(child)
  }

  const walk = (node: Node): void => {
    if (node.nodeType === 3) { text(node.nodeValue ?? ''); return }
    if (node.nodeType !== 1) return
    const el = node as Element
    const tag = el.localName.toLowerCase()
    if (tag === 'script') {
      const type = (el.getAttribute('type') ?? '').toLowerCase()
      if (type.startsWith('math/tex')) {
        const tex = (el.textContent ?? '').trim()
        const display = /mode\s*=\s*display/.test(type)
        pushMathPart(tex, display)
      }
      return
    }
    if (tag === 'style' || tag === 'noscript' || tag === 'template') return
    if (el.matches('.katex-display')) {
      const found = extractMathElement(el)
      if (found !== null) pushMathPart(found.tex, true)
      return
    }
    if (el.matches('.katex')) {
      const found = extractMathElement(el)
      if (found !== null) pushMathPart(found.tex, found.display)
      return
    }
    if (tag === 'mjx-container' || tag === 'math') {
      const found = extractMathElement(el)
      if (found !== null) pushMathPart(found.tex, found.display)
      else walkInline(el)
      return
    }
    if (tag === 'pre') {
      flush()
      newline(2)
      const code = el.querySelector('code')
      const cls = code?.getAttribute('class') ?? ''
      const match = /(?:^|\s)language-([A-Za-z0-9_+#.-]+)/.exec(cls)
      const raw = (code ?? el).textContent ?? ''
      pushText(parts, `\`\`\`${match?.[1] ?? ''}\n${raw.replace(/\n$/, '')}\n\`\`\``)
      text('\n\n')
      return
    }
    if (tag === 'table') {
      flush()
      newline(2)
      const rows = Array.from(el.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr'))
      rows.forEach((row, rowIndex) => {
        const cells = Array.from(row.children).filter(cell => cell.localName === 'td' || cell.localName === 'th')
        text('| ')
        cells.forEach((cell, index) => {
          for (const child of cell.childNodes) walkInline(child)
          text(' |')
          if (index < cells.length - 1) text(' ')
        })
        text('\n')
        if (rowIndex === 0 && cells.length > 0) {
          text(`| ${cells.map(() => '---').join(' | ')} |\n`)
        }
      })
      newline(2)
      return
    }
    if (tag === 'li') {
      flush(); newline(1)
      text('- ')
      for (const child of el.childNodes) {
        if (child.nodeType === 1 && ['p', 'div', 'ul', 'ol'].includes((child as Element).localName.toLowerCase())) {
          walk(child)
        } else walkInline(child)
      }
      newline(1)
      return
    }
    if (['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'blockquote', 'figure', 'figcaption', 'ul', 'ol', 'dl', 'dt', 'dd', 'summary', 'details', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
      flush()
      newline(tag.startsWith('h') ? 2 : 1)
      if (tag.startsWith('h')) text(`${'#'.repeat(Number(tag[1]))} `)
      for (const child of el.childNodes) walk(child)
      flush()
      newline(/^(p|div|section|article|blockquote|figure|ul|ol|dl|h[1-6])$/.test(tag) ? 2 : 1)
      return
    }
    if (tag === 'br') { text('\n'); return }
    if (tag === 'code') { text(`\`${el.textContent ?? ''}\``); return }
    if (tag === 'tr') {
      flush(); newline(1)
      Array.from(el.children).forEach((cell, index, all) => {
        for (const child of cell.childNodes) walkInline(child)
        if (index < all.length - 1) text('\t')
      })
      newline(1)
      return
    }
    if (tag === 'tbody' || tag === 'thead' || tag === 'tfoot') {
      for (const child of el.childNodes) walk(child)
      return
    }
    walkInline(el)
  }

  for (const child of doc.body.childNodes) walk(child)
  flush()

  // Trim only document-edge whitespace; inner paragraph spacing is meaningful.
  while (parts.length > 0) {
    const first = parts[0]
    if (first.type !== 'text') break
    const trimmed = first.value.replace(/^\s+/, '')
    if (trimmed === '') { parts.shift(); continue }
    parts[0] = { type: 'text', value: trimmed }
    break
  }
  while (parts.length > 0) {
    const last = parts[parts.length - 1]
    if (last.type !== 'text') break
    const trimmed = last.value.replace(/\s+$/, '')
    if (trimmed === '') { parts.pop(); continue }
    parts[parts.length - 1] = { type: 'text', value: trimmed }
    break
  }
  return applyUnicodeParts(parts)
}

/** Whether a flow contains at least one formula token. */
export function hasMath(parts: readonly FlowPart[]): boolean {
  return parts.some(part => part.type === 'math')
}

/** Concatenate consecutive text parts and coerce to a plain string. */
export function flowToPlain(parts: readonly FlowPart[]): string {
  return parts.map(part => part.type === 'text' ? part.value : part.display ? `\n$$\n${part.tex}\n$$\n` : `$${part.tex}$`).join('')
}

/**
 * Import from clipboard-like fields. HTML is preferred when it yields math or
 * structural fidelity; otherwise the plain-text path is used.
 */
export function importClipboard(payload: { html?: string; plain?: string } | string): FlowPart[] {
  const { html, plain } = typeof payload === 'string' ? { plain: payload, html: undefined } as { html?: string; plain?: string } : payload
  let htmlParts: FlowPart[] | null = null
  if (html !== undefined && html.trim() !== '') {
    try {
      const parsed = parseHtml(html)
      if (hasMath(parsed)) htmlParts = parsed
    } catch {
      htmlParts = null
    }
  }
  if (htmlParts !== null) return htmlParts
  return importPlainText(plain ?? '')
}
