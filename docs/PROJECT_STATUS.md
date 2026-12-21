# Top Drives Companion App — project status

Updated 2026-12-14. Development baseline: 9a462895c560a5a075f12172bbd773c701ec008b.

## Current state
- main is the production baseline (97f1dbe72e6ad2c600ec02b7d9cb772e0019901c). Work on development; do not merge without user approval.
- Car Database tab, local JSON validation and searchable preview implemented in car-import-preflight.js and car-import-ui.js. No importer writes implemented. Browser testing pending.
- SQL draft in docs/car-database-schema-draft.sql. User previously reported cars columns guid, rid, is_prize, is_active, image_url, last_updated and tables car_id_aliases, car_import_backups, car_import_history, cars, pulls. Exact schema and permissions not independently verified; do not rerun migration blindly. Test schema car_manager_test reported in prior handover, verify before use.

## Safety and decisions
- Preserve existing car IDs and all pulls; legacy pulls remain reference-only. Prize cars belong in master data but not pack eligibility.
- Preview file locally first; compare with existing cars before any writes. Never infer identity aliases without verification. Do not delete cars.
- Test isolated from production; existing app may still connect to live Supabase. Do not log/edit packs in a test session unless isolation verified.
- Import requires authenticated server-side control, atomic writes, audit, backups and tested rollback. Never expose service_role credentials in browser or GitHub. Review security before enabling writes. Repository is public; do not store credentials or private data here.

## Next checkpoint
1. Verify how development is served without changing production Pages configuration.
2. Open Car Database tab and upload actual cars_final.json. Record validation result and total/prize/packable counts. Check search and navigation. No SQL needed for this step.
3. Implement read-only comparison and identity conflict reporting after verifying actual source and existing car schema.
4. Implement isolated import, backup/rollback tests and security review before production approval.

Update this document after each verified milestone. Distinguish committed code from tested behaviour and user-reported database state.

## Verified checkpoint — 2026-12-14
- GitHub Pages serves main/root. Former preview repository redirects to current repo; local extracted development ZIP used for testing.
- User screenshot confirms JSON validation passed: 6,483 total, 5,627 packable, 856 prize. Import disabled; no database writes by preview. Search interaction not separately verified.
- Source filenames may vary; validate JSON contents, not exact filename. Next: read-only database identity comparison.

## Schema verification — 2026-12-14
User supplied information_schema results: public.cars has only id, name, model_year, rq, rarity, drive_type, tyre_type. car_manager_test.cars has all seven plus guid, rid, is_prize, is_active, image_url, last_updated. Earlier query against public.cars failed because guid does not exist; do not assume production migration applied. Next verify row counts and identifier samples in both schemas before implementing matching. No migration or database writes authorised at this checkpoint.

## Baseline identity verification — 2026-12-14
User SQL results: public.cars and car_manager_test.cars each contain 5,627 rows. Test has zero populated GUIDs/RIDs, zero prize flags, 5,627 active rows. Existing IDs are name/year based (example AC_3000ME_1979). Source preview has 5,627 packable and 856 prize cars; equal counts do not prove identity. Preserve existing IDs; initial matching must use verified source data, unique exact name/year candidates and explicit conflict review, not automatic fuzzy matching. Obtain actual source JSON and read-only test car export to validate matching and field formats before implementation. No database writes.

## Full dataset comparison — 2026-12-14
Read-only exported test cars (5,627) compared locally with source JSON (6,483 unique RIDs and GUIDs). 5,619 exact id/RID matches; all match year, RQ, rarity, drivetrain, tyres and prize status; 828 name differences. Eight unmatched old IDs have corresponding non-prize source candidates differing only by apostrophe removal: Alfa_Romeo_6C_2500_Villa_dEste_1949, Lotus_2-Eleven_Scharged_2007, Nissan_Silvia_Js_(S13)_1988, Nissan_Silvia_Ks_(S14a)_1996, Peugeot_402_Darlmat_1937, Plymouth_HEMI_Cuda_1970, Ram_Dodge_Lil_Red_Express_Truck_1978, Vauxhall_Insignia_VXR_Ssport_2016. Verify one-to-one mapping and attributes before accepting; preserve original primary keys. 856 prize source records absent by RID. Next implement read-only comparison with explicit legacy mapping and conflict detection; no writes enabled. Raw exports not committed.

