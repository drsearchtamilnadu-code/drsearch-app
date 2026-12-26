/** Web preview: browsers get no phone notifications, so the preview only shows the screens. */
export type PushState = "on" | "ask" | "blocked" | "unavailable";
export async function pushState(): Promise<PushState> { return "unavailable"; }
export async function allowNotifications(): Promise<PushState> { return "unavailable"; }
export async function askOnce(_userId: string): Promise<void> {}
export async function registerPhone(_changed?: unknown): Promise<void> {}
export async function forgetPhone(): Promise<void> {}
export function onTokenChange(_save: (changed: unknown) => void): () => void { return () => {}; }
export function useOpenedNotification(_open: () => void): void {}
