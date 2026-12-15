// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { NativeChatNewRowsMarker } from './NativeChatNewRowsMarker'
import type { NativeChatNewRowsMarkerState } from './native-chat-new-rows-marker'

afterEach(cleanup)

function markerIn(onDismiss: () => void): NativeChatNewRowsMarkerState {
  return { key: 'row', place: 'above-row', onDismiss }
}

/** The marker as a transcript mounts it: inside the pane its dismissal listener watches. */
function renderMarkerInPane(onDismiss: () => void) {
  const pane = document.createElement('div')
  pane.setAttribute('data-native-chat-root', '')
  document.body.appendChild(pane)
  return render(<NativeChatNewRowsMarker marker={markerIn(onDismiss)} />, { container: pane })
}

it('renders a separator marking the row it names', () => {
  const view = renderMarkerInPane(vi.fn())
  expect(view.getByRole('separator')).toBeTruthy()
})

it('dismisses when the conversation takes input', () => {
  const onDismiss = vi.fn()
  renderMarkerInPane(onDismiss)
  document
    .querySelector('[data-native-chat-root]')!
    .dispatchEvent(new Event('beforeinput', { bubbles: true }))
  expect(onDismiss).toHaveBeenCalledOnce()
})

// Find and other unrelated fields take text without the reader answering the conversation.
it('does not dismiss input in fields that are not the conversation', () => {
  const onDismiss = vi.fn()
  renderMarkerInPane(onDismiss)
  const field = document.createElement('input')
  field.setAttribute('data-native-chat-typing-redirect-ignore', 'true')
  document.querySelector('[data-native-chat-root]')!.appendChild(field)
  field.dispatchEvent(new Event('beforeinput', { bubbles: true }))
  expect(onDismiss).not.toHaveBeenCalled()
})
