import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import QRCode from "qrcode";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { query } from "../db.js";
import { config } from "../config.js";
import { getProvider } from "../google/index.js";
import { withGoogle } from "./googleAuth.js";
import { loadServices, managedLocation } from "./content.js";
import { recordUsage } from "../ai/reviewReply.js";
import { cleanTopics, DEFAULT_TOPICS, type ReviewHelpAi } from "../ai/reviewHelp.js";

/** AI drafts one page may ask for in a day. A public page must not be able to run up the AI bill. */
export const DAILY_DRAFTS = 100;

export const pageUrl = (slug: string) => `${config.publicUrl}/r/${slug}`;

/** Only Google's own review and Maps addresses, so a page can never send customers anywhere else. */
export function isGoogleReviewUrl(v: string): boolean {
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" || u.username || u.password || u.port) return false;
    if (["g.page", "maps.app.goo.gl", "search.google.com", "maps.google.com"].includes(u.hostname)) return u.pathname.length > 1;
    return ["www.google.com", "google.com", "www.google.co.in", "google.co.in"].includes(u.hostname) && /^\/(maps|search)(\/|$)/.test(u.pathname);
  } catch { return false; }
}

export function slugBase(title: string): string {
  const s = title.replace(/\[mock\]/i, "").normalize("NFKD").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50).replace(/-+$/, "");
  return s.length >= 3 ? s : `review-${randomBytes(3).toString("hex")}`;
}

