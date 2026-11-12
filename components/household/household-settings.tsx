"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Check,
  Copy,
  Crown,
  DoorOpen,
  House,
  Pencil,
  RefreshCw,
  UserRound,
  Users,
  X,
} from "lucide-react";

import {
  dangerButtonClass,
  errorClass,
  inputClass,
  labelClass,
} from "@/components/auth/styles";
import type { Household, HouseholdMember, HouseholdRole } from "@/lib/auth/types";

type Props = {
  household: Household & { role: HouseholdRole };
  members: HouseholdMember[];
  me: { id: string; displayName: string };
};

async function api(method: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? "Something went wrong. Please try again.");
  }
  return res.status === 204 ? null : res.json();
}

const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

const smallButton =
  "inline-flex items-center gap-2 rounded-xl border border-[#d1dfcf] bg-white px-4 py-2.5 text-sm font-semibold text-[#45684b] transition hover:bg-[#f8fbf6] disabled:cursor-not-allowed disabled:opacity-60";
const smallPrimary =
  "inline-flex items-center gap-2 rounded-xl bg-[#477451] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#365e40] disabled:cursor-not-allowed disabled:opacity-60";

export function HouseholdSettings({ household, members, me }: Props) {
  const router = useRouter();
  const isOwner = household.role === "owner";

  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>, after?: () => void) {
    setError(null);
    setPending(key);
    try {
      await action();
      after?.();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(null);
    }
  }

  // ---- invite code ----
  const [copied, setCopied] = useState(false);
  const [confirmRegen, setConfirmRegen] = useState(false);
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(household.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Couldn't copy automatically — please copy the code by hand.");
    }
  };

  // ---- rename household ----
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(household.name);

  // ---- my display name ----
  const [editingMe, setEditingMe] = useState(false);
  const [meDraft, setMeDraft] = useState(me.displayName);

  // ---- members / leave ----
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const isLastMember = members.length <= 1;

  const leave = async () => {
    setError(null);
    setPending("leave");
    try {
      await api("POST", "/api/households/leave");
      // Full page load so no cached page still thinks we're in the household.
      window.location.assign("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPending(null);
    }
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-[#2f4936]">
          Household Settings
        </h1>
        <p className="mt-2 text-[#607465]">
          Invite roommates, manage members, and update your profile.
        </p>
      </header>

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        {/* Household + invite code */}
        <Section icon={<House size={21} />} title="Your household">
          <div className="space-y-6">
            <div className="space-y-2">
              <p className={labelClass}>Name</p>
              {editingName ? (
                <form
                  className="flex flex-col gap-3 sm:flex-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run("rename", () => api("PATCH", "/api/households/me", { name: nameDraft }), () =>
                      setEditingName(false),
                    );
                  }}
                >
                  <input
                    aria-label="Household name"
                    className={inputClass}
                    value={nameDraft}
                    maxLength={60}
                    onChange={(e) => setNameDraft(e.target.value)}
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button type="submit" className={smallPrimary} disabled={pending === "rename" || !nameDraft.trim()}>
                      <Check size={16} /> Save
                    </button>
                    <button
                      type="button"
                      className={smallButton}
                      onClick={() => {
                        setEditingName(false);
                        setNameDraft(household.name);
                      }}
                    >
                      <X size={16} /> Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f8faf6] px-4 py-3">
                  <p className="truncate font-semibold text-[#334739]">{household.name}</p>
                  {isOwner && (
                    <button type="button" className={smallButton} onClick={() => setEditingName(true)}>
                      <Pencil size={15} /> Rename
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className={labelClass}>Invite code</p>
              <div className="flex flex-col gap-3 rounded-2xl bg-[#eef5e9] p-5 sm:flex-row sm:items-center sm:justify-between">
                <p
                  className="font-mono text-2xl font-bold tracking-[0.25em] text-[#2f4936]"
                  aria-label={`Invite code ${household.inviteCode.split("").join(" ")}`}
                >
                  {formatCode(household.inviteCode)}
                </p>
                <button type="button" className={smallButton} onClick={copyCode}>
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? "Copied!" : "Copy code"}
                </button>
              </div>
              <p className="text-xs leading-5 text-[#8a9b8c]">
                Roommates enter this code after signing up to join {household.name}.
              </p>

              {isOwner &&
                (confirmRegen ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#efe2c4] bg-[#fffaf0] px-4 py-3 text-sm text-[#7a6230]">
                    The current code will stop working.
                    <button
                      type="button"
                      className={smallPrimary}
                      disabled={pending === "regen"}
                      onClick={() =>
                        run("regen", () => api("POST", "/api/households/invite-code"), () => setConfirmRegen(false))
                      }
                    >
                      {pending === "regen" ? "Generating…" : "Generate new code"}
                    </button>
                    <button type="button" className={smallButton} onClick={() => setConfirmRegen(false)}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 text-xs font-semibold text-[#6d8a72] hover:underline"
                    onClick={() => setConfirmRegen(true)}
                  >
                    <RefreshCw size={13} /> Generate a new code
                  </button>
                ))}
            </div>
          </div>
        </Section>

        {/* Members */}
        <Section icon={<Users size={21} />} title={`Members (${members.length})`}>
          <ul className="space-y-3">
            {members.map((m) => {
              const isMe = m.id === me.id;
              return (
                <li key={m.id} className="rounded-xl bg-[#f8faf6] p-4">
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#dcebd8] text-sm font-bold text-[#45674d]">
                      {m.displayName.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#334739]">
                        <span className="truncate">{m.displayName}</span>
                        {isMe && (
                          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#6d8a72]">
                            You
                          </span>
                        )}
                        {m.role === "owner" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#f6efe1] px-2 py-0.5 text-[11px] font-semibold text-[#a07a3c]">
                            <Crown size={11} /> Owner
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-[#8a9489]">{m.email}</p>
                    </div>
                    {isOwner && !isMe && confirmRemove !== m.id && (
                      <button
                        type="button"
                        className="rounded-lg px-2 py-1 text-xs font-semibold text-[#b5473a] hover:bg-[#fdf3f1]"
                        onClick={() => setConfirmRemove(m.id)}
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  {confirmRemove === m.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#edf0e9] pt-3 text-sm text-[#6c7c6f]">
                      Remove {m.displayName} from the household?
                      <button
                        type="button"
                        className={dangerButtonClass}
                        disabled={pending === `remove-${m.id}`}
                        onClick={() =>
                          run(`remove-${m.id}`, () => api("DELETE", `/api/households/members/${m.id}`), () =>
                            setConfirmRemove(null),
                          )
                        }
                      >
                        {pending === `remove-${m.id}` ? "Removing…" : "Remove"}
                      </button>
                      <button type="button" className={smallButton} onClick={() => setConfirmRemove(null)}>
                        Cancel
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>

        {/* My profile */}
        <Section icon={<UserRound size={21} />} title="Your profile">
          <div className="space-y-2">
            <p className={labelClass}>Display name</p>
            {editingMe ? (
              <form
                className="flex flex-col gap-3 sm:flex-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  run("profile", () => api("PATCH", "/api/profile", { displayName: meDraft }), () =>
                    setEditingMe(false),
                  );
                }}
              >
                <input
                  aria-label="Display name"
                  className={inputClass}
                  value={meDraft}
                  maxLength={50}
                  onChange={(e) => setMeDraft(e.target.value)}
                  autoFocus
                />
                <div className="flex gap-2">
                  <button type="submit" className={smallPrimary} disabled={pending === "profile" || !meDraft.trim()}>
                    <Check size={16} /> Save
                  </button>
                  <button
                    type="button"
                    className={smallButton}
                    onClick={() => {
                      setEditingMe(false);
                      setMeDraft(me.displayName);
                    }}
                  >
                    <X size={16} /> Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f8faf6] px-4 py-3">
                <p className="truncate font-semibold text-[#334739]">{me.displayName}</p>
                <button type="button" className={smallButton} onClick={() => setEditingMe(true)}>
                  <Pencil size={15} /> Edit
                </button>
              </div>
            )}
            <p className="text-xs text-[#8a9b8c]">This is how your roommates see you.</p>
          </div>
        </Section>

        {/* Leave */}
        <Section icon={<DoorOpen size={21} />} title="Leave household" tone="danger">
          <p className="text-sm leading-6 text-[#6c7c6f]">
            {isLastMember
              ? "You're the only member. Leaving will permanently delete this household and all of its chores, shopping items, and expenses."
              : isOwner
                ? "Ownership will pass to the longest-standing member. You can join or create another household afterwards."
                : "You can join or create another household afterwards."}
          </p>
          <div className="mt-5">
            {confirmLeave ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={dangerButtonClass}
                  disabled={pending === "leave"}
                  onClick={leave}
                >
                  {pending === "leave" ? "Leaving…" : isLastMember ? "Delete and leave" : "Yes, leave"}
                </button>
                <button type="button" className={smallButton} onClick={() => setConfirmLeave(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" className={dangerButtonClass} onClick={() => setConfirmLeave(true)}>
                <DoorOpen size={16} /> Leave household
              </button>
            )}
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  tone = "default",
  children,
}: {
  icon: ReactNode;
  title: string;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <span
          className={`inline-flex size-10 items-center justify-center rounded-xl ${
            tone === "danger" ? "bg-[#fdf1ef] text-[#b5473a]" : "bg-[#eaf1e7] text-[#56805e]"
          }`}
        >
          {icon}
        </span>
        <h2 className="text-lg font-bold text-[#2f4936]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

