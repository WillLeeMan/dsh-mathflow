/** Root overlay: AI-reply formula actions, quick editor, paste bridge, Alt+=, and notices. */
import * as React from 'react'
import { copyFormula, copyPlainText } from '../lib/clipboard'
import { normalizeTex, delimitedMath } from '../lib/tex'
import { importClipboard, hasMath } from '../lib/importer'
import { serializeFlow } from '../lib/flow'
import {
  bridgeFor,
  closeQuickEditor,
  currentBridge,
  getQuickEditor,
  getToast,
  openQuickEditor,
  showToast,
  subscribeQuick,
  subscribeToast,
  type QuickEditorRequest,
} from '../client/state'
import { MathLiveField, type MathLiveFieldHandle } from '../editor/MathLiveField'
import { NaturalInputRow } from '../editor/RichMathEditor'

interface HoverFormula {
  readonly tex: string
  readonly display: boolean
  readonly element: HTMLElement
  readonly rect: { left: number; top: number; bottom: number; right: number; width: number; height: number }
}

function findFormula(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const katex = target.closest('.katex') as HTMLElement | null
  if (katex === null) return null
  if (katex.closest('[data-mathflow-editor], .mf-quick-editor, .mf-hover-toolbar, .mf-hover-overlay') !== null) return null
  const annotation = katex.querySelector('annotation[encoding="application/x-tex"]')
  if (annotation === null || (annotation.textContent ?? '').trim() === '') return null
  return katex
}

function readFormula(element: HTMLElement): HoverFormula | null {
  const annotation = element.querySelector('annotation[encoding="application/x-tex"]')
  const tex = annotation?.textContent?.trim() ?? ''
  if (tex === '') return null
  const rect = element.getBoundingClientRect()
  return {
    tex,
    display: element.closest('.katex-display') !== null,
    element,
    rect: { left: rect.left, top: rect.top, bottom: rect.bottom, right: rect.right, width: rect.width, height: rect.height },
  }
}

function QuickEditorPanel({ request }: { readonly request: QuickEditorRequest }): React.ReactElement {
  const [tex, setTex] = React.useState(request.tex)
  const [display, setDisplay] = React.useState(request.display)
  const apiRef = React.useRef<MathLiveFieldHandle | null>(null)
  const dialogRef = React.useRef<HTMLDivElement | null>(null)
  const cancel = (): void => {
    request.onCancel?.()
    closeQuickEditor(request.id)
  }
  const confirm = (): void => {
    const clean = normalizeTex(tex)
    if (clean === '') {
      showToast('公式为空，请输入内容后再插入', 'error')
      return
    }
    request.onConfirm(clean, display)
    closeQuickEditor(request.id)
  }
  const lifecycle = React.useRef({ cancel })
  lifecycle.current.cancel = cancel
  React.useEffect(() => {
    const dialog = dialogRef.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        lifecycle.current.cancel()
        return
      }
      if (event.key === 'Tab' && event.target instanceof HTMLElement && event.target.tagName === 'MATH-FIELD') {
        // MathLive owns Tab while it has focus: it moves between fill-in slots.
        return
      }
      if (event.key === 'Tab' && dialog !== null) {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), math-field, [tabindex]:not([tabindex="-1"])',
        )).filter(element => element.offsetParent !== null)
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      requestAnimationFrame(() => {
        if (opener !== null && opener.isConnected) {
          opener.focus({ preventScroll: true })
          return
        }
        const fallback = document.querySelector<HTMLElement>('[data-mathflow-input], [data-composer-input]')
        fallback?.focus?.({ preventScroll: true })
      })
    }
  }, [])
  return (
    <div
      className="mf-quick-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) cancel() }}
    >
      <div
        ref={dialogRef}
        className="mf-quick-editor"
        role="dialog"
        aria-modal="true"
        aria-label={request.title ?? '编辑公式'}
        onMouseDown={(event) => { event.stopPropagation() }}
      >
        <div className="mf-quick-head">
          <span className="mf-brand"><span className="mf-fx">fx</span><span>{request.title ?? '编辑公式'}</span></span>
          <label className="mf-check" title="作为独立公式发送为 $$...$$，否则作为行内公式发送为 $...$">
            <input type="checkbox" checked={display} onChange={() => { setDisplay(value => !value) }} />
            <span>独立公式</span>
          </label>
          <span className="mf-live-hint">Tab / Shift+Tab 切换占位框 · Esc 取消</span>
          <button type="button" className="mf-quick-close" aria-label="关闭公式编辑" title="取消并关闭" onClick={cancel}>×</button>
        </div>
        <div className="mf-quick-live">
          <MathLiveField
            key={request.id}
            initialValue={request.tex}
            onChange={setTex}
            onEscape={cancel}
            onCommit={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { confirm(); return true }
              return false
            }}
            apiRef={apiRef}
            ariaLabel="编辑公式：直接输入数学符号，Tab 在占位框之间切换"
          />
        </div>
        <NaturalInputRow onConvert={(converted) => { apiRef.current?.setLatex(converted); apiRef.current?.focus() }} />
        <div className="mf-quick-foot">
          <button type="button" className="mf-small-button" onClick={cancel}>取消</button>
          <button type="button" className="mf-small-button mf-small-primary" onClick={confirm}>{request.confirmLabel ?? '插入到输入框'}</button>
        </div>
      </div>
    </div>
  )
}

