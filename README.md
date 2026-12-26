# DR.SEARCH Business Profile Manager

Android-first platform for managing clients' Google Business Profiles: reviews with Claude AI replies, posts, services and keywords.

```
backend/   Node.js API + PostgreSQL (holds every secret)
mobile/    Expo (React Native) Android app, talks only to backend/
```

## Run the backend
1. Install Node 22 and PostgreSQL 16. Create a database `drsearch`.
2. `cd backend && npm install && cp .env.example .env`, then fill in `.env` (see comments).
3. `npm run seed -- admin@drsearch.in 'a-strong-password'` creates the DR.SEARCH organization and first super admin.
4. `npm run dev` starts the API on port 4000. `npm test` runs the tests (needs a `drsearch_test` database).

`GBP_MODE=mock` (default) uses clearly labelled sample data. Switch to `live` only after Google approves Business Profile API access and the OAuth client is configured.

## Put the backend online (free: Render + Neon)

1. **Database (Neon, free, no card):** sign in at neon.tech with GitHub, create a project in the Singapore region,
   and copy the connection string (`postgresql://…?sslmode=require`).
2. **Server (Render, free plan):** New > Web Service > this repository. Root directory `backend`, build command
   `npm ci --include=dev && npm run build`, start command `npm start`, instance type Free, region Singapore.
3. **Environment variables:** `DATABASE_URL` (from Neon), `NODE_ENV=production`, `GBP_MODE=mock`, `JWT_SECRET` and
   `TOKEN_ENCRYPTION_KEY` (use Render's Generate button), `ANTHROPIC_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (10+ characters).
4. On first start the server creates the tables and the first super admin.
5. In GitHub, add the repository variable `API_URL` with the Render address so the keep-awake workflow pings it.
6. Put the same address in `mobile/app.json` under `extra.apiUrl` and build the app again.

The free server sleeps when idle (first request takes about a minute). For always-on hosting, change the plan to `0.5c-512mb` (about $7 a month).

## Run the Android app
1. `cd mobile && npm install`.
2. Set `expo.extra.apiUrl` in `app.json` to your backend URL (`http://10.0.2.2:4000` reaches a local backend from the Android emulator).
3. `npx expo start --android` for development.
4. Release build: `npx eas-cli@latest build -p android --profile production` produces a signed `.aab` for Play Console.

## External services to set up
| Service | What to do | Used for |
| --- | --- | --- |
| Anthropic | Create an API key in the Claude Console, put it in `ANTHROPIC_API_KEY` on the server | Review replies (later: posts, keywords) |
| Google Cloud | Create a project, enable the Business Profile APIs, request API access, create an OAuth client (Web), add the redirect URL, configure the consent screen with scope `business.manage` | Connecting client profiles |
| Expo / EAS | Free Expo account for cloud Android builds and signing | Building the `.aab` |
| Google Play Console | Developer account, app listing, Data Safety form, privacy policy URL | Publishing |
| Razorpay | See "Payments (Razorpay)" below | Subscriptions |

## Adding clients
Sign in at `<server>/staff` with the admin account (`ADMIN_EMAIL` / `ADMIN_PASSWORD`, created on the next start when there is no admin yet; the email must not already belong to a client) and add each client. Their login works in the app and on `/pay`.

## Payments (Razorpay)
Clients pay at `<server>/pay`, never inside the Android app. Do not link to `/pay` from the app, the policy pages or the Play listing (Google Play payments policy).

1. Razorpay Dashboard, **Account & Settings > API keys**: generate a key. Put it in Render as `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. **Account & Settings > Webhooks**: add `<server>/webhooks/razorpay` with a long random secret, and put the same secret in Render as `RAZORPAY_WEBHOOK_SECRET`.
   Events: every `subscription.*` event.
3. Live mode only: add the server's address to the websites registered in Razorpay, or live payments can be refused.

`<server>/health/payments` shows whether the server runs in test or live mode and whether Razorpay accepts the key. It never shows a key.

Test and live mode have separate keys and webhooks. Try test mode first; test plans stop counting once live keys are set.
Plans are created in Razorpay automatically from the `subscription_plans` table. After a price change, new subscribers pay the new price and existing ones keep theirs.
Suspending a client does not stop their autopay: cancel it in the Razorpay Dashboard.

## Security rules
- No Google or Claude secret is ever sent to the app. Google refresh tokens are encrypted at rest.
- Every data route checks access through `accessibleClientIds()`: clients see only themselves, employees only assigned clients.
- AI replies to negative, sensitive or risky reviews always wait for human approval.
