import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole } from "../auth/auth.js";
import { audit } from "../lib/audit.js";
import { requirePlan } from "../services/signup.js";
import { addBusiness, listBusinesses, removeBusiness, switchBusiness } from "../services/businesses.js";

/**
 * A client's own businesses. Each has its own Google profile and its own plan.
 * Listing, switching and removing work without a plan, so nobody gets stuck on an unpaid business.
 */
export const businessesRouter = Router();
const client = [requireAuth, requireRole("client")];
const Id = z.string().uuid();

businessesRouter.get("/businesses", ...client, async (req, res) => { res.json(await listBusinesses(req.user!)); });

businessesRouter.post("/businesses", ...client, requirePlan, async (req, res) => {
  const b = z.object({ accountId: Id, locationName: z.string().min(1).max(200) }).parse(req.body);
  const id = await addBusiness(req.user!, b.accountId, b.locationName);
  await audit(req.user!.id, "business_added", "client", id, { location: b.locationName });
  res.status(201).json({ id });
});

businessesRouter.post("/businesses/:id/switch", ...client, async (req, res) => {
  await switchBusiness(req.user!, Id.parse(req.params.id));
  res.json({ ok: true });
});

businessesRouter.delete("/businesses/:id", ...client, async (req, res) => {
  const id = Id.parse(req.params.id);
  await removeBusiness(req.user!, id);
  await audit(req.user!.id, "business_removed", "client", id);
  res.json({ ok: true });
});
