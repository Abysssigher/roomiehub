"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, ShoppingBasket, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Tables } from "@/types/database";
import { Checkbox } from "@/components/ui/checkbox";
import { dangerButtonClass, errorClass, inputClass, labelClass, primaryButtonClass, secondaryButtonClass } from "@/components/auth/styles";

type Item = Tables<"shopping_items">;

function friendlyError(error: { message: string; code?: string }) {
  if (error.code === "23514") return "Check the item name, quantity (1–999), and category (up to 40 characters).";
  if (error.code === "42501") return "You don't have permission to change this item. Check that you're signed in to your household.";
  return "We couldn't save your changes. Please try again.";
}

export function ShoppingView({ items, loadError }: { items: Item[]; loadError?: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Item | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const locked = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const busy = saving || refreshing;
  const needed = items.filter((item) => !item.purchased);
  const purchased = items.filter((item) => item.purchased);

  function reset() {
    setEditing(null); setName(""); setQuantity("1"); setCategory("");
    setError("");
  }

  async function mutate(operation: () => Promise<void>, message: string) {
    if (locked.current || busy || loadError) return;
    locked.current = true;
    setSaving(true); setError(""); setNotice("");
    try {
      await operation();
      setNotice(message);
      startTransition(() => router.refresh());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      locked.current = false; setSaving(false);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const qty = Number(quantity);
    if (!name.trim() || name.trim().length > 100 || !Number.isInteger(qty) || qty < 1 || qty > 999 || category.trim().length > 40) {
      setError("Enter a name (1–100 characters), a whole quantity from 1–999, and a category up to 40 characters."); return;
    }
    await mutate(async () => {
      const supabase = createClient();
      const values = { name: name.trim(), quantity: qty, category: category.trim() || null };
      const result = editing
        ? await supabase.from("shopping_items").update(values).eq("id", editing.id).select("id")
        : await supabase.from("shopping_items").insert(values).select("id");
      if (result.error) throw new Error(friendlyError(result.error));
      if (!result.data?.length) throw new Error("This item is no longer available. Refresh the list and try again.");
      reset();
    }, editing ? "Item updated." : "Item added.");
  }

  function toggle(item: Item) {
    void mutate(async () => {
      const { data, error } = await createClient().from("shopping_items").update({ purchased: !item.purchased }).eq("id", item.id).select("id");
      if (error) throw new Error(friendlyError(error));
      if (!data?.length) throw new Error("This item is no longer available. Refresh the list and try again.");
    }, item.purchased ? "Item marked as needed." : "Item marked as purchased.");
  }

  function remove(item: Item) {
    void mutate(async () => {
      const { data, error } = await createClient().from("shopping_items").delete().eq("id", item.id).select("id");
      if (error) throw new Error(friendlyError(error));
      if (!data?.length) throw new Error("This item is no longer available. Refresh the list and try again.");
      if (editing?.id === item.id) reset();
      setDeletingId(null);
    }, "Item deleted.");
  }

  function renderGroups(rows: Item[]) {
    const groups = new Map<string, Item[]>();
    for (const item of rows) {
      const key = item.category || "Uncategorized";
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return Array.from(groups, ([group, entries]) => <div key={group} className="space-y-3">
      <h3 className="break-words text-sm font-semibold text-[#67776a]">{group}</h3>
      {entries.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#edf0e9] p-4">
        <Checkbox checked={item.purchased} disabled={busy || !!loadError} onCheckedChange={() => toggle(item)} aria-label={`Mark ${item.name} as ${item.purchased ? "needed" : "purchased"}`} className="h-5 w-5 rounded-md" />
        <div className="min-w-0 flex-1"><p className={`break-words font-medium ${item.purchased ? "text-[#819084] line-through" : "text-[#263a2d]"}`}>{item.name}</p><p className="text-sm text-[#67776a]">Quantity: {item.quantity} · {item.purchased ? "Purchased" : "Still needed"}</p></div>
        <div className="flex gap-2">
          <button type="button" disabled={busy || !!loadError} aria-label={`Edit ${item.name}`} className="rounded-lg p-2 text-[#477451] hover:bg-[#eef3ea] disabled:opacity-50" onClick={() => { setEditing(item); setName(item.name); setQuantity(String(item.quantity)); setCategory(item.category ?? ""); setError(""); setNotice(""); setDeletingId(null); nameInput.current?.focus(); nameInput.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }}><Pencil size={18} /></button>
          <button type="button" disabled={busy || !!loadError} aria-label={`Delete ${item.name}`} aria-expanded={deletingId === item.id} className={dangerButtonClass} onClick={() => setDeletingId(item.id)}><Trash2 size={18} /></button>
        </div>
        {deletingId === item.id && <div className="w-full space-y-3 rounded-xl bg-[#fdf1ef] p-3" role="group" aria-label={`Confirm deletion of ${item.name}`}>
          <p className="break-words text-sm text-[#a8402f]">Delete this item from your household&apos;s list? This cannot be undone.</p>
          <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={dangerButtonClass} onClick={() => remove(item)}>Confirm delete</button><button type="button" disabled={busy} className="rounded-xl border border-[#d1dfcf] bg-white px-4 py-2 text-sm text-[#45684b]" onClick={() => setDeletingId(null)}>Cancel deletion</button></div>
        </div>}
      </div>)}
    </div>);
  }

  return <div className="space-y-7">
    <header><p className="mb-2 text-sm font-semibold text-[#c38a4e]">YOUR SHARED HOME</p><h1 className="text-3xl font-bold text-[#263a2d]">Shopping list</h1><p className="mt-2 text-[#67776a]">Keep track of what your household needs, together.</p></header>
    {loadError && <div className={errorClass} role="alert">{loadError}<button type="button" className="ml-3 underline" onClick={() => startTransition(() => router.refresh())} disabled={refreshing}>Try again</button></div>}
    {error && <div className={errorClass} role="alert">{error}</div>}
    <p role="status" className="text-sm text-[#477451]">{busy ? "Updating shopping list…" : notice}</p>
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <section className="min-w-0 rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm" aria-labelledby="item-form-title">
        <h2 id="item-form-title" className="mb-5 text-lg font-semibold text-[#263a2d]">{editing ? "Edit item" : "Add an item"}</h2>
        <form onSubmit={save} className="space-y-4"><fieldset disabled={busy || !!loadError} className="min-w-0 space-y-4">
          <div className="space-y-2"><label htmlFor="item-name" className={labelClass}>Item name</label><input ref={nameInput} id="item-name" className={inputClass} required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Milk" /></div>
          <div className="space-y-2"><label htmlFor="item-quantity" className={labelClass}>Quantity</label><input id="item-quantity" className={inputClass} type="number" required min={1} max={999} step={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
          <div className="space-y-2"><label htmlFor="item-category" className={labelClass}>Category <span className="font-normal">(optional)</span></label><input id="item-category" className={inputClass} list="shopping-categories" maxLength={40} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Choose or type a category" /><datalist id="shopping-categories">{["Groceries", "Household", "Personal care", "Other"].map((value) => <option key={value} value={value} />)}</datalist></div>
          <button className={primaryButtonClass} type="submit"><Plus size={18} />{editing ? "Save changes" : "Add item"}</button>
          {editing && <button className={secondaryButtonClass} type="button" onClick={reset}>Cancel editing</button>}
        </fieldset></form>
      </section>
      <div className="min-w-0 space-y-6" aria-busy={busy}>
        {!loadError && items.length === 0 ? <div className="rounded-2xl border border-[#edf0e9] bg-white p-10 text-center shadow-sm"><ShoppingBasket className="mx-auto mb-4 text-[#477451]" size={40} /><h2 className="text-lg font-semibold text-[#263a2d]">Your list is empty</h2><p className="mt-2 text-[#67776a]">Add the first item your household needs.</p></div> : !loadError && <>
          <section className="space-y-4 rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm"><h2 className="text-lg font-semibold text-[#263a2d]">Still needed <span className="ml-2 rounded-full bg-[#fff0df] px-3 py-1 text-sm text-[#93632f]">{needed.length}</span></h2>{needed.length ? renderGroups(needed) : <p className="text-[#67776a]">All stocked up! Everything on your list is purchased.</p>}</section>
          {purchased.length > 0 && <section className="space-y-4 rounded-2xl border border-[#edf0e9] bg-white p-6 shadow-sm"><h2 className="text-lg font-semibold text-[#263a2d]">Purchased <span className="ml-2 text-sm text-[#67776a]">{purchased.length}</span></h2>{renderGroups(purchased)}</section>}
        </>}
      </div>
    </div>
  </div>;
}
