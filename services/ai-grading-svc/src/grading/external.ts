// grading/external.ts — real providers, env-gated. Without keys they throw a
// LOUD, actionable error (never silently fake). Keys arrive via deploy env
// (CHỜ-BẠN #4) — never in code (gitleaks rule wakii-no-tokens-in-code).
import { randomUUID } from 'node:crypto';
import type { GradingInput, GradingOutput, GradingProvider } from './provider.js';
import { FakeGradingProvider } from './fake.js';

function needEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    throw new Error(
      `${name} chưa cấu hình — provider thật cần key (inject qua platform/.env lúc deploy). ` +
        `Đang ở chế độ dev? Dùng GRADING_PROVIDER=fake.`
    );
  }
  return v;
}

/** Azure Speech pronunciation assessment (speaking). */
export class AzureSpeechProvider implements GradingProvider {
  readonly name = 'azure-speech';
  readonly kinds = ['speaking'] as const;

  async grade(input: GradingInput): Promise<GradingOutput> {
    const key = needEnv('AZURE_SPEECH_KEY');
    const region = needEnv('AZURE_SPEECH_REGION');
    // Full SDK wiring lands with the first real key (S1 demo gate);
    // the contract below is already the one the FE WS path expects (§3.5, F13).
    void key; void region; void input;
    throw new Error('AzureSpeechProvider.grade: SDK wiring pending first real key — placeholder keeps adapter surface stable');
  }
}

/** LLM-written feedback (writing/reasoning rubric evaluation). */
export class LlmProvider implements GradingProvider {
  readonly name = 'llm';
  readonly kinds = ['writing', 'reasoning'] as const;

  async grade(input: GradingInput): Promise<GradingOutput> {
    const url = needEnv('LLM_PROVIDER_URL');
    void url;
    throw new Error('LlmProvider.grade: wiring pending LLM_PROVIDER_URL — placeholder keeps adapter surface stable');
  }
}

export function resolveProvider(env: NodeJS.ProcessEnv): GradingProvider[] {
  const mode = env.GRADING_PROVIDER ?? 'fake';
  if (mode === 'fake') return [new FakeGradingProvider()];
  if (mode === 'azure') return [new AzureSpeechProvider()];
  if (mode === 'llm') return [new LlmProvider()];
  void randomUUID;
  throw new Error(`GRADING_PROVIDER="${mode}" không hợp lệ — fake|azure|llm`);
}
