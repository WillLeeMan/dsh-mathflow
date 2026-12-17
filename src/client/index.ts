/** Browser entry: registers MathFlow's native composer enhancements and reply toolbar. */
import baseStyles from '../ui/styles.css'
import mathliveFonts from '../generated/mathlive-fonts.css'
import { FxButton } from '../ui/FxButton'
import { MathFlowSessionLayer } from '../ui/MathFlowSessionLayer'
import { FormulaHoverOverlay } from '../ui/FormulaHoverOverlay'
import { disposeMathFlowState } from './state'

export const name = 'mathflow'
export const inject = ['slots']

/**
 * Apply MathFlow to the live Client context. Every registration is owned by
 * this context: disabling/uninstalling the plugin removes the fx button, rich
 * composer overlay, reply toolbar, styles and timers, restoring native input.
 */
export function apply(ctx: any): void {
  ctx.effect(() => {
    const style = document.createElement('style')
    style.dataset.plugin = '@local/mathflow'
    style.dataset.pluginCss = '@local/mathflow/client.css'
    style.textContent = `${mathliveFonts}\n${baseStyles}`
    document.head.appendChild(style)
    return () => {
      style.remove()
      disposeMathFlowState()
    }
  }, 'mathflow: styles and transient state')

  ctx.slots.inject('conversation.input.left', () =>
    ctx.slots.register(
      { name: 'conversation.input.left', id: 'mathflow-fx', order: 24 },
      FxButton,
    ),
  )

  // The overlay entry is resident for the Session and portals the rich editor
  // into the native draft's own scroll/grow container only while active.
  ctx.slots.inject('conversation.input.overlay', () =>
    ctx.slots.register(
      { name: 'conversation.input.overlay', id: 'mathflow-session', order: 30 },
      MathFlowSessionLayer,
    ),
  )

  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      { name: 'shell.overlay', id: 'mathflow-overlay', order: 58 },
      FormulaHoverOverlay,
    ),
  )
}
