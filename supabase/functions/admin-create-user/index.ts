import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type Payload = {
  email: string;
  full_name: string;
  password: string;
  role: "ADMIN" | "MANAGER";
  department_id: string | null;
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !anonKey || !serviceKey) return json(500, { error: "Missing Supabase env vars" });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401, { error: "Missing Authorization header" });

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: authData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !authData?.user) return json(401, { error: "Invalid token" });

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: callerProfile, error: callerErr } = await admin
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (callerErr) return json(500, { error: callerErr.message });
  if (callerProfile?.role !== "ADMIN") return json(403, { error: "Forbidden" });

  let payload: Payload;
  try {
    payload = (await req.json()) as Payload;
  } catch {
    return json(400, { error: "Invalid JSON" });
  }

  const email = String(payload?.email ?? "").trim().toLowerCase();
  const full_name = String(payload?.full_name ?? "").trim();
  const password = String(payload?.password ?? "");
  const role = payload?.role === "ADMIN" ? "ADMIN" : "MANAGER";
  const department_id = payload?.department_id ? String(payload.department_id) : null;

  if (!email || !email.includes("@")) return json(400, { error: "Email is required" });
  if (!full_name) return json(400, { error: "Name is required" });
  if (!password || password.length < 8) return json(400, { error: "Password must be at least 8 characters" });

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (createErr || !created?.user) return json(400, { error: createErr?.message ?? "Failed to create user" });

  const userId = created.user.id;

  const { error: upsertProfileErr } = await admin.from("profiles").upsert(
    {
      id: userId,
      email,
      full_name,
      role,
    },
    { onConflict: "id" },
  );
  if (upsertProfileErr) return json(500, { error: upsertProfileErr.message });

  if (department_id) {
    const { error: empErr } = await admin.from("employees").insert({
      user_id: userId,
      full_name,
      email,
      department_id,
      position_id: null,
      manager_id: null,
      status: "ACTIVE",
      employee_no: null,
      hired_at: null,
    });
    if (empErr) return json(500, { error: empErr.message });
  }

  return json(200, { id: userId });
});

