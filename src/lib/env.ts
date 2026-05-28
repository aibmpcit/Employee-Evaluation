export const env = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? "",
  supabaseAnonKey:
    (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? "",
  avatarBucket: import.meta.env.VITE_SUPABASE_BUCKET_AVATARS || "avatars",
  appUrl: import.meta.env.VITE_APP_URL || "http://localhost:5173",
};

export const isSupabaseConfigured =
  env.supabaseUrl.length > 0 && env.supabaseAnonKey.length > 0;
