/** A thin React lifecycle wrapper around MathLive's <math-field> custom element. */
import * as React from 'react'
import { MathfieldElement } from 'mathlive'
import { normalizeTex } from '../lib/tex'
import { MATHFLOW_INLINE_SHORTCUTS } from '../lib/linear'

export interface MathLiveFieldHandle {
  insert(tex: string): void
  setLatex(tex: string): void
  focus(): void
  blur(): void
  getLatex(): string
  executeCommand(command: string, ...args: unknown[]): boolean
  element: MathfieldElement
}

export interface MathLiveFieldProps {
  /** TeX loaded once when this field instance is created. Use a React key to reset. */
  readonly initialValue: string
  readonly onChange: (tex: string) => void
  readonly onEscape?: () => void
  /** Ctrl/Cmd+Enter handler; return true when the key was consumed. */
  readonly onCommit?: (event: KeyboardEvent) => boolean
  readonly apiRef?: React.MutableRefObject<MathLiveFieldHandle | null>
  readonly ariaLabel?: string
  readonly autoFocus?: boolean
  readonly disabled?: boolean
  readonly className?: string
}

let configuredMathfieldStatics = false

interface VirtualKeyboardLike {
  readonly visible?: boolean
  hide?: (options?: { animate?: boolean }) => void
  addEventListener?: (type: string, listener: EventListener) => void
  removeEventListener?: (type: string, listener: EventListener) => void
}

function getVirtualKeyboard(): VirtualKeyboardLike | undefined {
  return (window as unknown as { mathVirtualKeyboard?: VirtualKeyboardLike }).mathVirtualKeyboard
}

/**
 * Desktop MathFlow fields are driven by the physical keyboard. Hide MathLive's
 * on-screen keyboard toggle in the open shadow root, remove its keyboard
 * shortcut, and defensively close a keyboard opened through any other API.
 */
function disableVirtualKeyboard(field: MathfieldElement): () => void {
  const installStyle = (): void => {
    const shadow = field.shadowRoot
    if (shadow === null || shadow.querySelector('style[data-mathflow-no-virtual-keyboard]') !== null) return
    const style = document.createElement('style')
    style.setAttribute('data-mathflow-no-virtual-keyboard', '')
    style.textContent = '.ML__virtual-keyboard-toggle,[part="virtual-keyboard-toggle"]{display:none!important}'
    shadow.appendChild(style)
  }
  installStyle()
  // The field may finish upgrading/rendering slightly after append; style once
  // more in a frame so the toggle is hidden even if its shadow content is late.
  const lateStyleFrame = requestAnimationFrame(installStyle)
  try {
    field.keybindings = field.keybindings.filter(binding => {
      const command = binding.command
      return command !== 'toggleVirtualKeyboard'
        && !(Array.isArray(command) && command[0] === 'toggleVirtualKeyboard')
    })
  } catch {
    // Keybinding shape changed: the toggle is still hidden and force-closed below.
  }
  const virtualKeyboard = getVirtualKeyboard()
  const keepHidden = (): void => {
    try {
      if (virtualKeyboard?.visible === true) virtualKeyboard.hide?.({ animate: false })
    } catch { /* optional defensive close */ }
  }
  virtualKeyboard?.addEventListener?.('virtual-keyboard-toggle', keepHidden)
  keepHidden()
  return () => {
    cancelAnimationFrame(lateStyleFrame)
    virtualKeyboard?.removeEventListener?.('virtual-keyboard-toggle', keepHidden)
    keepHidden()
  }
}

function configureMathfieldStatics(): void {
  if (configuredMathfieldStatics) return
  configuredMathfieldStatics = true
  try {
    // Fonts are embedded in the plugin stylesheet. Disabling the directory
    // avoids MathLive probing the host origin for files that do not exist.
    MathfieldElement.fontsDirectory = null
    MathfieldElement.soundsDirectory = null
    MathfieldElement.plonkSound = null
    MathfieldElement.keypressSound = null
  } catch {
    // Static configuration is best-effort across MathLive minor releases.
  }
}

