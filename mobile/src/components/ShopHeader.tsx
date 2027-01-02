import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, Text, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useIsFocused } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { motionOff, native } from "../lib/motion";
import { FONT, palette, space, type } from "../lib/theme";

const CLOTH = 30; // height of the awning

/** The striped shop awning from the DR.SEARCH logo. It rolls down once, when the screen opens. */
export function Awning() {
  const { width } = useWindowDimensions();
  const [drop] = useState(() => new Animated.Value(motionOff() ? 1 : 0));
  useEffect(() => {
    Animated.timing(drop, { toValue: 1, duration: 520, delay: 80, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [drop]);
  const count = 2 * Math.round(width / 40 / 2) + 1; // odd, so both ends match
  return (
    <View style={{ height: CLOTH, overflow: "hidden" }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ flexDirection: "row", height: CLOTH, transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-CLOTH, 0] }) }] }}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? palette.awning : palette.electric, borderBottomLeftRadius: 99, borderBottomRightRadius: 99 }} />
        ))}
      </Animated.View>
    </View>
  );
}

/** The DR.SEARCH name as it is drawn in the logo, for dark blue backgrounds. */
export function Wordmark({ size = 19 }: { size?: number }) {
  return (
    <Text accessibilityLabel="DR.SEARCH AI" style={{ fontFamily: FONT, fontSize: size, lineHeight: size * 1.4, fontWeight: "800", color: palette.white, letterSpacing: 0.2 }}>
      DR<Text style={{ color: palette.orange }}>.</Text>SEARCH <Text style={{ color: palette.gold }}>AI</Text>
    </Text>
  );
}

/**
 * Top of a main screen, drawn as a shop front: the sign (business name) with the awning under it.
 * Used where someone arrives: sign-in, sign-up, Home and the team dashboard. Inner screens stay plain.
 */
export function ShopHeader({ title, subtitle, right, above, lead, children }: { title?: string; /** Replaces the DR.SEARCH name in the top row. */ lead?: ReactNode; subtitle?: string; right?: ReactNode; /** Between the top row and the title. */ above?: ReactNode; children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <View>
      {focused && Platform.OS !== "web" ? <StatusBar style="light" /> : null}
      <View style={{ backgroundColor: palette.royal, paddingTop: insets.top + space.md, paddingHorizontal: space.lg, paddingBottom: space.lg }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 }}>
          {lead ?? <Wordmark />}
          {right}
        </View>
        {above}
        {title ? <Text accessibilityRole="header" numberOfLines={3} style={[type.display, { color: palette.white, marginTop: space.md }]}>{title}</Text> : null}
        {subtitle ? <Text style={[type.body, { color: "#D6E4FB", marginTop: 2 }]}>{subtitle}</Text> : null}
        {children}
      </View>
      <Awning />
    </View>
  );
}
