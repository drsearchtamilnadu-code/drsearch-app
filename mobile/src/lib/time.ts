/** "Just now", "25 minutes ago", "3 hours ago", "1 day ago", "2 months ago". */
export function ago(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (m < 1) return "Just now";
  if (m < 60) return say(m, "minute");
  if (m < 1440) return say(Math.floor(m / 60), "hour");
  const d = Math.floor(m / 1440);
  return d < 30 ? say(d, "day") : d < 365 ? say(Math.floor(d / 30), "month") : say(Math.floor(d / 365), "year");
}

/** "1 Jan 2027, 4:32 pm", in the phone's own time zone. */
export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
