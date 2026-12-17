// @vitest-environment jsdom
import { expect, it } from 'vitest'
it('jsdom environment starts', () => {
  expect(typeof document).toBe('object')
  expect(new DOMParser().parseFromString('<p>ok</p>', 'text/html').body.textContent).toBe('ok')
})