## Legacy mapping approval — 2026-12-14
User confirmed all eight apostrophe discrepancies are solid matches and explained that apostrophes were deliberately removed in an old app version because dropdown lists failed to display those cars. Explicit mappings approved; retain old primary keys and store canonical source RID/GUID. Regression-test dropdown search, selection and display with apostrophes before deployment. Approval covers identity mappings, not database writes or production deployment.

## Comparison engine implementation
Added car-import-compare.js on development (538b8b5ae483511ae48c8ddb33ec55feb8259fcd). Pure comparison with explicit eight approved mappings, duplicate checks, conflict and missing flags, field-level differences. Not yet wired into UI or executed against full datasets; next run regression tests and connect read-only comparison interface. No writes.

## Browser comparison checkpoint
User screenshots confirm source validation 6,483 total / 5,627 packable / 856 prize and offline comparison 5,619 modified / 856 new / 8 legacy / 0 unchanged / 0 missing / 0 conflict. Field-level results visible; confirm import disabled. Search/filter interaction not separately verified. User finds two-file snapshot workflow clunky. Final workflow must require only source JSON upload, automatically retrieve current database through authorised read path, compare, review, then authorised atomic backup/import. CSV is temporary test mechanism; remove mandatory snapshot and hardcoded 5,627 baseline restriction before production. Next implement authorised test-schema read path and completeness checks, then controlled import and rollback. No production changes.

## Delivery scope lock — 2026-12-14
Primary goal: one JSON upload, automatic current Supabase retrieval, comparison and review, explicit confirmation, atomic backup/import, verified rollback, preserve existing IDs and historical pulls, exclude prize cars from pack eligibility. User approved email/password login for entire app but explicitly wants to avoid scope creep. Supabase account created by user; no credentials recorded. Minimum authentication and owner-only database authorisation are dependencies, not separate product goals. Remaining sequence: (1) implement and test login on development without breaking production; inspect existing grants/RLS before any permission changes; (2) authorised automatic test-schema retrieval, completeness checks, remove mandatory CSV and fixed count; (3) atomic test import with backup/history, stale-preview protection and no deletion; (4) verify rollback, historical pulls, prize filtering, apostrophe dropdowns and repeat import; (5) coordinate production migration and deployment only with explicit approval. No unrelated UI redesign or features. Last verified browser comparison 5619 modified, 856 new, 8 legacy, zero missing/conflict. Keep this file current after each meaningful checkpoint. Authentication code and automatic retrieval not yet implemented.

## Authentication checkpoint
Development email/password login implemented in app.js, index.html and app-auth.js; startup data load deferred until login and automatic pack-name update removed from startup. User confirmed successful login after password reset. No credentials recorded. Session persistence, logout and historical data display still need verification. Existing database permissions unchanged; next inspect grants/RLS and implement owner-authorised test-schema retrieval. Production unchanged. Password entered in SQL editor may remain in query history; recommend rotating via supported password reset flow.

## Automatic retrieval checkpoint
User confirmed login and current pack records; persistent session on hosted app and password recovery deferred to final checks. Added docs/car-manager-test-read.sql (owner UID restricted SECURITY DEFINER read-only RPC, empty search_path, authenticated execute only), replaced mandatory CSV with RPC snapshot and count validation, removed fixed baseline count, added refresh button. SQL not yet executed; browser test pending. Existing production grants/RLS unchanged. Next atomic test import and backup/rollback after retrieval verified.

## Single-file retrieval verified
User executed read RPC SQL successfully and browser screenshot confirms automatic retrieval of 5,627 test cars, 5,619 modified, 856 new, 8 legacy, zero missing/conflict/unchanged. No CSV required. Next implement atomic test import and backup; inspect actual test audit/backup table definitions before writing migration. Confirm import remains disabled. Production unchanged.

## Test schema verification
User confirmed all four table column definitions, history and backup GENERATED ALWAYS identity IDs, cars primary key and partial unique GUID/RID indexes, alias FK and distinct-ID check, history status check and backup FK/count check. Test pulls has identity and primary key. Import must not touch pulls. Ready to implement atomic test importer; no further schema inspection planned.

