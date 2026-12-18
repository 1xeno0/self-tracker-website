// Shared by proxy.ts and server code; no Next.js request APIs here.

export const AUTH_COOKIE = "tracker_auth";

export type AuthMode = "open" | "password" | "misconfigured";

/**
 * "open" only for local use. A deployment (Vercel, or a real database) without
 * APP_PASSWORD fails closed instead of exposing the tracker.
 */
export function authMode(): AuthMode {
  if (process.env.APP_PASSWORD) return "password";
  return process.env.VERCEL || process.env.DATABASE_URL ? "misconfigured" : "open";
}

/** The cookie value that proves the password was entered. Changes when the password does. */
export async function authToken(password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`self-tracker:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
