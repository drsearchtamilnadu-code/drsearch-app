import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { api, setDemo, setToken, type Role, type User } from "./api";
import { demoSignIn } from "./demo";

// SecureStore has no web implementation; the web preview keeps no session.
const store = Platform.OS === "web"
  ? { getItemAsync: async (_k: string) => null as string | null, setItemAsync: async (_k: string, _v: string) => {}, deleteItemAsync: async (_k: string) => {} }
  : SecureStore;

interface AuthState { user: User | null; loading: boolean; signIn(email: string, password: string): Promise<void>; signInDemo(role: Role): void; signOut(): Promise<void> }
const Ctx = createContext<AuthState>(null as unknown as AuthState);
const KEY = "drsearch.session";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const saved = await store.getItemAsync(KEY);
      if (saved) {
        const { token, user } = JSON.parse(saved);
        setToken(token);
        try { await api("/auth/me"); setUser(user); } catch { await store.deleteItemAsync(KEY); setToken(null); }
      }
      setLoading(false);
    })();
  }, []);

  async function signIn(email: string, password: string) {
    const r = await api<{ token: string; user: User }>("/auth/login", { method: "POST", body: { email, password } });
    setToken(r.token);
    await store.setItemAsync(KEY, JSON.stringify(r));
    setUser(r.user);
  }
  function signInDemo(role: Role) {
    setDemo(true);
    setUser(demoSignIn(role));
  }
  async function signOut() {
    await store.deleteItemAsync(KEY);
    setToken(null);
    setDemo(false);
    setUser(null);
  }
  return <Ctx.Provider value={{ user, loading, signIn, signInDemo, signOut }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
