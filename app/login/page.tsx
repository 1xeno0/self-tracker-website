import { connection } from "next/server";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { authMode } from "@/lib/auth-token";

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

// Reads the environment per request, so adding APP_PASSWORD needs no rebuild of this page.
async function Login() {
  await connection();
  if (authMode() !== "misconfigured") return <LoginForm />;
  return (
    <div className="empty">
      <h2>set a password first</h2>
      <p className="muted">
        This deployment has no APP_PASSWORD, so the tracker stays locked. Add APP_PASSWORD in the project&apos;s
        environment variables and redeploy.
      </p>
    </div>
  );
}
