import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth } from "../auth/auth.js";
import { requirePlan } from "../services/signup.js";
import { assertClientAccess, clientIdForLocation } from "../auth/access.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";
import { recordUsage } from "../ai/reviewReply.js";
import { checkHelp, isNeutralTopic, LANGUAGE_CODES, openings, plainDraft, type CustomerAnswers, type ReviewHelpAi } from "../ai/reviewHelp.js";
import { compare, printOf, recentPrints, savePrint } from "../services/draftPrints.js";
import { displayTitle, ensurePage, isGoogleReviewUrl, pageForApp, posterPng, publicPage, takeDraft, topicIdeas, track } from "../services/reviewPages.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "public");

/** The page a customer sees after scanning the QR code. No sign-in; nothing they answer or write is stored. */
export function publicReviewRouter(ai: ReviewHelpAi) {
  const r = Router();
  const headers = helmet({ contentSecurityPolicy: { directives: { "default-src": ["'self'"], "script-src": ["'self'"], "style-src": ["'self'", "'unsafe-inline'"], "form-action": ["'self'"] } } });
  const load = async (slug: string) => {
    const page = await publicPage(slug);
    if (!page) throw new HttpError(404, "This review link was not found");
    return page;
  };
  const readLimit = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false, message: { error: "Too many requests. Please wait a minute." } });
  const aiLimit = rateLimit({ windowMs: 10 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: "Too many tries. Please write your review yourself, or wait a few minutes." } });

  r.get("/r/assets/review.js", (_req, res) => res.sendFile("review.js", { root: publicDir }));
  r.get("/r/:slug", headers, async (req, res) => {
    const page = await publicPage(req.params.slug as string);
    res.status(page ? 200 : 404).sendFile("review.html", { root: publicDir });
  });

  r.get("/r/:slug/data", readLimit, async (req, res) => {
    const p = await load(req.params.slug as string);
    await track(p.id, "open");
    res.set("Cache-Control", "no-store").json({ title: displayTitle(p.title), googleReviewUrl: p.google_review_url, services: p.services, topics: p.topics, areas: p.areas, language: p.default_language, aiHelp: p.plan_ok, sample: p.is_mock });
  });

  r.get("/r/:slug/poster.png", readLimit, async (req, res) => {
    const p = await load(req.params.slug as string);
    res.set("Cache-Control", "public, max-age=300").set("Cross-Origin-Resource-Policy", "cross-origin").type("png");
    if (req.query.download !== undefined) res.attachment(`${p.slug}-review-poster.png`);
    res.send(posterPng(displayTitle(p.title), p.slug));
  });

  r.post("/r/:slug/opened-google", readLimit, async (req, res) => {
    const p = await load(req.params.slug as string);
    await track(p.id, "google");
    res.json({ ok: true });
  });

  /** Puts the customer's own answers into words. Service, area and topics must be ones this page offers. */
  r.post("/r/:slug/help", aiLimit, async (req, res) => {
    const p = await load(req.params.slug as string);
    const b = z.object({
      rating: z.number().int().min(1).max(5),
      service: z.string().max(80).optional(), area: z.string().max(60).optional(),
      good: z.array(z.string().max(40)).max(12).default([]), better: z.array(z.string().max(40)).max(12).default([]),
      words: z.string().trim().max(1000).default(""), language: z.enum(LANGUAGE_CODES).default("en"),
      length: z.enum(["short", "medium", "long"]).default("medium"),
      confirmed: z.literal(true, { error: "Please confirm this is your own real experience" }),
    }).parse(req.body);
    const known = (v: string | undefined, list: string[]) => (v && list.includes(v) ? v : undefined);
    const a: CustomerAnswers = { rating: b.rating, service: known(b.service, p.services), area: known(b.area, p.areas),
      good: b.good.filter((x) => p.topics.includes(x)), better: b.better.filter((x) => p.topics.includes(x) && !b.good.includes(x)), words: b.words, language: b.language, length: b.length };
    if (!a.good.length && !a.better.length && a.words.length < 3) throw new HttpError(400, "Mark at least one point, or write a few words first");
    if (!p.plan_ok) throw new HttpError(409, "Writing help is not available here. You can still write your review on Google.");
    if (!(await takeDraft(p.id))) return res.json({ text: plainDraft(a), ai: false });
    try {
      // Up to three tries for a draft that passes the checks and isn't a near copy of an earlier one here.
      // A true review is never held back for being alike: then the least similar one is used.
      const earlier = await recentPrints(p.id), starts = openings(a);
      let best: { text: string; score: number; print: ReturnType<typeof printOf> } | null = null;
      for (let i = 0; i < 3; i++) {
        const d = await ai.write(a, starts[i % starts.length]!);
        await recordUsage(p.client_id, "review_help", d.inputTokens, d.outputTokens);
        const problem = checkHelp(d.text, a);
        if (problem) { console.warn("review help draft rejected:", problem.split(":")[0]); continue; }
        const print = printOf(d.text), alike = earlier.map((e) => compare(print, e));
        const score = Math.max(0, ...alike.map((x) => x.score));
        if (!best || score < best.score) best = { text: d.text, score, print };
        if (!alike.some((x) => x.same)) { best = { text: d.text, score, print }; break; }
      }
      if (best) { await savePrint(p.id, best.print); return res.json({ text: best.text, ai: true }); }
    } catch (e) { console.error("review help", e instanceof Error ? e.message : e); }
    res.json({ text: plainDraft(a), ai: false });
  });
  return r;
}

