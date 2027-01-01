import { useColorScheme, type TextStyle, type ViewStyle } from "react-native";

/**
 * Official DR.SEARCH palette. Do not add colours outside this file.
 * Usage rules:
 *  - royal:    navigation and branding (headers, tab bar, splash)
 *  - electric: primary actions (buttons, links, focus)
 *  - orange:   important highlights (negative reviews, errors, alerts) — as fills/accents with navy text, never as small text on white
 *  - gold:     ratings and "pending/mock" notices — as fills/accents with navy text
 *  - success:  positive states
 *  - action:   Electric Blue, one step deeper, for button fills: white text on it reads at 5.6:1
 *  - awning:   the pale stripe of the shop awning in the logo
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
  action: "#0A5FE0",
  awning: "#A9D1FF",
};

// Neutrals derived from Navy (tints/shades), checked for WCAG AA contrast.
const light = {
  ...palette,
  bg: palette.background,
  card: palette.white,
  text: palette.navy,             // 16:1 on background
  muted: "#4A5875",               // 6.6:1 on background
  border: "#DCE3EF",
  borderStrong: "#B9C5DA",        // edges of things you can tap or type in
  link: palette.action,           // text links
  raised: palette.white,          // chosen segment
  electric: palette.electric,
  nav: palette.royal,
  onNav: palette.white,           // 10.3:1 on royal
  onNavMuted: "#C9D6EE",          // 7.1:1 on royal
  primary: palette.action,
  onPrimary: palette.white,       // 5.6:1
  tint: (hex: string) => hex + "1F", // 12% fill for badges
  subtle: "#E9EFF9",              // quiet fills: inputs, segmented controls, icon wells
  onHeroMuted: "#D6E4FB",
  navActive: palette.royal,
};

const dark: typeof light = {
  ...light,
  bg: palette.navy,
  card: "#0C2550",
  text: palette.white,            // 15:1 on card
  muted: "#A9B6CC",               // 7.3:1 on card
  border: "#1F3C73",
  borderStrong: "#3A5A94",
  link: "#8FC1FF",
  raised: "#2A4B88",
  electric: "#4C9BFF",
  primary: palette.action,
  tint: (hex: string) => hex + "33",
  subtle: "#13305F",
  navActive: palette.white,
};

export type Theme = typeof light;
export const useTheme = (): Theme => (useColorScheme() === "dark" ? dark : light);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
/** Corners follow size: controls are tighter than the panels that hold them. */
export const radius = { sm: 8, md: 12, lg: 18, xl: 26, pill: 999 } as const;

/** Anek Tamil covers Tamil and English in one design, so a Tamil review and its English reply look alike. Loaded in app/_layout.tsx. */
export const FONT = "Anek";
export const type: Record<"display" | "title" | "heading" | "body" | "label" | "caption", TextStyle> = {
  display: { fontFamily: FONT, fontSize: 32, fontWeight: "700", lineHeight: 38, letterSpacing: -0.5 },
  title: { fontFamily: FONT, fontSize: 23, fontWeight: "700", lineHeight: 30, letterSpacing: -0.2 },
  heading: { fontFamily: FONT, fontSize: 17, fontWeight: "600", lineHeight: 24 },
  body: { fontFamily: FONT, fontSize: 16, fontWeight: "400", lineHeight: 24 },
  label: { fontFamily: FONT, fontSize: 14, fontWeight: "600", lineHeight: 20 },
  caption: { fontFamily: FONT, fontSize: 13.5, fontWeight: "500", lineHeight: 19 },
};

/** Only for things that float above the page (round buttons, sheets). Panels use a border instead. */
export const shadow: ViewStyle = {
  shadowColor: palette.navy, shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5,
};

/** Header and tab bar styles. `bottom` is the system navigation bar height, so tabs sit above Android's buttons. */
export function navOptions(t: Theme, bottom = 0) {
  return {
    headerStyle: { backgroundColor: t.bg },
    headerShadowVisible: false,
    headerTintColor: t.text,
    headerTitleStyle: { fontFamily: FONT, fontWeight: "700" as const, fontSize: 23, color: t.text },
    headerTitleAlign: "left" as const,
    tabBarStyle: { backgroundColor: t.card, borderTopWidth: 1, borderTopColor: t.border, height: 70 + bottom, paddingBottom: 8 + bottom, paddingTop: 7, elevation: 0 },
    tabBarActiveTintColor: t.navActive,
    tabBarInactiveTintColor: t.muted,
    tabBarLabelStyle: { fontFamily: FONT, fontSize: 12.5, lineHeight: 17, fontWeight: "600" as const },
  };
}
