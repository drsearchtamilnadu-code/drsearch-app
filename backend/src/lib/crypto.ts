import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";

function key(): Buffer {
  const raw = config.tokenEncryptionKey;
  const k = Buffer.from(raw, "base64");
  if (k.length === 32) return k;
  // Accept any long random secret (e.g. a host-generated value) by hashing it to 32 bytes.
  if (raw.length >= 32) return createHash("sha256").update(raw).digest();
  throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes base64, or a random string of 32+ characters");
}

/** AES-256-GCM. Output: base64(iv | tag | ciphertext). Used for Google OAuth tokens. */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}

export function decrypt(blob: string): string {
  const b = Buffer.from(blob, "base64");
  const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
