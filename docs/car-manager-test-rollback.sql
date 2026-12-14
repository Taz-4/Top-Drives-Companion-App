begin;
create or replace function public.car_manager_test_rollback(p_import_id bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare h car_manager_test.car_import_history%rowtype; b car_manager_test.car_import_backups%rowtype; current_cars jsonb; current_aliases jsonb;
begin
 if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then raise exception 'Access denied'; end if;
 lock table car_manager_test.cars, car_manager_test.car_id_aliases in share row exclusive mode;
 select * into h from car_manager_test.car_import_history where id=p_import_id and status='applied';
 if not found or p_import_id is distinct from (select max(id) from car_manager_test.car_import_history where status='applied') then raise exception 'Only latest applied import can be restored'; end if;
 select * into strict b from car_manager_test.car_import_backups where import_id=p_import_id;
 select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) into current_cars from car_manager_test.cars c;
 select coalesce(jsonb_agg(to_jsonb(a) order by a.historical_id),'[]'::jsonb) into current_aliases from car_manager_test.car_id_aliases a;
 if current_cars is distinct from h.details->'after_cars' or current_aliases is distinct from h.details->'after_aliases' then raise exception 'Database changed since import; rollback blocked'; end if;
 -- Test schema only. Existing IDs are never deleted.
 delete from car_manager_test.cars c where not exists(select 1 from jsonb_populate_recordset(null::car_manager_test.cars,b.cars_snapshot) s where s.id=c.id);
 update car_manager_test.cars c set name=s.name,model_year=s.model_year,rq=s.rq,rarity=s.rarity,drive_type=s.drive_type,tyre_type=s.tyre_type,guid=s.guid,rid=s.rid,is_prize=s.is_prize,is_active=s.is_active,image_url=s.image_url,last_updated=s.last_updated
 from jsonb_populate_recordset(null::car_manager_test.cars,b.cars_snapshot) s where c.id=s.id;
 if (select coalesce(jsonb_agg(to_jsonb(c) order by c.id),'[]'::jsonb) from car_manager_test.cars c) is distinct from b.cars_snapshot then raise exception 'Restoration verification failed'; end if;
 update car_manager_test.car_import_history set status='rolled_back',details=details||jsonb_build_object('rolled_back_at',now()) where id=p_import_id;
 return jsonb_build_object('import_id',p_import_id,'restored',b.car_count);
end; $$;
revoke all on function public.car_manager_test_rollback(bigint) from public,anon,authenticated;
grant execute on function public.car_manager_test_rollback(bigint) to authenticated;
commit;
