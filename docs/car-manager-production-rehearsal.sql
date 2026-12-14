-- REVIEW ONLY: production deployment requires explicit approval and verified external backup.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.cars, public.pulls, public.pack_pulls IN SHARE ROW EXCLUSIVE MODE;
DO $guard$ BEGIN
 IF (SELECT count(*) FROM public.cars) <> 5627 OR (SELECT count(*) FROM public.pulls) <> 15270 OR (SELECT count(*) FROM public.pack_pulls) <> 0 THEN RAISE EXCEPTION 'Production baseline changed; stop and refresh backup'; END IF;
END $guard$;
-- Car Database Manager: DRAFT schema migration, reviewed against Supabase CSV exports.
-- NOT EXECUTED. Do not run against the live database until the importer and rollback process are tested.
-- This migration NEVER modifies public.pulls and NEVER deletes or overwrites car records.
-- All new management tables are intentionally inaccessible from the browser's
-- publishable/anon key. A future authenticated server-side admin service is required.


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


-- Read-only test endpoint. Run in Supabase SQL Editor as project administrator.

create or replace function public.car_manager_snapshot()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object('count', count(*),
      'cars', coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]'::jsonb))
    from public.cars c
  );
end;
$$;
revoke all on function public.car_manager_snapshot() from public, anon, authenticated;
grant execute on function public.car_manager_snapshot() to authenticated;

-- Production car import; never modifies pulls.

