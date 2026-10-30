// API shape tests — assert URL/method khớp surface ai-grading-svc S1 (routes/grading.ts):
// speech-token POST + grading jobs POST/GET + error envelope decode. Mirror activity/api.test.ts.
import { fetchGradingJob, fetchSpeechToken, submitGradingJob } from '../src/api';
import { tokenStorage } from '@wakii/fe-shared';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api — remote ai-mock-test', () => {
  afterEach(() => {
    tokenStorage.clearToken();
    vi.unstubAllGlobals();
  });

  it('fetchSpeechToken — POST /api/ai-grading-svc/ai/v1/speech-token với Authorization Bearer', async () => {
    tokenStorage.setToken('hdr.payload.sig');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ mode: 'fake', token: 'dev-abc', expiresIn: 600 }));
    vi.stubGlobal('fetch', fetchMock);

    const token = await fetchSpeechToken();

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/ai-grading-svc/ai/v1/speech-token');
    expect(init.method).toBe('POST');
    expect(init.headers['Authorization']).toBe('Bearer hdr.payload.sig');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(token.mode).toBe('fake');
    expect(token.expiresIn).toBe(600);
  });

  it('submitGradingJob — POST /ai/v1/grading/jobs, body truyền thẳng attemptId/kind/prompt', async () => {
    tokenStorage.setToken('hdr.payload.sig');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ jobId: 'j-1', status: 'queued', provider: 'fake' }, 202));
    vi.stubGlobal('fetch', fetchMock);

    const input = {
      attemptId: 'a-1',
      kind: 'speaking' as const,
      prompt: 'Introduce yourself',
      audioRef: 'attempt/a-1/answer.webm',
    };
    const res = await submitGradingJob(input);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/ai-grading-svc/ai/v1/grading/jobs');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual(input);
    expect(res.jobId).toBe('j-1');
    expect(res.status).toBe('queued');
  });

  it('fetchGradingJob — GET /ai/v1/grading/jobs/:id (encode id)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        id: 'j-1',
        attemptId: 'a-1',
        kind: 'speaking',
        status: 'done',
        result: { score: 78, subscores: { accuracy: 70, fluency: 80, coherence: 75 } },
        provider: 'fake',
        createdAt: '2026-10-30T00:00:00Z',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const job = await fetchGradingJob('j-1');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/ai-grading-svc/ai/v1/grading/jobs/j-1');
    expect(init.method).toBe('GET');
    expect(job.status).toBe('done');
    expect(job.result?.score).toBe(78);
  });

  it('error envelope 401 → ApiError giữ code (mirror activity — service chặn thiếu-token)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        { error: { code: 'UNAUTHORIZED', message: 'Token hết hạn', requestId: 'r2', details: null } },
        401,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const err = await fetchSpeechToken().catch((e) => e);
    expect(err.name).toBe('ApiError');
    expect(err.status).toBe(401);
    expect(err.code).toBe('UNAUTHORIZED');
    expect(err.message).toBe('Token hết hạn');
  });
});
