/** Browser-side MathFlow bridges between the slot components and the hover overlay. */
import { delimitedMath, normalizeTex } from '../lib/tex'
import type { FlowPart } from '../lib/types'

export interface InputSelectionSpan {
  readonly start: number
  readonly end: number
  readonly draftRev: number
}

/** The narrow slice of the Host's standard InputActions this plugin uses. */
export interface MathFlowInputActions {
  captureInsertion(): InputSelectionSpan
  insertText(text: string, span: InputSelectionSpan): boolean
  setDraft(text: string): void
  persistDraft?(): void
  submit?(): void
}

export interface MathFlowInputState {
  readonly draft: string
  readonly draftRev: number
  readonly phase: 'plain' | 'adjudicating' | 'claimed' | 'submitting' | 'sending'
  /** Reference chips (`@` mentions) projected by the native composer. */
  readonly occurrences?: readonly unknown[]
}

/** Operations owned by the mounted rich editor of one Session. */
export interface RichEditorController {
  insertFormula(tex: string, display: boolean, options?: { editNow?: boolean }): void
  insertParts(parts: readonly FlowPart[]): void
  focus(): void
  deactivate(): void
  openLiveEditorForCurrent?: () => void
}

const activeSessions = new Set<string>()
const activeListeners = new Set<() => void>()

function emitActive(): void {
  for (const listener of [...activeListeners]) listener()
}

export function subscribeActive(listener: () => void): () => void {
  activeListeners.add(listener)
  return () => { activeListeners.delete(listener) }
}

export function isSessionActive(sessionId: string | undefined): boolean {
  return sessionId !== undefined && activeSessions.has(sessionId)
}

export function setSessionActive(sessionId: string, active: boolean): void {
  if (active) {
    if (activeSessions.has(sessionId)) return
    activeSessions.add(sessionId)
  } else {
    if (!activeSessions.delete(sessionId)) return
  }
  emitActive()
}

/** Session bridges are mutable references to the latest React-provided actions. */
export class SessionBridge {
  inputActions: MathFlowInputActions | undefined
  inputState: MathFlowInputState | undefined
  rich: RichEditorController | undefined
  readonly sessionId: string
  private readonly pending: { tex: string; display: boolean; editNow: boolean }[] = []

  constructor(sessionId: string) { this.sessionId = sessionId }

  update(actions: MathFlowInputActions | undefined, input: MathFlowInputState | undefined): void {
    if (actions !== undefined) this.inputActions = actions
    if (input !== undefined) this.inputState = input
  }

  isActive(): boolean { return activeSessions.has(this.sessionId) }
  activate(): void { setSessionActive(this.sessionId, true) }
  deactivate(): void { setSessionActive(this.sessionId, false) }

  /** A draft with @ reference chips is deliberately kept on the native surface. */
  hasReferenceChips(): boolean {
    return (this.inputState?.occurrences?.length ?? 0) > 0
  }

  /**
   * Insert at the current draft caret without replacing surrounding text.
   * With MathFlow open this goes into the rich editor. With the native editor
   * showing it inserts Markdown at the Host's stored Lexical selection and
   * opens MathFlow so the inserted formula is immediately visual.
   */
  insertFormula(tex: string, display: boolean, options: { editNow?: boolean; openFlow?: boolean } = {}): boolean {
    const clean = normalizeTex(tex)
    if (this.rich !== undefined) {
      this.rich.insertFormula(clean, display, { editNow: options.editNow === true })
      return true
    }
    if (!this.isActive() && this.hasReferenceChips()) {
      // setDraft() cannot represent inline ReferenceChipNodes. Insert the
      // Markdown at the native caret and keep the native editor active so the
      // @ references retain their semantics instead of being flattened.
      if (clean === '') {
        showToast('当前草稿含 @ 引用芯片；请先发送或移除引用后再开启 MathFlow', 'info')
        return false
      }
      const actions = this.inputActions
      if (actions === undefined) return false
      try {
        const span = actions.captureInsertion()
        const inserted = actions.insertText(delimitedMath(clean, display), span)
        if (inserted) showToast('已插入公式；当前草稿含 @ 引用，保留原生编辑模式', 'info')
        return inserted
      } catch {
        return false
      }
    }
    if (this.isActive()) {
      // The toolbar can be clicked in the short interval before the portal's
      // rich editor finishes registering. Queue instead of dropping the insert.
      this.pending.push({ tex: clean, display, editNow: options.editNow === true })
      return true
    }
    if (clean === '') {
      this.pending.push({ tex: clean, display, editNow: options.editNow === true })
      if (options.openFlow !== false) this.activate()
      return true
    }
    const actions = this.inputActions
    if (actions === undefined) return false
    if (clean === '') {
      if (options.openFlow !== false) this.activate()
      return true
    }
    try {
      const span = actions.captureInsertion()
      const markdown = delimitedMath(clean, display)
      const inserted = actions.insertText(markdown, span)
      if (!inserted) return false
      if (options.openFlow !== false) this.activate()
      return true
    } catch {
      return false
    }
  }

