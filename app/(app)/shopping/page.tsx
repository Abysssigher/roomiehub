import { Suspense } from "react";
import { getShoppingItems } from "@/features/shopping/queries";
import { ShoppingView } from "@/features/shopping/shopping-view";

export default function ShoppingPage() {
  return <Suspense fallback={<div role="status" className="animate-pulse rounded-2xl bg-white p-8 text-[#477451]">Loading shopping list…</div>}><ShoppingData /></Suspense>;
}

async function ShoppingData() {
  try {
    const items = await getShoppingItems();
    return <ShoppingView items={items} />;
  } catch {
    return <ShoppingView items={[]} loadError="We couldn't load your shopping list. Please try again." />;
  }
}
