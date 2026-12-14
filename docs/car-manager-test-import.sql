-- TEST ONLY. Atomic import; no production tables or pulls touched.
begin;
create or replace function public.car_manager_test_import(p_before jsonb,p_source jsonb,p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 old_rows jsonb; alias_rows jsonb; h bigint; n integer; u integer; total integer;
begin
 if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then raise exception 'Access denied'; end if;
 lock table car_manager_test.cars, car_manager_test.car_id_aliases in share row exclusive mode;
 select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) into old_rows from car_manager_test.cars c;
 if old_rows is distinct from p_before then raise exception 'Database changed; refresh comparison'; end if;
 if jsonb_typeof(p_source) is distinct from 'array' or jsonb_array_length(p_source)=0 then raise exception 'Invalid source'; end if;
 create temporary table import_source on commit drop as
 select * from jsonb_to_recordset(p_source) as s(guid text,rid text,name text,model_year integer,rq integer,rarity text,drive_type text,tyre_type text,is_prize boolean);
 if exists(select 1 from pg_temp.import_source where guid is null or btrim(guid)='' or rid is null or btrim(rid)='' or name is null or btrim(name)='' or model_year is null or model_year<0 or rq is null or rq<0 or rarity is null or rarity not in ('Legendary','Epic','Ultra Rare','Super Rare','Rare','Uncommon','Common') or drive_type is null or btrim(drive_type)='' or tyre_type is null or btrim(tyre_type)='' or is_prize is null) then raise exception 'Invalid car attributes'; end if;
 alter table pg_temp.import_source add primary key(rid), add unique(guid);
 create temporary table import_matches on commit drop as
 select c.id,s.rid from car_manager_test.cars c join pg_temp.import_source s on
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
 if exists(select 1 from pg_temp.import_matches m join car_manager_test.cars c on c.id=m.id join pg_temp.import_source s on s.rid=m.rid where (c.guid is not null and c.guid<>s.guid) or (c.rid is not null and c.rid<>s.rid)) then raise exception 'Identifier conflict'; end if;
 select coalesce(jsonb_agg(to_jsonb(a) order by a.historical_id),'[]'::jsonb) into alias_rows from car_manager_test.car_id_aliases a;
 select count(*) into total from pg_temp.import_source;
 insert into car_manager_test.car_import_history(status,source_name,submitted_by,source_car_count) values('planned',p_name,auth.uid()::text,total) returning id into h;
 insert into car_manager_test.car_import_backups(import_id,car_count,cars_snapshot,aliases_snapshot) values(h,jsonb_array_length(old_rows),old_rows,alias_rows);
 update car_manager_test.cars c set guid=s.guid,rid=s.rid,name=s.name,model_year=s.model_year,rq=s.rq,rarity=s.rarity,drive_type=s.drive_type,tyre_type=s.tyre_type,is_prize=s.is_prize,last_updated=now()
 from pg_temp.import_matches m join pg_temp.import_source s on s.rid=m.rid where c.id=m.id and row(c.guid,c.rid,c.name,c.model_year,c.rq,c.rarity,c.drive_type,c.tyre_type,c.is_prize) is distinct from row(s.guid,s.rid,s.name,s.model_year,s.rq,s.rarity,s.drive_type,s.tyre_type,s.is_prize);
 get diagnostics u=row_count;
 insert into car_manager_test.cars(id,guid,rid,name,model_year,rq,rarity,drive_type,tyre_type,is_prize,last_updated)
 select s.rid,s.guid,s.rid,s.name,s.model_year,s.rq,s.rarity,s.drive_type,s.tyre_type,s.is_prize,now() from pg_temp.import_source s where not exists(select 1 from pg_temp.import_matches m where m.rid=s.rid);
 get diagnostics n=row_count;
 if (select count(*) from car_manager_test.cars)<>total then raise exception 'Final count mismatch'; end if;
 update car_manager_test.car_import_history set status='applied',finished_at=now(),added_count=n,updated_count=u,deactivated_count=0,prize_count=(select count(*) from pg_temp.import_source where is_prize) where id=h;
 update car_manager_test.car_import_history set details=jsonb_build_object('after_cars',(select jsonb_agg(to_jsonb(c) order by c.id) from car_manager_test.cars c),'after_aliases',alias_rows) where id=h;
 return jsonb_build_object('import_id',h,'added',n,'updated',u,'total',total);
end; $$;
revoke all on function public.car_manager_test_import(jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.car_manager_test_import(jsonb,jsonb,text) to authenticated;
commit;
