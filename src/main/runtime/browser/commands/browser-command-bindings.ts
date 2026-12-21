/** Bind each named method of `source` onto a fresh object, as `source.name.bind(source)` would. */
export function boundCommands(source: object, names: readonly string[]): Record<string, unknown> {
  const record = source as Record<string, unknown>
  const bound: Record<string, unknown> = {}
  for (const name of names) {
    const member = record[name] as (...args: unknown[]) => unknown
    bound[name] = member.bind(source)
  }
  return bound
}
