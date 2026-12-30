/** The only thing a visitor ever learns about a failure: a code, and values that are safe to show. */
export class AppError extends Error {
  constructor(
    public code: string,
    public status = 400,
    public params: Record<string, unknown> = {},
  ) {
    super(code);
  }
}
export const forbidden = () => new AppError('FORBIDDEN', 403);
export const notFound = () => new AppError('NOT_FOUND', 404);