const line = (max: number) => z.string().trim().min(2).max(max);
const unique = (list: string[]) => new Set(list.map((x) => x.toLowerCase())).size === list.length;

/** "Get reviews" in the app: the page's link, poster, counts and editable lists. */
export function reviewPagesRouter(ai: ReviewHelpAi) {
  const r = Router();
  // Guards only its own path, so the public pages mounted beside it stay open.
  const guard = [requireAuth, requirePlan];

  r.get("/locations/:id/review-page", guard, async (req: any, res: any) => {
    await assertClientAccess(req.user!, await clientIdForLocation(z.string().uuid().parse(req.params.id)));
    res.json(await pageForApp(await ensurePage(req.params.id, ai)));
  });

  r.put("/locations/:id/review-page", guard, async (req: any, res: any) => {
    await assertClientAccess(req.user!, await clientIdForLocation(z.string().uuid().parse(req.params.id)));
    const b = z.object({
      googleReviewUrl: z.string().trim().max(500), services: z.array(line(80)).max(30), topics: z.array(line(40)).max(10), areas: z.array(line(60)).max(30),
      language: z.enum(LANGUAGE_CODES).optional(), // older app versions don't send it
    }).parse(req.body);
    if (b.googleReviewUrl && !isGoogleReviewUrl(b.googleReviewUrl)) throw new HttpError(400, "Paste the review link from Google. It usually starts with https://g.page/ or https://search.google.com/");
    for (const [name, list] of [["service", b.services], ["experience", b.topics], ["area", b.areas]] as const)
      if (!unique(list)) throw new HttpError(400, `Each ${name} can only be listed once`);
    const loaded = b.topics.find((t) => !isNeutralTopic(t));
    if (loaded) throw new HttpError(400, `"${loaded}" already gives an opinion. Use a neutral word such as "Waiting time" or "Staff behaviour". Your customer says if it was good.`);
    const page = await ensurePage(req.params.id, ai);
    const { rows } = await query(
      "UPDATE review_pages SET google_review_url=NULLIF($2,''), services=$3, topics=$4, areas=$5, default_language=COALESCE($6, default_language), updated_at=now() WHERE id=$1 RETURNING *",
      [page.id, b.googleReviewUrl, b.services, b.topics, b.areas, b.language ?? null]);
    await audit(req.user!.id, "review_page_updated", "review_page", page.id);
    res.json(await pageForApp(rows[0]));
  });

  /** New experience ideas from the business category and services. Nothing is saved until the person saves. */
  r.post("/locations/:id/review-page/suggest-topics", guard, async (req: any, res: any) => {
    await assertClientAccess(req.user!, await clientIdForLocation(z.string().uuid().parse(req.params.id)));
    const page = await ensurePage(req.params.id, ai);
    const { rows } = await query("SELECT category FROM business_locations WHERE id=$1", [req.params.id]);
    const have = new Set(page.topics.map((t: string) => t.toLowerCase()));
    res.json({ topics: (await topicIdeas(page.client_id, rows[0].category, page.services, ai)).filter((t) => !have.has(t.toLowerCase())) });
  });
  return r;
}
