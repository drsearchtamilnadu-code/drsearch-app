import { query } from "../db.js";
import { HttpError } from "../lib/http.js";
import type { AuthUser } from "./auth.js";

/**
 * Central data-isolation rule:
 *  - super_admin: every client in their organization
 *  - employee: only clients assigned to them
 *  - client: only their own client record
 */
export async function accessibleClientIds(u: AuthUser): Promise<string[]> {
  if (u.role === "client") return u.clientId ? [u.clientId] : [];
  if (u.role === "employee") {
    const { rows } = await query("SELECT client_id FROM client_assignments WHERE employee_id=$1", [u.id]);
    return rows.map((r) => r.client_id);
  }
  const { rows } = await query("SELECT id FROM clients WHERE organization_id=$1", [u.organizationId]);
  return rows.map((r) => r.id);
}

export async function assertClientAccess(u: AuthUser, clientId: string) {
  const ids = await accessibleClientIds(u);
  if (!ids.includes(clientId)) throw new HttpError(404, "Not found");
}

export async function clientIdForLocation(locationId: string): Promise<string> {
  const { rows } = await query("SELECT client_id FROM business_locations WHERE id=$1", [locationId]);
  if (!rows[0]) throw new HttpError(404, "Not found");
  return rows[0].client_id;
}

export async function clientIdForReview(reviewId: string): Promise<string> {
  const { rows } = await query(
    "SELECT l.client_id FROM business_reviews r JOIN business_locations l ON l.id=r.location_id WHERE r.id=$1", [reviewId]);
  if (!rows[0]) throw new HttpError(404, "Not found");
  return rows[0].client_id;
}
