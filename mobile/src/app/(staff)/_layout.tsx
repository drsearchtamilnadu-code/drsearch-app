import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable } from "react-native";
import { Redirect, router } from "expo-router";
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
      <Tabs.Screen name="dashboard" options={{ title: user.role === "super_admin" ? "Admin" : "Dashboard", headerTitle: () => <BrandTitle subtitle={user.role === "super_admin" ? "DR.SEARCH Admin" : "DR.SEARCH"} />, tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="clients" options={{ title: "Clients", tabBarIcon: ({ color, size }) => <Ionicons name="business-outline" color={color as string} size={size} /> }} />
      <Tabs.Screen name="client/[id]" options={{ href: null, title: "Reviews", headerLeft: () => (
        <Pressable onPress={() => router.navigate("/clients")} accessibilityRole="button" accessibilityLabel="Back to clients" style={{ paddingHorizontal: 16 }}>
          <Ionicons name="arrow-back" size={24} color={t.onNav} />
        </Pressable>
      ) }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" color={color as string} size={size} /> }} />
    </Tabs>
  );
}
