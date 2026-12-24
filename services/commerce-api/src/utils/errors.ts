export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, statusCode: number, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function getPostgresErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }

  const err = error as {
    code?: unknown;
    cause?: { code?: unknown; cause?: { code?: unknown } };
  };

  if (typeof err.code === "string") return err.code;
  if (typeof err.cause?.code === "string") return err.cause.code;
  if (typeof err.cause?.cause?.code === "string") return err.cause.cause.code;
  return undefined;
}
