import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { useAuth } from "./auth";

/** One of the client's businesses: a Google profile with its own plan. */
export interface Business {
  id: string; business_name: string; city: string | null; status: string; current: boolean; connected: boolean; is_mock: boolean;
  title: string | null; address: string | null; locality: string | null; logo_url: string | null; cover_url: string | null;
  needs_plan: boolean; can_remove: boolean;
}
interface State { list: Business[]; current: Business | null; reload(): Promise<void>; switchTo(id: string): Promise<void> }
const Ctx = createContext<State>({ list: [], current: null, reload: async () => {}, switchTo: async () => {} });

export const businessTitle = (b: Business) => (b.title ?? b.business_name).replace(/^\[MOCK\]\s*/i, "");

/** Loads the signed-in client's businesses, for the bar at the top of the app. */
export function BusinessProvider({ children }: { children: ReactNode }) {
  const { user, refresh } = useAuth();
  const mine = user?.role === "client";
  const [list, setList] = useState<Business[]>([]);
  // A failed read keeps what is on screen: an older server has no list, and the app still works without it.
  const reload = useCallback(async () => { await api<Business[]>("/businesses").then(setList).catch(() => {}); }, []);
  useEffect(() => { if (mine) reload(); else setList([]); }, [mine, user?.id, user?.clientId, reload]);
  async function switchTo(id: string) {
    await api(`/businesses/${id}/switch`, { method: "POST" });
    await refresh();
  }
  return <Ctx.Provider value={{ list, current: list.find((b) => b.id === user?.clientId) ?? null, reload, switchTo }}>{children}</Ctx.Provider>;
}
export const useBusinesses = () => useContext(Ctx);
