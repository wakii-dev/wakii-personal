import { describe, expect, it, vi } from 'vitest'
import {
  emitExplorerUiCommand,
  resetExplorerUiCommandBusForTest,
  subscribeExplorerUiCommands
} from './explorer-command-bus'

describe('explorer command bus', () => {
  it('delivers to a live subscriber immediately', () => {
    resetExplorerUiCommandBusForTest()
    const listener = vi.fn()
    const unsubscribe = subscribeExplorerUiCommands(listener)

    emitExplorerUiCommand({ type: 'new-file' })

    expect(listener).toHaveBeenCalledWith({ type: 'new-file' })
    unsubscribe()
  })

  it('buffers the last command until the explorer pane subscribes', () => {
    resetExplorerUiCommandBusForTest()
    emitExplorerUiCommand({ type: 'new-file' })
    emitExplorerUiCommand({ type: 'new-folder' })

    const listener = vi.fn()
    const unsubscribe = subscribeExplorerUiCommands(listener)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith({ type: 'new-folder' })
    unsubscribe()
  })

  it('unsubscribed listeners stop receiving commands', () => {
    resetExplorerUiCommandBusForTest()
    const listener = vi.fn()
    const unsubscribe = subscribeExplorerUiCommands(listener)
    unsubscribe()

    emitExplorerUiCommand({ type: 'new-file' })

    expect(listener).not.toHaveBeenCalledWith({ type: 'new-file' })
    resetExplorerUiCommandBusForTest()
  })
})