## Atomic import draft
Committed docs/car-manager-test-import.sql (3ce1249a0dcaa03203af9ddce229d6e8e9e543e6): owner-only RPC, exact stale snapshot comparison, server-side validation and explicit legacy mapping, locks, backup/history, update/insert and final count check. Not executed or SQL-tested. Rollback and UI wiring pending; keep Confirm Import disabled until rollback is implemented and tested. No production changes.

## Core test workflow passed (2026-12-14)
User installed import and rollback RPCs and tested development ZIP. Import #1 applied: 5627 updated, 856 added. Refresh: 6483 unchanged, all other categories zero. Independent SQL confirmed 6483 total, 5627 non-prize, 856 prize, 6483 distinct GUID/RID, applied history #1, backup #1 with 5627 snapshot rows and all 5627 original IDs preserved. Rollback UI reported 5627 restored; refresh returned original comparison (5619 modified, 8 legacy, 856 new, zero unchanged/missing/conflict). Rollback RPC checks exact restored cars snapshot before success. Pending independent rollback audit verification, persistent history/rollback recovery, negative tests, production security and pack eligibility/dropdown regression. Production untouched. Current rollback UI only retains ID in browser memory.

## Handover checkpoint
Added docs/car-manager-test-history.sql: owner-only RPC returns latest applied ID and latest 50 audit summaries without exposing backup snapshots. Draft not installed or tested; UI integration pending. Next: wire history retrieval on authenticated Car Database access and after import/rollback, recover rollback ID after reload, handle errors without enabling stale actions, test import/reload/rollback and verify exact backup equality and audit status. Then negative tests, prize eligibility, apostrophe dropdown regression, owner-only production RLS and deployment approval. Do not change main or production without explicit approval. User prefers grouped development and clear YOUR ACTION steps. Test via development ZIP, live pack logs must not be edited during testing.

## Persistent history UI code checkpoint — 2026-12-14
- Committed development-only browser integration for owner-only `public.car_manager_test_history()` RPC (SQL already in `docs/car-manager-test-history.sql`). The Car Database tab displays the 50 most recent audit summaries, the latest applied import, and a manual history refresh button.
- Authentication startup and Car Database tab access request history. Successful import and rollback responses also refresh server audit state. Rollback ID is recovered from Supabase rather than browser memory; history errors or uncertain responses disable import and rollback rather than using stale IDs.
- The SQL file has NOT yet been installed in Supabase, and the new UI has NOT been browser-tested. Existing atomic import/rollback test passes remain valid; do not repeat initial schema, match or backup work.
- **User next actions:** (1) In the same Supabase project used for isolated `car_manager_test`, open SQL Editor and execute the complete `docs/car-manager-test-history.sql` script (test history RPC only). (2) Download the development ZIP from GitHub, unzip to a new folder and open index.html, sign in and open Car Database. Confirm history shows prior rolled_back import #1 and rollback stays disabled when no applied import exists. (3) Upload the same validated JSON, compare, confirm one TEST import, close/reopen or reload app, and check that rollback is available without re-uploading JSON. Roll back and verify the history entry changes to rolled_back and the comparison returns to 5,619 modified / 856 new / 8 legacy after Refresh comparison. (4) Share screenshots/results, especially any history errors.
- Pending user SQL installation and live validation; no production deployment or production data change is authorised. Subsequent work: independent rollback audit verification, negative tests and prize/apostrophe regressions before production security review.

## Persistent rollback verified — 2026-12-14
- User installed history RPC and confirmed import #1 rolled_back, then applied #2 (5627 updated, 856 added), reloaded and rolled back without JSON re-upload. Both history entries show rolled_back. User SQL returned 5627 total cars, 0 prize, 0 applied imports, 2 rolled_back imports, 2 backups. Counts and audit verified; independent row-by-row comparison remains pending.
- User reported native rollback confirmation did not appear, despite existing window.confirm code. Replaced rollback confirmation with explicit in-app modal identifying import ID, consequences, Cancel and Confirm TEST rollback; refresh invalidates pending confirmation. Browser test pending. No SQL or production changes.
- Next: download fresh development ZIP, apply one test import, test Cancel leaves applied history unchanged, then confirm rollback and verify history. Continue negative tests, prize eligibility, apostrophe dropdowns and security review before production approval.

