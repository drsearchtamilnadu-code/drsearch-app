import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useAuth } from "../../lib/auth";
import { navOptions, useTheme } from "../../lib/theme";
import { BrandTitle } from "../../components/ui";

export default function ClientTabs() {
  const { user } = useAuth();
  const t = useTheme();
  if (!user) return <Redirect href="/login" />;
  if (user.role !== "client") return <Redirect href="/dashboard" />;
  return (
    <Tabs screenOptions={{ ...navOptions(t), sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="home" options={{ title: "Home", headerTitle: () => <BrandTitle /> }} />
      <Tabs.Screen name="reviews" options={{ title: "Reviews" }} />
      <Tabs.Screen name="posts" options={{ title: "Posts" }} />
      <Tabs.Screen name="services" options={{ title: "Services" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
      <Tabs.Screen name="locations" options={{ href: null, title: "Locations" }} />
    </Tabs>
  );
}
