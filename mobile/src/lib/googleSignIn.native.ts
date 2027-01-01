import Constants from "expo-constants";
import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from "@react-native-google-signin/google-signin";

/** The Web OAuth client ID from Google Cloud. Google issues the ID token for it, and our server checks that. */
const webClientId = (Constants.expoConfig?.extra as { googleWebClientId?: string } | undefined)?.googleWebClientId ?? "";
export const googleSignInAvailable = !!webClientId;
let configured = false;

/** Opens Google's account picker. Returns an ID token for our server, or null if the person cancelled. */
export async function googleIdToken(): Promise<string | null> {
  if (!webClientId) throw new Error("Google sign-in is being set up. Please message DR.SEARCH AI on WhatsApp to get started.");
  if (!configured) { GoogleSignin.configure({ webClientId }); configured = true; }
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    await GoogleSignin.signOut().catch(() => {}); // always show the account picker
    const r = await GoogleSignin.signIn();
    if (!isSuccessResponse(r)) return null;
    if (!r.data.idToken) throw new Error("Google didn't return a sign-in token. Please try again.");
    return r.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new Error("Google Play services is needed to sign in with Google.");
    }
    throw e instanceof Error ? e : new Error("Google sign-in failed. Please try again.");
  }
}
export async function googleSignOut() { await GoogleSignin.signOut().catch(() => {}); }
