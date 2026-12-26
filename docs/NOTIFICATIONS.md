# Notifications: one-time Firebase setup

Free. Steps 1 to 3 are done (Firebase project `dr-search-1b724`, 26 December 2026). They are kept here in case the project is ever replaced.

1. Open https://console.firebase.google.com and create a project named `DR.SEARCH`. Google Analytics: **off** (the privacy policy says the app has no analytics).
2. In the project, **Add app → Android**. Package name: `in.drsearch.app`. Leave the SHA-1 empty. Register, then download **google-services.json**.
3. Put that file at `mobile/google-services.json` and add `"googleServicesFile": "./google-services.json"` under `expo.android` in `mobile/app.json`. It holds public identifiers only, so it can be committed.
4. In Firebase: **Settings → Service accounts → Generate new private key**. This file is **secret**: never commit it or send it in a chat.
5. On https://expo.dev open the `drsearch` project → **Credentials → Android → in.drsearch.app → FCM V1 service account key → Add a service account key**, and upload the file from step 4.
6. Make a new app build. Notifications need it: an app installed earlier can't receive them.

Test: sign in as a client on a phone, tap **Allow notifications**, then send from the admin's **Send notification** screen. If the Sent list says the Firebase key is missing or wrong, repeat steps 4 and 5.
