import { Outlet } from "react-router-dom";

import { ModeToggle } from "@/components/theme/mode-toggle";
import { isSupabaseConfigured } from "@/lib/env";
import { Card, CardContent } from "@/components/ui/card";

export function AuthLayout() {
  return (
    <div className="min-h-full">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="text-base font-semibold tracking-tight">Employee Evaluation</div>
          <ModeToggle />
        </div>
      </header>
      <main className="mx-auto grid max-w-6xl place-items-center px-4 py-10">
        <div className="w-full max-w-md">
          {!isSupabaseConfigured ? (
            <Card className="mb-4 border-destructive/40">
              <CardContent className="p-4 text-sm">
                <div className="font-medium text-destructive">Supabase not configured</div>
                <div className="mt-1 text-muted-foreground">
                  Set <code className="rounded bg-muted px-1">VITE_SUPABASE_URL</code> and{" "}
                  <code className="rounded bg-muted px-1">VITE_SUPABASE_ANON_KEY</code> in a{" "}
                  <code className="rounded bg-muted px-1">.env</code> file.
                </div>
              </CardContent>
            </Card>
          ) : null}
          <Outlet />
        </div>
      </main>
    </div>
  );
}
