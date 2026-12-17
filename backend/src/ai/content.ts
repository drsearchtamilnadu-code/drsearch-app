/**
 * Claude features beyond review replies: Google post writer, keyword assistant, services assistant.
 * Every answer comes back in a fixed format (structured output) and is checked again by our own code
 * before anything can be saved or sent to Google.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { config } from "../config.js";

export interface BusinessFacts {
  businessName: string; category?: string | null; city?: string | null; description?: string | null;
  website?: string | null; services: string[]; keywords: string[];
}

// ---------- Post writer ----------
export const PostDraft = z.object({
  summary: z.string(),
  cta_type: z.enum(["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL", "NONE"]),
  event_title: z.string(),
  offer_terms: z.string(),
  image_idea: z.string(),
  sensitive: z.boolean(),
  sensitive_reason: z.string(),
});
export type PostDraft = z.infer<typeof PostDraft>;
export interface PostRequest { topicType: "STANDARD" | "EVENT" | "OFFER"; brief: string; language: "en" | "ta"; tone: string; restrictedPhrases: string[] }

const POST_SYSTEM = `You write Google Business Profile posts for local businesses in India.
Rules:
- Write as the business, clearly and warmly, in the requested language. 80 to 250 words maximum 1500 characters.
- Use only facts from the brief and the business details. Never invent prices, discounts, dates, awards or results.
- No phone numbers, email addresses or links in the text (Google adds buttons for those).
- No medical, legal or financial guarantees or claims of cure. No "best in the city" style claims.
- Use one or two relevant keywords naturally if they fit. Never list keywords. No hashtags, at most one emoji.
- For OFFER posts put conditions in offer_terms. For EVENT posts give a short event_title (max 58 characters).
- Pick the most fitting button in cta_type (NONE if no button fits).
- image_idea: one sentence describing a photo the business could take for this post.
- Set sensitive=true (with sensitive_reason) if the brief asks for something misleading, unsafe or against these rules.`;

// ---------- Keyword assistant ----------
export const KeywordList = z.object({
  keywords: z.array(z.object({
    keyword: z.string(),
    kind: z.enum(["service", "problem", "local", "audience"]),
    placement: z.enum(["description", "service", "post"]),
    reason: z.string(),
  })),
});
export type KeywordList = z.infer<typeof KeywordList>;

const KEYWORD_SYSTEM = `You suggest search keywords for a local business's Google Business Profile in India.
Rules:
- Suggest 12 to 20 keywords people would really type into Google or Maps to find this kind of business.
- Mix kinds: service (what they offer), problem (what the customer has), local (service + city or area), audience (who it is for).
- Only suggest services the business actually offers according to the details given. Never invent services.
- No competitor names, no brand names the business does not own, no misleading words like "best", "No.1", "cheapest".
- Keep each keyword under 60 characters, lowercase, no punctuation.
- placement: where it fits most naturally: the business description, a service name, or a post topic.
- reason: one short sentence on why it is relevant.`;

// ---------- Services assistant ----------
export const ServiceIdeas = z.object({
  services: z.array(z.object({ name: z.string(), description: z.string(), reason: z.string() })),
});
export type ServiceIdeas = z.infer<typeof ServiceIdeas>;

const SERVICES_SYSTEM = `You help a local business in India complete the Services section of its Google Business Profile.
Rules:
- Suggest up to 8 services that fit the business category and that the business plausibly offers, based on its details.
- Do not repeat services it already lists. Prefer the plain names customers search for.
- name: at most 120 characters. description: one or two plain sentences, at most 300 characters, no prices, no phone numbers, no claims of guaranteed results.
- Use selected keywords only where they read naturally.
- reason: one short sentence on why the service fits.`;

export interface ContentAi {
  draftPost(b: BusinessFacts, r: PostRequest): Promise<{ draft: PostDraft; inputTokens: number; outputTokens: number }>;
  suggestKeywords(b: BusinessFacts, reviewSnippets: string[]): Promise<{ list: KeywordList; inputTokens: number; outputTokens: number }>;
  suggestServices(b: BusinessFacts, existing: string[]): Promise<{ ideas: ServiceIdeas; inputTokens: number; outputTokens: number }>;
}

const facts = (b: BusinessFacts) => `Business: ${b.businessName}
Category: ${b.category || "unknown"}
City / area: ${b.city || "unknown"}
Description: ${b.description || "none"}
Website: ${b.website || "none"}
Services offered: ${b.services.join("; ") || "not listed"}
Selected keywords: ${b.keywords.join("; ") || "none"}`;

export class ClaudeContent implements ContentAi {
  private client = new Anthropic(); // ANTHROPIC_API_KEY, server only

  private async ask<T extends z.ZodType>(schema: T, system: string, user: string) {
    const res = await this.client.messages.parse({
      model: config.claudeModel, max_tokens: 6000,
      output_config: { effort: "low", format: zodOutputFormat(schema) },
      system, messages: [{ role: "user", content: user }],
    });
    const usage = { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens };
    if (res.stop_reason === "refusal" || !res.parsed_output) return { out: null, ...usage };
    return { out: res.parsed_output as z.infer<T>, ...usage };
  }

  async draftPost(b: BusinessFacts, r: PostRequest) {
    const { out, ...u } = await this.ask(PostDraft, POST_SYSTEM, `${facts(b)}

Post type: ${r.topicType}. Language: ${r.language === "ta" ? "Tamil" : "English"}. Tone: ${r.tone}.
Never use these phrases: ${r.restrictedPhrases.join("; ") || "none"}
Brief from the business:
"""${r.brief}"""`);
    return { draft: out ?? { summary: "", cta_type: "NONE" as const, event_title: "", offer_terms: "", image_idea: "", sensitive: true, sensitive_reason: "AI could not draft this post" }, ...u };
  }

  async suggestKeywords(b: BusinessFacts, reviewSnippets: string[]) {
    const { out, ...u } = await this.ask(KeywordList, KEYWORD_SYSTEM, `${facts(b)}

Words customers used in recent reviews:
${reviewSnippets.map((s) => `- ${s}`).join("\n") || "(none)"}`);
    return { list: out ?? { keywords: [] }, ...u };
  }

  async suggestServices(b: BusinessFacts, existing: string[]) {
    const { out, ...u } = await this.ask(ServiceIdeas, SERVICES_SYSTEM, `${facts(b)}

Services already listed on Google: ${existing.join("; ") || "none"}`);
    return { ideas: out ?? { services: [] }, ...u };
  }
}

// ---------- Deterministic checks (run after the model, before anything is saved as ready) ----------
const CONTACT = /(\+91[\s-]?)?[6-9]\d{9}\b|\S+@\S+\.\S+|https?:\/\/|www\./i;
const CLAIMS = /\b(guarantee[ds]?|100\s?% (cure|result|success)|permanent cure|cures? (all|any)|no\.?\s?1|number one|best in)\b/i;
const MONEY = /(₹|rs\.?|inr)\s?\d[\d,]*|\d[\d,]*\s?(rupees|% off)/gi;

/** Returns why a post needs a person to look at it, or null when it is fine. */
export function checkPost(d: PostDraft, brief: string, restricted: string[]): string | null {
  if (d.sensitive) return d.sensitive_reason || "AI flagged this post";
  if (!d.summary.trim()) return "Empty post";
  if (d.summary.length > 1500) return "Post is longer than Google's 1500 characters";
  if (CONTACT.test(d.summary)) return "Contains a phone number, email or link";
  if (CLAIMS.test(d.summary)) return "Contains a guarantee or superlative claim";
  const hit = restricted.find((p) => p && d.summary.toLowerCase().includes(p.toLowerCase()));
  if (hit) return `Contains restricted phrase "${hit}"`;
  const norm = (s: string) => s.toLowerCase().replace(/[\s,]/g, "");
  const amounts = (d.summary.match(MONEY) ?? []).map(norm);
  const inBrief = norm(brief);
  const invented = amounts.find((a) => !inBrief.includes(a.replace(/^(₹|rs\.?|inr)/, "")));
  if (invented) return "Mentions a price or discount that is not in the brief";
  return null;
}

/** Cleans the model's keyword list: trims, lowercases, drops duplicates and anything misleading. */
export function cleanKeywords(list: KeywordList["keywords"]) {
  const seen = new Set<string>();
  return list.map((k) => ({ ...k, keyword: k.keyword.trim().toLowerCase().replace(/\s+/g, " ") }))
    .filter((k) => k.keyword.length >= 2 && k.keyword.length <= 60 && !CLAIMS.test(k.keyword) && !/\b(best|cheapest|top rated|famous)\b/.test(k.keyword)
      && !seen.has(k.keyword) && (seen.add(k.keyword), true));
}

/** Cleans suggested services: no duplicates of existing ones, Google's length limits, no contact details or claims. */
export function cleanServices(ideas: ServiceIdeas["services"], existing: string[]) {
  const have = new Set(existing.map((e) => e.trim().toLowerCase()));
  return ideas.map((s) => ({ name: s.name.trim().slice(0, 120), description: s.description.trim().slice(0, 300), reason: s.reason }))
    .filter((s) => s.name && !have.has(s.name.toLowerCase()) && !CONTACT.test(s.description) && !CLAIMS.test(`${s.name} ${s.description}`)
      && (have.add(s.name.toLowerCase()), true));
}
