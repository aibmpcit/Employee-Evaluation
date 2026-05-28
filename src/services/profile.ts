import { env, isSupabaseConfigured } from "@/lib/env";
import { requireSupabase } from "@/lib/supabase/require";

export function getPublicAvatarUrl(path: string | null) {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  if (!isSupabaseConfigured) return null;
  const supabase = requireSupabase();
  const { data } = supabase.storage.from(env.avatarBucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function updateProfile(input: { full_name?: string | null; avatar_url?: string | null }) {
  const supabase = requireSupabase();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) throw new Error("Not signed in");

  const { data, error } = await supabase
    .from("profiles")
    .update(input)
    .eq("id", user.id)
    .select("id,email,full_name,role,avatar_url")
    .single();
  if (error) throw error;
  return data as any;
}

export async function uploadAvatar(file: File) {
  const supabase = requireSupabase();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) throw new Error("Not signed in");

  const ext = file.name.split(".").pop() || "png";
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage.from(env.avatarBucket).upload(path, file, {
    upsert: true,
    contentType: file.type,
  });
  if (error) throw error;

  await updateProfile({ avatar_url: path });
  return path;
}
