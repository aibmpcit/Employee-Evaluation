export function getErrorMessage(error: unknown) {
  if (!error) return "Unknown error";
  if (typeof error === "string") return error;
  if (typeof error === "object") {
    const anyErr = error as any;

    const authMsg =
      typeof anyErr.error_description === "string"
        ? anyErr.error_description
        : typeof anyErr.error === "string"
          ? anyErr.error
          : "";
    const msg = typeof anyErr.message === "string" ? anyErr.message : "";
    const details = typeof anyErr.details === "string" ? anyErr.details : "";
    const hint = typeof anyErr.hint === "string" ? anyErr.hint : "";
    const code = typeof anyErr.code === "string" ? anyErr.code : "";

    const combined = [authMsg, msg, details, hint].filter(Boolean).join(" — ");

    // Friendly mapping for common Postgres/PostgREST failures.
    if (
      /row-level security/i.test(combined) ||
      /violates row-level security/i.test(combined) ||
      code === "42501"
    ) {
      const suffix = combined ? ` (${combined})` : "";
      return `Not allowed: your account doesn’t have permission to create or update this record (RLS)${suffix}`;
    }

    if (code === "23505") {
      return "That record already exists.";
    }

    if (combined.length > 0) return combined;
  }
  return "Unknown error";
}
