// http-error.ts — error có envelope (conventions/04), mirror HttpError của
// auth-svc routes/auth.ts (bridge là package riêng — không import chéo service).
export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
