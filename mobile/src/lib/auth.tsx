import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import * as SecureStore from "expo-secure-store";
import { api, setToken, type User } from "./api";

interface AuthState { user: User | null; loading: boolean; signIn(email: string, password: string): Promise<void>; signOut(): Promise<void> }
const Ctx = createContext<AuthState>(null as unknown as AuthState);
const KEY = "drsearch.session";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const saved = await SecureStore.getItemAsync(KEY);
      if (saved) {
        const { token, user } = JSON.parse(saved);
        setToken(token);
        try { await api("/auth/me"); setUser(user); } catch { await SecureStore.deleteItemAsync(KEY); setToken(null); }
      }
      setLoading(false);
    })();
  }, []);

  async function signIn(email: string, password: string) {
    const r = await api<{ token: string; user: User }>("/auth/login", { method: "POST", body: { email, password } });
    setToken(r.token);
    await SecureStore.setItemAsync(KEY, JSON.stringify(r));
    setUser(r.user);
  }
  async function signOut() {
    await SecureStore.deleteItemAsync(KEY);
    setToken(null);
    setUser(null);
  }
  return <Ctx.Provider value={{ user, loading, signIn, signOut }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
