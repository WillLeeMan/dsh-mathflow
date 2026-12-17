/** Per-Session bridge: overlays the rich editor on the resident native composer. */
import * as React from 'react'
import { createPortal } from 'react-dom'
import { RichMathEditor } from '../editor/RichMathEditor'
import type { RichEditorController } from '../client/state'
import {
  SessionBridge,
  isSessionActive,
  registerBridge,
  setSessionActive,
  subscribeActive,
} from '../client/state'

export interface MathFlowSessionLayerProps {
  readonly sessionId: string
  readonly inputActions?: {
    captureInsertion(): { start: number; end: number; draftRev: number }
    insertText(text: string, span: { start: number; end: number; draftRev: number }): boolean
    setDraft(text: string): void
    persistDraft?(): void
    submit?(): void
  } | undefined
  readonly useInput?: <T>(selector: (state: any) => T) => T
  readonly useSession?: <T>(selector: (state: any) => T) => T
}

interface MountState {
  readonly key: number
  readonly text: string
}

export function MathFlowSessionLayer({ sessionId, inputActions, useInput, useSession }: MathFlowSessionLayerProps): React.ReactElement {
  const anchorRef = React.useRef<HTMLSpanElement | null>(null)
  const bridgeRef = React.useRef<SessionBridge | null>(null)
  if (bridgeRef.current === null) bridgeRef.current = new SessionBridge(sessionId)
  const bridge = bridgeRef.current

  const fallbackInput = { draft: '', draftRev: 0, phase: 'plain' as const }
  const fallbackSession = { removed: false, subagent: null as null | { address?: { mode?: string } } }
  const input = useInput === undefined ? fallbackInput : useInput(state => state) ?? fallbackInput
  const session = useSession === undefined ? fallbackSession : useSession(state => state) ?? fallbackSession
  bridge.update(inputActions, input)

  const active = React.useSyncExternalStore(
    subscribeActive,
    () => isSessionActive(sessionId),
    () => false,
  )
  const latestDraftRef = React.useRef(input.draft)
  latestDraftRef.current = input.draft
  const [mountTarget, setMountTarget] = React.useState<HTMLElement | null>(null)
  const [mountState, setMountState] = React.useState<MountState | null>(null)
  const mountSeqRef = React.useRef(0)
  const lastSerializedRef = React.useRef<string | null>(null)
  const mountedRef = React.useRef(true)
  React.useEffect(() => () => { mountedRef.current = false }, [])

  const mountFresh = React.useCallback((text: string): void => {
    mountSeqRef.current += 1
    lastSerializedRef.current = text
    setMountState({ key: mountSeqRef.current, text })
  }, [])

  // Register the session bridge with the overlay lookup used by hover actions.
  React.useEffect(() => {
    const unregister = registerBridge(bridge)
    return () => {
      bridge.attachRich(null)
      unregister()
    }
  }, [bridge])

  // Tag the card even while MathFlow is closed so a native-composer paste can
  // find this Session's bridge before activation.
  React.useEffect(() => {
    let cancelled = false
    let frame = 0
    let marked: HTMLElement | null = null
    let tries = 0
    const locate = (): void => {
      if (cancelled) return
      const card = anchorRef.current?.closest('[data-composer-card]') as HTMLElement | null
      if (card !== null) {
        marked = card
        card.setAttribute('data-mathflow-card-session', sessionId)
        return
      }
      if (tries < 60) {
        tries += 1
        frame = requestAnimationFrame(locate)
      }
    }
    locate()
    return () => {
      cancelled = true
      if (frame !== 0) cancelAnimationFrame(frame)
      if (marked !== null) marked.removeAttribute('data-mathflow-card-session')
    }
  }, [sessionId])

  // A removed/non-continuable subagent Session cannot be edited. Keep active
  // state tidy if the Session disappears while its overlay was open.
  React.useEffect(() => {
    if (!active) return
    const removed = session?.removed === true
    const mode = session?.subagent?.address?.mode
    if (removed || (mode !== undefined && mode !== 'continuable')) setSessionActive(sessionId, false)
  }, [active, session?.removed, session?.subagent])

  // Locate and mark the native composer card; portal the rich editor into the
  // native draft's own content slot so its auto-grow/scroll behavior remains.
  React.useEffect(() => {
    if (!active) {
      setMountTarget(null)
      setMountState(null)
      lastSerializedRef.current = null
      return
    }
    let cancelled = false
    let frame = 0
    let markedCard: HTMLElement | null = null
    let tries = 0
    const locate = (): void => {
      if (cancelled) return
      const anchor = anchorRef.current
      const card = anchor?.closest('[data-composer-card]') as HTMLElement | null
      const nativeInput = card?.querySelector('[data-composer-input]') as HTMLElement | null
      const parent = nativeInput?.parentElement as HTMLElement | null | undefined
      if (card !== null && card !== undefined && parent !== null && parent !== undefined) {
        markedCard = card
        card.setAttribute('data-mathflow-active', 'true')
        card.setAttribute('data-mathflow-session', sessionId)
        setMountTarget(parent)
        mountFresh(latestDraftRef.current)
        return
      }
      // The native composer can appear a frame after an inert hero switches
      // to a live Session. Retry a bounded number of frames.
      if (tries < 120) {
        tries += 1
        frame = requestAnimationFrame(locate)
      }
    }
    locate()
    return () => {
      cancelled = true
      if (frame !== 0) cancelAnimationFrame(frame)
      if (markedCard !== null) {
        markedCard.removeAttribute('data-mathflow-active')
        markedCard.removeAttribute('data-mathflow-session')
      }
      setMountTarget(null)
      setMountState(null)
      lastSerializedRef.current = null
    }
  }, [active, sessionId, mountFresh])

  // Re-import when another producer changes the native draft (host send
  // success clears it; a failure leaves the synchronized text untouched).
  React.useEffect(() => {
    if (!active || mountState === null || input.phase !== 'plain') return
    const draft = input.draft
    if (draft === lastSerializedRef.current) return
    mountFresh(draft)
  }, [active, input.draft, input.phase, mountState, mountFresh])

  const handleSerialize = React.useCallback((serialized: string): void => {
    lastSerializedRef.current = serialized
    if (inputActions === undefined) return
    try {
      inputActions.setDraft(serialized)
      inputActions.persistDraft?.()
    } catch (error) {
      console.error('[MathFlow] failed to sync native draft:', error)
    }
  }, [inputActions])

  const handleRegisterController = React.useCallback((controller: RichEditorController | null): void => {
    bridge.attachRich(controller)
    if (controller !== null) {
      // React StrictMode mounts, cleans up, then mounts effects again in
      // development. Wait one microtask and only flush into the controller
      // that survived, otherwise an Alt+= insertion queued during activation
      // would be consumed by the discarded first mount.
      queueMicrotask(() => {
        if (bridge.rich === controller) bridge.flushPending()
      })
    }
  }, [bridge])

  /**
   * Route Send through the Host's own composer keymap. Dispatching Enter to
   * the still-mounted native Lexical root keeps its upload gate, queue/steer
   * rules and accelerator semantics. A short fallback covers a future host
   * version that stops handling synthetic key events.
   */
  const handleSubmit = React.useCallback((accelerated: boolean): void => {
    const card = anchorRef.current?.closest('[data-composer-card]')
    const nativeRoot = card?.querySelector('[data-composer-input]') as HTMLElement | null
    if (nativeRoot !== null && nativeRoot !== undefined) {
      const event = new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', bubbles: true, cancelable: true,
        ctrlKey: accelerated, metaKey: false, shiftKey: false, altKey: false,
      })
      nativeRoot.dispatchEvent(event)
    }
    window.setTimeout(() => {
      const state = bridge.inputState
      const actions = bridge.inputActions
      if (state === undefined || actions === undefined) return
      if (state.phase === 'plain' && state.draft.trim() !== '') {
        try { actions.submit?.() } catch (error) { console.error('[MathFlow] submit fallback failed:', error) }
      }
    }, 80)
  }, [bridge])

  const handleDeactivate = React.useCallback((): void => {
    setSessionActive(sessionId, false)
  }, [sessionId])

  const editable = input.phase === 'plain' && session?.removed !== true
    && (session?.subagent === null || session?.subagent === undefined || session?.subagent?.address?.mode === 'continuable')

  return (
    <>
      <span ref={anchorRef} className="mf-anchor" data-mathflow-anchor="" aria-hidden="true" />
      {active && mountTarget !== null && mountState !== null
        ? createPortal(
          <RichMathEditor
            key={mountState.key}
            sessionId={sessionId}
            initialText={mountState.text}
            editable={editable}
            onSerialize={handleSerialize}
            onSubmit={handleSubmit}
            onDeactivate={handleDeactivate}
            registerController={handleRegisterController}
          />,
          mountTarget,
        )
        : null}
    </>
  )
}
