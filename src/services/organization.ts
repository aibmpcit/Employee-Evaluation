import { requireSupabase } from "@/lib/supabase/require";

export type Department = {
  id: string;
  name: string;
  code: string | null;
  created_at: string;
};

export type Position = {
  id: string;
  name: string;
  created_at: string;
};

export async function listDepartments() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("departments")
    .select("id,name,code,created_at")
    .order("name");
  if (error) throw error;
  return (data ?? []) as Department[];
}

export async function createDepartment(input: { name: string; code: string | null }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("departments")
    .insert({ name: input.name, code: input.code })
    .select("id,name,code,created_at")
    .single();
  if (error) throw error;
  return data as Department;
}

export async function updateDepartment(
  id: string,
  input: { name: string; code: string | null },
) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("departments")
    .update({ name: input.name, code: input.code })
    .eq("id", id)
    .select("id,name,code,created_at")
    .single();
  if (error) throw error;
  return data as Department;
}

export async function deleteDepartment(id: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("departments").delete().eq("id", id);
  if (error) throw error;
}

export async function listPositions() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("positions")
    .select("id,name,created_at")
    .order("name");
  if (error) throw error;
  return (data ?? []) as Position[];
}

export async function createPosition(input: { name: string }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("positions")
    .insert({ name: input.name })
    .select("id,name,created_at")
    .single();
  if (error) throw error;
  return data as Position;
}

export async function updatePosition(id: string, input: { name: string }) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("positions")
    .update({ name: input.name })
    .eq("id", id)
    .select("id,name,created_at")
    .single();
  if (error) throw error;
  return data as Position;
}

export async function deletePosition(id: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("positions").delete().eq("id", id);
  if (error) throw error;
}
