import { ORCHESTRATION_SESSION_WORKER_SUMMARY_MAX } from '../../../../../../shared/orchestration-session-workers'

/** A worker report is stored as JSON; its body (else its short subject) is the readable result. */
export function workerResultSummary(result: string): string | null {
  let text = result
  try {
    const parsed: unknown = JSON.parse(result)
    if (parsed && typeof parsed === 'object') {
      const subject = 'subject' in parsed ? parsed.subject : null
      const body = 'body' in parsed ? parsed.body : null
      text =
        typeof body === 'string' && body.trim() ? body : typeof subject === 'string' ? subject : ''
    }
  } catch {
    // A plain-text result is its own summary.
  }
  const clipped = text.trim().slice(0, ORCHESTRATION_SESSION_WORKER_SUMMARY_MAX)
  return clipped || null
}
