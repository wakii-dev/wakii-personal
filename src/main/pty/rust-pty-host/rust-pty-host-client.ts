import type { Writable } from 'node:stream'
<<<<<<< HEAD
import { recordConptySpawnStartedAt } from '../../windows/conpty-spawn-time'
import { getPtyActiveProcessLimit } from '../../windows/windows-pty-process-limit'
=======
>>>>>>> features/embedded-recipe-r0
import { RustPtyHandle, type RustPtyBridgeTransport } from './rust-pty-handle'
import {
<<<<<<< HEAD
  buildRustPtySpawnPayload,
=======
  connectDetachedRustPtySocket,
  parseDetachedHelloResult,
  type DetachedRustPtyExitedSummary,
  type DetachedRustPtySessionSummary,
  type RustPtyHostEndpoint
} from './rust-pty-host-endpoint'
import {
  attachRustPtyStreamDecoder,
  openRustPtyClientStream,
  type OpenedRustPtyStream,
  type RustPtyClientStreamInit
} from './rust-pty-host-transport'
import { RustPtyRpcChannel } from './rust-pty-rpc-channel'
import { spawnRustPtyOverRpc } from './rust-pty-spawn-rpc'
import {
>>>>>>> features/embedded-recipe-r0
  isRecord,
  parseHostEventMessage,
  resolveBundledConptyDllPath,
  RustPtyFrameDecoder,
  type BufferedPtyEvent,
  type RustPtySpawnOptions
} from './rust-pty-wire'

export type { RustPtySpawnOptions }

<<<<<<< HEAD
const DEFAULT_RPC_TIMEOUT_MS = 10_000
const DISPOSE_RETIREMENT_TIMEOUT_MS = 15_000
const FORCE_KILL_GRACE_MS = 1_500

=======
>>>>>>> features/embedded-recipe-r0
export class RustPtyHostClient {
  readonly endpoint: RustPtyHostEndpoint | null
  readonly isDetachedHost: boolean
  initialSessions: readonly DetachedRustPtySessionSummary[] = []
  initialExitedSessions: readonly DetachedRustPtyExitedSummary[] = []

  private readonly stream: OpenedRustPtyStream
  private readonly writable: Writable
  private readonly rpc: RustPtyRpcChannel
  private readonly decoder = new RustPtyFrameDecoder()
  private readonly handles = new Map<number, RustPtyHandle>()
  private readonly earlyEvents = new Map<number, BufferedPtyEvent[]>()
  private readonly transport: RustPtyBridgeTransport
  private readonly conptyDllPathPromise: Promise<string | undefined>
  private nextPtyId = 1
  private closed = false
  private shuttingDown = false
  private detaching = false
  private handoverPrepared = false
  private readonly onClosed: () => void
  private readonly exitHook: () => void