## Rollback confirmation verified — 2026-12-14
User screenshots confirm import #3 applied, in-app modal displayed correct ID and consequences, Cancel closed modal with #3 still applied, and explicit confirmation rolled back #3. Refreshed comparison retrieved 5627 cars, 5619 modified, 856 new, 8 legacy, zero missing/conflict/unchanged; all three audit entries rolled_back and rollback disabled. Core positive workflow complete in test. Independent SQL counts previously verified after #2; exact independent row comparison and negative/security/regression tests remain. Next inspect backup schema and verify exact restored snapshot; test invalid source, repeat import, prize eligibility and apostrophe dropdowns without modifying live pulls. No production approval or changes.

## Regression mode checkpoint — 2026-12-14
User confirmed import #4 applied, repeat comparison 6483 unchanged and all other categories zero, Confirm TEST import disabled. SQL verified 6483 total/unique IDs/GUIDs/RIDs, 5627 packable and original IDs preserved, 856 prize. Development app adds explicit ?regression=1 mode, banner, test snapshot car searches and analytics population filtered to active non-prize, apostrophe-insensitive test search, client-side block of pulls insert/update/delete/upsert. Normal mode unchanged; this is not server-side security. Browser test pending. Keep #4 applied. No SQL changes or production deployment.

## Pack Logger regression verified — 2026-12-14
User confirmed regression banner, historical pulls visible, Nissan Silvia J's (S13) selectable with DUP x2 and correct RQ/rarity, all seven remaining approved legacy cars searchable/selectable. Five SQL-confirmed prize cars (RAESR Gen 2, Porsche 919 Hybrid Evo, Renault R.S. 2027 Vision, RAESR Tachyon Celeri Concept, RAESR Tachyon Tartarus Concept) excluded; Silvia control selectable. Pack Logger regression passes; edit search and analytics not independently tested. Import #4 remains applied. Next negative source validation and security review; no production changes.

## Invalid source protection verified — 2026-12-14
User confirmed invalid JSON object rejected with Expected a non-empty car array, import disabled, #4 remains applied, valid source re-upload restores 6483 unchanged and zero differences. No writes performed. Next read-only grants/RLS audit of public and test schemas and RPC permissions; edit/analytics regression and additional server-side negative checks remain. No production changes authorised.

## Production preparation draft — 2026-12-14
Security audit: all eight tables RLS enabled; public pulls permissive anonymous CRUD and broad grants including TRUNCATE; public cars public read and broad grants; pack_pulls empty. Production baseline 5627 cars, 15270 pulls. Four test RPCs deny anon execute and allow authenticated with owner check. Draft production SQL and gated UI prepared; gate remains false. SQL not executed or validated against production. Before approval inspect actual pulls FK/type, sequence privileges, views/dependencies, verify external backup, test release and explicit confirmation, ensure rollback cannot remove referenced cars. No production changes.

## Production preflight reviewed
CSV confirms 5627 cars, 15270 pulls, pulls.car_id text without FK, pulls.id bigint identity BY DEFAULT, pack_pulls FK ON DELETE SET NULL, no public views or ordinary sequences reported. Draft rollback now checks both pull tables; identity sequence resolved dynamically. Production gate remains false. External backup and release testing still required; no SQL executed.

## Manual production data backup verified
Owner exported cars and pulls CSVs locally. Direct CSV inspection confirmed 5627 cars (7 columns), 15270 pulls (14 columns), all primary IDs nonempty and unique, no malformed rows. pack_pulls empty, no export needed. CSVs not committed to repository. Data-only backups, not full database/schema restore; no restore rehearsal performed. Production activation remains disabled and release validation outstanding.

Release checklist added in docs/PRODUCTION_RELEASE.md; live history labels corrected. Gate remains false; production approval and validation pending.

Owner approved deployment subject to final validation. Rechecked original CSVs and constraints. Added transactional migration rehearsal ending ROLLBACK and baseline guard. Rehearsal must succeed before committing migration. Production unchanged.

Production migration reported successful by owner following successful rehearsal. Approved production activation enabled; live acceptance pending. Historical data not modified by GitHub deployment.

## First live import succeeded — 2026-12-14
Owner confirmed live login, historical pulls and analytics visible, initial comparison 5619 modified / 8 legacy / 856 new / zero missing or conflicts. Screenshot confirms live import #1 applied at 14:52:25, 5627 updated, 856 added, 6483 source cars, 856 prize; rollback enabled. Final refreshed comparison and independent production integrity verification pending. Do not roll back live import for testing.