/** The page for a location, created the first time it is asked for. Its link never changes afterwards. */
export async function ensurePage(locationId: string, ai: ReviewHelpAi) {
  const loc = await managedLocation(locationId);
  const find = async () => (await query("SELECT * FROM review_pages WHERE client_id=$1 AND google_location_name=$2", [loc.client_id, loc.google_location_name])).rows[0];
  let page = await find();
  if (!page) {
    const section = await loadServices(locationId).catch(() => null); // Google being slow must not block the page
    const services = (section?.services ?? []).map((s: any) => String(s.displayName).slice(0, 80)).filter((s: string) => s && !s.startsWith("job_type_id:")).slice(0, 30);
    const topics = await topicIdeas(loc.client_id, loc.category, services, ai);
    const area = String(loc.address ?? "").split(",")[0]!.trim().slice(0, 60);
    const base = slugBase(loc.title);
    for (let i = 0; i < 6 && !page; i++) {
      const slug = i === 0 ? base : `${base}-${randomBytes(2).toString("hex")}`;
      await query(
        `INSERT INTO review_pages(client_id, google_location_name, slug, title, services, topics, areas, is_mock)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
        [loc.client_id, loc.google_location_name, slug, loc.title, services, topics, area ? [area] : [], loc.is_mock]);
      page = await find();
    }
  }
  if (!page.google_review_url) {
    // Google hands out the review link itself once API access is approved.
    const url = await withGoogle(loc.google_account_id, (t) => getProvider().getReviewUrl(t, loc.google_location_name)).catch(() => null);
    if (url && isGoogleReviewUrl(url))
      page = (await query("UPDATE review_pages SET google_review_url=$2 WHERE id=$1 AND google_review_url IS NULL RETURNING *", [page.id, url])).rows[0] ?? page;
  }
  return page;
}

export async function topicIdeas(clientId: string, category: string | null, services: string[], ai: ReviewHelpAi): Promise<string[]> {
  try {
    const r = await ai.suggestTopics({ category, services });
    await recordUsage(clientId, "review_topics", r.inputTokens, r.outputTokens);
    const topics = cleanTopics(r.topics);
    if (topics.length >= 3) return topics;
  } catch (e) { console.error("review topics", e instanceof Error ? e.message : e); }
  return DEFAULT_TOPICS;
}

export async function pageForApp(page: any) {
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE kind='open')::int AS opens, count(*) FILTER (WHERE kind='draft')::int AS drafts, count(*) FILTER (WHERE kind='google')::int AS google
     FROM review_page_events WHERE page_id=$1 AND created_at > now() - interval '30 days'`, [page.id]);
  return { id: page.id, title: displayTitle(page.title), url: pageUrl(page.slug), posterUrl: `${pageUrl(page.slug)}/poster.png`, googleReviewUrl: page.google_review_url,
    services: page.services, topics: page.topics, areas: page.areas, language: page.default_language, isMock: page.is_mock, last30Days: rows[0] };
}

export const displayTitle = (t: string) => t.replace(/^\[MOCK\]\s*/i, "");

/** A page for the public, with whether its business still has a running plan (AI help stops without one). */
export async function publicPage(slug: string) {
  const { rows } = await query(
    `SELECT p.*, (c.status='active' AND (NOT c.requires_payment OR EXISTS
       (SELECT 1 FROM subscriptions s WHERE s.client_id=c.id AND s.status IN ('active','past_due')))) AS plan_ok
     FROM review_pages p JOIN clients c ON c.id=p.client_id WHERE p.slug=$1`, [slug]);
  return rows[0] ?? null;
}

export const track = (pageId: string, kind: "open" | "draft" | "google") =>
  query("INSERT INTO review_page_events(page_id, kind) VALUES ($1,$2)", [pageId, kind]);

/** Takes one of today's drafts, or returns false when the page has used them all. */
export async function takeDraft(pageId: string): Promise<boolean> {
  const { rows } = await query(
    `INSERT INTO review_page_events(page_id, kind) SELECT $1,'draft'
     WHERE (SELECT count(*) FROM review_page_events WHERE page_id=$1 AND kind='draft' AND created_at > now() - interval '1 day') < $2 RETURNING id`, [pageId, DAILY_DRAFTS]);
  return rows.length > 0;
}

// ---------- Poster ----------
const fontRoot = path.dirname(createRequire(import.meta.url).resolve("@expo-google-fonts/anek-tamil/package.json"));
GlobalFonts.registerFromPath(path.join(fontRoot, "500Medium/AnekTamil_500Medium.ttf"), "Poster");
GlobalFonts.registerFromPath(path.join(fontRoot, "800ExtraBold/AnekTamil_800ExtraBold.ttf"), "Poster Bold");

/** The fewest lines (up to `max`) that hold every word within the width, with lines as even as possible. Null if they can't. */
export function wrapWords(words: string[], width: number, max: number, measure: (s: string) => number): string[] | null {
  for (let n = 1; n <= Math.min(max, words.length); n++) {
    let best: { lines: string[]; widest: number } | null = null;
    const split = (from: number, left: number, lines: string[]) => {
      if (left === 1) {
        const all = [...lines, words.slice(from).join(" ")], widest = Math.max(...all.map(measure));
        if (widest <= width && (!best || widest < best.widest)) best = { lines: all, widest };
        return;
      }
      for (let to = from + 1; to <= words.length - left + 1; to++) split(to, left - 1, [...lines, words.slice(from, to).join(" ")]);
    };
    split(0, n, []);
    if (best) return (best as { lines: string[] }).lines;
  }
  return null;
}

/** Print-ready A5 poster (1240 x 1748). Asks for an honest review and shows no stars, so it suggests no rating. */
export function posterPng(title: string, slug: string): Buffer {
  const W = 1240, H = 1748, Q = 700;
  const canvas = createCanvas(W, H), c = canvas.getContext("2d");
  const text = (y: number, font: string, fill: string, t: string) => { c.font = font; c.fillStyle = fill; c.fillText(t, W / 2, y); };
  c.textAlign = "center";
  c.fillStyle = "#073B8F"; c.fillRect(0, 0, W, H);

  // Largest size at which the name fits on up to three lines.
  const words = title.trim().split(/\s+(?=[\p{L}\p{N}])/u).slice(0, 14); // keeps "-" and "&" with the word before
  let size = 120, lines: string[] | null = null;
  for (; size >= 48 && !lines; size -= 8) { c.font = `${size}px "Poster Bold"`; lines = wrapWords(words, W - 180, 3, (s) => c.measureText(s).width); }
  size += 8;
  const lh = size * 1.12, shown = lines ?? [title];
  shown.forEach((l, i) => { c.font = `${size}px "Poster Bold"`; c.fillStyle = "#FFFFFF"; c.fillText(l, W / 2, 265 - ((shown.length - 1) * lh) / 2 + size * 0.34 + i * lh, W - 120); });

  c.fillStyle = "#FFFFFF"; c.beginPath(); c.roundRect(100, 510, W - 200, 1070, 56); c.fill();
  text(628, '64px "Poster Bold"', "#071A3D", "How did we do?");
  const qr = QRCode.create(pageUrl(slug), { errorCorrectionLevel: "M" }), n = qr.modules.size;
  const cell = Math.floor(Q / n), x0 = Math.round((W - cell * n) / 2), y0 = 690; // whole pixels keep the code sharp
  c.fillStyle = "#071A3D";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.get(y, x)) c.fillRect(x0 + x * cell, y0 + y * cell, cell, cell);
  text(1466, '46px "Poster"', "#071A3D", "Scan to share your honest review on Google");
  text(1528, '38px "Poster"', "#4A5875", "ஸ்கேன் செய்து உங்கள் கருத்தைப் பகிரவும்");
  text(1674, '38px "Poster"', "#D6E4FB", "DR.SEARCH");
  return canvas.toBuffer("image/png");
}
