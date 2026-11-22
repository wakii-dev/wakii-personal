// grading/fake.ts — deterministic fake provider (GRADING_PROVIDER=fake, default).
// Dev + tests need ZERO external keys (spec: S1 runs on fake until keys arrive).
import { createHash } from 'node:crypto';
import type { GradingInput, GradingOutput, GradingProvider } from './provider.js';

export class FakeGradingProvider implements GradingProvider {
  readonly name = 'fake';
  readonly kinds = ['speaking', 'writing', 'reasoning'] as const;

  async grade(input: GradingInput): Promise<GradingOutput> {
    const h = createHash('sha256').update(JSON.stringify(input)).digest();
    const base = 40 + (h[0] % 60); // 40–99, deterministic per input
    return {
      score: base,
      subscores: {
        accuracy: 30 + (h[1] % 70),
        fluency: 30 + (h[2] % 70),
        coherence: 30 + (h[3] % 70),
      },
      providerRunId: `fake-${h.subarray(4, 12).toString('hex')}`,
      raw: { provider: 'fake', note: 'deterministic; not a real assessment' },
    };
  }
}