## Documentation package
Added README, PROJECT_OVERVIEW, DEVELOPMENT_GUIDE and AGENTS on development. Documentation only; no application or database changes. Source provenance, odds provenance and owner roadmap remain open for clarification. Live import final verification remains outstanding.

## Owner background and product intent
Owner supplied original spreadsheet motivation, Gemini single-file history, community inspiration, upstream Top Drives Records URL, official odds spreadsheet provenance, legacy data limitations, current design preference and exploratory card imagery/public subscription ideas. Incorporated in PROJECT_OVERVIEW and AGENTS. Date interpreted as 14 December 2026 from contemporaneous history. Documentation only; no new feature or production approval. Final live integrity verification remains outstanding.

## Favicon — 2026-12-14
Owner approved emerald playing-card/car SVG favicon and publication to main. Added favicon.svg and relative icon link in index.html; no JavaScript or database changes. Browser appearance pending owner verification.

## Calendar pack context — 2026-12-14
Owner approved development-only daily pack totals and breakdown by canonical pack type, using group ID or individual row ID fallback; counts use all active daily pulls regardless of rarity filters. Daily High-Rarity Luck label and explanatory tooltip added; formula unchanged. Filtered-empty message distinguishes no matching cars from no pulls. Browser acceptance pending; no production or database changes. Favicon previously confirmed visible by owner after fresh deployment.

## Calendar browser acceptance
Owner screenshot confirms 14 December shows 1 Carbon Fiber pack and unchanged 180.6% high-rarity luck. Owner reports testing another day and toggling rarity filters without changing pack counts. Tooltip and empty-day behaviour not explicitly confirmed. Ready for owner release approval; main and database unchanged.

## Luck model prototype — 2026-12-14
Owner approved development-only mathematical prototype, base resale values, unchanged historical odds and four guaranteed one-card packs (both variants). Latest CSV independently checked: 116 rows sum to 100%; full machine comparison to odds.js still pending. Added guaranteed pack definitions and defaults, and exposed existing Super Carbon default. Pure prototype luck-model.js is not loaded by UI. Independent-slot percentile approximation uses total resale value and midrank ties; capped at 25 cards, no percentile for totals outside model support. Expected totals use repeated constituent slots. No database or main changes. Browser integration, dropdown persistence checks, automated JS tests and full odds audit pending. Prior calendar merge approved and branches synchronised before this work; Pages deployment not independently verified.

## Luck interface preview
Added visible descriptions and aggregate eligible-group summaries in Analytics and selected-day Calendar. Existing high-rarity headline retained separately for comparison. Exact independent-slot convolution only up to 25 eligible cards; larger periods show N/A percentile pending scalable model. Unknown variants and incomplete groups excluded from new summary with count. One-time default dropdown migration retains custom options. JS syntax and synthetic CF aggregate checked; full CSV cell audit and browser testing pending. No main or database changes.

## Luck preview browser acceptance — 2026-12-14
Owner screenshots confirm Analytics and Calendar rendering and four new pack dropdown options. Analytics shows 486 eligible groups, 51 excluded, 78 high-rarity cards / 72.35 expected (107.8%), $3,885,500 / $4,021,473.13 (96.6%); percentile N/A due to 25-card limit. 14 December matches synthetic test: 180.6%, 215.9%, 96.2 percentile, one eligible group. Old daily high-rarity strip remains visible despite hidden attribute; remove duplicate safely. Next diagnose exclusions by reason/type with read-only data, complete CSV audit, scalable percentile and period integration, simplify descriptions and fix percentile formatting. No pack submission tested. No main or database changes.

## Exclusion diagnostic preview
Owner screenshot shows existing timeline 118.9% (86 actual / 72.3 expected), new eligible summary 107.8% (78 / 72.35). Added read-only exclusion reason breakdown in new summaries; no changes to eligibility or odds. Synthetic unknown and incomplete groups checked. Owner to expand Analytics 'Why packs were excluded' and send counts. Scalable percentile, graph selector and full CSV audit remain pending. No main or database changes.

