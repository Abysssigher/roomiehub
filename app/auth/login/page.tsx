import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/login-form";

export default function Page() {
  return (
    <AuthShell title="Welcome back" subtitle="Log in to see what's happening at home.">
      <LoginForm />
    </AuthShell>
  );
}
