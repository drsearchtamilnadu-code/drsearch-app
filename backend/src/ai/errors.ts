import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";

/** What went wrong with a Claude call, in words a business owner can act on. Never includes the key. */
export function describeAiError(err: unknown): { status: number; code: string; message: string } | null {
  if (err instanceof Anthropic.CredentialsError || (err instanceof Error && /ANTHROPIC_API_KEY|api key/i.test(err.message) && !(err instanceof Anthropic.APIError)))
    return { status: 503, code: "no_key", message: "AI writing isn't set up yet on the server. Please message DR.SEARCH AI on WhatsApp." };
  if (!(err instanceof Anthropic.APIError)) return null;
  const detail = JSON.stringify(err.error ?? "").toLowerCase();
  if (err.status === 401 || err.status === 403)
    return { status: 503, code: "key_refused", message: "AI writing is paused: the server's Claude key was refused. Please message DR.SEARCH AI on WhatsApp." };
  if (err.status === 402 || detail.includes("credit balance") || detail.includes("billing"))
    return { status: 503, code: "no_credit", message: "AI writing is paused: the Claude account has no credit left. Please message DR.SEARCH AI on WhatsApp." };
  if (err.status === 404 && detail.includes("model"))
    return { status: 503, code: "model_not_found", message: "AI writing is paused: the AI model setting is wrong. Please message DR.SEARCH AI on WhatsApp." };
  if (err.status === 429 || err.status === 529 || (err.status ?? 0) >= 500 || err instanceof Anthropic.APIConnectionError)
    return { status: 503, code: "busy", message: "AI is busy right now. Please try again in a minute." };
  return { status: 502, code: `api_${err.status ?? "error"}`, message: "AI couldn't write this. Please try again, or write it yourself." };
}

let cached: { at: number; body: Record<string, unknown> } | null = null;

/** Checks the key and model without writing anything (no tokens used). Cached for a minute. */
export async function aiHealth(client = new Anthropic()) {
  if (cached && Date.now() - cached.at < 60_000) return cached.body;
  const keySet = !!process.env.ANTHROPIC_API_KEY;
  let body: Record<string, unknown>;
  try {
    await client.models.retrieve(config.claudeModel);
    body = { keySet, model: config.claudeModel, ok: true };
  } catch (e) {
    const d = describeAiError(e);
    body = { keySet, model: config.claudeModel, ok: false, problem: d?.code ?? "unknown" };
  }
  cached = { at: Date.now(), body };
  return body;
}
