import Link from "next/link";

import { AuthShell } from "@/components/auth/auth-shell";
import { linkClass } from "@/components/auth/styles";

// Only reached when email confirmation is turned ON in Supabase.
export default function Page() {
  return (
    <AuthShell
      title="Check your email"
      subtitle="We sent you a confirmation link. Open it to finish creating your account."
    >
      <p className="text-center text-sm text-[#6c7c6f]">
        Already confirmed?{" "}
        <Link href="/auth/login" className={linkClass}>
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
