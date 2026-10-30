// grading/provider.ts — pluggable provider adapters (master plan §3.3 ai-grading-svc).
// ONE rule: no service talks to a provider except through this module.
export type GradingKind = 'speaking' | 'writing' | 'reasoning';

export interface GradingInput {
  kind: GradingKind;
  prompt: string;
  audioRef?: string; // media-svc object key (speaking)
  text?: string; // essay/reasoning answer
}

export interface GradingOutput {
  score: number; // 0–100
  subscores: Record<string, number>;
  providerRunId: string;
  raw: unknown; // provider payload, kept for audit/debug (redacted at log boundary)
}

export interface GradingProvider {
  readonly name: string;
  readonly kinds: readonly GradingKind[];
  grade(input: GradingInput): Promise<GradingOutput>;
}
