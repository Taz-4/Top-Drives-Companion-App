-- Car Database Manager: DRAFT schema migration, reviewed against Supabase CSV exports.
-- NOT EXECUTED. Do not run against the live database until the importer and rollback process are tested.
-- This migration NEVER modifies public.pulls and NEVER deletes or overwrites car records.
-- All new management tables are intentionally inaccessible from the browser's
-- publishable/anon key. A future authenticated server-side admin service is required.
BEGIN;

ALTER TABLE public.cars
  ADD COLUMN IF NOT EXISTS guid text,
  ADD COLUMN IF NOT EXISTS rid text,
  ADD COLUMN IF NOT EXISTS is_prize boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS last_updated timestamptz;

-- Current IDs remain unchanged. Unique source IDs are optional until migrated.
CREATE UNIQUE INDEX IF NOT EXISTS cars_guid_unique_present
  ON public.cars (guid) WHERE guid IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS cars_rid_unique_present
  ON public.cars (rid) WHERE rid IS NOT NULL;

-- Explicit links between historical source IDs and current master car IDs.
-- Only verified aliases should be inserted. Legacy pulls do not need aliases.
CREATE TABLE IF NOT EXISTS public.car_id_aliases (
  historical_id text PRIMARY KEY,
  car_id text NOT NULL REFERENCES public.cars(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  source text NOT NULL DEFAULT 'manual_review',
  verification_note text,
  verified_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT car_id_aliases_distinct_ids CHECK (historical_id <> car_id)
);
CREATE INDEX IF NOT EXISTS car_id_aliases_car_id_idx
  ON public.car_id_aliases (car_id);

-- Audit each import attempt and outcome. Server-side code will populate this.
CREATE TABLE IF NOT EXISTS public.car_import_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL CHECK (status IN
    ('planned', 'applied', 'failed', 'rolled_back')),
  source_name text,
  source_sha256 text,
  submitted_by text,
  source_car_count integer,
  added_count integer,
  updated_count integer,
  deactivated_count integer,
  prize_count integer,
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);

-- Server-side snapshots of the master cars table before an approved import.
-- Rollback implementation and retention limits must be tested before use.
CREATE TABLE IF NOT EXISTS public.car_import_backups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  import_id bigint REFERENCES public.car_import_history(id)
    ON DELETE RESTRICT,
  car_count integer NOT NULL CHECK (car_count >= 0),
  cars_snapshot jsonb NOT NULL,
  aliases_snapshot jsonb NOT NULL
);

-- Import control tables must not be publicly accessible over the Supabase API.
ALTER TABLE public.car_id_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_import_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.car_import_backups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.car_id_aliases, public.car_import_history,
  public.car_import_backups FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.car_import_history_id_seq,
  public.car_import_backups_id_seq FROM PUBLIC, anon, authenticated;

COMMIT;

-- REQUIRED BEFORE PRODUCTION: implement and verify authenticated server-side
-- import, preflight diff, permissions, advisory lock, atomic write, rollback,
-- source checks, alias verification, and a separate test workflow. Do not expose
-- the service_role key or administrative RPC to the public GitHub Pages app.
