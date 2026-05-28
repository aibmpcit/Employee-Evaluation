import { requireSupabase } from "@/lib/supabase/require";

export type Employee = {
  id: string;
  employee_no: string | null;
  full_name: string;
  email: string | null;
  department_id: string | null;
  position_id: string | null;
  manager_id: string | null;
  status: "ACTIVE" | "INACTIVE" | "ON_LEAVE" | "TERMINATED";
  hired_at: string | null;
  created_at: string;
};

export type EmployeeUpsert = {
  employee_no: string | null;
  full_name: string;
  email: string | null;
  department_id: string | null;
  position_id: string | null;
  manager_id: string | null;
  status: Employee["status"];
  hired_at: string | null;
};

export async function listEmployees() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("employees")
    .select(
      "id,employee_no,full_name,email,department_id,position_id,manager_id,status,hired_at,created_at",
    )
    .order("full_name");
  if (error) throw error;
  return (data ?? []) as Employee[];
}

export async function getEmployeeForUser(user_id: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("employees")
    .select(
      "id,employee_no,full_name,email,department_id,position_id,manager_id,status,hired_at,created_at",
    )
    .eq("user_id", user_id)
    .maybeSingle();
  if (error) throw error;
  return (data ?? null) as Employee | null;
}

export async function createEmployee(input: EmployeeUpsert) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("employees")
    .insert(input)
    .select(
      "id,employee_no,full_name,email,department_id,position_id,manager_id,status,hired_at,created_at",
    )
    .single();
  if (error) throw error;
  return data as Employee;
}

export async function updateEmployee(id: string, input: Partial<EmployeeUpsert>) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("employees")
    .update(input)
    .eq("id", id)
    .select(
      "id,employee_no,full_name,email,department_id,position_id,manager_id,status,hired_at,created_at",
    )
    .single();
  if (error) throw error;
  return data as Employee;
}

export async function deleteEmployee(id: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("employees").delete().eq("id", id);
  if (error) throw error;
}
