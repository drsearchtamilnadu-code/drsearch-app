import type { GbpProvider, GbpReview } from "./provider.js";

/** Clearly-labelled sample data for development. Never shown as real Google data. */
const reviews: GbpReview[] = [
  { name: "reviews/mock-1", reviewerName: "Priya R.", starRating: 5, comment: "Very gentle root canal treatment, no pain at all. Thank you doctor!", createTime: "2026-12-10T10:00:00Z" },
  { name: "reviews/mock-2", reviewerName: "Karthik S.", starRating: 2, comment: "Waited almost an hour past my appointment time.", createTime: "2026-12-12T08:30:00Z" },
  { name: "reviews/mock-3", reviewerName: "Meena", starRating: 4, comment: "மிகவும் நல்ல சேவை. சுத்தமான கிளினிக்.", createTime: "2026-12-14T15:20:00Z" },
];

export class MockProvider implements GbpProvider {
  readonly mode = "mock" as const;
  authUrl(state: string) { return `mock://consent?state=${encodeURIComponent(state)}`; }
  async exchangeCode() { return { accessToken: "mock-access", refreshToken: "mock-refresh", expiresAt: new Date(Date.now() + 3600_000) }; }
  async refreshAccessToken() { return { accessToken: "mock-access", expiresAt: new Date(Date.now() + 3600_000) }; }
  async revoke() {}
  async listAccounts() { return [{ name: "accounts/mock-100", displayName: "[MOCK] Sample Dental Group" }]; }
  async listLocations() {
    return [
      { name: "locations/mock-201", title: "[MOCK] Smile Dental Clinic - Madurai", category: "Dentist", address: "Anna Nagar, Madurai" },
      { name: "locations/mock-202", title: "[MOCK] Smile Dental Clinic - Trichy", category: "Dentist", address: "Thillai Nagar, Trichy" },
    ];
  }
  async listReviews(_t: string, _a: string, locationName: string) {
    return reviews.map((r) => ({ ...r, name: `${locationName}/${r.name}` }));
  }
  async replyToReview(_t: string, reviewName: string, comment: string) {
    return { ok: true as const, raw: { mock: true, reviewName, comment } };
  }
}
