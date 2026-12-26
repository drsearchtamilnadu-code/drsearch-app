import express from "express";
import helmet from "helmet";
import cors from "cors";
import { authRouter } from "./routes/auth.js";
import { adminRouter } from "./routes/admin.js";
import { clientsRouter, oauthCallbackRouter } from "./routes/clients.js";
import { errorHandler } from "./lib/http.js";
import { ClaudeClient, type AiClient } from "./ai/reviewReply.js";
import { ClaudeContent, type ContentAi } from "./ai/content.js";
import { contentRouter } from "./routes/content.js";
import { config } from "./config.js";
import { publicRouter } from "./routes/public.js";
import { payRouter, razorpayWebhookRouter } from "./routes/pay.js";
import { accountRouter } from "./routes/account.js";

export function createApp(ai: AiClient = new ClaudeClient(), content: ContentAi = new ClaudeContent()) {
  const app = express();
  app.set("trust proxy", 1); // behind the host's load balancer, so rate limits see real client IPs
  app.use(helmet());
  app.use(cors());
  app.use(razorpayWebhookRouter); // needs the raw body, so it comes before the JSON parser
  app.use(express.json({ limit: "200kb" }));
  app.get("/health", (_req, res) => res.json({ ok: true, gbpMode: config.gbpMode }));
  app.use(publicRouter);
  app.use(payRouter);
  app.use("/auth", authRouter);
  app.use("/admin", adminRouter);
  app.use(oauthCallbackRouter());
  app.use(clientsRouter(ai));
  app.use(contentRouter(content));
  app.use(accountRouter);
  app.use(errorHandler);
  return app;
}
