import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

if (typeof window !== "undefined") {
  for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
    const item = sessionStorage.key(index);
    if (!item?.startsWith("sb-") || !item.endsWith("-auth-token")) continue;
    const session = sessionStorage.getItem(item);
    if (session && !localStorage.getItem(item)) localStorage.setItem(item, session);
    sessionStorage.removeItem(item);
  }
}

export const isSupabaseConfigured = Boolean(url && key);
export const supabase = createClient(url || "https://placeholder.supabase.co", key || "placeholder", {
  auth: {
    persistSession: true,
    storage: typeof window !== "undefined" ? window.localStorage : undefined,
    autoRefreshToken: true,
    flowType: "pkce",
    detectSessionInUrl: false,
  },
});
