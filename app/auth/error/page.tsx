import Link from "next/link";
import { Suspense } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { linkClass } from "@/components/auth/styles";

async function ErrorContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  return (
    <p className="rounded-xl bg-[#fdf1ef] px-4 py-3 text-sm text-[#a8402f]">
      {params?.error || "An unspecified error occurred."}
    </p>
  );
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <AuthShell title="Something went wrong">
      <div className="space-y-5">
        <Suspense>
          <ErrorContent searchParams={searchParams} />
        </Suspense>
        <p className="text-center text-sm text-[#6c7c6f]">
          <Link href="/auth/login" className={linkClass}>
            Back to log in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
