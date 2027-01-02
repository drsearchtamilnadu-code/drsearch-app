/**
 * Demo mode: an in-memory copy of the DR.SEARCH API with sample data, so the app can be
 * previewed with no server. Nothing here talks to Google or Claude. AI replies are canned samples.
 */
import type { Role, User } from "./api";

const now = Date.now();
const day = 86_400_000;
let seq = 100;
const id = () => `demo-${++seq}`;

type Loc = { id: string; client_id: string; google_location_name: string; title: string; category: string; address: string; is_managed: boolean; is_mock: true };
type Rev = { id: string; location_id: string; reviewer_name: string; star_rating: number; comment: string; review_time: string; reply_status: string; is_mock: true };
type Reply = { id: string; review_id: string; reply_text: string; status: string; needs_review_reason: string | null };

const clients: any[] = [
  { id: "c-smile", business_name: "Smile Dental Clinic", business_category: "Dentist", city: "Madurai", status: "active",
    phone: "+91 98765 43210", website: "https://smiledental.example.in", description: "Family dental clinic offering root canal treatment, braces, implants and teeth cleaning." },
  { id: "c-bakery", business_name: "Anna Nagar Bakery", business_category: "Bakery", city: "Chennai", status: "active" },
  { id: "c-auto", business_name: "Sri Murugan Auto Works", business_category: "Car repair", city: "Coimbatore", status: "suspended" },
];
const available: Record<string, { name: string; title: string; category: string; address: string }[]> = {
  "c-smile": [
    { name: "locations/201", title: "Smile Dental Clinic - Anna Nagar", category: "Dentist", address: "Anna Nagar, Madurai" },
    { name: "locations/202", title: "Smile Dental Clinic - KK Nagar", category: "Dentist", address: "KK Nagar, Madurai" },
  ],
  "c-bakery": [{ name: "locations/301", title: "Anna Nagar Bakery", category: "Bakery", address: "2nd Avenue, Anna Nagar, Chennai" }],
};
const sampleReviews: Record<string, { reviewer_name: string; star_rating: number; comment: string; ago: number }[]> = {
  Dentist: [
    { reviewer_name: "Priya R.", star_rating: 5, comment: "Very gentle root canal treatment, no pain at all. Thank you doctor!", ago: 1 },
    { reviewer_name: "Karthik S.", star_rating: 2, comment: "Waited almost an hour past my appointment time.", ago: 3 },
    { reviewer_name: "Meena", star_rating: 4, comment: "மிகவும் நல்ல சேவை. சுத்தமான கிளினிக்.", ago: 5 },
  ],
  "Dentist-2": [
    { reviewer_name: "Suresh M.", star_rating: 5, comment: "Dr. Lakshmi explained every step of my braces treatment clearly.", ago: 2 },
    { reviewer_name: "Anitha", star_rating: 3, comment: "Good treatment, but parking near the clinic is difficult.", ago: 7 },
  ],
  Bakery: [
    { reviewer_name: "Arun K.", star_rating: 5, comment: "Best plum cake in Chennai. Fresh every morning.", ago: 2 },
    { reviewer_name: "Divya", star_rating: 3, comment: "Good puffs but the shop gets very crowded in the evening.", ago: 4 },
    { reviewer_name: "Rahul", star_rating: 1, comment: "Birthday cake was delivered two hours late.", ago: 6 },
  ],
};

let locations: Loc[] = [];
let reviews: Rev[] = [];
let replies: Reply[] = [];
const connected = new Set<string>(["c-bakery"]);
const settings: Record<string, any> = {};
const defaultSettings = { auto_reply: false, reply_positive: true, reply_neutral: true, reply_negative: false, language: "en", tone: "friendly",
  max_length: 600, business_instructions: "", restricted_phrases: [], approval_for_sensitive: true };
// One plan only: ₹999 a month (matches the live server).
const plans = [
  { code: "starter", name: "Starter", monthly_price_inr: 999, annual_price_inr: null, location_limit: 1, features: ["1 business location", "Review monitoring", "AI reply generation", "Basic post management"] },
];
const subs: Record<string, any> = {}; // plan of each business
/** Businesses of the demo client, each with the one profile its plan is for. */
let mine: string[] = ["c-smile"];
const profileOf: Record<string, string | undefined> = {};

