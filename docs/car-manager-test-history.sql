begin;
create or replace function public.car_manager_test_history()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is distinct from '406845e4-dab1-45cb-9936-ff0f7966ffca'::uuid then raise exception 'Access denied'; end if;
 return jsonb_build_object('latest_applied_id',(select max(id) from car_manager_test.car_import_history where status='applied'),'imports',coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from (select id,started_at,finished_at,status,source_name,source_car_count,added_count,updated_count,prize_count,details->>'rolled_back_at' as rolled_back_at from car_manager_test.car_import_history order by id desc limit 50) h),'[]'::jsonb));
end; $$;
revoke all on function public.car_manager_test_history() from public,anon,authenticated;
grant execute on function public.car_manager_test_history() to authenticated;
commit;
