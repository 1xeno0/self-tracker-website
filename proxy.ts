import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authMode, authToken } from "./lib/auth-token";

export async function proxy(request: NextRequest) {
  const mode = authMode();
  if (mode === "open" || request.nextUrl.pathname === "/login") return NextResponse.next();
  const password = process.env.APP_PASSWORD;
  if (password && request.cookies.get(AUTH_COOKIE)?.value === (await authToken(password))) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
