import { requireSupabase } from "@/lib/supabase/require";
import type { Role } from "@/lib/rbac";

export type UserProfile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role | null;
  avatar_url: string | null;
  created_at: string;
};

export async function listUserProfiles() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .select("id,email,full_name,role,avatar_url,created_at")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as UserProfile[];
}

export async function updateUserRole(userId: string, role: Role) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", userId)
    .select("id,email,full_name,role,avatar_url,created_at")
    .single();
  if (error) throw error;
  return data as UserProfile;
}

export async function adminCreateUser(input: {
  email: string;
  full_name: string;
  password: string;
  role: Role;
  department_id: string | null;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase.functions.invoke("admin-create-user", { body: input });
  if (error) throw error;
  return data as { id: string };
}