## Ceramic Lite odds clarification
Owner diagnostic screenshot: 32 Ceramic Lite Regular missing odds, 10 Steel mixed metadata/unknown rarity, 9 Aluminium one-card groups. Owner confirmed Regular Ceramic Lite has identical odds to Not regular; added explicit variant alias and synthetic five-card test passed. Expected coverage 518/537 pending browser verification. Steel and Aluminium remain excluded pending evidence; no historical data changes. Main unchanged.


### 14 December 2026 — historical pack corrections verified
Owner ran targeted production SQL correcting 29 Steel rarity typos (Commonm to Common) and nine single-card Aluminium records confirmed by owner as Racing Packs. Verification returned remaining_typos=0, corrected_racing_packs=9. Seven typo rows lacked a matching master car; references were deliberately left unchanged. With the development Ceramic Lite odds fix, projected coverage is 537/537; browser verification remains outstanding. No main branch code change. Next: verify coverage, then complete statistical luck and remove temporary diagnostics.


### Statistical luck extension
Owner corrected final single-card Ceramic Lite to Racing Pack via live app; exclusion warning disappeared. Development model now uses Fourier inversion for >25 cards, full support when feasible, otherwise a circular window at least +/-20 standard deviations (Chebyshev tail bound 0.25%). Four 30-card median-region comparisons against exact convolution agreed within 0.000001 percentile points. UI labels method and retains conditional plain-English exclusion explanation. Browser performance and full-history output still need testing; timeline, scale and duplicate indicators pending. Main unchanged.


### Shared probability engine and UI refinement
Owner confirmed 537 eligible, zero excluded, full-history statistical percentile 41.8 and acceptable loading. Development now exposes eligible actual/expected rarity counts, uses shared model for variance table, bars, calendar high-rarity and timeline high-rarity, and adds dynamic value contributors, neutral typical percentile and scale. Duplicate overview and daily indicators removed. JS syntax checked; synthetic CF plus incomplete Ceramic verifies eligibility/counts. Browser regression pending; timeline metric selector and original CSV audit outstanding. Main and database unchanged.


### Luck period and timeline release
Owner approved direct main deployment without another local ZIP. Added overview periods (all, last 100/50/20 logged groups, last 7/30 local calendar days); timeline three metrics and cumulative/20/50/100 eligible-group windows. Statistical graph samples at most about 25 points including latest for performance. Mock canvas synthetic 31-pack test passed all 12 metric/window combinations against model summary. Browser regression for new controls and original odds CSV audit remain outstanding. No database changes.


### Production browser confirmation — 14 December 2026
Release 6020de6 deployed to main; owner screenshots confirm live period selector (last 30 days: high 103.0%, weighted 96.4%, percentile 44.4), dynamic explanation, pack-tier table and cumulative high-rarity graph 112.5%. Remaining smoke checks: all-time overview, weighted/statistical cumulative endpoints, rolling windows, Calendar, Pack Search and Pack Logger. Original odds CSV cell-by-cell audit outstanding. No further database changes. Next chat should read AGENTS.md and project documentation, inspect current branch heads, and confirm remaining checks before new work.


### Production acceptance — 14 December 2026
Owner confirmed all-time overview (112.5% high, 96.8% weighted, 41.8 percentile), matching weighted/statistical cumulative graph endpoints, rolling windows, Calendar, Pack Logger and Pack Search. Last 20 overview: 150.2%, 111.9%, 80.5 percentile. 537 eligible groups, zero excluded, 2795 cards. Luck release functionally accepted by owner. Remaining independent audit: original pack odds CSV cell-by-cell against odds.js. Minor optional polish: daily contributor text can round a nonzero expected shortfall to '0.0 fewer'; statistical graph colour can differ from neutral typical band. No code or database changes in this checkpoint. Next session: agree priorities before modifying code.


