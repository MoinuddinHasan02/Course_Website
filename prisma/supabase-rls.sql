-- Enable Row-Level Security (RLS) on all public tables so Supabase's
-- PostgREST API (anon / authenticated keys) cannot read or modify sensitive
-- application data (password hashes, payment records, course access).
-- Prisma connects directly via PostgreSQL owner credentials and continues to work normally.

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
  END LOOP;
END $$;
