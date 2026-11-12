import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/sign-up-form";

export default function Page() {
  return (
    <AuthShell
      title="Create your account"
      subtitle="Then create a household or join your roommates with an invite code."
    >
      <SignUpForm />
    </AuthShell>
  );
}
