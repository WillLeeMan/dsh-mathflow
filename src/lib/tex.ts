/** TeX normalization shared by the importer, Lexical node and MathLive bridge. */
import katex from 'katex'

/**
 * Remove MathLive `\\placeholder` commands while retaining any authored body.
 * This is needed before KaTeX rendering and before sending TeX to the model:
 * `\\placeholder` is an editor command, not standard TeX.
 */
export function removePlaceholderCommands(tex: string): string {
  let out = ''
  let i = 0
  while (i < tex.length) {
    if (tex.startsWith('\\placeholder', i) && !/[A-Za-z]/.test(tex[i + 12] ?? '')) {
      let j = i + 12
      // Optional placeholder id: \placeholder[id]{...}
      if (tex[j] === '[') {
        const close = tex.indexOf(']', j + 1)
        if (close >= 0) j = close + 1
      }
      while (j < tex.length && /\s/.test(tex[j])) j += 1
      if (tex[j] === '{') {
        let depth = 0
        let end = j
        for (; end < tex.length; end += 1) {
          if (tex[end] === '\\') { end += 1; continue }
          if (tex[end] === '{') depth += 1
          else if (tex[end] === '}') {
            depth -= 1
            if (depth === 0) break
          }
        }
        if (depth === 0) {
          out += tex.slice(j + 1, end)
          i = end + 1
          continue
        }
      }
      i = j
      continue
    }
    out += tex[i]
    i += 1
  }
  return out
}

/**
 * Convert template source into a plain palette preview. Empty placeholders
 * become a small drawn box so every structural button remains recognizable.
 */
export function templatePreviewTex(tex: string): string {
  return tex.replace(/\\placeholder(?:\[[^\]]*\])?\{([^{}]*)\}/g, (_match, body: string) => {
    return body.trim() === '' ? '\\boxed{\\phantom{0}}' : body
  })
}

/**
 * Normalize TeX that leaves MathLive for storage, KaTeX and the model.
 * Keeps the user's notation intact apart from editor-only commands and
 * non-standard sizing commands emitted by some MathLive versions.
 */
export function normalizeTex(tex: string): string {
  return removePlaceholderCommands(tex)
    .replace(/\\mleft\b/g, '\\left')
    .replace(/\\mright\b/g, '\\right')
    .replace(/\\mspace\b/g, '\\,')
    .replace(/\u2060|\u200b/g, '')
    .trim()
}

/** Whether KaTeX can typeset this formula in the requested mode. */
export function isValidTex(tex: string, display = false): boolean {
  const clean = normalizeTex(tex)
  if (clean === '') return false
  try {
    katex.renderToString(clean, { displayMode: display, throwOnError: true, strict: 'ignore' })
    return true
  } catch {
    return false
  }
}

/** Render safe, trust-disabled KaTeX markup, returning null when TeX is invalid. */
export function renderTex(tex: string, display = false): string | null {
  const clean = normalizeTex(tex)
  if (clean === '') return null
  try {
    return katex.renderToString(clean, {
      displayMode: display,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml',
    })
  } catch {
    try {
      return katex.renderToString(clean, {
        displayMode: display,
        throwOnError: false,
        strict: 'ignore',
        trust: false,
        output: 'htmlAndMathml',
      })
    } catch {
      return null
    }
  }
}

/** Wrap TeX in the delimiter form DSH's Markdown renderer parses. */
export function inlineMath(tex: string): string {
  return `$${normalizeTex(tex)}$`
}

/** Standalone display formula on its own lines. */
export function displayMath(tex: string): string {
  return `$$\n${normalizeTex(tex)}\n$$`
}

/** Display or inline delimiters depending on the requested mode. */
export function delimitedMath(tex: string, display: boolean): string {
  return display ? displayMath(tex) : inlineMath(tex)
}
