import { query } from "../db.js";

export async function audit(actorId: string | null, action: string, entity?: string, entityId?: string, details?: unknown) {
  await query("INSERT INTO audit_logs(actor_id, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5)",
    [actorId, action, entity ?? null, entityId ?? null, details ? JSON.stringify(details) : null]);
}
