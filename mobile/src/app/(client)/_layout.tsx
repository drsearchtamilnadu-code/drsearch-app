import Ionicons from "@expo/vector-icons/Ionicons";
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
      <Tabs.Screen name="home" options={{ title: "Home", headerTitle: () => <BrandTitle />, tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="reviews" options={{ title: "Reviews", tabBarIcon: ({ color, size }) => <Ionicons name="star-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="posts" options={{ title: "Posts", tabBarIcon: ({ color, size }) => <Ionicons name="newspaper-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="services" options={{ title: "Services", tabBarIcon: ({ color, size }) => <Ionicons name="pricetags-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="locations" options={{ href: null, title: "Locations" }} />
    </Tabs>
  );
}
