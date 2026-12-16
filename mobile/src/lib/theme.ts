import { Platform, useColorScheme, type TextStyle, type ViewStyle } from "react-native";

/**
 * Official DR.SEARCH palette. Do not add colours outside this file.
 * Usage rules:
 *  - royal:    navigation and branding (headers, tab bar, splash)
 *  - electric: primary actions (buttons, links, focus)
 *  - orange:   important highlights (negative reviews, errors, alerts) — as fills/accents with navy text, never as small text on white
 *  - gold:     ratings and "pending/mock" notices — as fills/accents with navy text
 *  - success:  positive states
 */
export const palette = {
  royal: "#073B8F",
  electric: "#0878F9",
  orange: "#FF7900",
  gold: "#FFB000",
  navy: "#071A3D",
  background: "#F4F7FC",
  white: "#FFFFFF",
  success: "#16A36A",
};

// Neutrals derived from Navy (tints/shades), checked for WCAG AA contrast.
const light = {
  ...palette,
  bg: palette.background,
  card: palette.white,
  text: palette.navy,             // 16:1 on background
  muted: "#4A5875",               // 6.6:1 on background
  border: "#DCE3EF",
  nav: palette.royal,
  onNav: palette.white,           // 10.3:1 on royal
  onNavMuted: "#C9D6EE",          // 7.1:1 on royal
  primary: palette.electric,
  onPrimary: palette.white,       // 4.15:1, used at 18px bold (large text)
  tint: (hex: string) => hex + "1F", // 12% fill for badges
};

const dark: typeof light = {
  ...light,
  bg: palette.navy,
  card: "#0C2550",
  text: palette.white,            // 15:1 on card
  muted: "#A9B6CC",               // 7.3:1 on card
  border: "#1B3567",
  tint: (hex: string) => hex + "33",
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

const family = Platform.select({ android: "sans-serif", default: undefined });
export const type: Record<"display" | "title" | "heading" | "body" | "label" | "caption", TextStyle> = {
  display: { fontFamily: family, fontSize: 28, fontWeight: "800", letterSpacing: 0.3 },
  title: { fontFamily: family, fontSize: 20, fontWeight: "700" },
  heading: { fontFamily: family, fontSize: 16, fontWeight: "700" },
  body: { fontFamily: family, fontSize: 15, fontWeight: "400", lineHeight: 22 },
  label: { fontFamily: family, fontSize: 13, fontWeight: "600" },
  caption: { fontFamily: family, fontSize: 12, fontWeight: "500" },
};

export const shadow: ViewStyle = {
  shadowColor: palette.navy, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
};

/** Shared navigator styling: Deep Royal Blue navigation. */
export function navOptions(t: Theme) {
  return {
    headerStyle: { backgroundColor: t.nav },
    headerTintColor: t.onNav,
    headerTitleStyle: { fontWeight: "700" as const },
    tabBarStyle: { backgroundColor: t.nav, borderTopWidth: 0, height: 64, paddingBottom: 8, paddingTop: 6 },
    tabBarActiveTintColor: t.onNav,
    tabBarInactiveTintColor: t.onNavMuted,
    tabBarLabelStyle: { fontSize: 12, fontWeight: "600" as const },
  };
}
