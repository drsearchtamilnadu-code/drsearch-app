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

## Put the backend online (Render)

`render.yaml` sets up the API and its Postgres database in Render's Singapore region.

1. On render.com, sign in with GitHub and choose **New > Blueprint**, then pick this repository.
2. Fill in `ANTHROPIC_API_KEY`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` (10+ characters) when asked.
3. Deploy. On first start the server creates the database tables and the first super admin.
4. Put the service URL (for example `https://drsearch-api.onrender.com`) in `mobile/app.json` under `extra.apiUrl` and build the app again.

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
| Razorpay (Phase 7) | Merchant account and webhook secret | Subscriptions |

## Security rules
- No Google or Claude secret is ever sent to the app. Google refresh tokens are encrypted at rest.
- Every data route checks access through `accessibleClientIds()`: clients see only themselves, employees only assigned clients.
- AI replies to negative, sensitive or risky reviews always wait for human approval.
