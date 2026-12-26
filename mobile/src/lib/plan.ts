/** Badge for a client's DR.SEARCH plan. The server decides the status; the app only displays it. */
export function planBadge(sub?: { status: string; cancel_at_period_end?: boolean } | null): { label: string; tone: "success" | "rating" } {
  if (!sub) return { label: "Not set up", tone: "rating" };
  if (sub.status === "active") return sub.cancel_at_period_end ? { label: "Ending", tone: "rating" } : { label: "Active", tone: "success" };
  if (sub.status === "past_due") return { label: "Renewal failed", tone: "rating" };
  if (sub.status === "paused") return { label: "Paused", tone: "rating" };
  return { label: "Ended", tone: "rating" };
}
