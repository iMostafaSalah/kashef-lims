-- KASHEF Forensic Toxicology LIMS — Supabase PostgreSQL Schema
-- Idempotent migration aligned with src/lib/supabase/*.js and src/rules.json.

-- 1. Team Membership & Roles
CREATE TABLE IF NOT EXISTS public.lab_members (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL CHECK (role IN ('admin', 'chemist', 'data_entry', 'viewer')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lab_members_group_role
  ON public.lab_members (group_id, role);

-- 2. Unified JSONB Collection Store
CREATE TABLE IF NOT EXISTS public.lab_rows (
  collection TEXT NOT NULL CHECK (collection IN (
    'labCases',
    'intakeBatches',
    'labResults',
    'resultAudit',
    'labComments',
    'labReports',
    'labCounters',
    'substances',
    'labConfig',
    'payments',
    'paymentLines',
    'caseDocuments',
    'biometricRecords',
    'inventoryItems',
    'inventoryMoves',
    'inventoryAudits',
    'cardUsage',
    'tlcAnalyses'
  )),
  id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (collection, id)
);

CREATE INDEX IF NOT EXISTS idx_lab_rows_group_col_created
  ON public.lab_rows (group_id, collection, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_lab_rows_data_gin
  ON public.lab_rows USING GIN (data jsonb_path_ops);

-- 3. Append-Only Audit History
CREATE TABLE IF NOT EXISTS public.lab_history (
  seq BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  collection TEXT NOT NULL,
  row_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  op TEXT NOT NULL CHECK (op IN ('create', 'update', 'delete')),
  actor_id UUID,
  actor_name TEXT,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_lab_history_lookup
  ON public.lab_history (collection, row_id, seq DESC);

CREATE INDEX IF NOT EXISTS idx_lab_history_group_at
  ON public.lab_history (group_id, at DESC);

-- 4. SECURITY DEFINER Membership Helpers (avoids RLS infinite recursion)
CREATE OR REPLACE FUNCTION public.current_user_group_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.group_id
  FROM public.lab_members m
  WHERE m.user_id = auth.uid()
    AND m.active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.role
  FROM public.lab_members m
  WHERE m.user_id = auth.uid()
    AND m.active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_display_name()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(NULLIF(m.display_name, ''), auth.uid()::text)
  FROM public.lab_members m
  WHERE m.user_id = auth.uid()
    AND m.active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_lab_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() = 'admin';
$$;

CREATE OR REPLACE FUNCTION public.is_lab_chemist_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('admin', 'chemist');
$$;

CREATE OR REPLACE FUNCTION public.is_lab_writer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('admin', 'chemist', 'data_entry');
$$;

-- 5. Immutability, Freeze Locks & Server-Side Stamping Trigger
CREATE OR REPLACE FUNCTION public.enforce_lab_row_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_locked_old JSONB;
  v_locked_new JSONB;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := COALESCE(NEW.created_at, NOW());
    NEW.updated_at := NOW();
    NEW.created_by := COALESCE(NEW.created_by, auth.uid());

    IF NEW.collection = 'labCases' AND NEW.data->>'status' = 'approved' THEN
      NEW.data := jsonb_set(
        jsonb_set(NEW.data, '{approvedBy}', to_jsonb(COALESCE(auth.uid()::text, '')), TRUE),
        '{approvedAt}',
        to_jsonb(to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
        TRUE
      );
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Append-only collections cannot be updated
    IF OLD.collection IN ('resultAudit', 'labReports', 'paymentLines', 'inventoryMoves') THEN
      RAISE EXCEPTION 'Collection % is append-only and cannot be updated', OLD.collection;
    END IF;

    -- Freeze locks
    IF OLD.collection = 'labResults' AND COALESCE((OLD.data->>'frozen')::boolean, FALSE) THEN
      RAISE EXCEPTION 'Result row % is frozen and cannot be modified', OLD.id;
    END IF;

    IF OLD.collection = 'labComments' AND COALESCE((OLD.data->>'approved')::boolean, FALSE) THEN
      RAISE EXCEPTION 'Approved comment % is frozen and cannot be modified', OLD.id;
    END IF;

    IF OLD.collection = 'labCases' AND OLD.data->>'status' = 'approved' THEN
      -- Approved cases only permit handover/tracking updates
      v_locked_old := OLD.data - ARRAY['handover', 'collectedAt', 'tracking', 'notifiedAt'];
      v_locked_new := NEW.data - ARRAY['handover', 'collectedAt', 'tracking', 'notifiedAt'];
      IF v_locked_old IS DISTINCT FROM v_locked_new THEN
        RAISE EXCEPTION 'Approved case % is frozen; only handover/tracking fields may be updated', OLD.id;
      END IF;
    END IF;

    -- Server-side approval stamping
    IF NEW.collection = 'labCases'
       AND NEW.data->>'status' = 'approved'
       AND COALESCE(OLD.data->>'status', '') <> 'approved' THEN
      NEW.data := jsonb_set(
        jsonb_set(NEW.data, '{approvedBy}', to_jsonb(COALESCE(auth.uid()::text, '')), TRUE),
        '{approvedAt}',
        to_jsonb(to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
        TRUE
      );
    END IF;

    NEW.group_id := OLD.group_id;
    NEW.created_at := OLD.created_at;
    NEW.created_by := OLD.created_by;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.collection IN ('resultAudit', 'labReports', 'labCounters') THEN
      RAISE EXCEPTION 'Collection % is immutable and rows cannot be deleted', OLD.collection;
    END IF;

    IF OLD.collection = 'labResults' AND COALESCE((OLD.data->>'frozen')::boolean, FALSE) THEN
      RAISE EXCEPTION 'Frozen result % cannot be deleted', OLD.id;
    END IF;

    IF OLD.collection = 'labComments' AND COALESCE((OLD.data->>'approved')::boolean, FALSE) THEN
      RAISE EXCEPTION 'Approved comment % cannot be deleted', OLD.id;
    END IF;

    IF OLD.collection = 'labCases' AND OLD.data->>'status' <> 'draft' THEN
      RAISE EXCEPTION 'Only draft cases may be deleted (case % status: %)', OLD.id, OLD.data->>'status';
    END IF;

    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_lab_row_rules ON public.lab_rows;
CREATE TRIGGER trg_enforce_lab_row_rules
  BEFORE INSERT OR UPDATE OR DELETE ON public.lab_rows
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_lab_row_rules();

-- 6. Audit History Trigger
CREATE OR REPLACE FUNCTION public.log_lab_row_history()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_op TEXT;
  v_changes JSONB := '{}'::jsonb;
  v_key TEXT;
  v_old_val JSONB;
  v_new_val JSONB;
  v_actor_name TEXT;
BEGIN
  v_actor_name := COALESCE(public.current_user_display_name(), auth.uid()::text, 'system');

  IF TG_OP = 'INSERT' THEN
    v_op := 'create';
    INSERT INTO public.lab_history (collection, row_id, group_id, op, actor_id, actor_name, changes)
    VALUES (NEW.collection, NEW.id, NEW.group_id, v_op, auth.uid(), v_actor_name, '{}'::jsonb);
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_op := 'update';
    FOR v_key IN
      SELECT DISTINCT k FROM (
        SELECT jsonb_object_keys(OLD.data) AS k
        UNION
        SELECT jsonb_object_keys(NEW.data) AS k
      ) keys
    LOOP
      v_old_val := OLD.data -> v_key;
      v_new_val := NEW.data -> v_key;
      IF v_old_val IS DISTINCT FROM v_new_val THEN
        v_changes := jsonb_set(
          v_changes,
          ARRAY[v_key],
          jsonb_build_object('from', COALESCE(v_old_val, 'null'::jsonb), 'to', COALESCE(v_new_val, 'null'::jsonb)),
          TRUE
        );
      END IF;
    END LOOP;

    IF v_changes <> '{}'::jsonb THEN
      INSERT INTO public.lab_history (collection, row_id, group_id, op, actor_id, actor_name, changes)
      VALUES (NEW.collection, NEW.id, NEW.group_id, v_op, auth.uid(), v_actor_name, v_changes);
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_op := 'delete';
    INSERT INTO public.lab_history (collection, row_id, group_id, op, actor_id, actor_name, changes)
    VALUES (OLD.collection, OLD.id, OLD.group_id, v_op, auth.uid(), v_actor_name, jsonb_build_object('deleted', OLD.data));
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_lab_row_history ON public.lab_rows;
CREATE TRIGGER trg_log_lab_row_history
  AFTER INSERT OR UPDATE OR DELETE ON public.lab_rows
  FOR EACH ROW
  EXECUTE FUNCTION public.log_lab_row_history();

-- 7. Atomic Counter RPC (matches src/lib/supabase/db.js)
CREATE OR REPLACE FUNCTION public.increment_lab_counter(
  p_group_id TEXT,
  p_counter_id TEXT,
  p_field TEXT DEFAULT 'last',
  p_delta INTEGER DEFAULT 1
)
RETURNS public.lab_rows
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_group TEXT;
  v_field TEXT;
  v_row public.lab_rows;
BEGIN
  v_user_group := public.current_user_group_id();
  IF v_user_group IS NULL OR v_user_group <> p_group_id THEN
    RAISE EXCEPTION 'Unauthorized counter access for group %', p_group_id;
  END IF;

  v_field := COALESCE(NULLIF(trim(p_field), ''), 'last');
  IF v_field NOT IN ('last') THEN
    RAISE EXCEPTION 'Unsupported counter field: %', v_field;
  END IF;

  INSERT INTO public.lab_rows (collection, id, group_id, data, created_by)
  VALUES (
    'labCounters',
    p_counter_id,
    p_group_id,
    jsonb_build_object(v_field, GREATEST(0, COALESCE(p_delta, 1))),
    auth.uid()
  )
  ON CONFLICT (collection, id) DO UPDATE
    SET data = jsonb_set(
          public.lab_rows.data,
          ARRAY[v_field],
          to_jsonb(COALESCE((public.lab_rows.data->>v_field)::bigint, 0) + COALESCE(p_delta, 1)),
          TRUE
        ),
        updated_at = NOW()
    WHERE public.lab_rows.group_id = p_group_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Counter conflict or unauthorized group for %', p_counter_id;
  END IF;

  RETURN v_row;
END;
$$;

-- 8. Row-Level Security (RLS)
ALTER TABLE public.lab_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_history ENABLE ROW LEVEL SECURITY;

-- lab_members policies
DROP POLICY IF EXISTS lab_members_select ON public.lab_members;
CREATE POLICY lab_members_select ON public.lab_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR group_id = public.current_user_group_id());

DROP POLICY IF EXISTS lab_members_insert ON public.lab_members;
CREATE POLICY lab_members_insert ON public.lab_members
  FOR INSERT TO authenticated
  WITH CHECK (public.is_lab_admin() AND group_id = public.current_user_group_id());

DROP POLICY IF EXISTS lab_members_update ON public.lab_members;
CREATE POLICY lab_members_update ON public.lab_members
  FOR UPDATE TO authenticated
  USING (public.is_lab_admin() AND group_id = public.current_user_group_id())
  WITH CHECK (public.is_lab_admin() AND group_id = public.current_user_group_id());

DROP POLICY IF EXISTS lab_members_delete ON public.lab_members;
CREATE POLICY lab_members_delete ON public.lab_members
  FOR DELETE TO authenticated
  USING (public.is_lab_admin() AND group_id = public.current_user_group_id());

-- lab_rows policies
DROP POLICY IF EXISTS lab_rows_select ON public.lab_rows;
CREATE POLICY lab_rows_select ON public.lab_rows
  FOR SELECT TO authenticated
  USING (group_id = public.current_user_group_id());

DROP POLICY IF EXISTS lab_rows_insert ON public.lab_rows;
CREATE POLICY lab_rows_insert ON public.lab_rows
  FOR INSERT TO authenticated
  WITH CHECK (
    group_id = public.current_user_group_id()
    AND (
      (collection IN ('labCases', 'intakeBatches', 'labResults', 'resultAudit', 'payments', 'paymentLines', 'caseDocuments', 'inventoryMoves', 'cardUsage') AND public.is_lab_writer())
      OR (collection IN ('labComments', 'labReports', 'biometricRecords', 'inventoryItems', 'inventoryAudits', 'tlcAnalyses') AND public.is_lab_chemist_or_admin())
      OR (collection IN ('labCounters', 'substances', 'labConfig') AND public.current_user_role() IS NOT NULL)
    )
  );

DROP POLICY IF EXISTS lab_rows_update ON public.lab_rows;
CREATE POLICY lab_rows_update ON public.lab_rows
  FOR UPDATE TO authenticated
  USING (
    group_id = public.current_user_group_id()
    AND (
      (collection IN ('labCases', 'intakeBatches', 'labResults', 'caseDocuments', 'cardUsage') AND public.is_lab_writer())
      OR (collection IN ('substances', 'labComments', 'payments', 'biometricRecords', 'inventoryItems', 'tlcAnalyses') AND public.is_lab_chemist_or_admin())
      OR (collection IN ('labConfig', 'inventoryAudits') AND public.is_lab_admin())
      OR (collection = 'labCounters' AND public.current_user_role() IS NOT NULL)
    )
  )
  WITH CHECK (
    group_id = public.current_user_group_id()
    AND (
      (collection IN ('labCases', 'intakeBatches', 'labResults', 'caseDocuments', 'cardUsage') AND public.is_lab_writer())
      OR (collection IN ('substances', 'labComments', 'payments', 'biometricRecords', 'inventoryItems', 'tlcAnalyses') AND public.is_lab_chemist_or_admin())
      OR (collection IN ('labConfig', 'inventoryAudits') AND public.is_lab_admin())
      OR (collection = 'labCounters' AND public.current_user_role() IS NOT NULL)
    )
  );

DROP POLICY IF EXISTS lab_rows_delete ON public.lab_rows;
CREATE POLICY lab_rows_delete ON public.lab_rows
  FOR DELETE TO authenticated
  USING (
    group_id = public.current_user_group_id()
    AND (
      (collection = 'labResults' AND public.is_lab_writer())
      OR (collection IN ('labComments', 'caseDocuments', 'cardUsage') AND public.is_lab_chemist_or_admin())
      OR (collection IN ('labCases', 'intakeBatches', 'substances', 'labConfig', 'payments', 'paymentLines', 'biometricRecords', 'inventoryItems', 'inventoryMoves', 'inventoryAudits', 'tlcAnalyses') AND public.is_lab_admin())
    )
  );

-- lab_history policies (read-only for group members; writes only via trigger)
DROP POLICY IF EXISTS lab_history_select ON public.lab_history;
CREATE POLICY lab_history_select ON public.lab_history
  FOR SELECT TO authenticated
  USING (group_id = public.current_user_group_id());

-- 9. Realtime Publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.lab_rows;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 10. Private Storage Bucket & Group-Scoped RLS
INSERT INTO storage.buckets (id, name, public)
VALUES ('lab-documents', 'lab-documents', FALSE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS lab_docs_select ON storage.objects;
CREATE POLICY lab_docs_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'lab-documents'
    AND (storage.foldername(name))[1] = public.current_user_group_id()
  );

DROP POLICY IF EXISTS lab_docs_insert ON storage.objects;
CREATE POLICY lab_docs_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'lab-documents'
    AND public.is_lab_writer()
    AND (storage.foldername(name))[1] = public.current_user_group_id()
  );

DROP POLICY IF EXISTS lab_docs_update ON storage.objects;
CREATE POLICY lab_docs_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'lab-documents'
    AND public.is_lab_chemist_or_admin()
    AND (storage.foldername(name))[1] = public.current_user_group_id()
  )
  WITH CHECK (
    bucket_id = 'lab-documents'
    AND public.is_lab_chemist_or_admin()
    AND (storage.foldername(name))[1] = public.current_user_group_id()
  );

DROP POLICY IF EXISTS lab_docs_delete ON storage.objects;
CREATE POLICY lab_docs_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'lab-documents'
    AND public.is_lab_chemist_or_admin()
    AND (storage.foldername(name))[1] = public.current_user_group_id()
  );