### Pack odds audit closed — 14 December 2026
Owner's original in-game transcription archived unchanged at [manual-pack-odds-v1.6.1.csv](reference/manual-pack-odds-v1.6.1.csv); original and archived Git blob SHA 53a080c436d81d7fcddf4a007bb96dcae3fe637c. All 116 slot distributions (13 pack types, 24 variants, 812 rarity values including zeros) total 100% and match odds.js after normalising names. Owner-approved single-card guarantees and Ceramic Lite Regular alias are additional definitions. Cross-check against [Top Drives Records MainPacks.vue](https://github.com/TiagoXavi/topdrives-records/blob/main/src/components/MainPacks.vue) found 10 of 13 pack types matching corresponding definitions; not every variant is independently represented. Three differences: Carbon Fiber lowest slot (app 2.5% Super Rare / 97.5% Rare vs TDR 5% / 95%) confirmed by owner in-game screenshot of standard pack; Ceramic Lite lowest two slots (app 5% Rare / 95% Uncommon vs TDR Premium Lite 10% / 90%) confirmed for pictured Winter Wonderland Premium Lite variant, not necessarily every variant; Sapphire lowest slot (app 5% Epic / 95% Ultra Rare vs TDR 5% Epic / 95% Super Rare) retained by explicit owner decision because pack unavailable in store; direct verification pending, non-blocking. In-game displayed drop rates take precedence, owner CSV is approved reference, TDR is secondary cross-check only. No odds, runtime code, historical records, main branch or database changes required. Audit closed for development purposes; automated regression tests remain a separate next step.

### Search odds comparison alignment — 14 December 2026
Development Search now uses shared eligible actual/expected counts and denominator for pack-level comparisons; all matching records remain browsable, with exclusion note and no expected percentages when no eligible cards. Card-level filters retain actual-only results. Both Analytics and Search calculate percentage-point differences before rounding and label Difference (pp). JS syntax passed; mocked DOM tests of actual Search function with complete CF, incomplete Ceramic, mixed, all-ineligible, rarity, RQ and keyword cases passed. Browser acceptance and production deployment pending. No database or odds changes.

### Search alignment browser acceptance — 14 December 2026
Owner screenshots confirm all-time 542 eligible packs, zero excluded, 2820 cards, 87 high-rarity cards vs 77.77 expected (111.9%); Cash filter 87 packs/435 cards, reset restores totals; Ultra Rare filter 65 packs/72 cards, 100% actual, expected odds and differences omitted with explanation. Owner explicitly approved promotion to main. No database changes. Production browser smoke check pending.

### Automated testing foundation — 14 December 2026
Owner approved Stage 1 to reduce ZIP testing. Added dependency-free Node regression suite tests/regression.test.cjs and GitHub Actions workflow .github/workflows/regression.yml on development. Independently executed 812 CSV comparisons and complete CF fixture against current source; matched. Full Node suite and hosted workflow result not yet confirmed. Remaining: Search DOM/filter tests, car import tests, non-deterministic large percentile reference tests, safe online preview without production writes. No runtime, odds, main or database changes. Stage 4 feature ideas deferred until testing foundation complete.


## 2026-12-14 — Stage 1 online preview acceptance

Automated regression tests pass for odds, luck, search and car import comparison. Separate public Pages preview: https://taz-4.github.io/Top-Drives-Companion-App-Test/ ; workflow in Taz-4/Top-Drives-Companion-App-Test checks development every 30 minutes (schedule may be delayed), or manual dispatch, tests before deployment, replaces Supabase endpoint/key and rejects other Supabase URLs in published files. First deployment run 49411060719 succeeded. Test-only database bootstrap and synthetic seed scripts installed by owner; six RLS-enabled tables, seven cars, 600 pulls, 120 packs. Owner confirmed login, analytics, calendar, CF search, single-card test submission (121 packs/601 cards), no corresponding production record, and Undo. Car Manager upload counters are not database totals; full import/rollback and negative authorization tests in separate preview remain unverified. Misleading LIVE labels in preview Car Manager and inconsistent recent pull ordering observed; track as follow-ups. Single-card CF submission is not eligible for standard pack odds; verify exclusion in browser. Production unchanged. Routine ZIP testing replaced by online preview for ordinary UI work; retain explicit production approval and database safeguards.


### 15 December 2026 — search performance development
Owner reported car search statement timeout; error occurs before duplicate lookup. Development adds five-minute in-memory search caches, paginated eligible-car reads (normal mode), duplicate history reads, exact count/unique ID checks, invalidation after pull mutations, car import/rollback and logout. Failed duplicate lookup allows selection without badges. Expired data is not served on refresh failure. No SQL or main changes. Browser and workflow verification pending; global connection indicator and wider analytics error handling not yet implemented.

### 15 December 2026 — search cache browser acceptance
Owner confirmed isolated preview search fast, NEW/DUP badges correct, Test Car 7 count 3→4 after submission and 4→3 after Undo (screenshots), and expected edit/delete counts (owner report). Owner checked refresh test. Existing development regression workflow 49563371659 passed. Full production-scale performance, cache expiry/failure handling, manual refresh indicator and dedicated cache automated tests remain outstanding. Main and production database unchanged; release requires explicit approval.

