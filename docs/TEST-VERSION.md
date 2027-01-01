# Test version of DR.SEARCH

Changes are made and checked in a separate **test version** first. Only when they work are they copied into the **live version** that clients use.

| | Live version | Test version |
|---|---|---|
| Code | `main` branch | `staging` branch |
| App on the phone | "DR.SEARCH" (`in.drsearch.app`, blue icon) | "DR.SEARCH Test" (`in.drsearch.app.staging`, orange icon) |
| Server | https://drsearch-app.onrender.com | https://drsearch-app-staging.onrender.com |
| Database | Neon `production` branch | Neon `staging` branch, empty: no real client data is copied |
| Payments | Razorpay live keys | Razorpay **test** keys only (no real money) |
| Plan price | ₹999 a month | ₹5 a month (`TEST_PLAN_PRICE_INR`, default 5; ignored with live keys) |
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

## Trying real Google data in the test version
Google approved Business Profile API access for Cloud project `1043352127809` on 1 January 2027. Do this on the test server only; the live server stays on `GBP_MODE=mock` until it works here.
1. In that project, switch on **My Business Account Management API**, **My Business Business Information API** and **Google My Business API**.
2. Create a **Web application** OAuth client with the redirect URI `https://drsearch-app-staging.onrender.com/google/oauth/callback`.
3. On the test server in Render set `TEST_LOGIN_CODE` (8 or more characters, chosen by the owner; the test logins ask for it and refuse to work without it), `GBP_MODE=live`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and `GOOGLE_OAUTH_REDIRECT_URL` (the same address as in step 2). The owner types the secret; it never goes into chat or code.
4. In the test app, connect as a business owner. Use the Google account that owns the Cloud project, or one listed as a test user on the consent screen. Replies and posts sent from here are **real and public**.

Before real clients can connect: since July 2026 developers report that Google blocks everyone except the project's owner and test users for the `business.manage` permission, and gives no way to apply for verification. Check this is solved before setting the live server to `GBP_MODE=live`.

## Quick test logins (test version only)
The test app's sign-in screen has a "TEST APP" box with one-tap sign-ins: **Admin**, **DR.SEARCH team** and **Business owner (no payment)**. They work only when the test server has `TEST_LOGINS=true`; the live app never shows them and the live server answers 404. Remove `routes/testLogin.ts` and the box in `login.tsx` before the app is finished.
