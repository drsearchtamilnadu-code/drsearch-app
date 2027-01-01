import { createHmac } from "node:crypto";
import { query } from "../db.js";
import { config } from "../config.js";

/**
 * Keeps one business's drafts from reading like copies of each other (the same limits as review.beingbrief.in).
 * Only keyed hashes are stored, so the page can still promise that what a customer writes is not kept.
 */
export interface Print { words: number[]; grams: number[] }
const WORD_LIMIT = 0.7, GRAM_LIMIT = 0.62, KEEP = 200;

export function printOf(text: string): Print {
  const plain = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const hash = (s: string) => createHmac("sha256", config.jwtSecret).update(`draft:${s}`).digest().readInt32BE(0);
  const grams = Array.from({ length: Math.max(0, plain.length - 2) }, (_, i) => plain.slice(i, i + 3));
  const pack = (l: string[]) => [...new Set(l.map(hash))].sort((a, b) => a - b); // sorted, so the order of words is lost too
  return { words: pack(plain.split(" ").filter(Boolean)), grams: pack(grams) };
}

const shared = (a: number[], b: number[]) => { const s = new Set(b); return a.filter((x) => s.has(x)).length; };

/** How alike two drafts are in words (0 to 1), and whether they count as near-identical. */
export function compare(a: Print, b: Print) {
  if (!a.words.length || !b.words.length) return { score: 0, same: false };
  const both = shared(a.words, b.words), score = both / (a.words.length + b.words.length - both);
  const small = Math.min(a.grams.length, b.grams.length);
  return { score, same: score >= WORD_LIMIT || (score >= 0.35 && small > 0 && shared(a.grams, b.grams) / small >= GRAM_LIMIT) };
}

export async function recentPrints(pageId: string): Promise<Print[]> {
  return (await query("SELECT words, grams FROM review_draft_prints WHERE page_id=$1 ORDER BY id DESC LIMIT $2", [pageId, KEEP])).rows as Print[];
}

export async function savePrint(pageId: string, p: Print) {
  await query("INSERT INTO review_draft_prints(page_id, words, grams) VALUES ($1,$2,$3)", [pageId, p.words, p.grams]);
  await query("DELETE FROM review_draft_prints WHERE page_id=$1 AND id NOT IN (SELECT id FROM review_draft_prints WHERE page_id=$1 ORDER BY id DESC LIMIT $2)", [pageId, KEEP]);
}
