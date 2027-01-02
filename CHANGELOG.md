# Changelog

## Unreleased — Only verified Google profiles

- After connecting Google, the business list shows only profiles Google has verified and not paused. The server also refuses to connect or add an unverified one.
- When no profile is verified, the app says why and opens Google Business Profile to finish the verification.
- A profile already on a client's plan stays in the list even if Google pauses it later.

## Unreleased — ₹5 for a 3-day trial, then ₹999 a month

- Replaces the ₹5 first month for new clients. After 3 days Razorpay takes ₹999, and then every month until they cancel. Clients who already paid ₹5 keep their dates.
- App and payment page: the trial price, its length and the normal price are shown before payment. Needs app version 11.
- App versions up to 10 can't show the trial, so they show and charge ₹999 a month without it.
- A trial checkout can be paid for an hour, so the 3 days are never cut short.
- The first payment is always added to the client's payment list. If Razorpay's message doesn't bring it, the server asks Razorpay, again every hour for a week.
- To change or stop the offer, change intro_price_inr and intro_days of the starter plan (empty switches it off).

## Unreleased — One plan per Google profile, and a dashboard on Home

- One plan covers one Google Business Profile. Choosing another adds it as a new business, and the plan screen opens for it (₹999 a month from the first day). Clients who already manage more than one keep them.
- The open business is at the top of the main screens with its Google logo or cover photo. Tap it to switch, add or remove a business.
- Home starts with a dashboard: impressions and calls from Google, reviews, and ranking for the chosen keywords. A number Google doesn't give is never guessed.
- Reviews show how long ago they were written, with the date and time.

## Unreleased — ₹5 for the first month, then ₹999 a month

- New clients pay ₹5 for the first month. From the second month Razorpay takes ₹999 every month until they cancel. Once per business, with Razorpay only.
- App: the sign-in, plan and payment screens show both prices before payment, read from the server. Your plan shows the next price and date, and has a Cancel plan button.
- Cancelling in the first month stops all later payments, and the paid month stays usable.

## Unreleased — Test logins are locked with real Google data

- Test version only: once the test server uses real Google data, the quick test logins need the owner's TEST_LOGIN_CODE. Changing the code ends earlier test sessions.

## Unreleased — Review writing rules from review.beingbrief.in

- Web: after "Copy review and open Google", Google opens by itself in 2 seconds. Without a saved Google review link it opens Google Maps.
- Web: the customer confirms it is their real experience, and can choose the length as well as the language.
- Server: casual local wording, varied openings, banned stock phrases, and no near-identical drafts for one business. See docs/REVIEW-RULES.md for the full list and what was left out.
- App: "Review language" on Get reviews sets the language customers see first.

## Unreleased — Ready for real Google data

- Connecting Google works in the test app: Google's page returns to the app that opened it (test or live).
- Server: reads every page of accounts, locations and reviews (up to 500 reviews per sync) instead of only the first page.
- Server: a reply written directly on Google is noticed at the next sync, so the app no longer offers to overwrite it.
- Server: a client's sample data is removed when they connect a real Google account. Sample accounts are ignored in live mode.
- Server: a Google API that is not switched on is reported as a setup problem, not as the client removing access.
- Services: Google's predefined services show their name instead of an id.

## Unreleased — Get reviews (review link, QR poster, AI help)

- App (client): a QR button on Reviews opens "Get reviews": poster to download, review link to copy or share, and editable services, experiences and locations for each business.
- Web: the QR code opens a mobile page at /r/<business>. The customer rates, marks topics "Good" or "Could be better", and can have AI put their own answers into words. They edit it and post it on Google themselves. Every rating gets the same Google link.
- Server: AI help uses only what the customer chose or typed, and invented details are rejected. Customer text is not stored, only daily counts. AI help stops when the plan is not running, but the page still leads to Google.
- Set PUBLIC_URL before printing posters for real use. The QR code contains that address.

## Unreleased — Notifications

- App (admin): "Send notification" sends a message to every client or to one, shows how many phones will get it, and lists what was sent.
- App (client): asks for notification permission right after sign-in, before payment. Also an "Allow notifications" card on Home, and a Notifications screen in Profile with DR.SEARCH's messages. Tapping a notification opens it.
- Server: POST /push/register and /push/unregister, GET /notifications, GET and POST /admin/notifications. Messages go through Expo's free push service, and phones that removed the app are forgotten.
- Privacy policy and the Play data safety answers cover the notification ID.
- Needs a Firebase project before phones can receive anything: see docs/NOTIFICATIONS.md.

