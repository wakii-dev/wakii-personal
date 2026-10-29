/**
 * Feature-flag resolver — the strangler's steering wheel (spec §16.1).
 *
 * Config file is served statically by the gateway at /_flags (git-versioned,
 * rollout changes go through PR review). This resolver runs identically on
 * server and client: deterministic hash-bucketing per (hashKey, userId).
 * Sticky by construction: same config + same user → same bucket, forever.
 */
export type FlagConfig = {
  /** 0–100: percentage of users (by bucket) for whom the flag is ON */
  rollout: number;
  /** bucket salt — different keys = independent cohorts (default 'userId') */
  hashKey?: string;
};

export type FlagConfigFile = {
  version: number;
  flags: Record<string, FlagConfig>;
};

/** FNV-1a 32-bit — tiny, fast, good-enough spread for bucketing. */
function hash32(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function resolveFlags(config: FlagConfigFile, userId: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [name, flag] of Object.entries(config.flags)) {
    const bucket = hash32(`${flag.hashKey ?? 'userId'}:${userId}`) % 100;
    out[name] = flag.rollout > 0 && bucket < flag.rollout;
  }
  return out;
}
