// R2.0 worker-read: nguồn outcome + output THẬT của dispatch orchestration
// (finding #5/#10) — tách ra module riêng để bin-seams không vượt max-lines.

export type WorkerReadOutcome = { state: string | null; output: string }

type WorkerReadRun = (
  program: string,
  args: string[]
) => Promise<{
  code: number | null
  stdout: string
  stderr: string
}>

export function parseWorkerReadResult(stdout: string): WorkerReadOutcome {
  try {
    const parsed = JSON.parse(stdout) as {
      result?: {
        status?: string
        transcript?: {
          messages?: { role?: string; blocks?: { type?: string; text?: string }[] }[]
        }
      }
    }
    const messages = parsed.result?.transcript?.messages ?? []
    const lastAssistant = messages
      .toReversed()
      .find(
        (message) =>
          message.role === 'assistant' &&
          (message.blocks ?? []).some((block) => (block.text ?? '').length > 0)
      )
    const output = (lastAssistant?.blocks ?? [])
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('\n')
      .trim()
    return { state: parsed.result?.status ?? null, output }
  } catch {
    return { state: null, output: '' }
  }
}

export function createWorkerReadRunner(
  run: WorkerReadRun,
  orcaBin: string
): (dispatchId: string) => Promise<WorkerReadOutcome> {
  return async (dispatchId) => {
    const readout = await run(orcaBin, [
      'orchestration',
      'worker-read',
      '--dispatch',
      dispatchId,
      '--limit',
      '400',
      '--json'
    ])
    if (readout.code !== 0) {
      return { state: null, output: '' }
    }
    return parseWorkerReadResult(readout.stdout)
  }
}
