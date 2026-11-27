// Shared helpers cho team-chat IPC handlers (tách khỏi team-chat.ts max-lines 300).
/** Unwrap the plugin host's storage envelope: `{value: data}` or `{value: {value: data}}` (tick parity). */
export function unwrapStoredValue(stored: unknown): unknown {
  const outer = stored as { value?: { value?: unknown } | unknown } | null
  if (!outer || typeof outer !== 'object' || Array.isArray(outer)) {
    return stored
  }
  const inner = outer.value
  if (inner && typeof inner === 'object' && 'value' in (inner as Record<string, unknown>)) {
    return (inner as { value?: unknown }).value
  }
  return inner
}
