import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import { query } from "../db.js";
import { HttpError } from "../lib/http.js";

export type Role = "super_admin" | "employee" | "client";
export interface AuthUser { id: string; role: Role; organizationId: string; clientId: string | null }

declare global {
  namespace Express { interface Request { user?: AuthUser } }
}

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const verifyPassword = (p: string, h: string) => bcrypt.compare(p, h);

export function signToken(u: AuthUser): string {
  return jwt.sign({ sub: u.id, role: u.role, org: u.organizationId, cid: u.clientId }, config.jwtSecret, { expiresIn: "12h" });
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return next(new HttpError(401, "Not signed in"));
  try {
    const p = jwt.verify(h.slice(7), config.jwtSecret) as jwt.JwtPayload;
    // Re-check status on every request so suspended users lose access immediately.
    const { rows } = await query("SELECT id, role, organization_id, client_id, status FROM users WHERE id=$1", [p.sub]);
    const u = rows[0];
    if (!u || u.status !== "active") return next(new HttpError(401, "Account inactive"));
    req.user = { id: u.id, role: u.role, organizationId: u.organization_id, clientId: u.client_id };
    next();
  } catch {
    next(new HttpError(401, "Session expired"));
  }
}

export const requireRole = (...roles: Role[]) => (req: Request, _res: Response, next: NextFunction) =>
  req.user && roles.includes(req.user.role) ? next() : next(new HttpError(403, "Not allowed"));