function manage(clientId: string, names: string[]) {
  for (const a of available[clientId] ?? []) {
    let l = locations.find((x) => x.client_id === clientId && x.google_location_name === a.name);
    if (!l) { l = { id: id(), client_id: clientId, google_location_name: a.name, title: a.title, category: a.category, address: a.address, is_managed: false, is_mock: true }; locations.push(l); }
    l.is_managed = names.includes(a.name);
  }
}
function sync(locId: string) {
  const l = locations.find((x) => x.id === locId)!;
  let added = 0;
  for (const r of sampleReviews[l.google_location_name === "locations/202" ? "Dentist-2" : l.category] ?? []) {
    if (reviews.some((x) => x.location_id === locId && x.reviewer_name === r.reviewer_name)) continue;
    reviews.push({ id: id(), location_id: locId, reviewer_name: r.reviewer_name, star_rating: r.star_rating, comment: r.comment,
      review_time: new Date(now - r.ago * day - r.star_rating * 47 * 60_000).toISOString(), reply_status: "pending", is_mock: true });
    added++;
  }
  return { added };
}
manage("c-bakery", ["locations/301"]);
sync(locations[0].id);

function draft(r: Rev, business: string): Reply {
  const text = r.star_rating >= 4
    ? `Thank you so much, ${r.reviewer_name.split(" ")[0]}! We're delighted you had a good experience at ${business}. We look forward to seeing you again.`
    : r.star_rating === 3
      ? `Thank you for your feedback, ${r.reviewer_name.split(" ")[0]}. We're glad you liked our products and we're working on making visits smoother at busy times.`
      : `We're truly sorry about this, ${r.reviewer_name.split(" ")[0]}. This isn't the experience we want for anyone. Please contact us directly so we can make it right.`;
  return { id: id(), review_id: r.id, reply_text: text, status: "awaiting_approval", needs_review_reason: r.star_rating <= 2 ? "Negative review" : null };
}

const users: Record<Role, User> = {
  client: { id: "u-client", email: "owner@smiledental.in", fullName: "Dr. Lakshmi (demo client)", role: "client", clientId: "c-smile" },
  employee: { id: "u-emp", email: "staff@drsearch.in", fullName: "Vignesh (demo employee)", role: "employee", clientId: null },
  super_admin: { id: "u-admin", email: "admin@drsearch.in", fullName: "DR.SEARCH AI Admin (demo)", role: "super_admin", clientId: null },
};
let current: User | null = null;
export const demoSignIn = (role: Role) => { current = users[role]; return current; };
/** Demo of a brand-new client who just signed in with Google. */
export const demoSignUp = () => {
  delete subs["c-smile"];
  current = { id: "u-new", email: "ravi.kumar@gmail.com", fullName: "Ravi Kumar", role: "client", clientId: "c-smile", phone: null, google: true, needsProfile: true, needsPlan: true };
  return current;
};

const clientOf = (locId: string) => locations.find((l) => l.id === locId)?.client_id;
const visible = () => current?.role === "employee" ? clients.filter((c) => c.id !== "c-auto") : clients;

