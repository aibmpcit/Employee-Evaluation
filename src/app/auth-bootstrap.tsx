import { useEffect } from "react";

import { useAuthStore } from "@/state/auth";

export function AuthBootstrap() {
  const init = useAuthStore((s) => s.init);

  useEffect(() => {
    void init();
  }, [init]);

  return null;
}

