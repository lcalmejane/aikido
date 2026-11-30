// Session handling.
export const SESSION_TIMEOUT_MIN = Number(process.env.SESSION_TIMEOUT_MIN ?? 30);
export function isExpired(startedAt: number, now = Date.now()): boolean {
  return now - startedAt > SESSION_TIMEOUT_MIN * 60_000; // session timeout
}