// ---------- Posts, keywords and services (sample data, canned AI) ----------
type Post = Record<string, any> & { id: string; client_id: string; location_id: string; status: string };
let posts: Post[] = [];
const keywords: Record<string, any[]> = {};
const servicesByLoc: Record<string, { displayName: string; description?: string; category?: string }[]> = {};
const KW: Record<string, [string, string, string][]> = {
  Dentist: [["root canal treatment", "service", "service"], ["teeth cleaning", "service", "service"], ["dental implants", "service", "service"],
    ["braces for teenagers", "audience", "post"], ["tooth pain relief", "problem", "post"], ["bleeding gums treatment", "problem", "post"],
    ["dentist in anna nagar madurai", "local", "description"], ["kids dentist madurai", "local", "description"], ["family dental clinic", "audience", "description"]],
  Bakery: [["birthday cakes", "service", "service"], ["eggless cakes", "service", "service"], ["fresh bread", "service", "service"],
    ["custom cake order", "problem", "post"], ["bakery in anna nagar chennai", "local", "description"], ["cakes for kids parties", "audience", "post"]],
};
const SVC: Record<string, { name: string; description: string; reason: string }[]> = {
  Dentist: [{ name: "Dental implants", description: "Fixed replacement for missing teeth, planned after a full check-up.", reason: "Common search for dentists" },
    { name: "Teeth whitening", description: "In-clinic whitening to lighten stains from tea, coffee and age.", reason: "Popular cosmetic service" },
    { name: "Kids dental check-up", description: "Gentle check-ups and cleaning for children.", reason: "Matches your family audience" }],
  Bakery: [{ name: "Custom birthday cakes", description: "Cakes made to order with your theme and message.", reason: "Most searched bakery service" },
    { name: "Eggless cakes", description: "Fresh eggless cakes in all our regular flavours.", reason: "Popular request in Chennai" }],
};
const catOf = (cidOrLoc: string) => (locations.find((l) => l.id === cidOrLoc)?.category ?? clients.find((c) => c.id === cidOrLoc)?.business_category) === "Bakery" ? "Bakery" : "Dentist";
function aiPost(c: any, topic: string, brief: string) {
  const b = brief.trim().replace(/\.$/, "");
  const intro = topic === "OFFER" ? `Special offer at ${c.business_name}!` : topic === "EVENT" ? `Join us at ${c.business_name}.` : `News from ${c.business_name}.`;
  return `${intro} ${b.charAt(0).toUpperCase() + b.slice(1)}. Our team in ${c.city ?? "your area"} is here to help, with friendly care and clear advice at every step. Tap the button below to get in touch, and we look forward to welcoming you.`;
}

const reviewPages: Record<string, any> = {};
const phonesByClient: Record<string, number> = { "c-smile": 1, "c-bakery": 2 };
let notifications: any[] = [
  { id: "n-1", client_id: null, business_name: null, title: "Welcome to DR.SEARCH AI", body: "Reply to your new reviews this week to keep your profile active.", devices: 3, sent: 3, failed: 0, error: null, created_at: new Date(now - 2 * day).toISOString() },
];

