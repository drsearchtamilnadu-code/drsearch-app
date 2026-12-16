import { Redirect } from "expo-router";

/** Deep link target after Google consent (drsearch://google-connected). */
export default function GoogleConnected() {
  return <Redirect href="/locations" />;
}
