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
  subtle: "#E9EFF9",              // quiet fills: inputs, segmented controls, icon wells
  hero: [palette.royal, palette.electric] as [string, string], // brand gradient for hero areas
  onHeroMuted: "#D6E4FB",
  navActive: palette.royal,
};

const dark: typeof light = {
  ...light,
  bg: palette.navy,
  card: "#0C2550",
  text: palette.white,            // 15:1 on card
  muted: "#A9B6CC",               // 7.3:1 on card
  border: "#1B3567",
  tint: (hex: string) => hex + "33",
  subtle: "#13305F",
  navActive: palette.white,
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

const family = Platform.select({ android: "sans-serif", default: undefined });
export const type: Record<"display" | "title" | "heading" | "body" | "label" | "caption", TextStyle> = {
  display: { fontFamily: family, fontSize: 30, fontWeight: "800", letterSpacing: -0.6 },
  title: { fontFamily: family, fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  heading: { fontFamily: family, fontSize: 16, fontWeight: "700", letterSpacing: -0.1 },
  body: { fontFamily: family, fontSize: 15, fontWeight: "400", lineHeight: 22 },
  label: { fontFamily: family, fontSize: 13, fontWeight: "600" },
  caption: { fontFamily: family, fontSize: 12, fontWeight: "500" },
};

export const shadow: ViewStyle = {
  shadowColor: palette.royal, shadowOpacity: 0.07, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 2,
};

/**
 * Shared navigator styling. Light, flat headers that blend into the page; a white tab bar where
 * Deep Royal Blue marks the active tab (navigation colour), so the brand reads without heavy bars.
 */
/** Header and tab bar styles. `bottom` is the system navigation bar height, so tabs sit above Android's buttons. */
export function navOptions(t: Theme, bottom = 0) {
  return {
    headerStyle: { backgroundColor: t.bg },
    headerShadowVisible: false,
    headerTintColor: t.text,
    headerTitleStyle: { fontWeight: "800" as const, fontSize: 20, color: t.text },
    headerTitleAlign: "left" as const,
    tabBarStyle: { backgroundColor: t.card, borderTopWidth: 0, height: 68 + bottom, paddingBottom: 10 + bottom, paddingTop: 8, ...shadow, shadowOffset: { width: 0, height: -4 } },
    tabBarActiveTintColor: t.navActive,
    tabBarInactiveTintColor: t.muted,
    tabBarLabelStyle: { fontSize: 11, fontWeight: "700" as const },
  };
}
