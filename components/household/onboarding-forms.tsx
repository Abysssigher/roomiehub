"use client";

import { useState } from "react";
import { House, KeyRound } from "lucide-react";

import {
  cardClass,
  errorClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/auth/styles";

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? "Something went wrong. Please try again.");
  }
  return res.json();
}

export function OnboardingForms() {
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [code, setCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const busy = creating || joining;

  // Full page load: membership changed, so drop the client router cache
  // (a cached "/dashboard → /onboarding" redirect would otherwise stick).
  const done = () => {
    window.location.assign("/dashboard");
  };

  const handleCreate = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await post("/api/households", { name });
      done();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err));
      setCreating(false);
    }
  };

  const handleJoin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      await post("/api/households/join", { inviteCode: code });
      done();
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : String(err));
      setJoining(false);
    }
  };

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <form onSubmit={handleCreate} className={`${cardClass} flex flex-col`}>
        <div className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-[#eaf1e7] text-[#56805e]">
          <House size={23} />
        </div>
        <h2 className="text-lg font-bold text-[#2f4936]">Create a household</h2>
        <p className="mt-1 text-sm leading-6 text-[#6c7c6f]">
          You&apos;ll get an invite code to share with your roommates.
        </p>

        <div className="mt-6 space-y-2">
          <label htmlFor="household-name" className={labelClass}>
            Household name
          </label>
          <input
            id="household-name"
            type="text"
            placeholder="e.g. 302 Green St"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
            className={inputClass}
          />
        </div>

        {createError && (
          <p role="alert" className={`${errorClass} mt-4`}>
            {createError}
          </p>
        )}

        <div className="mt-auto pt-6">
          <button type="submit" disabled={busy || !name.trim()} className={primaryButtonClass}>
            {creating ? "Creating…" : "Create household"}
          </button>
        </div>
      </form>

      <form onSubmit={handleJoin} className={`${cardClass} flex flex-col`}>
        <div className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-[#f6efe1] text-[#a07a3c]">
          <KeyRound size={23} />
        </div>
        <h2 className="text-lg font-bold text-[#2f4936]">Join with an invite code</h2>
        <p className="mt-1 text-sm leading-6 text-[#6c7c6f]">
          Ask a roommate for the code on their Household Settings page.
        </p>

        <div className="mt-6 space-y-2">
          <label htmlFor="invite-code" className={labelClass}>
            Invite code
          </label>
          <input
            id="invite-code"
            type="text"
            placeholder="ABCD-2345"
            required
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            disabled={busy}
            className={`${inputClass} font-mono tracking-[0.2em]`}
          />
        </div>

        {joinError && (
          <p role="alert" className={`${errorClass} mt-4`}>
            {joinError}
          </p>
        )}

        <div className="mt-auto pt-6">
          <button type="submit" disabled={busy || !code.trim()} className={secondaryButtonClass}>
            {joining ? "Joining…" : "Join household"}
          </button>
        </div>
      </form>
    </div>
  );
}
