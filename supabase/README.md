# Supabase

SQL migrations (schema + RLS policies) are the source of truth. Added in Phase 1.

    pnpm dlx supabase init      # once
    pnpm db:start               # local stack (Docker)
    pnpm db:reset               # apply migrations + seed
