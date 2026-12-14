// Shared fixtures for RPC method-collection tests: pull one method out of a declared
// collection by name, and give a caller that every launch route treats as structured.
import { RUNTIME_CAPABILITIES } from '../../../../../shared/remote-runtime/protocol/protocol-version'

/** The method collection tests address methods by name; a missing name is a fixture bug, not a soft miss.
 * The name literal narrows the collection's member union, so `launch.params`/`launch.handler` keep one schema's types. */
export function methodNamed<T extends { name: string }, N extends T['name']>(
  methods: readonly T[],
  name: N
): Extract<T, { name: N }> {
  const found = methods.find((method) => method.name === name)
  if (!found) {
    throw new Error(`rpc method not found in collection: ${name}`)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard proved the name; Extract is that member alone.
  return found as Extract<T, { name: N }>
}

/** A runtime client declaring every capability, so capability-gated routes (agent launch) admit it. */
export const CAPABLE_CLIENT = {
  clientKind: 'runtime' as const,
  clientCapabilities: RUNTIME_CAPABILITIES
}

/** Settings whose native-chat preference forces the structured surface for both launch agents. */
export const STRUCTURED_PREFERENCE = {
  nativeChatProviders: { claude: true, codex: true }
}
