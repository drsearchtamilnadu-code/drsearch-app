import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { api, setDemo, setToken, type Role, type User } from "./api";
import { demoSignIn, demoSignUp } from "./demo";
import { forgetPhone } from "./push";
import { googleIdToken, googleSignOut } from "./googleSignIn";

// SecureStore has no web implementation; the web preview keeps no session.
const store = Platform.OS === "web"
  ? { getItemAsync: async (_k: string) => null as string | null, setItemAsync: async (_k: string, _v: string) => {}, deleteItemAsync: async (_k: string) => {} }
  : SecureStore;

interface AuthState {
  user: User | null; loading: boolean;
  signIn(email: string, password: string): Promise<void>;
  /** Google sign-in. Returns false if the person closed the account picker. New people get a client account. */
  signInWithGoogle(onStage?: (stage: "google" | "account" | "dashboard") => void): Promise<boolean>;
  signInDemo(role: Role): void;
  /** TEST APP ONLY: one-tap sign-in on the test server (no password, no payment). */
  signInTest(role: Role, code?: string): Promise<void>;
  /** Demo of the new-client flow (Google sign-up, mobile number, plan). */
  signUpDemo(): void;
  /** Re-reads the account from the server, e.g. after the mobile number is saved or the plan starts. */
  refresh(): Promise<User | null>;
  signOut(): Promise<void>;
}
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
        try { const me = await api<any>("/auth/me"); setUser(fromMe(me, user)); } catch { await store.deleteItemAsync(KEY); setToken(null); }
      }
      setLoading(false);
    })();
  }, []);

  async function signInTest(role: Role, code?: string) {
    if (Platform.OS === "web") return signInDemo(role); // the browser preview has no server: sample data
    const r = await api<{ token: string; user: User }>("/auth/test-login", { method: "POST", body: { role, code } });
    setToken(r.token);
    await store.setItemAsync(KEY, JSON.stringify(r));
    setUser(r.user);
  }

  async function signIn(email: string, password: string) {
    const r = await api<{ token: string; user: User }>("/auth/login", { method: "POST", body: { email, password } });
    setToken(r.token);
    await store.setItemAsync(KEY, JSON.stringify(r));
    setUser(r.user);
  }
  async function signInWithGoogle(onStage?: (stage: "google" | "account" | "dashboard") => void) {
    onStage?.("google");
    const idToken = await googleIdToken();
    if (!idToken) return false;
    onStage?.("account");
    const r = await api<{ token: string; user: User }>("/auth/google", { method: "POST", body: { idToken } });
    setToken(r.token);
    onStage?.("dashboard");
    await store.setItemAsync(KEY, JSON.stringify({ token: r.token, user: r.user }));
    setUser(r.user);
    return true;
  }
  async function refresh() {
    const me = await api<any>("/auth/me");
    const next = fromMe(me, user);
    setUser(next);
    const saved = await store.getItemAsync(KEY);
    if (saved) await store.setItemAsync(KEY, JSON.stringify({ ...JSON.parse(saved), user: next }));
    return next;
  }
  function signUpDemo() {
    setDemo(true);
    setUser(demoSignUp());
  }
  function signInDemo(role: Role) {
    setDemo(true);
    setUser(demoSignIn(role));
  }
  async function signOut() {
    forgetPhone(); // not awaited: signing out must not wait for a sleeping server
    await store.deleteItemAsync(KEY);
    await googleSignOut();
    setToken(null);
    setDemo(false);
    setUser(null);
  }
  return <Ctx.Provider value={{ user, loading, signIn, signInWithGoogle, signInDemo, signInTest, signUpDemo, refresh, signOut }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);

/** /auth/me answers in database column names; the app keeps the login response's shape. */
function fromMe(me: any, prev: User | null): User {
  return {
    id: me.id, email: me.email, fullName: me.full_name ?? me.fullName ?? prev?.fullName ?? "", role: me.role,
    clientId: me.client_id ?? me.clientId ?? null, phone: me.phone ?? null, google: !!me.google, needsProfile: !!me.needsProfile, needsPlan: !!me.needsPlan,
  };
}
