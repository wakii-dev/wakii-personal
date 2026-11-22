// http-error.ts — domain error carrying HTTP status + envelope code
// (conventions/04). Routes throw; app error handler maps to the envelope.
export class HttpError extends Error {
  // statusCode (không phải status) — tên fastify error handler đọc
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}
