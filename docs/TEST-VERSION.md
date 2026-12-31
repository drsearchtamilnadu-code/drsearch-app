# Test version of DR.SEARCH

Changes are made and checked in a separate **test version** first. Only when they work are they copied into the **live version** that clients use.

| | Live version | Test version |
|---|---|---|
| Code | `main` branch | `staging` branch |
| App on the phone | "DR.SEARCH" (`in.drsearch.app`, blue icon) | "DR.SEARCH Test" (`in.drsearch.app.staging`, orange icon) |
| Server | https://drsearch-app.onrender.com | https://drsearch-app-staging.onrender.com |
| Database | Neon `production` branch | Neon `staging` branch, empty: no real client data is copied |
| Payments | Razorpay live keys | Razorpay **test** keys only (no real money) |
| Google Business Profile | as configured | sample data (`GBP_MODE=mock`) |

Both apps install side by side on one phone. Signing in to the test app creates a separate test account in the test database.

## How a change goes live
1. The change is made on the `staging` branch (via a pull request into `staging`).
2. Render redeploys the test server from `staging` automatically.
3. A test APK is built: `eas build -p android --profile staging`.
4. You try it on your phone in "DR.SEARCH Test".
5. When you're happy: a pull request from `staging` into `main`. Merging it updates the live server, and a new live APK / Play Store file is built from `main`.

## One-time setup (owner steps, all free)
1. **Neon:** done. Project "my-neon-project" (`sparkling-sound-33767249`) has a `staging` branch (`br-morning-cloud-bihvv18f`), created **schema only** from `production`, so no real clients' details or phone notification IDs were copied. The test server creates the plan rows itself when it starts. Copy the `staging` branch's connection string from Neon straight into Render as `DATABASE_URL`. Never create a full copy of `production` for testing.
2. **Render:** New → **Web Service** → this GitHub repo → Branch `staging`, Root directory `backend`, Build `npm ci --include=dev && npm run build`, Start `npm start`, plan **Free**, name `drsearch-app-staging`, region Singapore. Environment: `DATABASE_URL` (the Neon staging string), `GBP_MODE=mock`, `TEST_LOGINS=true` (quick test logins; never set this on the live server), `NODE_VERSION=22`, `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY` (any long random text, different from live), Razorpay **test** keys, and optionally `ANTHROPIC_API_KEY`.
3. **Google sign-in for the test app:** an Android OAuth client in Google Cloud for package `in.drsearch.app.staging` with the test app's SHA-1 (shown after its first build).
4. **Notifications in the test app (optional):** in Firebase add an Android app `in.drsearch.app.staging`, download its `google-services.json` and save it as `mobile/google-services.staging.json`.

## Quick test logins (test version only)
The test app's sign-in screen has a "TEST APP" box with one-tap sign-ins: **Admin**, **DR.SEARCH team** and **Business owner (no payment)**. They work only when the test server has `TEST_LOGINS=true`; the live app never shows them and the live server answers 404. Remove `routes/testLogin.ts` and the box in `login.tsx` before the app is finished.