export function FormulaHoverOverlay(): React.ReactElement {
  const [hover, setHover] = React.useState<HoverFormula | null>(null)
  const hoverRef = React.useRef<HoverFormula | null>(null)
  hoverRef.current = hover
  const hideTimerRef = React.useRef<number | undefined>(undefined)
  const showTimerRef = React.useRef<number | undefined>(undefined)
  const showPendingRef = React.useRef<HTMLElement | null>(null)

  const quick = React.useSyncExternalStore(subscribeQuick, getQuickEditor, getQuickEditor)
  const toast = React.useSyncExternalStore(subscribeToast, getToast, getToast)

  const clearHideTimer = React.useCallback((): void => {
    if (hideTimerRef.current !== undefined) { window.clearTimeout(hideTimerRef.current); hideTimerRef.current = undefined }
  }, [])
  const clearShowTimer = React.useCallback((): void => {
    if (showTimerRef.current !== undefined) { window.clearTimeout(showTimerRef.current); showTimerRef.current = undefined }
    showPendingRef.current = null
  }, [])
  const scheduleHide = React.useCallback((delay = 200): void => {
    clearHideTimer()
    hideTimerRef.current = window.setTimeout(() => {
      hideTimerRef.current = undefined
      setHover(null)
    }, delay)
  }, [clearHideTimer])
  const showFormula = React.useCallback((element: HTMLElement): void => {
    clearHideTimer()
    clearShowTimer()
    showPendingRef.current = element
    showTimerRef.current = window.setTimeout(() => {
      showTimerRef.current = undefined
      const pending = showPendingRef.current
      showPendingRef.current = null
      if (pending === null || !pending.isConnected) return
      const next = readFormula(pending)
      if (next !== null) setHover(next)
    }, 150)
  }, [clearHideTimer, clearShowTimer])

  // Hover admission and menu grace period.
  React.useEffect(() => {
    const onPointerOver = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest('.mf-hover-toolbar, .mf-quick-editor, .mf-quick-backdrop') !== null) {
        clearHideTimer()
        return
      }
      const formula = findFormula(target)
      if (formula === null) {
        // Keep a comfortable grace period while the pointer crosses the gap
        // between a formula and the floating action bar.
        if (hoverRef.current !== null) scheduleHide(260)
        return
      }
      if (hoverRef.current?.element === formula) {
        clearHideTimer()
        clearShowTimer()
        return
      }
      if (showPendingRef.current === formula && showTimerRef.current !== undefined) {
        clearHideTimer()
        return
      }
      showFormula(formula)
    }
    const onPointerOut = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      const formula = findFormula(target)
      if (formula === null) return
      const related = event.relatedTarget
      if (related instanceof Node && formula.contains(related)) return
      if (related instanceof Element && related.closest('.mf-hover-toolbar') !== null) return
      if (showPendingRef.current === formula) clearShowTimer()
      if (hoverRef.current?.element === formula) scheduleHide(220)
    }
    document.addEventListener('pointerover', onPointerOver, true)
    document.addEventListener('pointerout', onPointerOut, true)
    return () => {
      document.removeEventListener('pointerover', onPointerOver, true)
      document.removeEventListener('pointerout', onPointerOut, true)
      clearHideTimer()
      clearShowTimer()
    }
  }, [clearHideTimer, clearShowTimer, scheduleHide, showFormula])

  // Keep the action bar attached when the async answer or window scrolls.
  React.useEffect(() => {
    const element = hover?.element
    if (element === undefined) return
    const update = (): void => {
      if (!element.isConnected) { setHover(null); return }
      const rect = element.getBoundingClientRect()
      setHover(current => current?.element === element
        ? { ...current, rect: { left: rect.left, top: rect.top, bottom: rect.bottom, right: rect.right, width: rect.width, height: rect.height } }
        : current)
    }
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [hover?.element])

  // Native composer paste interception: never active outside the chat input.
  React.useEffect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      if (event.defaultPrevented) return
      const target = event.target
      if (!(target instanceof Element) || target.closest('[data-composer-input]') === null) return
      if (target.closest('[data-mathflow-editor]') !== null) return // our Lexical paste command handles this
      const clipboard = event.clipboardData
      if (clipboard === null) return
      if (clipboard.files !== undefined && clipboard.files.length > 0) return // preserve native attachment paste
      const html = clipboard.getData('text/html')
      const plain = clipboard.getData('text/plain')
      if (html === '' && plain === '') return
      let parts: ReturnType<typeof importClipboard>
      try { parts = importClipboard({ html, plain }) } catch { return }
      if (!hasMath(parts)) return // plain text and code take the untouched native path
      const card = target.closest('[data-composer-card]')
      const sessionId = card?.getAttribute('data-mathflow-card-session') ?? ''
      const bridge = bridgeFor(sessionId) ?? currentBridge()
      if (bridge === undefined || bridge.inputActions === undefined) return
      const serialized = serializeFlow(parts)
      event.preventDefault()
      event.stopPropagation()
      try {
        const span = bridge.inputActions.captureInsertion()
        if (!bridge.inputActions.insertText(serialized, span)) {
          showToast('无法插入公式：草稿已变化，请将光标移到输入框后重试', 'error')
          return
        }
      } catch (error) {
        console.error('[MathFlow] paste insertion failed:', error)
        showToast('无法插入剪贴板公式', 'error')
        return
      }
      // @ mentions are host ReferenceChipNodes. Keep the native editor active
      // for those drafts so the formula is inserted as Markdown without
      // flattening the references through setDraft().
      if ((bridge.inputState?.occurrences?.length ?? 0) > 0) {
        showToast('已插入公式；当前草稿含 @ 引用，保留原生编辑模式', 'info')
        return
      }
      bridge.activate()
      showToast('已识别剪贴板中的公式，正在以可视化公式编辑', 'success')
    }
    document.addEventListener('paste', onPaste, true)
    return () => { document.removeEventListener('paste', onPaste, true) }
  }, [])

  // Alt+= only while focus is in the composer family; never in code or settings inputs.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing) return
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (!(event.code === 'Equal' || event.key === '=' || event.key === '+')) return
      const active = document.activeElement
      if (!(active instanceof Element)) return
      if (active.closest('.mf-quick-editor, .mf-quick-backdrop') !== null) return
      if (active.closest('[data-composer-card], [data-mathflow-editor]') === null) return
      const bridge = currentBridge()
      if (bridge === undefined) return
      event.preventDefault()
      event.stopPropagation()
      if (!bridge.isActive() && bridge.hasReferenceChips()) {
        showToast('当前草稿含 @ 引用芯片；请先发送或移除引用后再使用公式编辑器', 'info')
        return
      }
      if (bridge.rich !== undefined) {
        bridge.rich.insertFormula('', false, { editNow: true })
      } else {
        bridge.insertFormula('', false, { editNow: true })
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => { document.removeEventListener('keydown', onKeyDown, true) }
  }, [])

  const copyFormulaAction = (formula: HoverFormula): void => {
    void copyFormula(formula.tex, formula.display).then(ok => {
      showToast(ok ? '已复制公式（可直接粘贴为可编辑数学公式）' : '复制失败，请检查剪贴板权限', ok ? 'success' : 'error')
    })
  }
  const copyLatexAction = (formula: HoverFormula): void => {
    void copyPlainText(normalizeTex(formula.tex)).then(ok => {
      showToast(ok ? '已复制 LaTeX 源代码' : '复制失败，请检查剪贴板权限', ok ? 'success' : 'error')
    })
  }
  const insertAction = (formula: HoverFormula): void => {
    const bridge = currentBridge()
    if (bridge === undefined) { showToast('没有找到可插入的输入框', 'error'); return }
    if (bridge.insertFormula(formula.tex, formula.display, { editNow: false })) {
      showToast('已插入到输入框', 'success')
      setHover(null)
    } else {
      showToast('插入失败：请先点击聊天输入框保留光标，再重试', 'error')
    }
  }
  const editThenInsertAction = (formula: HoverFormula): void => {
    setHover(null)
    openQuickEditor({
      source: 'assistant-reply',
      tex: formula.tex,
      display: formula.display,
      title: '编辑后插入',
      confirmLabel: '插入到输入框',
      onConfirm: (editedTex, editedDisplay) => {
        const bridge = currentBridge()
        if (bridge === undefined || !bridge.insertFormula(editedTex, editedDisplay, { editNow: false })) {
          showToast('插入失败：请先点击聊天输入框保留光标，再重试', 'error')
          return
        }
        showToast('编辑后的公式已插入到输入框', 'success')
      },
    })
  }

  let toolbarLeft = 12
  let toolbarTop = 12
  if (hover !== null) {
    const estimatedWidth = 360
    const barHeight = 38
    const gap = 8
    const maxLeft = typeof window === 'undefined' ? 12 : Math.max(8, window.innerWidth - estimatedWidth - 8)
    toolbarLeft = Math.max(8, Math.min(hover.rect.left, maxLeft))
    // Prefer below the formula so the bar does not cover the assistant status
    // line ("已完成…") immediately above it. Fall back above only when below
    // would collide with the composer card or viewport edge.
    const composerTop = typeof document === 'undefined'
      ? undefined
      : document.querySelector('[data-composer-card]')?.getBoundingClientRect().top
    const lowerLimit = (composerTop ?? (typeof window === 'undefined' ? 1080 : window.innerHeight)) - barHeight - gap
    const below = hover.rect.bottom + gap
    toolbarTop = below <= lowerLimit ? below : hover.rect.top - barHeight - gap
    if (typeof window !== 'undefined') toolbarTop = Math.max(8, Math.min(toolbarTop, window.innerHeight - 56))
  }

  let toastBottom: number | undefined
  if (toast !== null && typeof window !== 'undefined' && typeof document !== 'undefined') {
    const card = document.querySelector('[data-composer-card]')
    const cardRect = card?.getBoundingClientRect()
    toastBottom = cardRect !== undefined && cardRect.top > 0 && cardRect.top < window.innerHeight
      ? Math.max(16, window.innerHeight - cardRect.top + 10)
      : 26
  }

  return (
    <div className="mf-hover-overlay">
      {hover !== null && (
        <div
          className="mf-hover-toolbar"
          role="toolbar"
          aria-label="MathFlow 公式操作"
          style={{ left: toolbarLeft, top: toolbarTop }}
          onMouseEnter={clearHideTimer}
          onMouseLeave={() => { scheduleHide(200) }}
        >
          <span className="mf-hover-brand" aria-hidden="true"><span className="mf-fx">fx</span></span>
          <button type="button" title="以可视公式复制；同时在剪贴板文本中保留 $…$ / $$…$$，粘贴到 MathFlow 可还原" onClick={() => { copyFormulaAction(hover) }}>复制公式</button>
          <button type="button" title="在当前聊天草稿的光标位置插入，不覆盖已有内容" onClick={() => { insertAction(hover) }}>插入到输入框</button>
          <button type="button" title="在 MathFlow 编辑器里打开此公式，确认后再插入到输入框" onClick={() => { editThenInsertAction(hover) }}>编辑后插入</button>
          <button type="button" title="只复制不含定界符的 LaTeX 源代码（供 MATLAB、论文等外部工具使用）" onClick={() => { copyLatexAction(hover) }}>复制 LaTeX</button>
        </div>
      )}
      {quick !== null && <QuickEditorPanel key={quick.id} request={quick} />}
      {toast !== null && (
        <div
          className={`mf-toast mf-toast-${toast.tone}`}
          role="status"
          aria-live="polite"
          style={toastBottom === undefined ? undefined : { bottom: `${toastBottom}px` }}
        >
          {toast.text}
        </div>
      )}
    </div>
  )
}
