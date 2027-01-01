# Moving the real app to real Google data

Release of 1 January 2027: the test version (new design, Get reviews, review rules, Google connection) goes to `main`.
The quick test logins stay switched off on the live server (`TEST_LOGINS` is never set there, so `/auth/test-login` answers 404) and the live app never shows the TEST APP box.

## Safety built into this release
- The live server marks its database as production at start. A test server (`APP_ENV=staging` or `TEST_LOGINS=true`) refuses to start on that database.
- With `GBP_MODE=live`, posts and replies on sample (`[MOCK]`) locations are never sent to Google: the scheduler skips them, and publishing them by hand answers 409.
- A client's sample data is deleted on their first real Google connection (existing behaviour in `importAccounts`).
- If Google stops a connection ("Access blocked", closed page), the app explains it and offers WhatsApp help. The plan stays active.

## Order for the live server (Render → drsearch-app → Environment)
Do these in order, and save once at the end so the server restarts one time.
1. Google Cloud → Credentials: add `https://drsearch-app.onrender.com/google/oauth/callback` to the web OAuth client's authorised redirect URIs (or create a client for it).
2. Set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` (owner types it) and `GOOGLE_OAUTH_REDIRECT_URL=https://drsearch-app.onrender.com/google/oauth/callback`.
3. Set `ANTHROPIC_API_KEY` (owner types it) for AI replies, posts and review help.
4. Razorpay live keys once Razorpay has approved live payments: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
5. Last: `GBP_MODE=live`. Then save.

Never set `TEST_LOGINS` or `TEST_LOGIN_CODE` on the live server.
