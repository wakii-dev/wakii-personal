// @vitest-environment happy-dom
import { createRef } from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { NativeChatComposerField } from './NativeChatComposerField'
import type { NativeChatComposerInput } from './native-chat-composer-input'
import { useImeEnterGestureOwnership } from '../../../../lib/text-input/ime/ime-composition-keyboard-event'
import { TooltipProvider } from '@/components/ui/tooltip'

afterEach(cleanup)

const SUGGESTION = 'Kiểm tra giúp tôi bot connectors'

// Item 11: the agent's suggested next prompt shows in the placeholder's place, so an unfocused
// composer's suggestion read as a ghost draft the owner never typed. It shows only while focused.
function Field(props: { promptSuggestion?: string }): React.JSX.Element {
  const imeEnterGesture = useImeEnterGestureOwnership()
  const inputRef = createRef<NativeChatComposerInput>()
  return (
    <TooltipProvider delayDuration={0}>
      <NativeChatComposerField
        draftScopeKey="test-scope"
        textareaRef={inputRef}
        draft=""
        disabled={false}
        hasPty={false}
        canSend={true}
        promptSuggestion={props.promptSuggestion}
        idleHint="Ask anything"
        autocomplete={{ mode: 'none' } as never}
        mentionFiles={{ files: [] } as never}
        activeSuggestion={-1}
        notices={[]}
        imageAttachments={[]}
        sendButtonDisabled={false}
        sendBlockedReason={null}
        isWorking={false}
        attachDisabled={false}
        dictationDisabled={false}
        isDictating={false}
        isDictationHoldMode={false}
        imeEnterGesture={imeEnterGesture}
        onDraftChange={vi.fn()}
        onTextareaSelect={vi.fn()}
        onKeyDown={vi.fn()}
        onImeSettled={vi.fn()}
        onPaste={vi.fn()}
        pickerListboxId="pick"
        onChoosePickerItem={vi.fn()}
        onRetrySkills={vi.fn()}
        onChooseMentionFile={vi.fn()}
        onRemoveImageAttachment={vi.fn()}
        onAttach={vi.fn()}
        onDictationToggle={vi.fn()}
        onDictationHoldStart={vi.fn()}
        onDictationHoldEnd={vi.fn()}
        onSend={vi.fn()}
        onStop={vi.fn()}
        sessionOptionsSurface={null}
        sessionOptionsSnapshot={[]}
      />
    </TooltipProvider>
  )
}

const placeholderOf = (view: ReturnType<typeof render>): string | null =>
  view.container.querySelector('[data-placeholder-text]')?.getAttribute('data-placeholder-text') ??
  null

it('hides the prompt suggestion from an unfocused composer', () => {
  const view = render(<Field promptSuggestion={SUGGESTION} />)
  expect(placeholderOf(view)).toBe('Ask anything')
})

it('shows the prompt suggestion as the placeholder once the composer takes focus', () => {
  const view = render(<Field promptSuggestion={SUGGESTION} />)
  const card = view.container.querySelector('[data-native-chat-dock-pinned]')!
  fireEvent.focusIn(card.querySelector('[contenteditable]') ?? card)
  expect(placeholderOf(view)).toBe(SUGGESTION)
})

it('keeps the suggestion while focus moves inside the card, drops it on leaving', () => {
  const view = render(<Field promptSuggestion={SUGGESTION} />)
  const card = view.container.querySelector('[data-native-chat-dock-pinned]')!
  fireEvent.focusIn(card.querySelector('[contenteditable]') ?? card)
  fireEvent.focusOut(card.querySelector('[contenteditable]') ?? card, {
    relatedTarget: card
  })
  expect(placeholderOf(view)).toBe(SUGGESTION)
  fireEvent.focusOut(card.querySelector('[contenteditable]') ?? card, {
    relatedTarget: document.body
  })
  expect(placeholderOf(view)).toBe('Ask anything')
})

it('shows the idle hint, not the suggestion, without one', () => {
  const view = render(<Field />)
  expect(placeholderOf(view)).toBe('Ask anything')
})
