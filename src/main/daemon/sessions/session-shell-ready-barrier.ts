import { shellReadyMarkerComesFromLineEditor } from '../../../shared/terminal/output/shell-ready-marker-timing'
import { extractOnlyTerminalQueryReplies } from '../../../shared/terminal/protocol/queries/terminal-query-reply'
import {
  installDeviceAttributesResponder,
  STARTUP_DA1_RESPONSE
} from '../emulation/startup-device-attributes-responder'
import { PostReadyFlushGate } from '../shell-readiness/post-ready-flush-gate'
import {
  createShellStartupOutputScanState,
  drainShellStartupOutputScanState,
  scanShellStartupOutput,
  type ShellStartupOutputScanState
} from '../../pty/shell-startup/shell-startup-output-scanner'
import type { HeadlessEmulator } from '../emulation/headless-emulator'
import type { SubprocessHandle } from './session-subprocess-handle'
import { basename } from 'node:path'
import type { ShellReadyState } from '../protocol/daemon-rpc-contract'
import {
  createShellPromptReadinessProbe,
  type ShellPromptReadinessProbe
} from '../../pty/shell-startup/shell-prompt-readiness-probe'

const SHELL_READY_TIMEOUT_MS = 15_000
// Ctrl+U kills typed text left of the cursor in zsh, bash and fish, the only shells this barrier holds commands for.
// The leading space keeps the cursor off column 0, where bash rings the bell on ^U (e.g. on an already empty line).
const KILL_TYPED_LINE = ' \x15'

export type SessionShellReadyBarrierDeps = {
  sessionId: string
  subprocess: SubprocessHandle
  responderParser: HeadlessEmulator['responderParser']
  shellReadySupported: boolean
  shellReadyTimeoutMs: number | undefined
  installDeviceAttributesFilter(): void
  releaseDeviceAttributesFilter(): void
  acceptStartupIngress(data: string): void
  /** A held startup command reached the shell: input the pane's idle proof must see. */
  noteQueuedInputWritten?(): void
  /** Use an injected file-log sink because detached daemon stdio is ignored. */
  reportReadinessEvent?(event: string, details: Record<string, unknown>): void
}

/** Strip startup markers and hold startup commands until shell readiness resolves. */
export class SessionShellReadyBarrier {
  private _state: ShellReadyState
  private scanState: ShellStartupOutputScanState | null = null
  private readyTimer: ReturnType<typeof setTimeout> | null = null
  private releaseDeviceAttributesResponder: (() => void) | null = null
  private preReadyStdinQueue: string[] = []
  private typedAhead = false
  private promptProbe: ShellPromptReadinessProbe | null = null
  private readonly postReadyFlushGate: PostReadyFlushGate

  constructor(private readonly deps: SessionShellReadyBarrierDeps) {
    if (deps.shellReadySupported) {
      this._state = 'pending'
      this.scanState = createShellStartupOutputScanState()
      // Answer startup DA1 locally so shells waiting for it can reach their ready marker.
      this.releaseDeviceAttributesResponder = installDeviceAttributesResponder({
        parser: deps.responderParser,
        response: STARTUP_DA1_RESPONSE,
        reply: (data) => deps.subprocess.write(data)
      })
      deps.installDeviceAttributesFilter()
      this.readyTimer = setTimeout(() => {
        this.onShellReadyTimeout()
      }, deps.shellReadyTimeoutMs ?? SHELL_READY_TIMEOUT_MS)
      // A pty relay (kiro-cli-term) runs the shell on an inner pty the marker wrapper never
      // reaches; the prompt probe releases the barrier before the 15s timeout strands dispatch.
      this.promptProbe = createShellPromptReadinessProbe({
        slavePath: deps.subprocess.slavePath,
        getShellPid: () => deps.subprocess.pid,
        shellPath: deps.subprocess.shellPath,
        shellPathEnv: deps.subprocess.shellPathEnv,
        onPromptReady: () => this.onRelayedShellPromptReady()
      })
    } else {
      this._state = 'unsupported'
    }

    this.postReadyFlushGate = new PostReadyFlushGate(
      () => this.flushPreReadyQueue(),
      shellReadyMarkerComesFromLineEditor(deps.subprocess.shellPath ?? '')
    )
  }

  get state(): ShellReadyState {
    return this._state
  }

  /** Keep startup commands queued through the post-marker flush window. */
  get isGatingWrites(): boolean {
    return this._state === 'pending' || this.postReadyFlushGate.isPending
  }

  /** A startup command still waits for the shell; it may start an agent with no other event. */
  get hasQueuedInput(): boolean {
    return this.preReadyStdinQueue.length > 0
  }

