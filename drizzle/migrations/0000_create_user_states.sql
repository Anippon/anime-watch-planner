CREATE TABLE public.user_states (
  user_id uuid PRIMARY KEY,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.user_states TO authenticated;
GRANT ALL ON public.user_states TO service_role;

ALTER TABLE public.user_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own state" ON public.user_states
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users insert own state" ON public.user_states
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own state" ON public.user_states
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);