create or replace function public.car_manager_import(p_before jsonb,p_source jsonb,p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 old_rows jsonb; alias_rows jsonb; h bigint; n integer; u integer; total integer;
begin
 if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then raise exception 'Access denied'; end if;
 lock table public.cars, public.car_id_aliases in share row exclusive mode;
 select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) into old_rows from public.cars c;
 if old_rows is distinct from p_before then raise exception 'Database changed; refresh comparison'; end if;
 if jsonb_typeof(p_source) is distinct from 'array' or jsonb_array_length(p_source)=0 then raise exception 'Invalid source'; end if;
 create temporary table import_source on commit drop as
 select * from jsonb_to_recordset(p_source) as s(guid text,rid text,name text,model_year integer,rq integer,rarity text,drive_type text,tyre_type text,is_prize boolean);
 if exists(select 1 from pg_temp.import_source where guid is null or btrim(guid)='' or rid is null or btrim(rid)='' or name is null or btrim(name)='' or model_year is null or model_year<0 or rq is null or rq<0 or rarity is null or rarity not in ('Legendary','Epic','Ultra Rare','Super Rare','Rare','Uncommon','Common') or drive_type is null or btrim(drive_type)='' or tyre_type is null or btrim(tyre_type)='' or is_prize is null) then raise exception 'Invalid car attributes'; end if;
 alter table pg_temp.import_source add primary key(rid), add unique(guid);
 create temporary table import_matches on commit drop as
 select c.id,s.rid from public.cars c join pg_temp.import_source s on
 c.guid=s.guid or c.rid=s.rid or c.id=s.rid or s.rid=case c.id
 when 'Alfa_Romeo_6C_2500_Villa_dEste_1949' then 'Alfa_Romeo_6C_2500_Villa_d''Este_1949'
 when 'Lotus_2-Eleven_Scharged_2007' then 'Lotus_2-Eleven_S''charged_2007'
 when 'Nissan_Silvia_Js_(S13)_1988' then 'Nissan_Silvia_J''s_(S13)_1988'
 when 'Nissan_Silvia_Ks_(S14a)_1996' then 'Nissan_Silvia_K''s_(S14a)_1996'
 when 'Peugeot_402_Darlmat_1937' then 'Peugeot_402_Darl''mat_1937'
 when 'Plymouth_HEMI_Cuda_1970' then 'Plymouth_HEMI_''Cuda_1970'
 when 'Ram_Dodge_Lil_Red_Express_Truck_1978' then 'Ram_Dodge_Li''l_Red_Express_Truck_1978'
 when 'Vauxhall_Insignia_VXR_Ssport_2016' then 'Vauxhall_Insignia_VXR_S''sport_2016' end;
 alter table pg_temp.import_matches add primary key(id), add unique(rid);
 if (select count(*) from pg_temp.import_matches) <> jsonb_array_length(old_rows) then raise exception 'Missing existing cars'; end if;
 if exists(select 1 from pg_temp.import_matches m join public.cars c on c.id=m.id join pg_temp.import_source s on s.rid=m.rid where (c.guid is not null and c.guid<>s.guid) or (c.rid is not null and c.rid<>s.rid)) then raise exception 'Identifier conflict'; end if;
 select coalesce(jsonb_agg(to_jsonb(a) order by a.historical_id),'[]'::jsonb) into alias_rows from public.car_id_aliases a;
 select count(*) into total from pg_temp.import_source;
 insert into public.car_import_history(status,source_name,submitted_by,source_car_count) values('planned',p_name,auth.uid()::text,total) returning id into h;
 insert into public.car_import_backups(import_id,car_count,cars_snapshot,aliases_snapshot) values(h,jsonb_array_length(old_rows),old_rows,alias_rows);
 update public.cars c set guid=s.guid,rid=s.rid,name=s.name,model_year=s.model_year,rq=s.rq,rarity=s.rarity,drive_type=s.drive_type,tyre_type=s.tyre_type,is_prize=s.is_prize,last_updated=now()
 from pg_temp.import_matches m join pg_temp.import_source s on s.rid=m.rid where c.id=m.id and row(c.guid,c.rid,c.name,c.model_year,c.rq,c.rarity,c.drive_type,c.tyre_type,c.is_prize) is distinct from row(s.guid,s.rid,s.name,s.model_year,s.rq,s.rarity,s.drive_type,s.tyre_type,s.is_prize);
 get diagnostics u=row_count;
 insert into public.cars(id,guid,rid,name,model_year,rq,rarity,drive_type,tyre_type,is_prize,last_updated)
 select s.rid,s.guid,s.rid,s.name,s.model_year,s.rq,s.rarity,s.drive_type,s.tyre_type,s.is_prize,now() from pg_temp.import_source s where not exists(select 1 from pg_temp.import_matches m where m.rid=s.rid);
 get diagnostics n=row_count;
 if u+n=0 then raise exception 'No changes to import'; end if;
 if (select count(*) from public.cars)<>total then raise exception 'Final count mismatch'; end if;
 update public.car_import_history set status='applied',finished_at=now(),added_count=n,updated_count=u,deactivated_count=0,prize_count=(select count(*) from pg_temp.import_source where is_prize) where id=h;
 update public.car_import_history set details=jsonb_build_object('after_cars',(select jsonb_agg(to_jsonb(c) order by c.id) from public.cars c),'after_aliases',alias_rows) where id=h;
 return jsonb_build_object('import_id',h,'added',n,'updated',u,'total',total);
