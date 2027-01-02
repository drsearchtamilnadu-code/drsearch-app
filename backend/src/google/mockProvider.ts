import type { GbpDailyMetrics, GbpPhotos, GbpPlace, GbpPostInput, GbpProvider, GbpReview, GbpService } from "./provider.js";

/** Clearly-labelled sample data for development. Never shown as real Google data. */
const reviews: GbpReview[] = [
  { name: "reviews/mock-1", reviewerName: "Priya R.", starRating: 5, comment: "Very gentle root canal treatment, no pain at all. Thank you doctor!", createTime: "2026-12-10T10:00:00Z" },
  { name: "reviews/mock-2", reviewerName: "Karthik S.", starRating: 2, comment: "Waited almost an hour past my appointment time.", createTime: "2026-12-12T08:30:00Z" },
  { name: "reviews/mock-3", reviewerName: "Meena", starRating: 4, comment: "மிகவும் நல்ல சேவை. சுத்தமான கிளினிக்.", createTime: "2026-12-14T15:20:00Z" },
];

/** Sample Services sections, kept in memory per location so edits can be seen during development. */
const services = new Map<string, GbpService[]>();
const defaultServices = (): GbpService[] => [
  { displayName: "Teeth cleaning", description: "Scaling and polishing to remove plaque and stains.", category: "categories/gcid:dentist" },
  { displayName: "Root canal treatment", description: "Treatment to save an infected tooth.", category: "categories/gcid:dentist" },
];
let postSeq = 0;

export class MockProvider implements GbpProvider {
  readonly mode = "mock" as const;
  authUrl(state: string) { return `mock://consent?state=${encodeURIComponent(state)}`; }
  async exchangeCode() { return { accessToken: "mock-access", refreshToken: "mock-refresh", expiresAt: new Date(Date.now() + 3600_000) }; }
  async refreshAccessToken() { return { accessToken: "mock-access", expiresAt: new Date(Date.now() + 3600_000) }; }
  async revoke() {}
  async listAccounts() { return [{ name: "accounts/mock-100", displayName: "[MOCK] Sample Dental Group" }]; }
  async listLocations() {
    return [
      { name: "locations/mock-201", title: "[MOCK] Smile Dental Clinic - Madurai", category: "Dentist", address: "Anna Nagar, Madurai", locality: "Madurai", verified: true },
      { name: "locations/mock-202", title: "[MOCK] Smile Dental Clinic - Trichy", category: "Dentist", address: "Thillai Nagar, Trichy", locality: "Trichy", verified: true },
    ];
  }
  async listReviews(_t: string, _a: string, locationName: string) {
    return reviews.map((r) => ({ ...r, name: `${locationName}/${r.name}` }));
  }
  async replyToReview(_t: string, reviewName: string, comment: string) {
    return { ok: true as const, raw: { mock: true, reviewName, comment } };
  }
  async createPost(_t: string, _a: string, locationName: string, _p: GbpPostInput) {
    return { name: `${locationName}/localPosts/mock-${++postSeq}`, searchUrl: undefined };
  }
  async getServices(_t: string, locationName: string) {
    if (!services.has(locationName)) services.set(locationName, defaultServices());
    return {
      primaryCategory: { name: "categories/gcid:dentist", displayName: "Dentist" },
      additionalCategories: [{ name: "categories/gcid:cosmetic_dentist", displayName: "Cosmetic dentist" }],
      services: services.get(locationName)!.map((s) => ({ ...s })),
    };
  }
  async getReviewUrl(): Promise<string | null> { return null; } // sample locations are not on Google
  async getDailyMetrics(_t: string, _l: string, from: string, to: string): Promise<GbpDailyMetrics[]> {
    const out: GbpDailyMetrics[] = [];
    // Like Google, the sample numbers stop three days ago.
    for (let t = Date.parse(from), n = 0; t <= Date.parse(to) - 3 * 86_400_000; t += 86_400_000, n++)
      out.push({ day: new Date(t).toISOString().slice(0, 10), impressions: 40 + (n % 7) * 3 + Math.floor(n / 10), calls: 1 + (n % 3), directions: n % 4, websiteClicks: n % 5 });
    return out;
  }
  async getPhotos(): Promise<GbpPhotos> { return {}; } // no sample pictures: the app shows initials
  async getPlace(_t: string, locationName: string): Promise<GbpPlace> { return { placeId: `mock-${locationName}`, latitude: 9.92, longitude: 78.12 }; }
  async updateServices(_t: string, locationName: string, list: GbpService[]) {
    services.set(locationName, list.map((s) => ({ ...s })));
  }
}