  constructor(binaryPathOrInit: string | RustPtyClientStreamInit, onClosed: () => void) {
    const init: RustPtyClientStreamInit =
      typeof binaryPathOrInit === 'string'
        ? { kind: 'stdio', binaryPath: binaryPathOrInit }
        : binaryPathOrInit
    this.onClosed = onClosed
<<<<<<< HEAD
    this.conptyDllPathPromise = resolveBundledConptyDllPath(binaryPath)
    this.child = spawnProcess({
      program: binaryPath,
      args: ['--pty-bridge'],
      stdio: ['pipe', 'pipe', 'pipe']
    })
    const { stdin, stdout, stderr } = this.child
    if (!stdin || !stdout || !stderr) {
      throw new Error('orca-terminal-host spawned without stdio pipes')
    }
    const failClosed = (error: unknown): void => {
      if (!this.closed) {
        this.closeInternal(error instanceof Error ? error : new Error(String(error)))
      }
    }
    this.stdin = stdin
    this.rpc = new RustPtyRpcChannel(stdin, () => this.closed, failClosed)
=======
    this.isDetachedHost = init.kind === 'detached'
    this.endpoint = init.kind === 'detached' ? init.endpoint : null
    this.conptyDllPathPromise = init.binaryPath
      ? resolveBundledConptyDllPath(init.binaryPath)
      : Promise.resolve(undefined)
>>>>>>> features/embedded-recipe-r0

    const failClosed = (error: unknown): void => {
      if (!this.closed) {
        this.closeInternal(error instanceof Error ? error : new Error(String(error)))
      }
    }
    this.stream = openRustPtyClientStream(init, failClosed)
    this.writable = this.stream.writable
    this.rpc = new RustPtyRpcChannel(this.writable, () => this.closed, failClosed)
    this.transport = {
      isClosed: () => this.closed,
      writePty: (ptyId, data) => this.rpc.sendChunkedWrite(ptyId, data),
      fencedWritePty: (ptyId, expectedFgPgid, data) =>
        this.rpc.sendChunkedWrite(ptyId, data, expectedFgPgid),
      sendControl: (command) => this.rpc.sendJson(command),
      callControl: (command, timeoutMs) => this.rpc.call(command, timeoutMs),
      unregisterHandle: (ptyId) => {
        this.handles.delete(ptyId)
        this.earlyEvents.delete(ptyId)
        this.rpc.dropPtyWrites(ptyId)
      }
    }

<<<<<<< HEAD
    stdout.on('data', (chunk: Buffer) => {
      let frames: DecodedHostFrame[]
      try {
        frames = this.decoder.push(chunk)
      } catch (error) {
        failClosed(error)
        return
      }
      for (const frame of frames) {
        try {
          if (frame.kind === 'data') {
            this.dispatchEvent(frame.ptyId, {
              type: 'data',
              fgPgid: frame.fgPgid,
              data: frame.data
            })
          } else {
            this.handleJsonMessage(frame.value)
          }
        } catch (error) {
          console.error('[rust-pty-host] frame delivery failed:', error)
        }
      }
    })

    stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim()
      if (text) {
        console.warn(`[rust-pty-host] ${text}`)
      }
    })
    this.stdin.on('error', failClosed)
    this.stdin.once('close', () => failClosed(new Error('orca-terminal-host stdin closed')))
    this.child.once('error', (error) => this.closeInternal(error))
    this.child.once('close', (code, signal) => {
      this.childExited = true
      if (this.forceKillTimer) {
        clearTimeout(this.forceKillTimer)
        this.forceKillTimer = null
      }
      this.closeInternal(
        new Error(`orca-terminal-host exited (code=${String(code)}, signal=${String(signal)})`)
      )
=======
    attachRustPtyStreamDecoder({
      readable: this.stream.readable,
      decoder: this.decoder,
      onDataFrame: (ptyId, event) => this.dispatchEvent(ptyId, event),
      onJsonFrame: (value) => this.handleJsonMessage(value),
      onError: failClosed
>>>>>>> features/embedded-recipe-r0
    })
    this.writable.on('error', failClosed)
    this.writable.once('close', () => failClosed(new Error('orca-terminal-host transport closed')))

    this.exitHook = () => {
      try {
        this.writable.destroy()
      } catch {}
    }
    process.once('exit', this.exitHook)
  }

  static async connectDetached(params: {
    endpoint: RustPtyHostEndpoint
    binaryPath?: string
    claimController?: boolean
    startBuffered?: boolean
    timeoutMs?: number
    onClosed: () => void
  }): Promise<RustPtyHostClient> {
    const { socket, token } = await connectDetachedRustPtySocket(params.endpoint, params.timeoutMs)
    const client = new RustPtyHostClient(
      { kind: 'detached', socket, endpoint: params.endpoint, binaryPath: params.binaryPath },
      params.onClosed
    )
    try {
      const raw = await client.rpc.call(
        {
          op: 'hello',
          token,
          claimController: params.claimController === true,
          startBuffered: params.startBuffered === true
        },
        params.timeoutMs ?? 3_000
      )
      const hello = parseDetachedHelloResult(raw)
      if (!hello) {
        throw new Error('Invalid hello response from detached orca-terminal-host')
      }
      client.nextPtyId = Math.max(1, hello.nextPtyId)
      client.initialSessions = hello.sessions
      client.initialExitedSessions = hello.exitedSessions
      return client
    } catch (error) {
      client.detaching = true
      client.closeInternal(error instanceof Error ? error : new Error(String(error)))
      throw error
    }
  }

  get isClosed(): boolean {
    return this.closed
  }

  async ping(timeoutMs = 3_000): Promise<boolean> {
    const payload = await this.rpc.call({ op: 'ping' }, timeoutMs)
    return isRecord(payload) && payload.pong === true
  }

  async prepareHandover(timeoutMs = 5_000): Promise<{ controllerEpoch: number }> {
    const payload = await this.rpc.call({ op: 'prepareHandover' }, timeoutMs)
    if (!isRecord(payload) || typeof payload.controllerEpoch !== 'number') {
      throw new Error('Invalid prepareHandover response from orca-terminal-host')
    }
    this.handoverPrepared = true
    return { controllerEpoch: payload.controllerEpoch }
  }

  async abortHandover(timeoutMs = 5_000): Promise<void> {
    this.handoverPrepared = false
    await this.rpc.call({ op: 'abortHandover' }, timeoutMs)
  }

  async resumeStream(timeoutMs = 5_000): Promise<void> {
    await this.rpc.call({ op: 'resumeStream' }, timeoutMs)
  }

  adoptPty(params: {
    ptyId: number
    pid: number
    cols: number
    rows: number
    shellPath: string
    ptsName?: string
    hasJob?: boolean
    usesSystemConpty?: boolean
    initialFgPgid?: number
    initialUtf8Carry?: Buffer
  }): RustPtyHandle {
    if (this.closed) {
      throw new Error('orca-terminal-host bridge is closed')
    }
    this.nextPtyId = Math.max(this.nextPtyId, params.ptyId + 1)
    const handle = new RustPtyHandle({
      handleId: params.ptyId,
      pid: params.pid,
      cols: params.cols,
      rows: params.rows,
      shellPath: params.shellPath,
      ptsName: params.ptsName,
      hasJob: params.hasJob,
      usesSystemConpty: params.usesSystemConpty,
      initialFgPgid: params.initialFgPgid,
      initialUtf8Carry: params.initialUtf8Carry,
      transport: this.transport
    })
    this.handles.set(params.ptyId, handle)
    return handle
  }

  spawnPty(
    file: string,
    args: string[],
    options: RustPtySpawnOptions = {}
  ): Promise<RustPtyHandle> {
<<<<<<< HEAD
    options.signal?.throwIfAborted()
    if (this.closed) {
      throw new Error('orca-terminal-host bridge is closed')
    }
    const ptyId = this.nextPtyId++
    const cols = Math.max(1, Math.trunc(options.cols ?? 80))
    const rows = Math.max(1, Math.trunc(options.rows ?? 24))
    const conptyDllPath = options.conptyDllPath ?? (await this.conptyDllPathPromise)
    options.signal?.throwIfAborted()
    if (this.closed) {
      throw new Error('orca-terminal-host bridge is closed')
    }
    const startedAt = Date.now()
    // Buffer frames arriving before the caller synchronously registers onData/onExit listeners.
    this.earlyEvents.set(ptyId, [])
    const spawnPayload = buildRustPtySpawnPayload({
      ptyId,
      file,
      args,
      cols,
      rows,
      options,
      conptyDllPath,
      activeProcessLimit: process.platform === 'win32' ? getPtyActiveProcessLimit() : null
    })
    const retireCancelledSpawn = (): Promise<void> =>
      this.closed
        ? Promise.resolve()
        : this.rpc.call({ op: 'dispose', ptyId }, DISPOSE_RETIREMENT_TIMEOUT_MS).then(
            () => undefined,
            () => undefined
          )
    let payload: unknown
    try {
      payload = await this.rpc.call(
        spawnPayload,
        options.spawnTimeoutMs ?? DEFAULT_RPC_TIMEOUT_MS,
        options.signal
      )
    } catch (error) {
      this.earlyEvents.delete(ptyId)
      throw attachPtySpawnRetirement(error, retireCancelledSpawn())
    }

    if (this.closed) {
      this.earlyEvents.delete(ptyId)
      throw new Error('orca-terminal-host bridge closed during spawn')
    }
    if (options.signal?.aborted) {
      this.earlyEvents.delete(ptyId)
      const retirement = retireCancelledSpawn()
      try {
        options.signal.throwIfAborted()
      } catch (abortErr) {
        throw attachPtySpawnRetirement(abortErr, retirement)
      }
    }
    if (!isRecord(payload) || typeof payload.pid !== 'number') {
      this.earlyEvents.delete(ptyId)
      const invalidErr = new Error('Invalid spawn response from orca-terminal-host')
      throw attachPtySpawnRetirement(invalidErr, retireCancelledSpawn())
    }

    const handle = new RustPtyHandle({
      handleId: ptyId,
      pid: payload.pid,
      cols,
      rows,
      shellPath: file,
      ...(typeof payload.ptsName === 'string' ? { ptsName: payload.ptsName } : {}),
      hasJob: payload.hasJob === true,
      usesSystemConpty: payload.usesSystemConpty === true,
      transport: this.transport
    })
    if (process.platform === 'win32') {
      recordConptySpawnStartedAt(handle, startedAt)
    }
    this.handles.set(ptyId, handle)
    setImmediate(() => {
      const queued = this.earlyEvents.get(ptyId)
      this.earlyEvents.delete(ptyId)
      for (const evt of queued ?? []) {
        handle.deliverBufferedEvent(evt)
      }
    })
    return handle
  }

=======
    return spawnRustPtyOverRpc({
      ptyId: this.nextPtyId++,
      file,
      args,
      options,
      conptyDllPathPromise: this.conptyDllPathPromise,
      isClosed: () => this.closed,
      rpc: this.rpc,
      transport: this.transport,
      earlyEvents: this.earlyEvents,
      handles: this.handles
    })
  }

  async detach(): Promise<void> {
    if (!this.closed) {
      this.detaching = true
      await this.rpc.call({ op: 'detach' }, 2_000).catch(() => {})
      this.closeInternal(new Error('orca-terminal-host detached'))
    }
  }

  async shutdownIfIdle(): Promise<boolean> {
    if (this.closed) {
      return false
    }
    const res = await this.rpc.call({ op: 'shutdownIfIdle' }, 2_000).catch(() => null)
    const retiring = isRecord(res) && res.retiring === true
    if (retiring) {
      this.shuttingDown = true
      this.closeInternal(new Error('orca-terminal-host retired while idle'))
    }
    return retiring
  }