export async function demoApi(method: string, path: string, body: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 250)); // feel like a network call
  const p = path.split("?")[0].split("/").filter(Boolean);
  path = path.split("?")[0] === "/clients" ? "/clients" : path;
  const cid = current?.clientId ?? "";
  if (path === "/auth/me") return current;
  if (path === "/account/profile" && method === "PUT") {
    const digits = String(body.phone ?? "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(digits)) throw new Error("Enter a valid 10-digit Indian mobile number");
    const c = clients.find((x) => x.id === current?.clientId);
    if (c && body.businessName) c.business_name = body.businessName;
    if (c && body.city) c.city = body.city;
    current = { ...current!, fullName: body.fullName, phone: `+91${digits}`, needsProfile: false };
    return current;
  }
  if (path === "/pricing") return { monthlyPriceInr: 999, trialPriceInr: 5, trialDays: 3 };
  if (path === "/billing/options") return { googlePlay: { enabled: true, productId: "drsearch_plan_999" }, priceInr: 999, trialPriceInr: mine.indexOf(cid) > 0 ? null : 5, trialDays: mine.indexOf(cid) > 0 ? null : 3 };
  if (path === "/pay/cancel") { if (subs[cid]) subs[cid] = { ...subs[cid], cancel_at_period_end: true }; return { ok: true }; }
  if (path === "/demo/pay") {
    const extra = mine.indexOf(cid) > 0; // no trial on added businesses
    const end = new Date(now + (extra ? 30 : 3) * day).toISOString();
    subs[cid] = { status: "active", plan_name: "Starter", plan_code: "starter", billing_cycle: "monthly", current_period_end: end, cancel_at_period_end: false,
      provider: "razorpay", amount_inr: 999, intro_amount_inr: extra ? null : 5, intro_days: extra ? null : 3, starts_at: end };
    current = { ...current!, needsPlan: false };
    return { active: true };
  }
  if (path === "/pay/status") return { enabled: true, confirming: false, subscription: subs[cid] ?? null, payments: [] };
  if (path === "/ai-reports") return { ok: true };
  if (path === "/account/delete") {
    if (current?.role === "super_admin") throw new Error("The owner account can't be deleted from the app.");
    return { deleted: true }; // demo data resets on sign-out anyway
  }
  if (path === "/clients") return current?.role === "client" ? clients.filter((c) => c.id === cid) : visible();
  const qs = new URLSearchParams(path.split("?")[1] ?? "");
  if (p[0] === "clients" && p[2] === "dashboard") {
    const days = Number(qs.get("days") ?? 30), only = qs.get("location");
    const locs = locations.filter((l) => l.client_id === p[1] && l.is_managed && (!only || l.id === only));
    const rs = reviews.filter((r) => locs.some((l) => l.id === r.location_id));
    const avg = rs.length ? (rs.reduce((s, r) => s + r.star_rating, 0) / rs.length).toFixed(2) : null;
    return { locations: locs.length, total_reviews: rs.length, new_reviews: rs.filter((r) => r.reply_status === "pending").length,
      replied: rs.filter((r) => r.reply_status === "published").length, awaiting_approval: rs.filter((r) => r.reply_status === "awaiting_approval").length,
      negative: rs.filter((r) => r.star_rating <= 2).length, average_rating: avg, includes_mock_data: rs.length > 0,
      days, reviews_in_period: rs.filter((r) => Date.parse(r.review_time) > now - days * day).length,
      ai_replies: replies.filter((x) => rs.some((r) => r.id === x.review_id)).length,
      scheduled_posts: posts.filter((x) => locs.some((l) => l.id === x.location_id) && x.status === "scheduled").length,
      published_posts: posts.filter((x) => locs.some((l) => l.id === x.location_id) && x.status === "published").length, subscription: subs[p[1]] ?? null };
  }
  if (p[0] === "clients" && p[2] === "business") {
    const c = clients.find((x) => x.id === p[1]);
    if (method === "PUT") {
      if (!body.business_name || body.business_name.trim().length < 2) throw new Error("Business name is required");
      if (body.website && !/^https?:\/\/\S+\.\S+/.test(body.website)) throw new Error("Website must start with http:// or https://");
      Object.assign(c, body);
    }
    return c;
  }
  if (path === "/plans") return plans;
  if (p[0] === "clients" && p[2] === "subscription") return { subscription: subs[p[1]] ?? null, invoices: [], payments: [], paymentsEnabled: true };
  if (p[0] === "clients" && p[2] === "reply-settings") {
    if (method === "PUT") settings[p[1]] = body;
    return settings[p[1]] ?? { ...defaultSettings };
  }
  if (p[0] === "clients" && p[2] === "locations") return locations.filter((l) => l.client_id === p[1]);
  if (p[0] === "clients" && p[2] === "reviews") {
    const c = clients.find((x) => x.id === p[1])!;
    const st = qs.get("status");
    return reviews.filter((r) => clientOf(r.location_id) === p[1] && locations.find((l) => l.id === r.location_id)?.is_managed)
      .filter((r) => !st || (st === "negative" ? r.star_rating <= 2 : st === "replied" ? r.reply_status === "published" : st === "pending" ? r.reply_status !== "published" : true))
      .sort((a, b) => b.review_time.localeCompare(a.review_time))
      .map((r) => ({ ...r, location_title: locations.find((l) => l.id === r.location_id)!.title, business: c.business_name,
        latest_reply: [...replies].reverse().find((x) => x.review_id === r.id) ?? null }));
  }
  if (p[0] === "clients" && p[2] === "google") {
    return connected.has(p[1]) ? [{ id: `g-${p[1]}`, display_name: "Sample Google account", status: "connected", is_mock: true,
      managed_locations: locations.filter((l) => l.client_id === p[1] && l.is_managed).length }] : [];
  }
  if (path === "/google/connect") { connected.add(cid); return { mode: "mock", connected: true }; }
  if (path === "/google/available-locations") {
    if (!connected.has(cid)) return [];
    const managed = locations.filter((l) => l.client_id === cid && l.is_managed).map((l) => l.google_location_name);
    return [{ accountId: `g-${cid}`, accountName: "Sample Google account", isMock: true, hidden: 0,
      locations: available["c-smile"].map((l) => {
        const other = mine.find((m) => m !== cid && profileOf[m] === l.name);
        return { ...l, selected: managed.includes(l.name), businessId: other ?? null,
          state: managed.includes(l.name) ? "selected" : profileOf[cid] === l.name ? "covered" : other ? "other" : profileOf[cid] ? "needs_plan" : "free" };
      }) }];
  }
  if (path === "/google/locations" && method === "PUT") { manage(cid, body.selected); profileOf[cid] ??= body.selected[0]; return { managed: body.selected.length }; }
  if (path === "/businesses" && method === "GET") return mine.map((m) => {
    const c = clients.find((x) => x.id === m)!, l = locations.find((x) => x.client_id === m && x.is_managed);
    const needs = m === cid ? !!current?.needsPlan : mine.indexOf(m) > 0 && !subs[m];
    return { id: m, business_name: c.business_name, city: c.city, status: "active", current: m === cid, connected: !!l, is_mock: true, title: l?.title ?? null, address: l?.address ?? null,
      locality: c.city, logo_url: null, cover_url: null, needs_plan: needs, can_remove: mine.length > 1 && needs };
  });
  if (path === "/businesses") {
    const a = available["c-smile"].find((x) => x.name === body.locationName)!, nid = id();
    clients.push({ id: nid, business_name: a.title, business_category: a.category, city: "Madurai", status: "active" });
    available[nid] = [a]; connected.add(nid); mine.push(nid); profileOf[nid] = a.name; manage(nid, [a.name]);
    current = { ...current!, clientId: nid, needsPlan: true };
    return { id: nid };
  }
  if (p[0] === "businesses" && p[2] === "switch") { current = { ...current!, clientId: p[1], needsPlan: mine.indexOf(p[1]) > 0 && !subs[p[1]] }; return { ok: true }; }
  if (p[0] === "businesses" && method === "DELETE") {
    mine = mine.filter((m) => m !== p[1]);
    if (cid === p[1]) current = { ...current!, clientId: mine[0], needsPlan: false };
    locations = locations.filter((l) => l.client_id !== p[1]);
    clients.splice(clients.findIndex((c) => c.id === p[1]), 1);
    return { ok: true };
  }
  if (p[0] === "clients" && p[2] === "insights") {
    const days = Number(qs.get("days") ?? 30), locs = locations.filter((l) => l.client_id === p[1] && l.is_managed);
    if (!locs.length) return { days, performance: { status: "not_connected" }, ranking: { status: "not_connected" }, first_reviews_read: false };
    const unread = locs.filter((l) => !reviews.some((r) => r.location_id === l.id));
    unread.forEach((l) => sync(l.id));
    const chosen = (keywords[p[1]] ?? []).filter((k) => k.selected).slice(0, 5);
    return { days, first_reviews_read: unread.length > 0, includes_mock_data: true,
      performance: { status: "ok", until: new Date(now - 3 * day).toISOString().slice(0, 10), impressions: days * 47, calls: Math.round(days * 1.4), previous: { impressions: days * 41, calls: Math.round(days * 1.5) } },
      ranking: chosen.length ? { status: "ok", best: Math.min(...chosen.map((k) => (k.keyword.length % 9) + 1)),
        keywords: chosen.map((k) => ({ keyword: k.keyword, position: (k.keyword.length % 9) + 1, checked_at: new Date(now).toISOString() })).sort((a, b) => a.position - b.position) } : { status: "no_keywords" } };
  }
  if (path === "/google/disconnect") {
    connected.delete(cid);
    const gone = locations.filter((l) => l.client_id === cid).map((l) => l.id);
    reviews = reviews.filter((r) => !gone.includes(r.location_id));
    locations = locations.filter((l) => l.client_id !== cid);
    return { ok: true };
  }
  if (p[0] === "locations" && p[2] === "sync-reviews") return sync(p[1]);
  if (p[0] === "reviews" && p[2] === "ai-reply") {
    const r = reviews.find((x) => x.id === p[1])!;
    const c = clients.find((x) => x.id === clientOf(r.location_id))!;
    const d = draft(r, c.business_name); replies.push(d); r.reply_status = "awaiting_approval"; return d;
  }
  if (p[0] === "replies" && p[2] === "publish") {
    const d = replies.find((x) => x.id === p[1])!; d.status = "published"; d.needs_review_reason = null;
    reviews.find((x) => x.id === d.review_id)!.reply_status = "published"; return d;
  }
  // ---- posts ----
  if (p[0] === "clients" && p[2] === "posts" && p[3] === "ai-draft") {
    const c = clients.find((x) => x.id === p[1])!;
    if (!body.locationId) throw new Error("Choose a location first");
    if (!body.brief || body.brief.trim().length < 5) throw new Error("Tell the AI what the post is about (at least a few words)");
    const post: Post = { id: id(), client_id: p[1], location_id: body.locationId, topic_type: body.topicType ?? "STANDARD", summary: aiPost(c, body.topicType, body.brief),
      cta_type: "CALL", cta_url: null, event_title: body.topicType === "STANDARD" ? null : (body.topicType === "OFFER" ? "Special offer" : "Open day"),
      event_start: null, event_end: null, offer_coupon: null, offer_terms: body.topicType === "OFFER" ? "Valid at the clinic only. One per customer." : null,
      media_url: null, brief: body.brief, status: "draft", needs_review_reason: null,
      source: "ai", is_mock: true, created_at: new Date().toISOString(), image_idea: "A bright photo of your team or your shop front." };
    posts.unshift(post);
    return { ...post, location_title: locations.find((l) => l.id === post.location_id)?.title };
  }
  if (p[0] === "clients" && p[2] === "posts") {
    if (method === "POST") {
      const post: Post = { id: id(), client_id: p[1], location_id: body.locationId, topic_type: body.topic_type ?? "STANDARD", summary: body.summary, status: "draft",
        source: "manual", is_mock: true, created_at: new Date().toISOString(), ...body };
      posts.unshift(post); return post;
    }
    const st = qs.get("status") ?? "all";
    return posts.filter((x) => x.client_id === p[1] && (st === "all" || x.status === st || (st === "approval" && x.status === "draft" && x.needs_review_reason)))
      .map((x) => ({ ...x, location_title: locations.find((l) => l.id === x.location_id)?.title }));
  }
  if (p[0] === "posts") {
    const post = posts.find((x) => x.id === p[1]);
    if (!post) throw new Error("Post not found");
    if (method === "DELETE") { posts = posts.filter((x) => x !== post); return { ok: true }; }
    if (method === "PUT") {
      if (body.cta_url && !/^https:\/\/\S+\.\S+/.test(body.cta_url)) throw new Error("Button link must start with https://");
      Object.assign(post, body, { needs_review_reason: null }); return post;
    }
    if (p[2] === "unschedule") { post.status = "draft"; post.scheduled_at = null; return post; }
    if (p[2] === "publish") {
      if (post.topic_type !== "STANDARD" && (!post.event_start || !post.event_end)) throw new Error("Add a start and end date");
      if (post.cta_type && post.cta_type !== "CALL" && !post.cta_url) throw new Error("Add a link for the button, or remove the button");
      if (body?.scheduledAt && Date.parse(body.scheduledAt) > Date.now() + 60_000) { post.status = "scheduled"; post.scheduled_at = body.scheduledAt; return post; }
      post.status = "published"; post.published_at = new Date().toISOString(); return post;
    }
  }
  // ---- keywords ----
  if (p[0] === "clients" && p[2] === "keywords") {
    const list = (keywords[p[1]] ??= []);
    if (p[3] === "suggest") {
      for (const [keyword, kind, placement] of KW[catOf(p[1])])
        if (!list.some((k) => k.keyword === keyword)) list.push({ id: id(), keyword, kind, placement, reason: "Suggested by AI (sample)", selected: false });
    } else if (method === "PUT") {
      for (const k of list) k.selected = body.selected.includes(k.id);
      for (const a of body.add ?? []) if (!list.some((k) => k.keyword === a.toLowerCase())) list.push({ id: id(), keyword: a.toLowerCase(), kind: "service", placement: "description", reason: "Added by you", selected: true });
    }
    return [...list].sort((a, b) => Number(b.selected) - Number(a.selected) || a.kind.localeCompare(b.kind) || a.keyword.localeCompare(b.keyword));
  }
  // ---- services ----
  if (p[0] === "locations" && p[2] === "services") {
    const cat = catOf(p[1]);
    const list = (servicesByLoc[p[1]] ??= cat === "Bakery"
      ? [{ displayName: "Fresh bread", description: "Baked every morning." }, { displayName: "Puffs and snacks", description: "Veg and egg puffs, samosas." }]
      : [{ displayName: "Teeth cleaning", description: "Scaling and polishing." }, { displayName: "Root canal treatment", description: "Treatment to save an infected tooth." }]);
    if (p[3] === "suggest") return { suggestions: SVC[cat].filter((s) => !list.some((x) => x.displayName.toLowerCase() === s.name.toLowerCase())) };
    if (method === "PUT") {
      const names = body.services.map((x: any) => x.displayName.trim().toLowerCase());
      if (names.some((n: string) => n.length < 2)) throw new Error("Each service needs a name");
      if (new Set(names).size !== names.length) throw new Error("Each service can only be listed once");
      servicesByLoc[p[1]] = body.services.map((x: any) => ({ displayName: x.displayName.trim(), description: x.description?.trim() }));
    }
    return { location_id: p[1], is_mock: true, primaryCategory: { name: "categories/sample", displayName: cat }, additionalCategories: [], services: servicesByLoc[p[1]] };
  }
  // ---- "Get reviews" page ----
  if (p[0] === "locations" && p[2] === "review-page") {
    const l = locations.find((x) => x.id === p[1])!;
    const page = (reviewPages[p[1]] ??= { title: l.title, url: `https://drsearch-app-staging.onrender.com/r/${l.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, posterUrl: "", googleReviewUrl: null,
      services: catOf(p[1]) === "Bakery" ? ["Fresh bread", "Puffs and snacks"] : ["Teeth cleaning", "Root canal treatment"],
      topics: catOf(p[1]) === "Bakery" ? ["Taste", "Freshness", "Price", "Waiting time"] : ["Pain relief", "Waiting time", "Staff behaviour", "Cleanliness", "Explanation of treatment", "Price"],
      areas: [l.address.split(",")[0]], language: "en", isMock: true, last30Days: { opens: 24, drafts: 9, google: 15 } });
    if (p[3] === "suggest-topics") return { topics: ["Appointment booking", "Parking"].filter((x) => !page.topics.includes(x)) };
    if (method === "PUT") {
      if (body.googleReviewUrl && !/^https:\/\/(g\.page|search\.google\.com|maps\.app\.goo\.gl|www\.google\.com)\//.test(body.googleReviewUrl)) throw new Error("Paste the review link from Google. It usually starts with https://g.page/ or https://search.google.com/");
      Object.assign(page, body, { googleReviewUrl: body.googleReviewUrl || null });
    }
    return { ...page };
  }
  if (path === "/notifications") return notifications.filter((n) => !n.client_id || n.client_id === cid);
  if (path === "/admin/notifications") {
    if (method !== "POST") return { phonesByClient, sent: notifications };
    const devices = body.clientId ? phonesByClient[body.clientId] ?? 0 : Object.values(phonesByClient).reduce((a, b) => a + b, 0);
    const n = { id: id(), client_id: body.clientId, business_name: clients.find((c) => c.id === body.clientId)?.business_name ?? null,
      title: body.title, body: body.body, devices, sent: devices, failed: 0, error: null, created_at: new Date().toISOString() };
    notifications = [n, ...notifications];
    return n;
  }
  if (path === "/admin/stats") {
    return { total_clients: clients.length, active_clients: clients.filter((c) => c.status === "active").length, locations: locations.filter((l) => l.is_managed).length,
      reviews: reviews.length, replies_published: reviews.filter((r) => r.reply_status === "published").length,
      pending_approvals: reviews.filter((r) => r.reply_status === "awaiting_approval").length, ai_tokens_this_month: 0 };
  }
  if (path === "/admin/google-config") return { mode: "mock", status: "approval_pending" };
  if (path === "/admin/google-readiness") {
    const items = [
      ["Google Cloud project ID recorded", false], ["OAuth client ID and secret set on the server", false], ["Authorized redirect URL uses HTTPS", false],
      ["Public privacy policy URL", false], ["Public terms of service URL", false], ["Account deletion instructions URL", false],
      ["OAuth consent screen verified (business.manage scope)", false], ["Business Profile API access approved by Google", false],
      ["Server switched to live mode (GBP_MODE=live)", false], ["At least one real Google account connected successfully", false],
    ].map(([label, done], i) => ({ key: `k${i}`, label, done }));
    return { ready: false, items };
  }
  throw new Error(`Demo: ${method} ${path} is not available in the preview`);
}
