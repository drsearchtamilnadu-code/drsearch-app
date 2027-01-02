import express from "express";
import helmet from "helmet";
import cors from "cors";
import { authRouter } from "./routes/auth.js";
import { adminRouter } from "./routes/admin.js";
import { clientsRouter, oauthCallbackRouter } from "./routes/clients.js";
import { errorHandler } from "./lib/http.js";
import { aiHealth } from "./ai/errors.js";
import { ClaudeClient, type AiClient } from "./ai/reviewReply.js";
import { ClaudeContent, type ContentAi } from "./ai/content.js";
import { contentRouter } from "./routes/content.js";
import { config } from "./config.js";
import { paymentsHealth } from "./services/razorpay.js";
import { publicRouter } from "./routes/public.js";
import { payRouter, razorpayWebhookRouter } from "./routes/pay.js";
import { accountRouter } from "./routes/account.js";
import { playBillingRouter } from "./routes/playBilling.js";
import { googlePlayApi, type PlayApi } from "./services/playBilling.js";
import { googleSignInRouter } from "./routes/googleSignIn.js";
import { testLoginRouter } from "./routes/testLogin.js";
import { businessesRouter } from "./routes/businesses.js";
import type { RankApi } from "./google/ranking.js";
import { pushRouter } from "./routes/push.js";
import { expoPushApi, type PushApi } from "./services/push.js";
import { ClaudeReviewHelp, type ReviewHelpAi } from "./ai/reviewHelp.js";
import { publicReviewRouter, reviewPagesRouter } from "./routes/reviewPages.js";
import { verifyGoogleIdToken, type VerifyGoogle } from "./services/signup.js";

export interface AppDeps { play?: PlayApi; verifyGoogle?: VerifyGoogle; push?: PushApi; reviewHelp?: ReviewHelpAi; ranks?: RankApi }

export function createApp(ai: AiClient = new ClaudeClient(), content: ContentAi = new ClaudeContent(), deps: AppDeps = {}) {
  const app = express();
  app.set("trust proxy", 1); // behind the host's load balancer, so rate limits see real client IPs
  app.use(helmet());
  app.use(cors());
  app.use(razorpayWebhookRouter); // needs the raw body, so it comes before the JSON parser
  app.use(express.json({ limit: "200kb" }));
  app.get("/health", (_req, res) => res.json({ ok: true, gbpMode: config.gbpMode }));
  app.get("/health/ai", async (_req, res) => { res.json(await aiHealth()); });
  app.get("/health/payments", async (_req, res) => { res.json(await paymentsHealth()); });
  app.use(publicRouter);
  const reviewHelp = deps.reviewHelp ?? new ClaudeReviewHelp();
  app.use(publicReviewRouter(reviewHelp)); // customer pages opened from a QR code: no sign-in
  app.use(reviewPagesRouter(reviewHelp)); // guards its own paths
  app.use(playBillingRouter(deps.play ?? googlePlayApi())); // before payRouter: guards /pay/subscribe
  app.use(payRouter);
  app.use("/auth", googleSignInRouter(deps.verifyGoogle ?? verifyGoogleIdToken));
  app.use("/auth", authRouter);
  app.use("/auth", testLoginRouter); // 404 unless TEST_LOGINS=true (test server only)
  app.use(pushRouter(deps.push ?? expoPushApi)); // guards its own paths; before the routers that need sign-in for everything
  app.use(businessesRouter); // guards its own paths
  app.use("/admin", adminRouter);
  app.use(oauthCallbackRouter());
  app.use(clientsRouter(ai, deps.ranks));
  app.use(contentRouter(content));
  app.use(accountRouter);
  app.use(errorHandler);
  return app;
}
