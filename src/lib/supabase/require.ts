import { supabase } from "@/lib/supabase/client";

export function requireSupabase() {
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}