end; $$;
revoke all on function public.car_manager_import(jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.car_manager_import(jsonb,jsonb,text) to authenticated;


create or replace function public.car_manager_rollback(p_import_id bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare h public.car_import_history%rowtype; b public.car_import_backups%rowtype; current_cars jsonb; current_aliases jsonb;
begin
 if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then raise exception 'Access denied'; end if;
 lock table public.cars, public.car_id_aliases, public.pulls, public.pack_pulls in share row exclusive mode;
 select * into h from public.car_import_history where id=p_import_id and status='applied';
 if not found or p_import_id is distinct from (select max(id) from public.car_import_history where status='applied') then raise exception 'Only latest applied import can be restored'; end if;
 select * into strict b from public.car_import_backups where import_id=p_import_id;
 select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) into current_cars from public.cars c;
 select coalesce(jsonb_agg(to_jsonb(a) order by a.historical_id),'[]'::jsonb) into current_aliases from public.car_id_aliases a;
 if current_cars is distinct from h.details->'after_cars' or current_aliases is distinct from h.details->'after_aliases' then raise exception 'Database changed since import; rollback blocked'; end if;
 -- Block removal of any newly added car referenced by a historical pull.
 if exists(select 1 from public.pulls p join public.cars c on c.id=p.car_id where not exists(select 1 from jsonb_populate_recordset(null::public.cars,b.cars_snapshot) s where s.id=c.id)) then raise exception 'Rollback blocked: newly added cars are referenced by pack logs'; end if;
 if exists(select 1 from public.pack_pulls p join public.cars c on c.id=p.car_id where not exists(select 1 from jsonb_populate_recordset(null::public.cars,b.cars_snapshot) s where s.id=c.id)) then raise exception 'Rollback blocked: legacy pack reference'; end if;
 delete from public.cars c where not exists(select 1 from jsonb_populate_recordset(null::public.cars,b.cars_snapshot) s where s.id=c.id);
 update public.cars c set name=s.name,model_year=s.model_year,rq=s.rq,rarity=s.rarity,drive_type=s.drive_type,tyre_type=s.tyre_type,guid=s.guid,rid=s.rid,is_prize=s.is_prize,is_active=s.is_active,image_url=s.image_url,last_updated=s.last_updated
 from jsonb_populate_recordset(null::public.cars,b.cars_snapshot) s where c.id=s.id;
 if (select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) from public.cars c) is distinct from b.cars_snapshot then raise exception 'Restoration verification failed'; end if;
 update public.car_import_history set status='rolled_back',details=details||jsonb_build_object('rolled_back_at',now()) where id=p_import_id;
 return jsonb_build_object('import_id',p_import_id,'restored',b.car_count);
end; $$;
revoke all on function public.car_manager_rollback(bigint) from public,anon,authenticated;
grant execute on function public.car_manager_rollback(bigint) to authenticated;


create or replace function public.car_manager_history()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then raise exception 'Access denied'; end if;
 return jsonb_build_object('latest_applied_id',(select max(id) from public.car_import_history where status='applied'),'imports',coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from (select id,started_at,finished_at,status,source_name,source_car_count,added_count,updated_count,prize_count,details->>'rolled_back_at' as rolled_back_at from public.car_import_history order by id desc limit 50) h),'[]'::jsonb));
end; $$;
revoke all on function public.car_manager_history() from public,anon,authenticated;
grant execute on function public.car_manager_history() to authenticated;

-- Owner-only access; apply only with authenticated release.
DO $$ DECLARE p record; BEGIN
 FOR p IN SELECT tablename,policyname FROM pg_policies WHERE schemaname='public' AND tablename IN ('cars','pulls','pack_pulls') LOOP
 EXECUTE format('DROP POLICY %I ON public.%I',p.policyname,p.tablename);
 END LOOP;
END $$;
REVOKE ALL ON public.cars,public.pulls,public.pack_pulls FROM PUBLIC,anon,authenticated;
DO $guard$ DECLARE seq text; BEGIN
 seq := pg_get_serial_sequence('public.pulls','id');
 IF seq IS NULL THEN RAISE EXCEPTION 'Expected pulls identity sequence missing'; END IF;
 EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC, anon, authenticated',seq);
 EXECUTE format('GRANT USAGE ON SEQUENCE %s TO authenticated',seq);
END $guard$;
GRANT SELECT ON public.cars TO authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.pulls TO authenticated;
CREATE POLICY owner_read_cars ON public.cars FOR SELECT TO authenticated USING (auth.uid()='406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid);
CREATE POLICY owner_pulls ON public.pulls FOR ALL TO authenticated USING (auth.uid()='406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid) WITH CHECK (auth.uid()='406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid);

ROLLBACK;
