-- TEST ONLY. Seed disposable records once.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id='83abb812-85ec-4ce5-94e6-467e5c1ee198'::uuid) THEN RAISE EXCEPTION 'Wrong project'; END IF;
 IF EXISTS (SELECT 1 FROM public.cars) OR EXISTS (SELECT 1 FROM public.pulls) THEN RAISE EXCEPTION 'Expected empty test tables'; END IF;
END $$;
INSERT INTO public.cars(id,guid,rid,name,model_year,rq,rarity,drive_type,tyre_type,is_prize)
SELECT 'test-'||i,'test-guid-'||i,'test-'||i,'Test Car '||i,2020, (ARRAY[15,25,35,45,60,75,90])[i],(ARRAY['Common','Uncommon','Rare','Super Rare','Ultra Rare','Epic','Legendary'])[i],'RWD','Performance',false FROM generate_series(1,7) i;
INSERT INTO public.pulls(date,pack_type,obtained,pack_subtype,car_name,car_rarity,car_rq,car_id,pack_group_id,slot_number,is_legacy)
SELECT current_date-(120-p), 'Carbon Fiber', CASE WHEN p%2=0 THEN 'Cash' ELSE 'Gold' END, 'Regular',c.name,c.rarity,c.rq,c.id,md5('preview-pack-'||p)::uuid,s,false
FROM generate_series(1,120) p CROSS JOIN generate_series(1,5) s
JOIN public.cars c ON c.id='test-'||CASE WHEN s<=2 THEN 3 WHEN s=3 THEN 4 WHEN s=4 THEN CASE WHEN p%10=0 THEN 5 ELSE 4 END ELSE CASE WHEN p%40=0 THEN 7 WHEN p%8=0 THEN 6 ELSE 5 END END;
COMMIT;
SELECT (SELECT count(*) FROM public.cars) AS cars,count(*) AS pulls,count(DISTINCT pack_group_id) AS packs FROM public.pulls;
