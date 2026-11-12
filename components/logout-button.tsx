"use client";

import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

export function LogoutButton({
  className,
  children = "Log out",
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [isLoading, setIsLoading] = useState(false);

  const logout = async () => {
    setIsLoading(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    // Full page load so no logged-in page stays in the client cache.
    window.location.assign("/auth/login");
  };

  return (
    <button type="button" onClick={logout} disabled={isLoading} className={className}>
      {isLoading ? "Logging out…" : children}
    </button>
  );
}
