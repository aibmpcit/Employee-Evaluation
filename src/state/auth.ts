import { create } from "zustand";
import type { Session, User } from "@supabase/supabase-js";

import { supabase } from "@/lib/supabase/client";
import type { Permission, Role } from "@/lib/rbac";
import { permissionsForRole } from "@/lib/rbac";
import { env } from "@/lib/env";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: Role | null;
  avatar_url: string | null;
};

type AuthStatus = "loading" | "signed_out" | "signed_in";

type AuthState = {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  permissions: Permission[];

  init: () => Promise<void>;
  refreshProfile: (userOverride?: User) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  status: "loading",
  session: null,
  user: null,
  profile: null,
  permissions: [],

  init: async () => {
    if (!supabase) {
      set({ status: "signed_out" });
      return;
    }
    const { data } = await supabase.auth.getSession();
    const session = data.session ?? null;
    set({
      session,
      user: session?.user ?? null,
      status: session ? "loading" : "signed_out",
    });

    if (session) {
      try {
        await get().refreshProfile(session.user);
        set({ status: "signed_in" });
      } catch {
        set({ status: "signed_out", profile: null, permissions: [] });
      }
    }

    supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!nextSession) {
        set({
          session: null,
          user: null,
          status: "signed_out",
          profile: null,
          permissions: [],
        });
        return;
      }

      const wasSignedIn = get().status === "signed_in" && Boolean(get().profile);
      set({
        session: nextSession,
        user: nextSession.user,
        status: wasSignedIn ? "signed_in" : "loading",
      });

      try {
        await get().refreshProfile(nextSession.user);
        set({ status: "signed_in" });
      } catch {
        set({ status: "signed_out", profile: null, permissions: [] });
      }
    });
  },

  refreshProfile: async (userOverride?: User) => {
    if (!supabase) return;
    const user = userOverride ?? get().user;
    if (!user) return;

    // If no ADMIN exists yet, allow the first authenticated user to become ADMIN.
    // This avoids being blocked by ADMIN-only RLS policies during initial setup.
    try {
      await supabase.rpc("bootstrap_first_admin");
    } catch {
      // ignore - function may not exist yet if schema hasn't been applied
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("id,email,full_name,role,avatar_url")
      .eq("id", user.id)
      .maybeSingle();

    if (error) throw error;

    const profile: Profile = {
      id: user.id,
      email: user.email ?? null,
      full_name: data?.full_name ?? null,
      role: (data?.role as Role | null) ?? null,
      avatar_url: data?.avatar_url ?? null,
    };

    set({
      profile,
      permissions: permissionsForRole(profile.role),
    });
  },

  signInWithPassword: async (email, password) => {
    if (!supabase) throw new Error("Supabase is not configured");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  },

  signOut: async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },

  requestPasswordReset: async (email) => {
    if (!supabase) throw new Error("Supabase is not configured");
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${env.appUrl}/auth/reset`,
    });
    if (error) throw error;
  },

  updatePassword: async (newPassword) => {
    if (!supabase) throw new Error("Supabase is not configured");
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },
}));
