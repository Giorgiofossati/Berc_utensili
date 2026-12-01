-- ==========================================================
-- MIGRAZIONE: PREFERENZE UTENTE POP-UP NOVITÀ E AVVISI
-- Conforme a Supabase Postgres Best Practices (idempotente).
-- Aggiunge alla tabella `utenti`:
--   1. `hide_announcements_popup`: flag opt-out ("Non mostrare più all'avvio"),
--      attivabile/disattivabile dal pop-up o dal menu utente.
--   2. `announcements_popup_seen_at`: timestamp dell'ultima novità già mostrata
--      nel pop-up automatico, per evitare riaperture ripetitive ai reload
--      mantenendo però intatto il contatore non letti.
-- ==========================================================

ALTER TABLE public.utenti
    ADD COLUMN IF NOT EXISTS hide_announcements_popup BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.utenti
    ADD COLUMN IF NOT EXISTS announcements_popup_seen_at TIMESTAMP WITH TIME ZONE;
