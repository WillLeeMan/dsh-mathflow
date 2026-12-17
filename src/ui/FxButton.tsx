/** The compact fx toggle inserted into the native composer's left tool row. */
import * as React from 'react'
import { isSessionActive, setSessionActive, showToast, subscribeActive } from '../client/state'

export interface FxButtonProps {
  readonly sessionId?: string
  readonly inputActions?: unknown
  readonly useInput?: <T>(selector: (state: any) => T) => T
  readonly useSession?: <T>(selector: (state: any) => T) => T
}

export function FxButton({ sessionId, useInput, useSession }: FxButtonProps): React.ReactElement | null {
  const input = useInput === undefined ? undefined : useInput(state => state)
  const session = useSession === undefined ? undefined : useSession(state => state)
  const active = React.useSyncExternalStore(
    subscribeActive,
    () => isSessionActive(sessionId),
    () => false,
  )
  if (sessionId === undefined) return null
  const busy = input !== undefined && input?.phase !== 'plain'
  const removed = session?.removed === true
  const mode = session?.subagent?.address?.mode
  const disabled = busy || removed || (mode !== undefined && mode !== 'continuable')
  const toggle = (): void => {
    if (disabled) return
    if (active) {
      setSessionActive(sessionId, false)
      // Returning to the native surface should put the caret back in it.
      requestAnimationFrame(() => {
        const cards = Array.from(document.querySelectorAll('[data-composer-card]'))
        const card = cards.find(candidate => candidate.getAttribute('data-mathflow-session') === sessionId)
          ?? cards.find(candidate => candidate.getAttribute('data-mathflow-card-session') === sessionId)
        const native = card?.querySelector('[data-composer-input]') as HTMLElement | null | undefined
        native?.focus?.({ preventScroll: true })
      })
    } else {
      if ((input?.occurrences?.length ?? 0) > 0) {
        showToast('当前草稿包含 @ 引用芯片，请先发送或移除引用后再开启 MathFlow，以免丢失引用', 'info')
        return
      }
      setSessionActive(sessionId, true)
    }
  }
  return (
    <button
      type="button"
      className={`mf-fx-button${active ? ' mf-fx-active' : ''}`}
      data-mathflow-fx=""
      aria-label="MathFlow 数学公式输入"
      aria-pressed={active}
      title={active
        ? 'MathFlow 公式输入已开启 · 点击收起（Esc）'
        : 'MathFlow 数学公式输入（Alt+= 快速插入公式）'}
      disabled={disabled}
      // Mousedown suppression keeps the caret/selection in the current editor.
      onMouseDown={(event) => { event.preventDefault() }}
      onClick={toggle}
    >
      <span className="mf-fx-glyph" aria-hidden="true">fx</span>
    </button>
  )
}