>>>>>>> features/embedded-recipe-r0
  async shutdown(options?: { skipRpc?: boolean }): Promise<void> {
    if (!this.closed) {
      this.shuttingDown = true
      if (!options?.skipRpc) {
        await this.rpc.call({ op: 'shutdown' }, 2_000).catch(() => {})
      }
      this.closeInternal(new Error('orca-terminal-host shut down'))
    }
  }

  private dispatchEvent(ptyId: number, event: BufferedPtyEvent): void {
    const queued = this.earlyEvents.get(ptyId)
    if (queued) {
      queued.push(event)
<<<<<<< HEAD
      return
    }
    const handle = this.handles.get(ptyId)
    if (handle) {
      handle.deliverBufferedEvent(event)
=======
    } else {
      this.handles.get(ptyId)?.deliverBufferedEvent(event)
>>>>>>> features/embedded-recipe-r0
    }
  }

  private handleJsonMessage(message: unknown): void {
    if (!isRecord(message)) {
      return
    }
    if (typeof message.id === 'number') {
      this.rpc.resolveReply(message.id, message.ok === true, message.payload, message.error)
      return
    }
    const parsed = parseHostEventMessage(message)
    if (parsed) {
      this.dispatchEvent(parsed.ptyId, parsed.event)
    }
  }

  private closeInternal(error: Error): void {
    if (this.closed) {
      return
    }
    this.closed = true
    process.removeListener('exit', this.exitHook)
    this.onClosed()
    this.rpc.rejectAll(error)
    this.earlyEvents.clear()
    try {
      const liveHandles = Array.from(this.handles.values())
      const detachOnly = this.detaching || this.handoverPrepared
      if (!this.shuttingDown && !detachOnly && liveHandles.length > 0) {
        console.warn(
          `[rust-pty-host] bridge lost (${error.message}); ending ${liveHandles.length} live PTY(s) as host loss`
        )
      }
      for (const handle of liveHandles) {
        try {
          if (detachOnly) {
            handle.detachLocally()
          } else {
            handle.handleHostLost()
          }
        } catch (err) {
          console.error('[rust-pty-host] handle cleanup threw during host close:', err)
        }
      }
      this.handles.clear()
    } finally {
      this.stream.closeTransport()
    }
  }
}