## 1.1.1 (2026-12-26)

- App: the tab bar and screens now sit above Android's navigation buttons, and a solid strip keeps content out from under the status bar.
- App: the sign-in screen shows only "Continue with Google" and the three steps (mobile number, ₹999 plan, dashboard). The demo list is gone. Email sign-in for the DR.SEARCH team is a small "DR.SEARCH team login" link at the bottom.

## 1.1.0 (2026-12-26) — New client sign-up and ₹999 plan

- App: "Continue with Google" sign-in. A new person gets a client account straight away. Email sign-in stays for the DR.SEARCH team.
- App: "Create your account" step (name, business, city, mobile number). The mobile number is saved on the user and the client record.
- App: "Start your plan" step: one plan, ₹999 a month, paid with Razorpay (native checkout: UPI, cards, net banking) or Google Play. The dashboard opens only after the server confirms the plan, then a short "You're all set" screen.
- App: WhatsApp contact (+91 90808 86965) with the WhatsApp logo on the sign-up steps, Home, Profile and Your plan.
- App: Google sign-in accounts delete by typing DELETE (they have no password).
- Server: POST /auth/google, PUT /account/profile, a lock that keeps unpaid self-signed-up clients out of the dashboard (402), Google Play purchase checks (/billing/play/verify) and Play notifications (/webhooks/google-play). Staff-added clients are not asked to pay.

## Unreleased — Razorpay subscriptions

- Server: web payment page at /pay. Clients sign in with their app login, pay by UPI or card through Razorpay, see payments and cancel.
- Server: a plan becomes active only when Razorpay itself reports it active. Signed webhooks at /webhooks/razorpay keep renewals, failed payments and cancellations up to date, with an hourly check for missed webhooks.
- Server: deleting a client account stops its automatic payments first.
- Plans: one plan only, Starter at ₹999 a month. Growth, Premium and yearly billing are removed.
- Server: /staff page where the admin signs in, adds clients and sees each client's plan.
- App: the plan screen and Home show Active, Ending, Renewal failed, Paused or Ended. Still no prices or payment links in the app (Google Play payments policy).
- Privacy policy and terms now cover plan payments.

## 1.0.0 (2026-12-26) — Google Play release prep

