/** Shared value types for MathFlow's importer, editor and formula palette. */

/** One run of plain text or a mathematical formula in document order. */
export type FlowPart =
  | { readonly type: 'text'; readonly value: string }
  | { readonly type: 'math'; readonly tex: string; readonly display: boolean }

/** A native template button in a palette category. */
export interface MathTemplate {
  readonly id: string
  readonly label: string
  /** Editable TeX, using MathLive's \\placeholder command for fill-in slots. */
  readonly tex: string
  /** Whether inserting the template defaults to a display-mode formula. */
  readonly display?: boolean
}

/** A MathFlow palette category. */
export interface TemplateCategory {
  readonly id: string
  readonly label: string
  readonly templates: readonly MathTemplate[]
}

/** A user-saved snippet. */
export interface FavoriteTemplate {
  readonly id: string
  readonly name: string
  readonly tex: string
  readonly display?: boolean
  readonly createdAt: number
}

/** The shapes accepted by `importClipboard`. */
export interface ClipboardPayload {
  readonly html?: string
  readonly plain?: string
}