  /** Queues `data` when the gate is closed; false means the caller must write it through. */
  tryEnqueue(data: string): boolean {
    if (!this.isGatingWrites) {
      return false
    }
    this.preReadyStdinQueue.push(data)
    return true
  }

  /** Track input typed while a startup command is held, so the flush can clear the line first. */
  observeTypedInput(data: string): void {
    if (this.preReadyStdinQueue.length > 0 && !extractOnlyTerminalQueryReplies(data)) {
      this.typedAhead = true
    }
  }

  ingestSubprocessData(data: string): void {
    const rawData = data
    let releaseStartupDeviceAttributes = false
    if (this._state === 'pending' && this.scanState) {
      const scanned = scanShellStartupOutput(this.scanState, data)
      data = scanned.output
      if (scanned.ready) {
        this.transitionToReady(scanned.postMarkerBytesObserved)
        releaseStartupDeviceAttributes = true
      }
    } else {
      this.postReadyFlushGate.notifyData()
    }

    // The relay probe watches raw output; it must not see only marker-stripped bytes.
    if (this._state === 'pending' && rawData.length > 0) {
      this.promptProbe?.notifyOutput(rawData)
    }
    this.deps.acceptStartupIngress(data)
    if (releaseStartupDeviceAttributes) {
      this.releaseDeviceAttributes()
    }
  }

  releaseHeldBytes(): string {
    if (!this.scanState) {
      return ''
    }
    const heldBytes = drainShellStartupOutputScanState(this.scanState)
    this.scanState = null
    // Preserve an incomplete marker prefix when timeout or exit ends scanning.
    this.deps.acceptStartupIngress(heldBytes)
    return heldBytes
  }

  /** Release startup DA1 authority on every completion path. */
  releaseDeviceAttributes(): void {
    this.releaseDeviceAttributesResponder?.()
    this.releaseDeviceAttributesResponder = null
    this.deps.releaseDeviceAttributesFilter()
  }

  clearReadyTimer(): void {
    if (this.readyTimer) {
      clearTimeout(this.readyTimer)
      this.readyTimer = null
    }
  }

  clearPendingWrites(): void {
    this.preReadyStdinQueue = []
    this.postReadyFlushGate.clear()
  }

  clearFlushGate(): void {
    this.postReadyFlushGate.clear()
  }

  dispose(): void {
    this.clearReadyTimer()
    this.scanState = null
    this.disposePromptProbe()
    this.clearPendingWrites()
  }

  private disposePromptProbe(): void {
    this.promptProbe?.dispose()
    this.promptProbe = null
  }

  private transitionToReady(postMarkerBytesObserved = false): void {
    this._state = 'ready'
    this.scanState = null
    this.clearReadyTimer()
    this.disposePromptProbe()
    if (this.preReadyStdinQueue.length === 0) {
      return
    }
    this.postReadyFlushGate.arm(postMarkerBytesObserved)
  }

  // Log only the shell basename to avoid disclosing home-directory paths.
  private reportReadiness(event: string, details: Record<string, unknown>): void {
    const shellPath = this.deps.subprocess.shellPath
    try {
      this.deps.reportReadinessEvent?.(event, {
        sessionId: this.deps.sessionId,
        shell: shellPath ? basename(shellPath) : 'unknown',
        ...details
      })
    } catch {
      // A throwing diagnostic sink must not strand the barrier after its ready timer is cleared.
    }
  }

  private onShellReadyTimeout(): void {
    this.readyTimer = null
    this.disposePromptProbe()
    if (this._state !== 'pending') {
      return
    }
    this.reportReadiness('shell-ready-timeout', {
      timeoutMs: this.deps.shellReadyTimeoutMs ?? SHELL_READY_TIMEOUT_MS
    })
    this._state = 'timed_out'
    this.releaseDeviceAttributes()
    this.releaseHeldBytes()
    this.flushPreReadyQueue()
  }

  /** A relayed inner shell sits at a line-editor prompt: ready even though no marker arrived. */
  private onRelayedShellPromptReady(): void {
    if (this._state !== 'pending') {
      return
    }
    this.reportReadiness('shell-ready-relayed-prompt', {})
    this.releaseDeviceAttributes()
    // Deliver any held pre-marker bytes before the flush gate opens the queue.
    this.releaseHeldBytes()
    this.transitionToReady(false)
  }

  private flushPreReadyQueue(): void {
    const queued = this.preReadyStdinQueue
    this.preReadyStdinQueue = []
    if (this.typedAhead) {
      this.deps.subprocess.write(KILL_TYPED_LINE)
    }
    this.typedAhead = false
    for (const data of queued) {
      this.deps.noteQueuedInputWritten?.()
      this.deps.subprocess.write(data)
    }
  }
}
