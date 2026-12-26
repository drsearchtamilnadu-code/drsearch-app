/** Web preview: there is no native Google sign-in, so the preview uses the demo sign-up instead. */
export const googleSignInAvailable = false;
export async function googleIdToken(): Promise<string | null> {
  throw new Error("Google sign-in works in the Android app. In this preview, use the demo below.");
}
export async function googleSignOut() {}
