import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useAuth } from "../../lib/auth";
import { navOptions, useTheme } from "../../lib/theme";
import { BrandTitle } from "../../components/ui";

export default function StaffTabs() {
  const { user } = useAuth();
  const t = useTheme();
  if (!user) return <Redirect href="/login" />;
  if (user.role === "client") return <Redirect href="/home" />;
  return (
    <Tabs screenOptions={{ ...navOptions(t), sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="dashboard" options={{ title: user.role === "super_admin" ? "Admin" : "Dashboard", headerTitle: () => <BrandTitle subtitle={user.role === "super_admin" ? "DR.SEARCH Admin" : "DR.SEARCH"} /> }} />
      <Tabs.Screen name="clients" options={{ title: "Clients" }} />
      <Tabs.Screen name="client/[id]" options={{ href: null, title: "Reviews" }} />
      <Tabs.Screen name="account" options={{ title: "Account" }} />
    </Tabs>
  );
}
