import { describeAiError } from "../ai/errors.js";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof ZodError) return res.status(400).json({ error: "Invalid input", issues: err.issues });
  const ai = describeAiError(err);
  if (ai) {
    const e = err as { status?: number; requestID?: string };
    console.error(`Claude call failed: ${ai.code} (status ${e.status ?? "-"}, request ${e.requestID ?? "-"})`, err instanceof Error ? err.message : err);
    return res.status(ai.status).json({ error: ai.message, code: ai.code });
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
}
