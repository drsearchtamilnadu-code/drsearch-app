import { Redirect } from "expo-router";
import { useAuth } from "../lib/auth";
import { Loading } from "../components/ui";

export default function Index() {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Redirect href="/login" />;
  if (user.role === "client" && user.needsProfile) return <Redirect href="/onboarding/profile" />;
  if (user.role === "client" && user.needsPlan) return <Redirect href="/onboarding/plan" />;
  return <Redirect href={user.role === "client" ? "/home" : "/dashboard"} />;
}