- Server: public Privacy policy (/privacy), Terms (/terms) and Delete account or data (/delete-account, with a request form) pages.
- Server: POST /account/delete (password required; a client's whole workspace is removed; the owner account is protected) and POST /ai-reports.
- App: Profile and staff Account screens now have Privacy policy, Terms of use and Delete account.
- App: "Report AI content" on AI reply drafts and AI posts (Google Play AI-generated content policy).
- App: the plan screen shows the current plan only. No prices, plan picker or outside payment links (Google Play payments policy).
- Android: only the INTERNET permission is requested (storage, overlay and vibrate permissions are blocked). Production builds are app bundles with automatic version codes.
- Store listing graphics and screenshots in docs/play-store, and the Play Console answer sheet in docs/PLAY-CONSOLE.md.

## 0.9.0 (2026-12-24)

- App: smooth animations throughout. Screens and list items fade and slide in one after another, buttons and cards spring when tapped, numbers count up, progress bars fill, hero backgrounds drift, tab icons pop when selected, the New post button glows, and loading shows a breathing logo.
- Animations turn off automatically when the phone's "Reduce motion" setting is on.

## 0.8.0 (2026-12-17) AI posts, keywords and services
- Backend: posts table, Claude post writer (Update, Offer, Event), safety checks (contact details, guarantees, invented prices, banned phrases),
  publish now or schedule; a scheduler publishes due posts every minute through Google's localPosts API.
- Backend: keyword assistant (category, city, services and review words in; cleaned list out). Only keywords the client ticks feed the AI.
- Backend: Services section editor. Reads categories and services from the Business Information API, Claude suggests missing services,
  saving replaces the section on Google (serviceItems) and reads it back. Every change is audit-logged; AI usage is recorded per feature.
- App: New post flow (brief, AI draft, edit, button, dates, schedule), Posts list with filters, Services screen with keyword picker and services editor.
- Demo mode covers all of the above. 36 backend tests pass.

## 0.7.0 (2026-12-17) Modern UI redesign
- Light, flat headers and a white tab bar with filled icons on the active tab (Deep Royal Blue marks navigation).
- Brand gradient hero cards (Deep Royal Blue to Electric Blue) on Home, Admin and Login.
- Home: greeting, rating hero, quick actions, "needs your attention" card, icon stat tiles, plan card.
- Reviews: avatar initials, relative dates, star icons, AI draft panel, compact action buttons.
- Grouped settings menus, soft filled inputs with icons, pill buttons, dot badges, icon empty states.
- Admin: hero summary, approval progress bar, pending approvals card.
- Added expo-linear-gradient. Palette unchanged.

## 0.6.0 (2026-12-17) Ready to put online
- `render.yaml` Blueprint: API web service and Postgres database (Singapore).
- First start creates the super admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` when no users exist.
- `TOKEN_ENCRYPTION_KEY` also accepts a host-generated random string of 32+ characters.
- Trust the host's proxy so login rate limits see real client IPs.
- First Android preview APK built on Expo (EAS).

## 0.5.0 (2026-12-17) Screens from the earlier app design
- Home: business name, 7/30/90-day and location filters, "reviews in period" card with new-review badge, tiles for AI replies, locations, scheduled and published posts, approvals and negative reviews, subscription card.
- Reviews: All / Pending / Negative / Replied filters (client and staff).
- Posts: filters and a New post button (post writer and scheduler come next).
- Profile menu: Business information (editable, validated), Google connection, Reply automation (all auto-reply settings), Subscription & invoices (Starter ₹999, Growth ₹2,499, Premium ₹4,999; monthly/annual), Reports and Notifications marked coming soon.
- Backend: business info endpoints, plans and subscription tables (no plan activates without verified payment), dashboard date/location filters, review filters. 26 tests pass.

## 0.4.0 (2026-12-16) Clickable preview
- Demo mode: "Explore the demo" on the login screen signs in as a sample client, employee or admin, using an in-app copy of the API with sample data (no server, no Google, no Claude calls; AI replies are canned samples).
- Web build of the app (react-native-web) and `npm run preview:web`, which produces a single self-contained preview.html.
- Tab bar icons (Ionicons); home refreshes when you return to it; back button on a client's review list.

## 0.3.0 (2026-12-16) Phase 3: Google connection
- Google OAuth 2.0 flow with signed, 10-minute state; consent in a secure browser tab; deep link back to the app.
- Access-token refresh 2 minutes before expiry; tokens encrypted at rest.
- Failure handling: 401 forces one refresh then marks "authorization expired"; 403 marks "permission revoked"; invalid refresh token marks "authorization expired"; none of these are retried automatically. 429/5xx retry with exponential backoff (3 tries), then "API error".
- Location picker: clients choose which locations DR.SEARCH manages; selections are re-checked against Google.
- Disconnect revokes the grant at Google and deletes the client's synced Google data.
- Admin: Google API approval readiness checklist (10 computed items) and recent account errors; API config adds consent-screen status and public policy URLs.
- Reviews stay on Business Profile API v4.9 (Google: no deprecation announced); v1alpha Reviews noted for later migration.
- 11 new tests (23 total).

## 0.2.0 (2026-12-16) DR.SEARCH brand system
- Official palette and design tokens (spacing, radius, shadow, type scale) in `mobile/src/lib/theme.ts`; see `docs/BRAND.md`.
- Deep Royal Blue navigation (headers, tab bar) with logo in the header; Electric Blue primary buttons; Orange highlights for negative reviews, approvals and errors; Gold ratings.
- New login screen with logo hero; status badges on reviews and clients; tinted notices; KPI tiles with accent bars.
- App icon, Android adaptive icon and splash screen from the official logo, with the Google "G" removed for Play Store compliance; light and dark themes.

## 0.1.0 (2026-12-16) Phase 1 and 2 foundation
- Backend API (Node.js, Express 5, TypeScript, PostgreSQL) with migrations.
- Roles: super admin, employee, client. Data isolation enforced in one place (`backend/src/auth/access.ts`).
- Admin: create and suspend clients, create employees, assign clients, platform stats, Google API config page data.
- Google Business Profile layer (`backend/src/google/`): mock provider (labelled sample data) and live provider on official endpoints, switched by `GBP_MODE`.
- Claude review replies with structured output, deterministic safety checks, approval queue, auto-publish rules, duplicate-reply prevention, AI usage tracking, audit log.
- OAuth tokens encrypted with AES-256-GCM.
- Android app (Expo SDK 58, Expo Router): login, client tabs (Home, Reviews, Posts, Services, Profile), staff tabs (Dashboard, Clients, Account), review approval, light and dark themes, pull to refresh.
- 12 backend tests covering isolation, permissions, reply workflow and encryption.
