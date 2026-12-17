/** Clipboard writes for MathFlow's explicit formula actions. Reads happen only on paste events. */
import { delimitedMath, normalizeTex, renderTex } from './tex'

/** Copy text with the async Clipboard API, falling back to execCommand where available. */
export async function copyPlainText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText !== undefined) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch { /* try the synchronous fallback */ }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position:fixed;left:-100000px;top:0;opacity:0'
    area.setAttribute('readonly', '')
    const active = document.activeElement as HTMLElement | null
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    active?.focus?.({ preventScroll: true })
    return ok
  } catch {
    return false
  }
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Build self-contained clipboard HTML carrying the KaTeX MathML/TeX annotation. */
export function formulaClipboardHtml(tex: string, display: boolean): string {
  const clean = normalizeTex(tex)
  const markdown = delimitedMath(clean, display)
  const rendered = renderTex(clean, display)
  const inner = rendered === null
    ? `<span data-tex="${escapeAttribute(clean)}">${markdown.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>`
    : rendered
  return display
    ? `<div class="katex-display" data-mathflow-display="true">${inner}</div>`
    : `<span class="katex" data-mathflow-copy="true">${inner.replace(/^<span class="katex">/, '').replace(/<\/span>$/, '')}</span>`
}

/**
 * Copy a formula as both rich HTML (for Word/editors) and Markdown TeX
 * (the reliable fallback understood by MathFlow and the model). Falls back to
 * plain text if rich clipboard writes are unavailable.
 */
export async function copyFormula(tex: string, display: boolean): Promise<boolean> {
  const clean = normalizeTex(tex)
  const markdown = delimitedMath(clean, display)
  try {
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write !== undefined) {
      const item = new ClipboardItem({
        'text/plain': new Blob([markdown], { type: 'text/plain' }),
        'text/html': new Blob([formulaClipboardHtml(clean, display)], { type: 'text/html' }),
      })
      await navigator.clipboard.write([item])
      return true
    }
  } catch { /* fall back to text/plain */ }
  return copyPlainText(markdown)
}
