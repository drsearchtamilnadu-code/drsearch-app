import Ionicons from "@expo/vector-icons/Ionicons";
import { PopIcon } from "../../lib/motion";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth";
import { navOptions, useTheme } from "../../lib/theme";
import { BackButton } from "../../components/BackButton";

/** Filled icon on the active tab, outline otherwise. */
const icon = (name: string) => ({ color, size, focused }: { color: unknown; size: number; focused: boolean }) =>
  <PopIcon focused={focused}><Ionicons name={(focused ? name : `${name}-outline`) as keyof typeof Ionicons.glyphMap} color={color as string} size={size} /></PopIcon>;

export default function StaffTabs() {
  const { user } = useAuth();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  if (!user) return <Redirect href="/login" />;
  if (user.role === "client") return <Redirect href="/home" />;
  return (
    <Tabs screenOptions={{ ...navOptions(t, insets.bottom), sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="dashboard" options={{ title: user.role === "super_admin" ? "Admin" : "Dashboard", headerShown: false, tabBarIcon: icon("grid") }} />
      <Tabs.Screen name="clients" options={{ title: "Clients", tabBarIcon: icon("business") }} />
      <Tabs.Screen name="client/[id]" options={{ href: null, title: "Reviews", headerLeft: () => <BackButton to="/clients" /> }} />
      <Tabs.Screen name="notify" options={{ href: null, title: "Send notification", headerLeft: () => <BackButton to="/dashboard" /> }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: icon("person-circle") }} />
    </Tabs>
  );
}
