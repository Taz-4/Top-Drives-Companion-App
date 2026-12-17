-- Collection audit only. Safe to run in either Supabase SQL editor.
-- One read-only SELECT. No tables, functions, permissions or data are changed.
-- Return aggregate counts only. No names, account details or raw pulls are exported.
--
-- Collection definition: a current active, non-prize car with at least one
-- non-legacy pull that resolves to exactly one master car. Never infer ownership
-- from a name/RQ alone. Exact IDs, verified aliases, RIDs and GUIDs are checked
-- together; conflicting identities are counted for review.
WITH active_pulls AS (
    SELECT id, car_id, car_name, car_rq, car_rarity
    FROM public.pulls
    WHERE is_legacy IS NOT TRUE
),
identifiers AS (
    SELECT DISTINCT car_id AS identifier
    FROM active_pulls
    WHERE car_id IS NOT NULL AND trim(car_id) <> ''
),
identity_candidates AS (
    SELECT i.identifier, c.id AS car_pk, 1 AS priority
    FROM identifiers i JOIN public.cars c ON c.id = i.identifier
    UNION ALL
    SELECT i.identifier, a.car_id AS car_pk, 2 AS priority
    FROM identifiers i
    JOIN public.car_id_aliases a ON a.historical_id = i.identifier
    JOIN public.cars c ON c.id = a.car_id
    UNION ALL
    SELECT i.identifier, c.id AS car_pk, 3 AS priority
    FROM identifiers i JOIN public.cars c ON c.rid = i.identifier
    UNION ALL
    SELECT i.identifier, c.id AS car_pk, 4 AS priority
    FROM identifiers i JOIN public.cars c ON c.guid = i.identifier
),
identity_resolution AS (
    SELECT identifier, count(DISTINCT car_pk) AS candidate_count,
           min(car_pk) AS car_pk, min(priority) AS priority
    FROM identity_candidates
    GROUP BY identifier
),
classified AS (
    SELECT p.*, c.id AS resolved_car_id, r.priority,
           CASE
               WHEN p.car_id IS NULL OR trim(p.car_id) = '' THEN 'missing_id'
               WHEN r.candidate_count IS NULL THEN 'unknown_id'
               WHEN r.candidate_count <> 1 THEN 'conflicting_id'
               WHEN c.is_active IS NOT TRUE THEN 'inactive'
               WHEN c.is_prize IS NOT FALSE THEN 'prize_or_unknown'
               ELSE 'eligible'
           END AS match_status
    FROM active_pulls p
    LEFT JOIN identity_resolution r ON p.car_id = r.identifier
    LEFT JOIN public.cars c ON r.candidate_count = 1 AND c.id = r.car_pk
),
pull_counts AS (
    SELECT resolved_car_id, count(*) AS pull_count
    FROM classified
    WHERE match_status = 'eligible'
    GROUP BY resolved_car_id
),
eligible_catalogue AS (
    SELECT c.id, c.rarity, coalesce(p.pull_count, 0) AS pull_count
    FROM public.cars c
    LEFT JOIN pull_counts p ON p.resolved_car_id = c.id
    WHERE c.is_active IS TRUE AND c.is_prize IS FALSE
),
totals AS (
    SELECT count(*) AS total, count(*) FILTER (WHERE pull_count > 0) AS collected,
           coalesce(sum(pull_count), 0) AS matched_pulls
    FROM eligible_catalogue
),
rarity_totals AS (
    SELECT coalesce(rarity, 'Unknown') AS rarity, count(*) AS total,
           count(*) FILTER (WHERE pull_count > 0) AS collected
    FROM eligible_catalogue
    GROUP BY coalesce(rarity, 'Unknown')
),
-- These are candidates for a later manual identity review, never counted
-- as collected. Current RQ/rarity may differ from the historical record.
name_candidates AS (
    SELECT name, rq, rarity, count(*) AS candidates
    FROM public.cars
    GROUP BY name, rq, rarity
),
unresolved AS (
    SELECT c.*, coalesce(n.candidates, 0) AS name_candidates
    FROM classified c
    LEFT JOIN name_candidates n
        ON c.car_name = n.name AND c.car_rq = n.rq AND c.car_rarity = n.rarity
    WHERE c.match_status IN ('missing_id', 'unknown_id', 'conflicting_id')
),
summary AS (
    SELECT '01 Catalogue' AS section, 'All master cars' AS metric, count(*) AS value FROM public.cars
    UNION ALL SELECT '01 Catalogue', 'Active packable cars', total FROM totals
    UNION ALL SELECT '01 Catalogue', 'Active prize cars', count(*) FROM public.cars WHERE is_active IS TRUE AND is_prize IS TRUE
    UNION ALL SELECT '01 Catalogue', 'Inactive or unknown activity', count(*) FROM public.cars WHERE is_active IS NOT TRUE
    UNION ALL SELECT '01 Catalogue', 'Active cars with unknown prize status', count(*) FROM public.cars WHERE is_active IS TRUE AND is_prize IS NULL
    UNION ALL SELECT '01 Catalogue', 'Cars missing source GUID or RID', count(*) FROM public.cars
        WHERE guid IS NULL OR trim(guid) = '' OR rid IS NULL OR trim(rid) = ''
    UNION ALL SELECT '02 Collection', 'Unique collected', collected FROM totals
    UNION ALL SELECT '02 Collection', 'Remaining (not yet confirmed collected)', total - collected FROM totals
    UNION ALL SELECT '02 Collection', 'Completion %', coalesce(round(100.0 * collected / nullif(total, 0), 2), 0) FROM totals
    UNION ALL SELECT '02 Collection', 'Confirmed duplicate pulls', matched_pulls - collected FROM totals
    UNION ALL SELECT '03 History', 'All pull rows', count(*) FROM public.pulls
    UNION ALL SELECT '03 History', 'Legacy rows excluded', count(*) FROM public.pulls WHERE is_legacy IS TRUE
    UNION ALL SELECT '03 History', 'Non-legacy pull rows', count(*) FROM active_pulls
    UNION ALL SELECT '03 History', 'Older pack_pulls rows (excluded)', count(*) FROM public.pack_pulls
    UNION ALL SELECT '04 Identity', 'Confirmed eligible pulls', count(*) FROM classified WHERE match_status = 'eligible'
    UNION ALL SELECT '04 Identity', 'Via direct master ID', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 1
    UNION ALL SELECT '04 Identity', 'Via verified alias', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 2
    UNION ALL SELECT '04 Identity', 'Via exact source RID', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 3
    UNION ALL SELECT '04 Identity', 'Via exact source GUID', count(*) FROM classified WHERE match_status = 'eligible' AND priority = 4
    UNION ALL SELECT '04 Identity', 'Matched inactive cars', count(*) FROM classified WHERE match_status = 'inactive'
    UNION ALL SELECT '04 Identity', 'Matched prize or unknown prize cars', count(*) FROM classified WHERE match_status = 'prize_or_unknown'
    UNION ALL SELECT '04 Identity', 'Missing car ID', count(*) FROM classified WHERE match_status = 'missing_id'
    UNION ALL SELECT '04 Identity', 'Unknown car ID', count(*) FROM classified WHERE match_status = 'unknown_id'
    UNION ALL SELECT '04 Identity', 'Conflicting car ID', count(*) FROM classified WHERE match_status = 'conflicting_id'
    UNION ALL SELECT '05 Review', 'Unresolved rows (excluded from progress)', count(*) FROM unresolved
    UNION ALL SELECT '05 Review', 'Unresolved with one exact name/RQ/rarity candidate', count(*) FROM unresolved WHERE name_candidates = 1
    UNION ALL SELECT '05 Review', 'Unresolved with multiple exact candidates', count(*) FROM unresolved WHERE name_candidates > 1
    UNION ALL SELECT '05 Review', 'Unresolved with no exact candidate', count(*) FROM unresolved WHERE name_candidates = 0
    UNION ALL SELECT '06 Rarity', rarity || ' / total', total FROM rarity_totals
    UNION ALL SELECT '06 Rarity', rarity || ' / collected', collected FROM rarity_totals
    UNION ALL SELECT '06 Rarity', rarity || ' / remaining', total - collected FROM rarity_totals
)
SELECT section, metric, value FROM summary ORDER BY section, metric;
