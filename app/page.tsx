import { redirect } from "next/navigation";

// proxy.ts already sends "/" to /dashboard or /auth/login; this is a fallback.
export default function Home() {
  redirect("/dashboard");
}
