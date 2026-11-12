"use client";

import { useState } from "react";

import { createClient } from "@/lib/supabase/client";
import {
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
} from "@/components/auth/styles";

export function UpdatePasswordForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleUpdate = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setIsLoading(true);
    setError(null);

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setError(error.message);
      setIsLoading(false);
      return;
    }

    window.location.assign("/dashboard");
  };

  return (
    <form onSubmit={handleUpdate} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="password" className={labelClass}>
          New password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          placeholder="At least 6 characters"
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
        {isLoading ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
