import { View } from "react-native";
import { useTheme } from "../../lib/theme";
import { Empty } from "../../components/ui";

export default function Screen() {
  const t = useTheme();
  return <View style={{ flex: 1, backgroundColor: t.bg }}><Empty title="Google Posts" hint="AI-drafted and scheduled posts arrive in Phase 5." /></View>;
}
