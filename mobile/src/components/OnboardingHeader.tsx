import { Text, View } from "react-native";
import { palette, space, type } from "../lib/theme";
import { ShopHeader } from "./ShopHeader";
import { WhatsAppIconButton } from "./WhatsApp";

/** Shop-front header for the sign-up steps, with a WhatsApp button and the step the person is on. */
export function OnboardingHeader({ step, total = 2, title, subtitle }: { step: number; total?: number; title: string; subtitle: string }) {
  return (
    <ShopHeader title={title} subtitle={subtitle} right={<WhatsAppIconButton message="Hi DR.SEARCH AI, I need help signing up." />} above={
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: space.lg }} accessible accessibilityLabel={`Step ${step} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={{ height: 6, borderRadius: 3, width: 36, backgroundColor: i + 1 <= step ? palette.gold : "#FFFFFF40" }} />
        ))}
        <Text style={[type.label, { color: "#D6E4FB", marginLeft: space.xs }]}>Step {step} of {total}</Text>
      </View>} />
  );
}
