"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { clearUserPageCache } from "@/components/sw-register";

export function useSignOut(mode: "demo" | "live" | undefined) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const signOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      if (mode !== "demo") {
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      }
      queryClient.clear();
      await clearUserPageCache();
      // refresh() here is intentional (not a duplicate load): it purges the client router
      // cache so authenticated pages can't be shown again via back/forward. /login is cheap.
      router.replace("/login");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה בהתנתקות מהחשבון");
      setIsSigningOut(false);
    }
  };

  return { signOut, isSigningOut };
}
