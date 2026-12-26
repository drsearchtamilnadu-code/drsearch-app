import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { signToken } from "../auth/auth.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { findOrCreateGoogleUser, onboardingState, type VerifyGoogle } from "../services/signup.js";

/** POST /auth/google { idToken }: sign in with Google. A new person gets a client account straight away. */
export function googleSignInRouter(verify: VerifyGoogle) {
  const r = Router();
  r.post("/google", rateLimit({ windowMs: 15 * 60_000, limit: 30 }), async (req, res) => {
    const { idToken } = z.object({ idToken: z.string().min(20).max(5000) }).parse(req.body);
    const g = await verify(idToken);
    const { user: u, created } = await findOrCreateGoogleUser(g);
    if (u.status !== "active") throw new HttpError(403, "This account is suspended. Please contact DR.SEARCH.");
    if (created) await audit(u.id, "client_signed_up", "client", u.client_id, { via: "google" });
    const user = { id: u.id, role: u.role, organizationId: u.organization_id, clientId: u.client_id };
    res.json({
      token: signToken(user), created,
      user: { id: u.id, email: u.email, fullName: u.full_name, role: u.role, clientId: u.client_id, phone: u.phone, google: true, ...(await onboardingState(u.id)) },
    });
  });
  return r;
}