export function MathLiveField({
  initialValue, onChange, onEscape, onCommit, apiRef, ariaLabel, autoFocus = true, disabled = false, className,
}: MathLiveFieldProps): React.ReactElement {
  const hostRef = React.useRef<HTMLDivElement | null>(null)
  const fieldRef = React.useRef<MathfieldElement | null>(null)
  const callbacks = React.useRef({ onChange, onEscape, onCommit, ariaLabel, autoFocus })
  callbacks.current = { onChange, onEscape, onCommit, ariaLabel, autoFocus }

  React.useEffect(() => {
    const host = hostRef.current
    if (host === null) return
    configureMathfieldStatics()
    const field = document.createElement('math-field') as MathfieldElement
    field.className = 'mf-mathfield'
    field.setAttribute('math-virtual-keyboard-policy', 'manual')
    try {
      field.mathVirtualKeyboardPolicy = 'manual'
      field.smartMode = true
      field.smartFence = true
      field.smartSuperscript = true
      field.removeExtraneousParentheses = true
      field.defaultMode = 'math'
      // Spread first so MathLive's built-in defaults stay available.
      field.inlineShortcuts = { ...field.inlineShortcuts, ...MATHFLOW_INLINE_SHORTCUTS }
      field.inlineShortcutTimeout = 0
    } catch {
      // Older MathLive builds may not expose every smart-editing option.
    }

    const read = (): string => {
      try {
        const value = field.getValue('latex-without-placeholders') as string
        return normalizeTex(value)
      } catch {
        return normalizeTex(field.value ?? '')
      }
    }
    const emit = (): void => { callbacks.current.onChange(read()) }
    const onInput = (): void => { emit() }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        callbacks.current.onEscape?.()
        return
      }
      if (callbacks.current.onCommit?.(event) === true) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    field.addEventListener('input', onInput)
    field.addEventListener('keydown', onKeyDown)
    host.appendChild(field)
    const stopVirtualKeyboard = disableVirtualKeyboard(field)
    fieldRef.current = field
    // Do not strip \placeholder here: MathLive needs those commands to build
    // its fill-in slots when a structural template opens for editing.
    const initial = initialValue.trim()
    try {
      field.setValue(initial, { selectionMode: 'placeholder', focus: false, silenceNotifications: true })
    } catch {
      field.value = initial
    }
    if (ariaLabel !== undefined) field.setAttribute('aria-label', ariaLabel)
    try { field.readOnly = disabled } catch { /* older builds */ }
    if (autoFocus) {
      // Wait for MathLive's custom-element upgrade before moving focus.
      requestAnimationFrame(() => {
        if (fieldRef.current === field && field.isConnected) {
          try { field.focus() } catch { /* ignore */ }
        }
      })
    }
    if (apiRef !== undefined) {
      apiRef.current = {
        insert(tex: string): void {
          const inserted = field.insert(tex, { selectionMode: 'placeholder', focus: true, scrollIntoView: false })
          if (!inserted) field.insert(tex, { focus: true })
          emit()
        },
        setLatex(tex: string): void {
          field.setValue(tex, { selectionMode: 'placeholder', focus: true })
          emit()
        },
        focus(): void { field.focus() },
        blur(): void { field.blur() },
        getLatex: read,
        executeCommand(command: string, ...args: unknown[]): boolean {
          return field.executeCommand(command as never, ...args)
        },
        element: field,
      }
    }
    return () => {
      stopVirtualKeyboard()
      field.removeEventListener('input', onInput)
      field.removeEventListener('keydown', onKeyDown)
      fieldRef.current = null
      if (apiRef !== undefined) apiRef.current = null
      field.remove()
    }
    // Deliberately mount one MathLive instance per React key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  React.useEffect(() => {
    const field = fieldRef.current
    if (field === null) return
    try { field.readOnly = disabled } catch { /* older builds */ }
  }, [disabled])

  return <div ref={hostRef} className={`mf-mathfield-host${className === undefined ? '' : ` ${className}`}`} />
}
