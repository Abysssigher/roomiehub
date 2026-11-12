"use client";

import Link from "next/link";
import { useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { GoogleButton } from "@/components/auth/google-button";
import {
  errorClass,
  inputClass,
  labelClass,
  linkClass,
  primaryButtonClass,
} from "@/components/auth/styles";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setError(
        error.message === "Invalid login credentials"
          ? "That email and password don't match. Please try again."
          : error.message,
      );
      setIsLoading(false);
      return;
    }

    // Full page load so no page cached while logged out is reused.
    // The (app) layout sends users without a household to /onboarding.
    window.location.assign("/dashboard");
  };

  return (
    <div className="space-y-5">
      <GoogleButton />

      <form onSubmit={handleLogin} className="space-y-5" noValidate={false}>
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

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className={labelClass}>
              Password
            </label>
            <Link
              href="/auth/forgot-password"
              className="text-xs font-medium text-[#6d8a72] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </div>

        {error && (
          <p role="alert" className={errorClass}>
            {error}
          </p>
        )}

        <button type="submit" className={primaryButtonClass} disabled={isLoading}>
          {isLoading ? "Logging in…" : "Log in"}
        </button>
      </form>

      <p className="text-center text-sm text-[#6c7c6f]">
        New to RoomieHub?{" "}
        <Link href="/auth/sign-up" className={linkClass}>
          Create an account
        </Link>
      </p>
    </div>
  );
}
