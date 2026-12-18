import { cookies } from "next/headers";
import { AUTH_COOKIE, authMode, authToken } from "./auth-token";

/**
 * Locally without APP_PASSWORD the tracker is open. Otherwise every data read
 * and every action needs the cookie set by the login form; a deployment with
 * no password refuses everything.
 */
export async function requireAuth(): Promise<void> {
  const mode = authMode();
  if (mode === "open") return;
  const password = process.env.APP_PASSWORD;
  if (!password) throw new Error("APP_PASSWORD is not set");
  const cookie = (await cookies()).get(AUTH_COOKIE)?.value;
  if (cookie !== (await authToken(password))) throw new Error("Not signed in");
}
