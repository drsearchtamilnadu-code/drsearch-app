import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth, signToken, verifyPassword } from "../auth/auth.js";
import { HttpError } from "../lib/http.js";
import { onboardingState } from "../services/signup.js";

export const authRouter = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20 });

authRouter.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
  const { rows } = await query("SELECT * FROM users WHERE lower(email)=lower($1)", [email]);
  const u = rows[0];
  if (!u || u.status !== "active" || !(await verifyPassword(password, u.password_hash))) throw new HttpError(401, "Wrong email or password");
  const user = { id: u.id, role: u.role, organizationId: u.organization_id, clientId: u.client_id };
  res.json({ token: signToken(user), user: { id: u.id, email: u.email, fullName: u.full_name, role: u.role, clientId: u.client_id } });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const { rows } = await query("SELECT id, email, full_name, role, client_id, phone, (google_sub IS NOT NULL) AS google FROM users WHERE id=$1", [req.user!.id]);
  res.json({ ...rows[0], ...(await onboardingState(req.user!.id)) });
});