### 15 December 2026 — production search and dropdown alignment
Production merge 9f559f6 passed Pages and regression workflows. Owner reported intermittent timeout initially, then ~3 seconds cold search and instantaneous subsequent searches. Outage cause unconfirmed. Owner approved aligned dropdown layout; development uses fixed badge/RQ/rarity columns, edit dropdown retains no duplicate badge. Browser visual acceptance pending. No database changes.

### 15 December 2026 — dedicated pack entry layout
Owner approved removal of redundant Recent Logged Pulls panel in favour of Pack Search. Development centres logger at max 900px, retains single-line aligned search results with tighter mobile metadata spacing, removes recent-table-only queries on startup/tab switch/mutation. Pack Search, undo, exports, cache invalidation and historical data retained. Desktop/mobile acceptance and regression verification pending; no SQL changes.

### 15 December 2026 — logger receipt acceptance
Owner screenshots confirm desktop single/five-card receipt, expansion and Undo message; owner reports Pack Search works and mobile layout looks good. Added conditional bottom scroll clearance for open car suggestions and singular card wording. Retest bottom dropdown clearance and check mobile search before release. Failed save handling remains untested; production unchanged.

### 17 December 2026 — Pack Logger header on development
Reused the car-and-cards favicon beside the white heading. Font weight distinguishes Top Drives from Pack Logger. Header controls wrap in groups, keeping the export buttons together. All 17 Node tests passed locally. Static checks confirmed the heading, SVG path, button IDs and handlers. Width estimates at 320–1440 px used seven fonts. Check the test site on desktop and mobile with Undo ready and after logging a test pack. No database or production changes.

### 17 December 2026 — Sticker Book stage 1
Owner approved the header and it was released as main cd15d779; Pages logs and deployed artifact confirmed the new title and SVG. Started the Sticker Book on development with a standalone, read-only collection audit and development plan. Added three regression fixtures executing the audit SELECT using a local in-memory SQLite database: identity resolution and exclusions, empty collection, and the original isolated seven-car seed. All three passed; real PostgreSQL execution and owner-reported production/test audit totals are pending. No runtime changes, database writes, image uploads or production changes in this checkpoint.

### 21 December 2026 — car identity and ranking consistency on development

Both Top 10 tables and the Pack Logger now count by the same catalogue identity. Model year, current RQ and current rarity are displayed together. Ties use RQ, name, year and ID. Search filters and historical odds still use recorded values. The read-only collection audit combines the same reviewed identifiers with any database aliases and reports conflicts. No production or schema change. Do not insert aliases casually, as the existing rollback checks compare the alias snapshot.

The two older calculations were reproduced against an owner export. The replacement tables matched in an offline Node test with simulated Supabase reads and DOM. The collection query produced the same eligible totals in SQLite. Separate regression cases cover version splits, alias collisions, prize exclusion, duplicate badges, ties, pagination and the SQL mapping. All 27 tests passed locally. Preview UI and live PostgreSQL remain unverified. Check both unfiltered tables and logger badges on the isolated preview before release. No private pull records are included.

### 21 December 2026 — distinguish replacement cars by year

The owner will correct historical prize selections manually. Added a leading model year to replacement suggestions and the selected preview, including keyboard selection. The stored car name and save behaviour are unchanged. All 28 tests passed locally. Replayed the five catalogue selections offline with no saves. No edits to historical data or automatic reassignment of prize IDs. Confirm on preview before release.

### 21 December 2026 — repeat the previous pack once on development

Added Same as last pack below the save receipt. It appears after a confirmed submission and turns off after each successful save. The switch restores only the pack settings and keeps the chosen date. New cars and a new pack group are required. The control preserves selected cars, clears on Undo and sign-out, and cannot overwrite a different card count mid-entry. The earlier car identity and year changes were released in ebc5396.

All 34 local Node tests passed, including six new offline logger cases covering back-to-back special and regular packs, draft restoration, failed saves, Undo, cleanup and pending submissions. Static markup checks passed. Browser acceptance on the isolated preview remains outstanding. No database changes or production release for the switch.
