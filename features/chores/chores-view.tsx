"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type SubmitEvent,
  type ReactNode,
} from "react";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import {
  errorClass,
  inputClass,
  labelClass,
  secondaryButtonClass,
  dangerButtonClass,
} from "@/components/auth/styles";
import type { HouseholdMember } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/client";
import type { Chore } from "@/features/chores/queries";

type Filter = "all" | "pending" | "completed" | "mine";
type ChorePatch = Partial<Pick<Chore, "status" | "title" | "assigned_to" | "due_date">>;
type ExitPhase = { filter: Filter; phase: "hold" | "exit" };
type UndoToast = {
  id: string;
  title: string;
  message: string;
  restore: ChorePatch;
};
type FormValues = { title: string; assignedTo: string; dueDate: string };
const emptyForm: FormValues = { title: "", assignedTo: "", dueDate: "" };

function userMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("row-level security") || message.includes("chores_assigned")) {
    return "You can only assign chores to current members of your household.";
  }
  if (message.includes("permission denied")) {
    return "This action is not permitted. Refresh the page and try again.";
  }
  if (message.includes("check constraint")) {
    return "Please enter a title between 1 and 100 characters and a valid due date.";
  }
  return message || "Something went wrong. Please try again.";
}

// The database stores DATE without a timezone. Parse it as local calendar time.
function formatDue(date: string | null): string {
  if (!date) return "No due date";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

export function ChoresView({
  meId,
  members,
  chores,
  today,
}: {
  meId: string;
  members: HouseholdMember[];
  chores: Chore[];
  today: string;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [formFor, setFormFor] = useState<string | null>(null);
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Optimistic values keep a successfully updated row visible during its exit animation,
  // even if router.refresh() returns a newer (or temporarily older) server snapshot.
  const [overrides, setOverrides] = useState<Record<string, ChorePatch>>({});
  const [exits, setExits] = useState<Record<string, ExitPhase>>({});
  // Keep the original row order while an item is holding/fading out.
  // Refreshed server data may reorder Pending ahead of Completed.
  const [pinnedOrder, setPinnedOrder] = useState<{ filter: Filter; ids: string[] } | null>(null);
  const [toast, setToast] = useState<UndoToast | null>(null);
  const [pulse, setPulse] = useState<"pending" | "completed" | null>(null);
  const exitVersions = useRef<Record<string, number>>({});
  const overrideVersions = useRef<Record<string, number>>({});
  const scheduledTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // Clear overrides once the refreshed server row contains the same values.
  // A small asynchronous step avoids updating React state synchronously in an effect.
  useEffect(() => {
    const timer = setTimeout(() => {
      setOverrides((current) => {
        let changed = false;
        const next = { ...current };
        const serverRows = new Map(chores.map((chore) => [chore.id, chore]));
        for (const [id, patch] of Object.entries(current)) {
          const serverRow = serverRows.get(id);
          if (!serverRow || Object.entries(patch).every(([key, value]) =>
            serverRow[key as keyof Chore] === value
          )) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [chores]);

  // Safety net: a stale server snapshot must not keep an override forever.
  // Wait until the 1.4-second exit animation is finished before dropping it.
  function invalidateOverrideCleanup(id: string) {
    overrideVersions.current[id] = (overrideVersions.current[id] ?? 0) + 1;
  }

  function scheduleOverrideCleanup(id: string) {
    invalidateOverrideCleanup(id);
    const version = overrideVersions.current[id];
    const timer = setTimeout(() => {
      if (overrideVersions.current[id] !== version) return;
      setOverrides((current) => {
        if (!(id in current)) return current;
        const next = { ...current };
        delete next[id];
        return next;
      });
      router.refresh();
    }, 2200);
    scheduledTimers.current.push(timer);
  }

  const displayChores = useMemo(
    () => chores.map((chore) => ({ ...chore, ...overrides[chore.id] })),
    [chores, overrides]
  );

  const memberName = (id: string | null): string => {
    if (!id) return "Unassigned";
    if (id === meId) return "You";
    return members.find((member) => member.id === id)?.displayName ?? "Former member";
  };

  const counts = useMemo(() => ({
    total: displayChores.length,
    pending: displayChores.filter((chore) => chore.status === "pending").length,
    completed: displayChores.filter((chore) => chore.status === "completed").length,
    overdue: displayChores.filter((chore) => chore.status === "pending" && chore.due_date !== null && chore.due_date < today).length,
  }), [displayChores, today]);

  const matchesFilter = (chore: Chore, selected: Filter): boolean => {
    if (selected === "mine") return chore.assigned_to === meId;
    if (selected === "all") return true;
    return chore.status === selected;
  };

  const visible = displayChores.filter((chore) =>
    matchesFilter(chore, filter) || exits[chore.id]?.filter === filter
  );

  // Freeze the visible order only while a row is leaving this filter.
  // New chores not in the snapshot are appended without moving existing rows.
  const hasActiveExit = Object.values(exits).some((exit) => exit.filter === filter);
  if (hasActiveExit && pinnedOrder?.filter === filter) {
    const positions = new Map(pinnedOrder.ids.map((id, index) => [id, index]));
    visible.sort((a, b) =>
      (positions.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
      (positions.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    );
  }

  function pinVisibleOrder() {
    // Preserve an earlier snapshot if another row is still animating out.
    if (!Object.values(exits).some((exit) => exit.filter === filter)) {
      setPinnedOrder({ filter, ids: visible.map((chore) => chore.id) });
    }
  }

  // Keep the row for 1.05s, then fade/collapse it over 350ms.
  // A newer update/Undo invalidates its old timers, preventing a stale removal.
  function cancelExit(id: string) {
    exitVersions.current[id] = (exitVersions.current[id] ?? 0) + 1;
    setExits((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function scheduleExit(id: string, selected: Filter, notification: UndoToast) {
    const version = (exitVersions.current[id] ?? 0) + 1;
    exitVersions.current[id] = version;
    setExits((current) => ({ ...current, [id]: { filter: selected, phase: "hold" } }));

    const fadeTimer = setTimeout(() => {
      if (exitVersions.current[id] !== version) return;
      setExits((current) => ({ ...current, [id]: { filter: selected, phase: "exit" } }));
      setToast(notification);
    }, 1050);
    const finishTimer = setTimeout(() => {
      if (exitVersions.current[id] !== version) return;
      setExits((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }, 1400);
    scheduledTimers.current.push(fadeTimer, finishTimer);
  }

  function showPulse(which: "pending" | "completed") {
    setPulse(null);
    // Schedule to restart the animation even if the same card changes twice.
    const pulseTimer = setTimeout(() => setPulse(which), 0);
    scheduledTimers.current.push(pulseTimer);
  }

  useEffect(() => {
    const timers = scheduledTimers.current;
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (pulse === null) return;
    const timer = setTimeout(() => setPulse(null), 700);
    return () => clearTimeout(timer);
  }, [pulse]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  function applyChange(
    original: Chore,
    patch: ChorePatch,
    undoPatch: ChorePatch,
    message: string,
  ) {
    const updated: Chore = { ...original, ...patch };
    setOverrides((current) => ({ ...current, [original.id]: { ...current[original.id], ...patch } }));
    scheduleOverrideCleanup(original.id);
    cancelExit(original.id);
    const notification = { id: original.id, title: original.title, message, restore: undoPatch };
    if (matchesFilter(original, filter) && !matchesFilter(updated, filter)) {
      pinVisibleOrder();
      scheduleExit(original.id, filter, notification);
    } else {
      setToast(notification);
    }
  }

  async function undoLastChange() {
    if (!toast || pending !== null) return;
    const previous = toast;
    invalidateOverrideCleanup(previous.id);
    setToast(null);
    setPending(previous.id);
    setError(null);
    try {
      const { data, error: dbError } = await createClient()
        .from("chores")
        .update(previous.restore)
        .eq("id", previous.id)
        .select("id");
      if (dbError) throw dbError;
      if (!data?.length) throw new Error("Chore is no longer accessible.");
      cancelExit(previous.id);
      setOverrides((current) => ({
        ...current,
        [previous.id]: { ...current[previous.id], ...previous.restore },
      }));
      scheduleOverrideCleanup(previous.id);
      if (previous.restore.status) showPulse(previous.restore.status);
      setNotice(`Undid change to “${previous.title}”.`);
      router.refresh();
    } catch (err) {
      setError(userMessage(err));
      setOverrides((current) => {
        const next = { ...current };
        delete next[previous.id];
        return next;
      });
      router.refresh();
    } finally {
      setPending(null);
    }
  }

  function closeForm() {
    if (pending !== null) return;

    setFormFor(null);
    setError(null);
  }

  useEffect(() => {
    if (formFor === null) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && pending === null) {
        setFormFor(null);
        setError(null);
      }
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [formFor, pending]);

  function openNew() {
    setError(null);
    setNotice(null);
    setForm(emptyForm);
    setFormFor("new");
  }

  function openEdit(chore: Chore) {
    setError(null);
    setNotice(null);
    setForm({
      title: chore.title,
      assignedTo: chore.assigned_to ?? "",
      dueDate: chore.due_date ?? "",
    });
    setFormFor(chore.id);
  }

  async function run(key: string, action: () => Promise<void>, success: string) {
    setPending(key);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(success || null);
      router.refresh();
    } catch (err) {
      setError(userMessage(err));
    } finally {
      setPending(null);
    }
  }

  function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const title = form.title.trim();
    if (!title || title.length > 100) {
      setError("Chore name must be between 1 and 100 characters.");
      return;
    }
    if (form.assignedTo && !members.some((member) => member.id === form.assignedTo)) {
      setError("Please select a current housemate.");
      return;
    }
    const values = {
      title,
      assigned_to: form.assignedTo || null,
      due_date: form.dueDate || null,
    };
    const editingId = formFor;
    void run("save", async () => {
      const supabase = createClient();
      if (editingId === "new") {
        const { data, error } = await supabase.from("chores").insert(values).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("Could not create chore.");
      } else if (editingId) {
        const { data, error } = await supabase.from("chores").update(values).eq("id", editingId).select("id");
        if (error) throw error;
        if (!data?.length) throw new Error("Chore not found or no longer accessible.");
        const original = displayChores.find((item) => item.id === editingId);
        if (original && original.assigned_to !== values.assigned_to &&
            filter === "mine" && original.assigned_to === meId && values.assigned_to !== meId) {
          applyChange(original, values, {
            title: original.title,
            assigned_to: original.assigned_to,
            due_date: original.due_date,
          }, `“${original.title}” was reassigned.`);
        }
      }
      setFormFor(null);
      setForm(emptyForm);
    }, editingId === "new" ? "Chore added." : "Chore updated.");
  }

  function toggle(chore: Chore) {
    if (pending) return;
    const next = chore.status === "pending" ? "completed" : "pending";

    // Immediate visual feedback; roll back if Supabase rejects the update.
    invalidateOverrideCleanup(chore.id);
    cancelExit(chore.id);

    // Retain the row in its current filter before the optimistic status change.
    // The existing success path will start the hold/fade animation;
    // the error path cancels this temporary exit state.
    const preview: Chore = { ...chore, status: next };
    if (matchesFilter(chore, filter) && !matchesFilter(preview, filter)) {
      pinVisibleOrder();
      setExits((current) => ({
        ...current,
        [chore.id]: { filter, phase: "hold" },
      }));
    }

    setOverrides((current) => ({
      ...current,
      [chore.id]: { ...current[chore.id], status: next },
    }));
    setPending(chore.id);
    setError(null);
    setNotice(null);
    setToast(null);

    void (async () => {
      try {
        const { data, error: dbError } = await createClient()
          .from("chores")
          .update({ status: next })
          .eq("id", chore.id)
          .select("id");
        if (dbError) throw dbError;
        if (!data?.length) throw new Error("Chore not found or no longer accessible.");
        applyChange(
          chore,
          { status: next },
          { status: chore.status },
          `“${chore.title}” marked as ${next === "completed" ? "completed" : "pending"}.`,
        );
        showPulse(next);
        router.refresh();
      } catch (err) {
        invalidateOverrideCleanup(chore.id);
        cancelExit(chore.id);
        setOverrides((current) => {
          const next = { ...current };
          delete next[chore.id];
          return next;
        });
        setError(userMessage(err));
        router.refresh();
      } finally {
        setPending(null);
      }
    })();
  }

  function deleteChore(id: string) {
    if (pending) return;
    void run(id, async () => {
      const { data, error } = await createClient()
        .from("chores").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Chore not found or no longer accessible.");
      setConfirmDelete(null);
      invalidateOverrideCleanup(id);
      setOverrides((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      cancelExit(id);
      setToast(null);
    }, "Chore deleted.");
  }

  return (
    <div className="flex w-full flex-col gap-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#2f4936]">
            Household Chores
          </h1>
          <p className="mt-2 text-sm text-[#607465]">
            Keep your shared home tidy, one task at a time.
          </p>
        </div>

        <button
          type="button"
          className="inline-flex w-fit shrink-0 items-center justify-center gap-2 rounded-xl bg-[#477451] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#365e40] disabled:opacity-60"
          onClick={openNew}
          disabled={pending !== null}
        >
          <Plus size={17} />
          Add chore
        </button>
      </header>


      <section
        className="grid w-full grid-cols-1 gap-5 md:grid-cols-3"
        aria-label="Chore summary"
      >
          <Stat
            label="All chores"
            count={counts.total}
            icon={<ClipboardList size={25} />}
            color="bg-[#eaf1e7] text-[#56805e]"
            detail="Total household tasks"
          />

          <Stat
            label="Pending"
            count={counts.pending}
            highlight={pulse === "pending"}
            icon={<Clock3 size={25} />}
            color="bg-[#fff0df] text-[#bd874d]"
            detail={
              counts.overdue
                ? `${counts.overdue} overdue`
                : "Tasks still to do"
            }
          />

          <Stat
            label="Completed"
            count={counts.completed}
            highlight={pulse === "completed"}
            icon={<CheckCircle2 size={25} />}
            color="bg-[#eaf1e7] text-[#56805e]"
            detail="Tasks finished"
          />
      </section>

      {error && formFor === null && (
        <div className={errorClass} role="alert">
          {error}
        </div>
      )}
      {notice && <div className="rounded-xl bg-[#eaf1e7] px-4 py-3 text-sm text-[#355b3e]" role="status">{notice}</div>}
      
      {formFor !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#17291c]/45 p-4 backdrop-blur-[2px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeForm();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="chore-dialog-title"
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#edf0e9] bg-white p-6 shadow-2xl sm:p-8"
          >
            <div className="mb-6 flex items-center justify-between gap-3">
              <div>
                <h2
                  id="chore-dialog-title"
                  className="text-xl font-bold text-[#2f4936]"
                >
                  {formFor === "new" ? "Add a chore" : "Edit chore"}
                </h2>

                <p className="mt-1 text-sm text-[#7b8c7e]">
                  Keep everyone on the same page.
                </p>
              </div>

              <button
                type="button"
                aria-label="Close form"
                className="rounded-full p-2 text-[#607465] hover:bg-[#f1f5ef]"
                onClick={closeForm}
                disabled={pending !== null}
              >
                <X size={21} />
              </button>
            </div>

            {error && (
              <div className={`${errorClass} mb-5`} role="alert">
                {error}
              </div>
            )}

            <form onSubmit={save} className="space-y-5">
              <div>
                <label className={labelClass} htmlFor="chore-title">
                  Chore name *
                </label>

                <input
                  id="chore-title"
                  autoFocus
                  className={`${inputClass} mt-2`}
                  maxLength={100}
                  required
                  placeholder="e.g. Clean the kitchen"
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      title: e.target.value,
                    }))
                  }
                  disabled={pending !== null}
                />
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label
                    className={labelClass}
                    htmlFor="chore-assignee"
                  >
                    Assign to
                  </label>

                  <select
                    id="chore-assignee"
                    className={`${inputClass} mt-2`}
                    value={form.assignedTo}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        assignedTo: e.target.value,
                      }))
                    }
                    disabled={pending !== null}
                  >
                    <option value="">Unassigned</option>

                    {members.map((member) => (
                      <option
                        value={member.id}
                        key={member.id}
                      >
                        {member.id === meId
                          ? `${member.displayName} (You)`
                          : member.displayName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    className={labelClass}
                    htmlFor="chore-due"
                  >
                    Due date
                  </label>

                  <input
                    id="chore-due"
                    type="date"
                    className={`${inputClass} mt-2`}
                    value={form.dueDate}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        dueDate: e.target.value,
                      }))
                    }
                    disabled={pending !== null}
                  />
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-3 border-t border-[#edf0e9] pt-5">
                <button
                  type="button"
                  className="inline-flex items-center justify-center rounded-xl border border-[#d1dfcf] bg-white px-4 py-2.5 text-sm font-semibold text-[#45684b] hover:bg-[#f8fbf6]"
                  onClick={closeForm}
                  disabled={pending !== null}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center rounded-xl bg-[#477451] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#365e40] disabled:opacity-60"
                  disabled={pending !== null}
                >
                  {pending === "save"
                    ? "Saving…"
                    : formFor === "new"
                      ? "Add chore"
                      : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <section className="rounded-2xl border border-[#edf0e9] bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#2f4936]">Chore list</h2>
            <p className="mt-1 text-sm text-[#7b8c7e]">{visible.length} {visible.length === 1 ? "task" : "tasks"} shown</p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter chores">
            {(["all", "pending", "completed", "mine"] as Filter[]).map((value) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-xl px-3 py-2 text-sm font-semibold capitalize transition ${filter === value ? "bg-[#477451] text-white" : "bg-[#f5f7f2] text-[#607465] hover:bg-[#eaf1e7]"}`}>{value === "mine" ? "Assigned to me" : value}</button>
            ))}
          </div>
        </div>
        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#dce6d8] p-12 text-center">
            <ClipboardList size={32} className="mx-auto text-[#9db59e]" />
            <p className="mt-3 font-semibold text-[#3d5843]">{chores.length === 0 ? "No chores yet" : "No chores match this filter"}</p>
            <p className="mt-1 text-sm text-[#7b8c7e]">{chores.length === 0 ? "Add your first chore to get organized." : "Try a different filter to see more tasks."}</p>
            {chores.length === 0 && <button type="button" className="mt-5 text-sm font-semibold text-[#477451] underline" onClick={openNew}>Add a chore</button>}
          </div>
        ) : (
          <ul className="divide-y divide-[#eef1ea]">
            {visible.map((chore) => (
              <li
                key={chore.id}
                className={`grid min-w-0 transition-[grid-template-rows,opacity,transform] duration-[350ms] ease-in-out motion-reduce:transition-none ${
                  exits[chore.id]?.phase === "exit" && exits[chore.id]?.filter === filter
                    ? "grid-rows-[0fr] -translate-y-2 opacity-0"
                    : "grid-rows-[1fr] translate-y-0 opacity-100"
                }`}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="flex items-start gap-3 py-4">
                  <button
                    type="button"
                    aria-label={`${chore.status === "pending" ? "Mark as done" : "Reopen"}: ${chore.title}`}
                    title={chore.status === "pending" ? "Mark as done" : "Reopen chore"}
                    aria-pressed={chore.status === "completed"}
                    onClick={() => toggle(chore)}
                    disabled={pending !== null}
                    className={`group mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#477451] disabled:opacity-50 ${chore.status === "completed" ? "text-[#477451] hover:text-[#365e40]" : "text-[#779780] hover:text-[#477451]"}`}
                  >
                    {chore.status === "completed" ? (
                      <span className="flex size-6 items-center justify-center rounded-full bg-[#477451] text-white transition group-hover:bg-[#365e40]">
                        <Check size={15} strokeWidth={3} />
                      </span>
                    ) : (
                      <span className="relative flex size-6 items-center justify-center rounded-full border-2 border-current transition group-hover:border-[#477451] group-hover:bg-[#eaf1e7]">
                        <Check size={14} strokeWidth={2.5} className="text-[#477451] opacity-0 transition-opacity group-hover:opacity-50 group-focus-visible:opacity-50" />
                      </span>
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={`break-words font-semibold ${chore.status === "completed" ? "text-[#94a498] line-through" : "text-[#2f4936]"}`}>{chore.title}</p>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${chore.status === "completed" ? "bg-[#eaf1e7] text-[#56805e]" : "bg-[#fff0df] text-[#a8753c]"}`}>{chore.status === "completed" ? (exits[chore.id]?.phase === "hold" ? "Completed just now" : "Completed") : "Pending"}</span>
                      {chore.status === "pending" && chore.due_date && chore.due_date < today && <span className="rounded-full bg-[#fdf1ef] px-2.5 py-1 text-xs font-semibold text-[#a8402f]">Overdue</span>}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#78897a]">
                      <span>Assigned to {memberName(chore.assigned_to)}</span>
                      <span className="inline-flex items-center gap-1"><CalendarDays size={14} />{formatDue(chore.due_date)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button type="button" aria-label={`Edit ${chore.title}`} title="Edit chore" onClick={() => openEdit(chore)} disabled={pending !== null} className="rounded-lg p-2 text-[#719075] hover:bg-[#eef3ea] disabled:opacity-50"><Pencil size={18} /></button>
                    <button type="button" aria-label={`Delete ${chore.title}`} title="Delete chore" onClick={() => { setConfirmDelete(chore.id); setError(null); }} disabled={pending !== null} className="rounded-lg p-2 text-[#c16d5e] hover:bg-[#fdf1ef] disabled:opacity-50"><Trash2 size={18} /></button>
                  </div>
                </div>
                  {confirmDelete === chore.id && (
                  <div className="ml-9 mt-3 rounded-xl border border-[#f0d5cf] bg-[#fdf7f5] p-4">
                    <p className="text-sm font-semibold text-[#8f493d]">Delete “{chore.title}” permanently?</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className={dangerButtonClass} disabled={pending !== null} onClick={() => deleteChore(chore.id)}><Trash2 size={15} />{pending === chore.id ? "Deleting…" : "Yes, delete"}</button>
                      <button type="button" className={`${secondaryButtonClass} sm:w-auto`} disabled={pending !== null} onClick={() => setConfirmDelete(null)}>Cancel</button>
                    </div>
                  </div>
                )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-[60] flex w-[min(92vw,540px)] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#24382b] px-5 py-4 text-sm text-white shadow-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-3"
        >
          <span className="min-w-0 flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => void undoLastChange()}
            disabled={pending !== null}
            className="shrink-0 rounded-lg px-3 py-1.5 font-bold text-[#c1ebbd] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-50"
          >
            Undo
          </button>
        </div>
      )}
      <p className="text-sm text-[#7e9081]"><Check size={15} className="mr-1 inline" />Chores are shared with everyone in your household.</p>
    </div>
  );
}


function Stat({
  label,
  count,
  icon,
  color,
  detail,
  highlight = false,
}: {
  label: string;
  count: number;
  icon: ReactNode;
  color: string;
  detail?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`min-h-44 min-w-0 w-full rounded-2xl border bg-white p-6 transition-[box-shadow,border-color] duration-500 ${highlight ? "border-[#8ebd91] shadow-[0_0_0_4px_#e1f2dd]" : "border-[#edf0e9] shadow-sm"}`}>
      <div
        className={`inline-flex size-14 items-center justify-center rounded-2xl ${color}`}
      >
        {icon}
      </div>

      <p className="mt-4 text-sm font-medium text-[#526b56]">
        {label}
      </p>

      <p className={`mt-2 text-3xl font-bold text-[#2e4033] ${highlight ? "motion-safe:animate-[bounce_600ms_ease-in-out_1]" : ""}`}>
        {count}
      </p>

      {detail && (
        <p className="mt-2 text-xs text-[#829786]">
          {detail}
        </p>
      )}
    </div>
  );
}

