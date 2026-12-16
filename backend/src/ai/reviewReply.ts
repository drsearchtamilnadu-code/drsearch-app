import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { config } from "../config.js";
import { query } from "../db.js";

export const ReplyDraft = z.object({
  reply: z.string(),
  sensitive: z.boolean(),
  sensitive_reason: z.string(),
});
export type ReplyDraft = z.infer<typeof ReplyDraft>;

export interface ReplySettings {
  language: "en" | "ta"; tone: string; max_length: number;
  business_instructions: string; restricted_phrases: string[];
}
export interface ReplyContext {
  businessName: string; category?: string | null; city?: string | null;
  reviewerName?: string | null; starRating: number; comment?: string | null;
}

const SYSTEM = `You write public replies to Google reviews on behalf of a local business in India.
Rules:
- Reply as the business, warmly and professionally, in the requested language and tone.
- Respond to what the reviewer actually said. Do not invent details about their visit.
- Never argue, blame the customer, or reveal private or confidential information.
- Never offer discounts, refunds or compensation, and never make medical, legal or financial claims.
- Mention a relevant service only if it fits naturally. No keyword stuffing.
- For complaints, apologise sincerely and invite the reviewer to contact the business directly.
- Set sensitive=true (and explain in sensitive_reason) when the review contains serious allegations,
  safety, legal or medical complaints, personal data, threats, or when you are unsure how to reply.`;

/** Deterministic checks run after the model, before anything can auto-publish. */
export function qualityCheck(draft: ReplyDraft, s: ReplySettings, starRating: number): string | null {
  if (draft.sensitive) return draft.sensitive_reason || "Model flagged as sensitive";
  if (!draft.reply.trim()) return "Empty reply";
  if (draft.reply.length > s.max_length) return "Reply longer than configured maximum";
  const lower = draft.reply.toLowerCase();
  const hit = s.restricted_phrases.find((p) => p && lower.includes(p.toLowerCase()));
  if (hit) return `Contains restricted phrase "${hit}"`;
  if (/(\+91[\s-]?)?[6-9]\d{9}\b/.test(draft.reply) || /\S+@\S+\.\S+/.test(draft.reply)) return "Contains phone number or email";
  if (/\b(discount|refund|free of cost|cashback|% off)\b/i.test(draft.reply)) return "Mentions compensation or offers";
  if (starRating <= 2) return "Negative review";
  return null;
}

export interface AiClient { generate(ctx: ReplyContext, s: ReplySettings): Promise<{ draft: ReplyDraft; inputTokens: number; outputTokens: number }> }

export class ClaudeClient implements AiClient {
  private client = new Anthropic(); // reads ANTHROPIC_API_KEY on the server only

  async generate(ctx: ReplyContext, s: ReplySettings) {
    const lang = s.language === "ta" ? "Tamil" : "English";
    const res = await this.client.messages.parse({
      model: config.claudeModel,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(ReplyDraft) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: `Business: ${ctx.businessName}${ctx.category ? ` (${ctx.category})` : ""}${ctx.city ? `, ${ctx.city}` : ""}
Language: ${lang}. Tone: ${s.tone}. Maximum length: ${s.max_length} characters.
Business instructions: ${s.business_instructions || "none"}
Never use these phrases: ${s.restricted_phrases.join("; ") || "none"}

Review (${ctx.starRating} stars) by ${ctx.reviewerName || "a customer"}:
"""${ctx.comment || "(no text, rating only)"}"""`,
      }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) {
      return { draft: { reply: "", sensitive: true, sensitive_reason: "AI could not draft a reply" },
        inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
    }
    return { draft: res.parsed_output, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
  }
}

export async function recordUsage(clientId: string, feature: string, inputTokens: number, outputTokens: number) {
  await query("INSERT INTO ai_usage(client_id, feature, model, input_tokens, output_tokens) VALUES ($1,$2,$3,$4,$5)",
    [clientId, feature, config.claudeModel, inputTokens, outputTokens]);
}
