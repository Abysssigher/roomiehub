"use client";

import Link from "next/link";
import { useState } from "react";

import { createClient } from "@/lib/supabase/client";
import {
  errorClass,
  inputClass,
  labelClass,
  linkClass,
  primaryButtonClass,
} from "@/components/auth/styles";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleForgotPassword = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      // /auth/callback logs the user in, then forwards to the update page.
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/update-password`,
    });

    if (error) {
      setError(error.message);
    } else {
      setSuccess(true);
    }
    setIsLoading(false);
  };

  if (success) {
    return (
      <div className="space-y-5">
        <p className="rounded-xl bg-[#eef5e9] px-4 py-3 text-sm leading-6 text-[#45684b]">
          If an account exists for <strong>{email.trim()}</strong>, we&apos;ve
          sent a link to reset your password.
        </p>
        <p className="text-center text-sm text-[#6c7c6f]">
          <Link href="/auth/login" className={linkClass}>
            Back to log in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleForgotPassword} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@illinois.edu"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputClass}
        />
      </div>

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}

      <button type="submit" className={primaryButtonClass} disabled={isLoading}>
        {isLoading ? "Sending…" : "Send reset link"}
      </button>

      <p className="text-center text-sm text-[#6c7c6f]">
        Remembered it?{" "}
        <Link href="/auth/login" className={linkClass}>
          Log in
        </Link>
      </p>
    </form>
  );
}
