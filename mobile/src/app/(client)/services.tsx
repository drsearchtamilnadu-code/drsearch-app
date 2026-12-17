import { View } from "react-native";
import { useTheme } from "../../lib/theme";
import { Empty } from "../../components/ui";

export default function Screen() {
  const t = useTheme();
  return <View style={{ flex: 1, backgroundColor: t.bg }}><Empty icon="pricetags-outline" title="Services and keywords" hint="The service manager and AI keyword assistant arrive in Phase 6." /></View>;
}
