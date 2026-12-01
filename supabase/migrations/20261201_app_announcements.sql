-- ==========================================================
-- MIGRAZIONE: SISTEMA CHANGELOG E AVVISI SVILUPPATORI (FASE 1)
-- Conforme a Supabase Postgres Best Practices:
-- 1. Idempotenza assoluta (CREATE IF NOT EXISTS, DROP POLICY IF EXISTS).
-- 2. Zero sovrapposizioni RLS (policy granulari SELECT/INSERT/UPDATE/DELETE).
-- 3. Indici covering su tutte le Foreign Keys e query di lettura frequenti.
-- 4. GRANT espliciti per PostgREST Data API (authenticated, anon).
-- 5. Abilitazione Supabase Realtime per ricezione live sui terminali d'officina.
-- ==========================================================

-- 1. TABELLA ANNUNCI / CHANGELOG
CREATE TABLE IF NOT EXISTS public.app_announcements (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    slug TEXT UNIQUE,
    title TEXT NOT NULL,
    summary TEXT,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    kind TEXT NOT NULL DEFAULT 'changelog' CHECK (kind IN ('changelog', 'announcement', 'maintenance')),
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
    target_roles TEXT[] NOT NULL DEFAULT ARRAY['Operatore', 'Admin', 'Manager']::text[],
    version TEXT,
    is_published BOOLEAN NOT NULL DEFAULT true,
    published_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.app_announcements ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_announcements TO authenticated, anon;

DROP POLICY IF EXISTS "app_announcements_select" ON public.app_announcements;
DROP POLICY IF EXISTS "app_announcements_insert" ON public.app_announcements;
DROP POLICY IF EXISTS "app_announcements_update" ON public.app_announcements;
DROP POLICY IF EXISTS "app_announcements_delete" ON public.app_announcements;

CREATE POLICY "app_announcements_select" ON public.app_announcements FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "app_announcements_insert" ON public.app_announcements FOR INSERT TO authenticated, anon WITH CHECK (true);
CREATE POLICY "app_announcements_update" ON public.app_announcements FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);
CREATE POLICY "app_announcements_delete" ON public.app_announcements FOR DELETE TO authenticated, anon USING (true);

-- Indice parziale per la query principale del client (annunci pubblicati ordinati per data decrescente)
CREATE INDEX IF NOT EXISTS idx_app_announcements_published_at
    ON public.app_announcements (published_at DESC)
    WHERE is_published = true;

-- Indice GIN per filtri su array di ruoli destinatari
CREATE INDEX IF NOT EXISTS idx_app_announcements_target_roles
    ON public.app_announcements USING GIN (target_roles);


-- 2. TABELLA STATO LETTURA PER SINGOLO UTENTE
CREATE TABLE IF NOT EXISTS public.app_announcement_reads (
    announcement_id UUID NOT NULL REFERENCES public.app_announcements(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.utenti(id) ON DELETE CASCADE,
    read_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    PRIMARY KEY (announcement_id, user_id)
);

ALTER TABLE public.app_announcement_reads ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.app_announcement_reads TO authenticated, anon;

DROP POLICY IF EXISTS "app_announcement_reads_select" ON public.app_announcement_reads;
DROP POLICY IF EXISTS "app_announcement_reads_insert" ON public.app_announcement_reads;
DROP POLICY IF EXISTS "app_announcement_reads_update" ON public.app_announcement_reads;
DROP POLICY IF EXISTS "app_announcement_reads_delete" ON public.app_announcement_reads;

CREATE POLICY "app_announcement_reads_select" ON public.app_announcement_reads FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY "app_announcement_reads_insert" ON public.app_announcement_reads FOR INSERT TO authenticated, anon WITH CHECK (true);
CREATE POLICY "app_announcement_reads_update" ON public.app_announcement_reads FOR UPDATE TO authenticated, anon USING (true) WITH CHECK (true);
CREATE POLICY "app_announcement_reads_delete" ON public.app_announcement_reads FOR DELETE TO authenticated, anon USING (true);

-- Indice covering sulla FK user_id per caricamento istantaneo delle letture dell'utente corrente
-- (announcement_id è già coperto come colonna guida della PRIMARY KEY composita)
CREATE INDEX IF NOT EXISTS idx_app_announcement_reads_user_id
    ON public.app_announcement_reads (user_id, read_at DESC);


-- 3. ABILITAZIONE REALTIME SU app_announcements (idempotente)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        IF NOT EXISTS (
            SELECT 1
            FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = 'app_announcements'
        ) THEN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.app_announcements;
        END IF;
    END IF;
END $$;
