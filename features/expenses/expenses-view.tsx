"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Check,
  Flag,
  HandCoins,
  Pencil,
  Plus,
  ReceiptText,
  Scale,
  Trash2,
  X,
} from "lucide-react";

import { errorClass, inputClass, labelClass } from "@/components/auth/styles";
import type { HouseholdMember } from "@/lib/auth/types";
import {
  formatCents,
  parseDollars,
  splitEvenly,
} from "@/features/expenses/money";
import type {
  Expense,
  MemberBalance,
  Settlement,
  SuggestedTransfer,
} from "@/features/expenses/types";

type Props = {
  meId: string;
  members: HouseholdMember[];
  expenses: Expense[];
  settlements: Settlement[];
  balances: MemberBalance[];
  suggestions: SuggestedTransfer[];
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

const smallButton =
  "inline-flex items-center gap-2 rounded-xl border border-[#d1dfcf] bg-white px-4 py-2.5 text-sm font-semibold text-[#45684b] transition hover:bg-[#f8fbf6] disabled:cursor-not-allowed disabled:opacity-60";
const smallPrimary =
  "inline-flex items-center gap-2 rounded-xl bg-[#477451] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#365e40] disabled:cursor-not-allowed disabled:opacity-60";
const iconButton =
  "inline-flex size-9 items-center justify-center rounded-lg text-[#7c8e80] transition hover:bg-[#eef3ea] hover:text-[#355b3e] disabled:opacity-50";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function ExpensesView({
  meId,
  members,
  expenses,
  settlements,
  balances,
  suggestions,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  // null = closed, "new" = add form, otherwise the id of the expense being edited
  const [formFor, setFormFor] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showPayment, setShowPayment] = useState(false);

  async function run(
    key: string,
    action: () => Promise<unknown>,
    after?: () => void,
  ) {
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

  const isMember = (id: string) => members.some((m) => m.id === id);
  const nameOf = (id: string) =>
    id === meId
      ? "You"
      : (members.find((m) => m.id === id)?.displayName ?? "Former member");

  const myNet = balances.find((b) => b.userId === meId)?.netCents ?? 0;
  const mySuggestions = suggestions.filter(
    (s) => s.fromUser === meId || s.toUser === meId,
  );
  const editing = expenses.find((e) => e.id === formFor);

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#2f4936]">
            Expenses
          </h1>
          <p className="mt-2 text-[#607465]">
            Split shared costs evenly and keep track of who owes whom.
          </p>
        </div>
        {formFor === null && (
          <button
            type="button"
            className={smallPrimary}
            onClick={() => setFormFor("new")}
          >
            <Plus size={17} /> Add expense
          </button>
        )}
      </header>

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}

      {formFor !== null && (
        <ExpenseForm
          key={formFor}
          meId={meId}
          members={members}
          initial={editing}
          pending={pending === "save"}
          onCancel={() => setFormFor(null)}
          onSubmit={(input) =>
            run(
              "save",
              () =>
                editing
                  ? api("PATCH", `/api/expenses/${editing.id}`, input)
                  : api("POST", "/api/expenses", input),
              () => setFormFor(null),
            )
          }
        />
      )}

      {/* Balances */}
      <div className="grid gap-6 xl:grid-cols-3">
        <section
          className={`rounded-2xl p-6 ${
            myNet > 0
              ? "bg-[#eaf0e5]"
              : myNet < 0
                ? "bg-[#fff0df]"
                : "bg-[#eef3ea]"
          }`}
        >
          <div className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-white/70 text-[#64856a]">
            <Scale size={24} />
          </div>
          <p className="text-sm font-medium text-[#718674]">Your balance</p>
          <p
            className={`mt-2 text-3xl font-bold tracking-tight ${
              myNet > 0
                ? "text-[#35563d]"
                : myNet < 0
                  ? "text-[#a8662a]"
                  : "text-[#2c3e31]"
            }`}
          >
            {myNet === 0 ? "$0.00" : formatCents(Math.abs(myNet))}
          </p>
          <p className="mt-2 text-sm text-[#718674]">
            {myNet > 0
              ? "Your housemates owe you"
              : myNet < 0
                ? "You owe your housemates"
                : "You're all settled up 🎉"}
          </p>

          {mySuggestions.length > 0 && (
            <div className="mt-6 space-y-2">
              {mySuggestions.map((s) => (
                <div
                  key={`${s.fromUser}-${s.toUser}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/70 p-3"
                >
                  <p className="text-sm text-[#405446]">
                    <span className="font-semibold">{nameOf(s.fromUser)}</span>
                    {s.fromUser === meId ? " pay " : " pays "}
                    <span className="font-semibold">
                      {nameOf(s.toUser)}
                    </span>{" "}
                    <span className="font-semibold">
                      {formatCents(s.amountCents)}
                    </span>
                  </p>
                  <button
                    type="button"
                    className="text-xs font-semibold text-[#477451] hover:underline disabled:opacity-60"
                    disabled={pending !== null}
                    onClick={() =>
                      run("settle", () =>
                        api("POST", "/api/settlements", {
                          fromUser: s.fromUser,
                          toUser: s.toUser,
                          amountCents: s.amountCents,
                        }),
                      )
                    }
                  >
                    Mark as paid
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <Section
          icon={<HandCoins size={21} />}
          title="Everyone"
          className="xl:col-span-2"
        >
          {balances.length === 0 ? (
            <Empty>No balances yet.</Empty>
          ) : (
            <ul className="space-y-2">
              {[...balances]
                .sort((a, b) => b.netCents - a.netCents)
                .map((b) => (
                  <li
                    key={b.userId}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#f8faf6] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#334739]">
                        {nameOf(b.userId)}
                      </p>
                      <p className="text-xs text-[#93a096]">
                        Paid {formatCents(b.paidCents)} · Share{" "}
                        {formatCents(b.owedCents)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                        b.netCents > 0
                          ? "bg-[#e9f2e6] text-[#4f7a56]"
                          : b.netCents < 0
                            ? "bg-[#fff0dc] text-[#a8662a]"
                            : "bg-[#eef1ec] text-[#7c8e80]"
                      }`}
                    >
                      {b.netCents > 0
                        ? `gets back ${formatCents(b.netCents)}`
                        : b.netCents < 0
                          ? `owes ${formatCents(-b.netCents)}`
                          : "settled"}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Expense list */}
        <Section
          icon={<ReceiptText size={21} />}
          title="Shared expenses"
          className="xl:col-span-2"
        >
          {expenses.length === 0 ? (
            <Empty>
              No expenses yet. Add the first one — groceries, rent, utilities…
            </Empty>
          ) : (
            <ul className="space-y-3">
              {expenses.map((e) => {
                const mine = e.shares.find((s) => s.userId === meId);
                const myShare = mine?.shareCents;
                const disputedBy = e.shares.filter((s) => s.disputedAt);
                // The payer resolves disputes by editing or deleting, so they don't dispute.
                const canDispute = mine !== undefined && meId !== e.paidBy;
                const canChange = meId === e.createdBy || meId === e.paidBy;
                // Mirrors EXPENSE_LOCKED in update_expense: re-saving would drop a former member.
                const locked =
                  !isMember(e.paidBy) ||
                  e.shares.some((s) => !isMember(s.userId));
                return (
                  <li key={e.id} className="rounded-xl bg-[#f8faf6] p-4">
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#334739]">
                          {e.description}
                        </p>
                        <p
                          className="mt-1 text-xs text-[#93a096]"
                          suppressHydrationWarning
                        >
                          {nameOf(e.paidBy)} paid ·{" "}
                          {dateFormat.format(new Date(e.createdAt))} · split{" "}
                          {e.shares.length} way
                          {e.shares.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-bold text-[#2c3e31]">
                          {formatCents(e.amountCents)}
                        </p>
                        <p className="mt-1 text-xs text-[#93a096]">
                          {myShare === undefined
                            ? "Not in split"
                            : `Your share ${formatCents(myShare)}`}
                        </p>
                      </div>
                    </div>

                    {disputedBy.length > 0 && (
                      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#fff0dc] px-3 py-1 text-xs font-semibold text-[#a8662a]">
                        <Flag size={12} />
                        Disputed by{" "}
                        {disputedBy.map((s) => nameOf(s.userId)).join(", ")}
                        {canChange && " — edit or delete to resolve"}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[#93a096]">
                        {e.shares
                          .map(
                            (s) =>
                              `${nameOf(s.userId)} ${formatCents(s.shareCents)}`,
                          )
                          .join(" · ")}
                      </p>
                      <div className="flex items-center gap-2">
                        {canDispute && (
                          <button
                            type="button"
                            className="text-xs font-semibold text-[#a8662a] hover:underline disabled:opacity-60"
                            disabled={pending === `dispute-${e.id}`}
                            onClick={() =>
                              run(`dispute-${e.id}`, () =>
                                api("PUT", `/api/expenses/${e.id}/dispute`, {
                                  disputed: !mine.disputedAt,
                                }),
                              )
                            }
                          >
                            {mine.disputedAt
                              ? "Withdraw dispute"
                              : "Dispute my share"}
                          </button>
                        )}
                        {canChange &&
                          (confirmDelete === e.id ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                className="text-xs font-semibold text-[#b5473a] hover:underline disabled:opacity-60"
                                disabled={pending === `delete-${e.id}`}
                                onClick={() =>
                                  run(
                                    `delete-${e.id}`,
                                    () =>
                                      api("DELETE", `/api/expenses/${e.id}`),
                                    () => setConfirmDelete(null),
                                  )
                                }
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                className="text-xs font-semibold text-[#7c8e80] hover:underline"
                                onClick={() => setConfirmDelete(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center">
                              {!locked && (
                                <button
                                  type="button"
                                  className={iconButton}
                                  aria-label={`Edit ${e.description}`}
                                  onClick={() => {
                                    setFormFor(e.id);
                                    window.scrollTo({
                                      top: 0,
                                      behavior: "smooth",
                                    });
                                  }}
                                >
                                  <Pencil size={15} />
                                </button>
                              )}
                              <button
                                type="button"
                                className={iconButton}
                                aria-label={`Delete ${e.description}`}
                                onClick={() => setConfirmDelete(e.id)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        {/* Payments */}
        <Section icon={<HandCoins size={21} />} title="Payments">
          {showPayment ? (
            <PaymentForm
              meId={meId}
              members={members}
              pending={pending === "payment"}
              onCancel={() => setShowPayment(false)}
              onSubmit={(input) =>
                run(
                  "payment",
                  () => api("POST", "/api/settlements", input),
                  () => setShowPayment(false),
                )
              }
            />
          ) : (
            <button
              type="button"
              className={`${smallButton} mb-4 w-full justify-center`}
              disabled={members.length < 2}
              onClick={() => setShowPayment(true)}
            >
              <Plus size={16} /> Record a payment
            </button>
          )}

          {settlements.length === 0 ? (
            <Empty>When someone pays a housemate back, record it here.</Empty>
          ) : (
            <ul className="mt-4 space-y-2">
              {settlements.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center gap-2 rounded-xl bg-[#f8faf6] px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1 text-sm text-[#334739]">
                      <span className="font-semibold">
                        {nameOf(s.fromUser)}
                      </span>
                      <ArrowRight size={13} className="text-[#93a096]" />
                      <span className="font-semibold">{nameOf(s.toUser)}</span>
                    </p>
                    <p
                      className="text-xs text-[#93a096]"
                      suppressHydrationWarning
                    >
                      {dateFormat.format(new Date(s.createdAt))}
                      {` · recorded by ${nameOf(s.createdBy)}`}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-[#2c3e31]">
                    {formatCents(s.amountCents)}
                  </span>
                  {(s.fromUser === meId || s.toUser === meId) && (
                    <button
                      type="button"
                      className={iconButton}
                      aria-label="Undo this payment (either person can)"
                      disabled={pending === `undo-${s.id}`}
                      onClick={() =>
                        run(`undo-${s.id}`, () =>
                          api("DELETE", `/api/settlements/${s.id}`),
                        )
                      }
                    >
                      <X size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}

function ExpenseForm({
  meId,
  members,
  initial,
  pending,
  onCancel,
  onSubmit,
}: {
  meId: string;
  members: HouseholdMember[];
  initial?: Expense;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (input: {
    description: string;
    amountCents: number;
    paidBy: string;
    participantIds: string[];
  }) => void;
}) {
  const memberIds = members.map((m) => m.id);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [amount, setAmount] = useState(
    initial ? (initial.amountCents / 100).toFixed(2) : "",
  );
  const [paidBy, setPaidBy] = useState(
    initial && memberIds.includes(initial.paidBy) ? initial.paidBy : meId,
  );
  const [participants, setParticipants] = useState<string[]>(
    initial
      ? initial.shares
          .map((s) => s.userId)
          .filter((id) => memberIds.includes(id))
      : memberIds,
  );

  const amountCents = parseDollars(amount);
  const preview = useMemo(
    () =>
      amountCents
        ? splitEvenly(amountCents, participants)
        : new Map<string, number>(),
    [amountCents, participants],
  );
  const valid =
    description.trim().length > 0 &&
    amountCents !== null &&
    participants.length > 0;

  const toggle = (id: string) =>
    setParticipants((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : [...p, id],
    );

  return (
    <Section
      icon={<ReceiptText size={21} />}
      title={initial ? "Edit expense" : "New expense"}
    >
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid)
            onSubmit({
              description: description.trim(),
              amountCents: amountCents!,
              paidBy,
              participantIds: participants,
            });
        }}
      >
        <div className="grid gap-4 md:grid-cols-3">
          <label className="space-y-2 md:col-span-2">
            <span className={labelClass}>What was it for?</span>
            <input
              className={inputClass}
              value={description}
              maxLength={100}
              placeholder="Groceries, internet bill…"
              onChange={(e) => setDescription(e.target.value)}
              autoFocus
            />
          </label>
          <label className="space-y-2">
            <span className={labelClass}>Amount (USD)</span>
            <input
              className={inputClass}
              value={amount}
              inputMode="decimal"
              placeholder="0.00"
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={amount !== "" && amountCents === null}
            />
            {amount !== "" && amountCents === null && (
              <span className="block text-xs text-[#a8402f]">
                Use a number like 12.50
              </span>
            )}
          </label>
        </div>

        <label className="block space-y-2 md:max-w-xs">
          <span className={labelClass}>Paid by</span>
          <select
            className={inputClass}
            value={paidBy}
            onChange={(e) => setPaidBy(e.target.value)}
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id === meId ? "Me" : m.displayName}
              </option>
            ))}
          </select>
        </label>

        <fieldset className="space-y-2">
          <legend className={labelClass}>Split evenly between</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((m) => {
              const checked = participants.includes(m.id);
              return (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                    checked
                      ? "border-[#b9d3b6] bg-[#f3f8f0]"
                      : "border-[#e7e9e1] bg-white"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      className="size-4 accent-[#477451]"
                      checked={checked}
                      onChange={() => toggle(m.id)}
                    />
                    <span className="font-medium text-[#334739]">
                      {m.id === meId ? "Me" : m.displayName}
                    </span>
                  </span>
                  {checked && preview.has(m.id) && (
                    <span className="text-xs font-semibold text-[#64886a]">
                      {formatCents(preview.get(m.id)!)}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          {participants.length === 0 && (
            <p className="text-xs text-[#a8402f]">Pick at least one person.</p>
          )}
        </fieldset>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            className={smallPrimary}
            disabled={!valid || pending}
          >
            <Check size={16} />{" "}
            {pending ? "Saving…" : initial ? "Save changes" : "Add expense"}
          </button>
          <button type="button" className={smallButton} onClick={onCancel}>
            <X size={16} /> Cancel
          </button>
        </div>
      </form>
    </Section>
  );
}

function PaymentForm({
  meId,
  members,
  pending,
  onCancel,
  onSubmit,
}: {
  meId: string;
  members: HouseholdMember[];
  pending: boolean;
  onCancel: () => void;
  onSubmit: (input: {
    fromUser: string;
    toUser: string;
    amountCents: number;
  }) => void;
}) {
  const others = members.filter((m) => m.id !== meId);
  const [direction, setDirection] = useState<"paid" | "received">("paid");
  const [other, setOther] = useState(others[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const amountCents = parseDollars(amount);
  const valid = other !== "" && amountCents !== null;

  return (
    <form
      className="mb-4 space-y-4 rounded-xl border border-[#e7e9e1] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSubmit(
          direction === "paid"
            ? { fromUser: meId, toUser: other, amountCents: amountCents! }
            : { fromUser: other, toUser: meId, amountCents: amountCents! },
        );
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        {(["paid", "received"] as const).map((d) => (
          <button
            key={d}
            type="button"
            className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
              direction === d
                ? "bg-[#477451] text-white"
                : "bg-[#f3f6f0] text-[#45684b]"
            }`}
            onClick={() => setDirection(d)}
          >
            {d === "paid" ? "I paid" : "I received"}
          </button>
        ))}
      </div>
      <label className="block space-y-2">
        <span className={labelClass}>
          {direction === "paid" ? "To" : "From"}
        </span>
        <select
          className={inputClass}
          value={other}
          onChange={(e) => setOther(e.target.value)}
        >
          {others.map((m) => (
            <option key={m.id} value={m.id}>
              {m.displayName}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-2">
        <span className={labelClass}>Amount (USD)</span>
        <input
          className={inputClass}
          value={amount}
          inputMode="decimal"
          placeholder="0.00"
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={smallPrimary}
          disabled={!valid || pending}
        >
          <Check size={16} /> {pending ? "Saving…" : "Record"}
        </button>
        <button type="button" className={smallButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Section({
  icon,
  title,
  className = "",
  children,
}: {
  icon: ReactNode;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm ${className}`}
    >
      <div className="mb-5 flex items-center gap-3">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-[#eaf1e7] text-[#56805e]">
          {icon}
        </span>
        <h2 className="text-lg font-bold text-[#2f4936]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-[#f8faf6] px-4 py-6 text-center text-sm text-[#93a096]">
      {children}
    </p>
  );
}
