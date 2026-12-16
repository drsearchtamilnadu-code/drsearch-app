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
const plans = [
  { code: "starter", name: "Starter", monthly_price_inr: 999, annual_price_inr: 9990, location_limit: 1, features: ["1 business location", "Review monitoring", "AI reply generation", "Basic post management"] },
  { code: "growth", name: "Growth", monthly_price_inr: 2499, annual_price_inr: 24990, location_limit: 3, features: ["Up to 3 locations", "Automatic review replies", "Post scheduling", "AI service assistant", "AI keyword assistant", "Monthly reports"] },
  { code: "premium", name: "Premium", monthly_price_inr: 4999, annual_price_inr: 49990, location_limit: 10, features: ["Up to 10 locations", "Advanced automation", "AI keyword assistant", "Advanced reporting", "Priority support"] },
];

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
      review_time: new Date(now - r.ago * day).toISOString(), reply_status: "pending", is_mock: true });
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
  super_admin: { id: "u-admin", email: "admin@drsearch.in", fullName: "DR.SEARCH Admin (demo)", role: "super_admin", clientId: null },
};
let current: User | null = null;
export const demoSignIn = (role: Role) => { current = users[role]; return current; };

const clientOf = (locId: string) => locations.find((l) => l.id === locId)?.client_id;
const visible = () => current?.role === "employee" ? clients.filter((c) => c.id !== "c-auto") : clients;

export async function demoApi(method: string, path: string, body: any): Promise<any> {
  await new Promise((r) => setTimeout(r, 250)); // feel like a network call
  const p = path.split("?")[0].split("/").filter(Boolean);
  path = path.split("?")[0] === "/clients" ? "/clients" : path;
  const cid = current?.clientId ?? "";
  if (path === "/auth/me") return current;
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
      ai_replies: replies.filter((x) => rs.some((r) => r.id === x.review_id)).length, scheduled_posts: 0, published_posts: 0, subscription: null };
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
  if (p[0] === "clients" && p[2] === "subscription") return { subscription: null, invoices: [], payments: [], paymentsEnabled: false };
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
    return [{ accountId: `g-${cid}`, accountName: "Sample Google account", isMock: true,
      locations: (available[cid] ?? []).map((l) => ({ ...l, selected: managed.includes(l.name) })) }];
  }
  if (path === "/google/locations" && method === "PUT") { manage(cid, body.selected); return { managed: body.selected.length }; }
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
