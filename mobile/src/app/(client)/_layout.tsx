import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useAuth } from "../../lib/auth";
import { navOptions, useTheme } from "../../lib/theme";
import { BrandTitle } from "../../components/ui";
import { BackButton } from "../../components/BackButton";

const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: unknown; size: number }) =>
  <Ionicons name={name} color={color as string} size={size} />;
const hidden = (title: string) => ({ href: null, title, headerLeft: () => <BackButton to="/profile" /> });

export default function ClientTabs() {
  const { user } = useAuth();
  const t = useTheme();
  if (!user) return <Redirect href="/login" />;
  if (user.role !== "client") return <Redirect href="/dashboard" />;
  return (
    <Tabs screenOptions={{ ...navOptions(t), sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="home" options={{ title: "Home", headerTitle: () => <BrandTitle />, tabBarIcon: icon("home-outline") }} />
      <Tabs.Screen name="reviews" options={{ title: "Reviews", tabBarIcon: icon("star-outline") }} />
      <Tabs.Screen name="posts" options={{ title: "Posts", tabBarIcon: icon("megaphone-outline") }} />
      <Tabs.Screen name="services" options={{ title: "Services", tabBarIcon: icon("pricetags-outline") }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: icon("person-circle-outline") }} />
      <Tabs.Screen name="locations" options={{ ...hidden("Choose locations"), headerLeft: () => <BackButton to="/google" /> }} />
      <Tabs.Screen name="business" options={hidden("Business information")} />
      <Tabs.Screen name="google" options={hidden("Google connection")} />
      <Tabs.Screen name="automation" options={hidden("Reply automation")} />
      <Tabs.Screen name="billing" options={hidden("Subscription & invoices")} />
    </Tabs>
  );
}
