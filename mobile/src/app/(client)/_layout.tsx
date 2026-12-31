import Ionicons from "@expo/vector-icons/Ionicons";
import { PopIcon } from "../../lib/motion";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../lib/auth";
import { navOptions, useTheme } from "../../lib/theme";
import { OpenedNotification } from "../../components/PushHandler";
import { BackButton } from "../../components/BackButton";

/** Filled icon on the active tab, outline otherwise. */
const icon = (name: string) => ({ color, size, focused }: { color: unknown; size: number; focused: boolean }) =>
  <PopIcon focused={focused}><Ionicons name={(focused ? name : `${name}-outline`) as keyof typeof Ionicons.glyphMap} color={color as string} size={size} /></PopIcon>;
const hidden = (title: string) => ({ href: null, title, headerLeft: () => <BackButton to="/profile" /> });

export default function ClientTabs() {
  const { user } = useAuth();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  if (!user) return <Redirect href="/login" />;
  if (user.role !== "client") return <Redirect href="/dashboard" />;
  // Signed up in the app but not finished: the dashboard opens only after the mobile number and a running plan.
  if (user.needsProfile) return <Redirect href="/onboarding/profile" />;
  if (user.needsPlan) return <Redirect href="/onboarding/plan" />;
  return (
    <>
    <OpenedNotification />
    <Tabs screenOptions={{ ...navOptions(t, insets.bottom), sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="home" options={{ title: "Home", headerShown: false, tabBarIcon: icon("home") }} />
      <Tabs.Screen name="reviews" options={{ title: "Reviews", tabBarIcon: icon("star") }} />
      <Tabs.Screen name="posts" options={{ title: "Posts", tabBarIcon: icon("megaphone") }} />
      <Tabs.Screen name="services" options={{ title: "Services", tabBarIcon: icon("pricetags") }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: icon("person-circle") }} />
      <Tabs.Screen name="locations" options={{ ...hidden("Choose locations"), headerLeft: () => <BackButton to="/google" /> }} />
      <Tabs.Screen name="business" options={hidden("Business information")} />
      <Tabs.Screen name="google" options={hidden("Google connection")} />
      <Tabs.Screen name="automation" options={hidden("Reply automation")} />
      <Tabs.Screen name="notifications" options={hidden("Notifications")} />
      <Tabs.Screen name="billing" options={hidden("Your plan")} />
      <Tabs.Screen name="get-reviews" options={{ ...hidden("Get reviews"), headerLeft: () => <BackButton to="/reviews" /> }} />
      <Tabs.Screen name="post-editor" options={{ ...hidden("Post"), headerLeft: () => <BackButton to="/posts" /> }} />
    </Tabs>
    </>
  );
}
