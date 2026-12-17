export const TOPIC_LABEL: Record<string, string> = { STANDARD: "Update", OFFER: "Offer", EVENT: "Event" };
export const when = (iso?: string | null) => iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
