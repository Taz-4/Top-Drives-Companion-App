-- Read-only test endpoint. Run in Supabase SQL Editor as project administrator.
begin;
create or replace function public.car_manager_test_snapshot()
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
    from car_manager_test.cars c
  );
end;
$$;
revoke all on function public.car_manager_test_snapshot() from public, anon, authenticated;
grant execute on function public.car_manager_test_snapshot() to authenticated;
commit;
