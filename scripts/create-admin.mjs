import process from "node:process";
import { createClient } from "@supabase/supabase-js";

function env(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var: ${name}`);
  return value;
}

const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || env("SUPABASE_URL");
const serviceRoleKey = env("SUPABASE_SERVICE_ROLE_KEY");

const adminEmail = "admin@admin.com";
const adminPassword = "Admin123";

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  const { data: created, error: createErr } = await supabase.auth.admin.createUser({
    email: adminEmail,
    password: adminPassword,
    email_confirm: true,
    user_metadata: { full_name: "Admin" },
  });

  if (createErr && !String(createErr.message || "").toLowerCase().includes("already registered")) {
    throw createErr;
  }

  const userId = created?.user?.id;

  if (userId) {
    const { error: roleErr } = await supabase
      .from("profiles")
      .update({ role: "ADMIN" })
      .eq("id", userId);
    if (roleErr) throw roleErr;
    process.stdout.write(`Created/updated ${adminEmail} as ADMIN\n`);
    return;
  }

  // If the user already existed, fetch by email and update role.
  const { data: list, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 200 });
  if (listErr) throw listErr;

  const existing = list.users.find((u) => (u.email || "").toLowerCase() === adminEmail);
  if (!existing) throw new Error(`User exists check failed for ${adminEmail}`);

  const { error: pwErr } = await supabase.auth.admin.updateUserById(existing.id, {
    password: adminPassword,
    email_confirm: true,
    user_metadata: { ...(existing.user_metadata || {}), full_name: existing.user_metadata?.full_name || "Admin" },
  });
  if (pwErr) throw pwErr;

  const { error: roleErr } = await supabase
    .from("profiles")
    .update({ role: "ADMIN" })
    .eq("id", existing.id);
  if (roleErr) throw roleErr;

  process.stdout.write(`Updated ${adminEmail} as ADMIN\n`);
}

main().catch((err) => {
  process.stderr.write(`${err?.message ?? err}\n`);
  process.exit(1);
});
