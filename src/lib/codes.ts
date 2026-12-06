import crypto from "crypto";

export function generateShortCode(prefix: string): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${ts}${rand}`;
}