  /** Attach/detach the mounted rich editor and flush any insertions queued during activation. */
  attachRich(controller: RichEditorController | null): void {
    this.rich = controller ?? undefined
  }

  /** Flush pending toolbar/Alt+= insertions after the rich controller is confirmed mounted. */
  flushPending(): void {
    const controller = this.rich
    if (controller === undefined) return
    const queued = this.pending.splice(0)
    for (const item of queued) controller.insertFormula(item.tex, item.display, { editNow: item.editNow })
  }
}

const bridges = new Map<string, SessionBridge>()
let currentSessionId: string | undefined

export function registerBridge(bridge: SessionBridge): () => void {
  bridges.set(bridge.sessionId, bridge)
  currentSessionId = bridge.sessionId
  return () => {
    if (bridges.get(bridge.sessionId) === bridge) bridges.delete(bridge.sessionId)
    if (currentSessionId === bridge.sessionId) {
      const remaining = [...bridges.keys()]
      currentSessionId = remaining[remaining.length - 1]
    }
  }
}

export function currentBridge(): SessionBridge | undefined {
  if (currentSessionId !== undefined) {
    const current = bridges.get(currentSessionId)
    if (current !== undefined) return current
  }
  const all = [...bridges.values()]
  return all[all.length - 1]
}

export function bridgeFor(sessionId: string): SessionBridge | undefined {
  return bridges.get(sessionId)
}

/* ------------------------------------------------------------------ */
/* Small observable store used by the non-slot-specific quick editor.  */
/* ------------------------------------------------------------------ */

export interface QuickEditorRequest {
  readonly id: number
  readonly source: string
  readonly tex: string
  readonly display: boolean
  readonly title?: string
  readonly confirmLabel?: string
  readonly onConfirm: (tex: string, display: boolean) => void
  readonly onCancel?: () => void
}

let quickEditor: QuickEditorRequest | null = null
let quickSeq = 0
const quickListeners = new Set<() => void>()

function emitQuick(): void { for (const listener of [...quickListeners]) listener() }

export function subscribeQuick(listener: () => void): () => void {
  quickListeners.add(listener)
  return () => { quickListeners.delete(listener) }
}

export function getQuickEditor(): QuickEditorRequest | null { return quickEditor }

export function openQuickEditor(input: Omit<QuickEditorRequest, 'id'>): void {
  quickSeq += 1
  quickEditor = { ...input, id: quickSeq }
  emitQuick()
}

export function closeQuickEditor(id?: number): void {
  if (quickEditor === null || (id !== undefined && quickEditor.id !== id)) return
  quickEditor = null
  emitQuick()
}

export interface ToastMessage {
  readonly id: number
  readonly text: string
  readonly tone: 'info' | 'success' | 'error'
}

let toast: ToastMessage | null = null
let toastSeq = 0
let toastTimer: ReturnType<typeof setTimeout> | undefined
const toastListeners = new Set<() => void>()

function emitToast(): void { for (const listener of [...toastListeners]) listener() }

export function subscribeToast(listener: () => void): () => void {
  toastListeners.add(listener)
  return () => { toastListeners.delete(listener) }
}

export function getToast(): ToastMessage | null { return toast }

export function showToast(text: string, tone: ToastMessage['tone'] = 'info'): void {
  toastSeq += 1
  toast = { id: toastSeq, text, tone }
  emitToast()
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastTimer = undefined
    toast = null
    emitToast()
  }, 2400)
}

/** Clear timers when the plugin disposes. */
export function disposeMathFlowState(): void {
  if (toastTimer !== undefined) clearTimeout(toastTimer)
  toastTimer = undefined
  toast = null
  quickEditor = null
  activeSessions.clear()
  bridges.clear()
  currentSessionId = undefined
  emitActive()
  emitQuick()
  emitToast()
}
