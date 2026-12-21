# Project overview

Last reviewed: 14 December 2026. Basis: development source and dated project handover; database state is based on owner-reported SQL and screenshots, not a direct database connection.

## Purpose and scope
Personal companion for the mobile game Top Drives, recording pack openings and comparing observed outcomes against configured game odds. Not a game integration, automated pack opener or public multi-user product. Owner values simple operation, free hosting and preservation of historical records. Car updates should require one JSON upload, not routine SQL.

## Origin and owner intent
The owner has played Top Drives for years, enjoys analysing data and has a personal interest in cars and motorsport. The game resembles Top Trumps. The original spreadsheet tracked pack luck and cards pulled. Community AI-built projects in the Top Drives Discord, including [RacingCrest](https://www.patreon.com/cw/RacingCrest), inspired the move to an app. The original app was predominantly developed with Gemini as a single HTML file; on 14 December 2026 the project was substantially reworked with ChatGPT into the current modular structure (date interpreted from the contemporaneous development record).

The app remains a personal logger. A public version might be considered only once stable and a very low-cost operating model is clear; a subscription of a couple of pounds per month is an exploratory idea, not an approved requirement. Multi-user isolation, licensing, costs and security would require separate review before any public release.

## Functional map
| Area | Behaviour |
|---|---|
| Pack Logger | Date, card count, pack type, acquisition method, regular/non-regular flavour, ordered car slots; searchable car selection, duplicate indicators, save receipt and an optional Same as last pack switch. |
| Analytics & Statistics | Pack/card totals, recent activity, best pulls, rarity distribution, expected-versus-actual counts, high-rarity luck, timeline, most packed cars and RQ analytics. |
| Calendar Heatmap | Date-based activity, filters, month navigation and selected-day details including total packs and counts by canonical pack type, independent of rarity filters. Daily high-rarity luck is labelled explicitly. |
| Pack Search | Filtered statistics and matching packs/pulls, paging, individual and pack metadata editing/deletion. |
| Car Database | JSON preflight, automatic database snapshot, comparison categories, review/search, explicit import, audit history and rollback. |
| Global tools | CSV/JSON export of active pulls, undo of supported last mutations, authentication/logout. Undo is not a durable backup. |

## Architecture
Static HTML/CSS and vanilla JavaScript on GitHub Pages; Tailwind CDN and Supabase JS v2 CDN. No separate application server or build pipeline required by the current source. Browser authenticates through Supabase Auth and calls PostgREST tables and PostgreSQL RPCs. Supabase is the persistent source of truth; browser caches are not authoritative. GitHub main/root is the live site. Development branch is a code staging area, not a separate backend.

| File | Responsibility |
|---|---|
| index.html | App shell, tabs, forms, dialogs and script order. |
| styles.css | Custom presentation. |
| odds.js | Pack/acquisition defaults, canonical pack names and slot probability tables. |
| app.js | Supabase client, runtime flags, pack CRUD, search, duplicates, analytics, calendar, filters, export and undo. |
| app-auth.js | Email/password login, session handling, startup and logout. |
| car-import-preflight.js | Pure source JSON validation and normalisation. |
| car-import-compare.js | Identity matching, approved aliases and field-level diff. |
| car-import-ui.js | File upload and source preview. |
| car-compare-ui.js | Snapshot, comparison, import, history and rollback interactions. |
| docs/*.sql | Historical schema, test RPCs and production migration/rehearsal. Not recurring update scripts. |

## Data model
- public.cars: text primary id, name, model_year, rq, rarity, drive_type, tyre_type; added guid, rid, is_prize, is_active, image_url, last_updated. Unique non-null GUID/RID indexes. Primary id is stable internal identity, not necessarily current source RID.
- public.pulls: one row per revealed card, bigint identity id; date, pack_type, obtained, pack_subtype, car_name, car_rarity, car_rq, car_id, pack_group_id, slot_number, is_legacy and created_at are used by application logic. car_id is text with no FK to cars; preserve references explicitly. Pack group UUID groups cards; older ungrouped rows fall back to row id. Historical name/RQ/rarity are recorded values.
- public.pack_pulls: older table, empty at migration preflight; retained, access restricted. Do not assume permanently empty.
- public.car_id_aliases: verified historical_id to car_id mapping, FK to cars.
- public.car_import_history: identity id, timestamps, status, source metadata, counts and JSON details.
- public.car_import_backups: identity id, import reference, count, cars and aliases JSON snapshots.
- car_manager_test: isolated car management tables and test pulls table. Regression mode still reads live pull history; not a complete staging environment.

## Business rules
After a confirmed save, the logger still clears the pack details and cars, keeping the selected date and card count. Same as last pack is off by default. Switching it on copies the last confirmed pack type, source, regular status, flavour and count for one opening. The user chooses new cars and submits separately. Switching off restores prior form details. Manual edits take priority and a failed save keeps the form available for retry. Repeat settings are held only in the current page and cleared on Undo or sign-out.

Pack submit creates one UUID and inserts one row per selected card with 1-based slot number. Regular packs use subtype Regular; non-regular require flavour. Carbon Fibre/Fiber spelling is canonicalised to Carbon Fiber. Legacy pulls are retained but excluded from active calculations/export by is_legacy filtering (null or false is active). These originated in the owner's manually maintained spreadsheet: car details and RQ were typed by hand, some cards were not logged, typos are possible and no official car identifiers were recorded. They are historical evidence, not a statistically complete sample or reliable basis for tracking changes in car RQ. The original spreadsheet remains available to the owner. Both Top 10 tables and Pack Logger duplicate counts use the same exact car identity. The full authenticated catalogue snapshot indexes stable IDs, RIDs and GUIDs. A reviewed list links historical catalogue identifiers to stable IDs. Conflicts, unknown IDs, inactive cars and prize variants stay out of the packable ranking. The tables show exclusion totals and current model year, RQ and rarity. Historical cards remain in the log, filters and pack totals. Earlier selections in the current unsaved pack count towards the next slot's duplicate badge.

The current snapshot RPC returns cars only. The app also accepts an optional aliases array. The read-only collection audit checks the same reviewed list alongside public.car_id_aliases. Keep both definitions in sync using the parity test. Never merge by display name alone. Do not alter the database alias table without accounting for the import rollback guard.

odds.js is the configured probability reference. The owner compiled official game pack odds into a spreadsheet and supplied it to Gemini for implementation. The current transcription and freshness have not been independently verified. Expected counts sum per-slot rarity probability / 100. Groups use pack_group_id or row id; regular/non-regular variant chosen from subtype, with regular fallback. Multi-card group slots map to five probability slots via floor((slot-1)*5/group size)+1, clamped 1–5; one-slot variants use slot 1. High-rarity luck = actual Legendary+Epic+Ultra Rare divided by expected count for those rarities, times 100; no positive expectation returns null in helper. Do not reinterpret filtered or unknown pack odds without checking implementation and owner intent. Historical recorded values and current master-car attributes serve different purposes.

## Car database update
Source is a nonempty JSON array (historically cars_final.json obtained from the community challenge companion [Top Drives Records](https://github.com/TiagoXavi/topdrives-records), as confirmed by the owner). Required source fields: rid, guid, name, year, rq, class, drive, tyres, prize. Unique nonempty RID/GUID, integer year/RQ, nonnegative RQ, boolean prize. Class S/A/B/C/D/E/F maps to Legendary/Epic/Ultra Rare/Super Rare/Rare/Uncommon/Common. Normalised source marks active true. Filename is not identity.

Upload -> preflight -> authorised snapshot -> compare unchanged/modified/new/missing/legacy/conflict -> review -> explicit confirm -> atomic RPC -> refresh comparison/history. Missing or conflicting identities block import; no automatic deletion or fuzzy identity repair. Server validates source and stale snapshot, locks tables, backs up cars/aliases, updates/inserts and checks final count. Production RPCs: car_manager_snapshot, car_manager_import, car_manager_history, car_manager_rollback; test equivalents use car_manager_test_ prefix. Latest 50 history summaries shown. Rollback targets latest applied import, checks current snapshot and references from both pull tables, restores and verifies cars. Do not use live rollback as a test.

Eight approved apostrophe-related legacy matches preserve old primary IDs while storing source identifiers: Alfa Romeo 6C 2500 Villa d'Este; Lotus 2-Eleven; Nissan Silvia J's (S13); Nissan Silvia K's (S14a); Peugeot 402 Darl'mat; Plymouth HEMI 'Cuda; Ram Dodge Li'l Red Express Truck; Vauxhall Insignia VXR. Exact mappings in comparison code and SQL. Apostrophes were removed historically to fix dropdown display; never rekey these records casually.

Prize cars belong in master database but not ordinary pack selection or eligible analytics population. Development search uses the same cached catalogue snapshot as the rankings, filtering active non-prize cars with apostrophe-insensitive substring matching and RQ ordering. UI filtering is not proof of server-side pack eligibility enforcement.

## Security and operational constraints
Single owner email/password login; owner-specific RLS on cars/pulls and owner checks in SECURITY DEFINER RPCs. Anonymous grants removed in production migration. Browser publishable key is not a secret or authorisation boundary. Never include service-role keys or passwords. Public repository contains implementation and owner identifier in historical SQL; identifier is not a credential but avoid unnecessary duplication. No independent unauthorised-account penetration test completed.

## Known limitations and open questions
- First live import #1 reported applied: 5627 updated, 856 added, 6483 source, 856 prize. Final refreshed comparison and independent production integrity check outstanding; pre-migration pulls baseline 15270, not a permanent count.
- Test rollback, invalid source, duplicate import UI and eight legacy dropdowns tested; live rollback intentionally not tested. Edit search and analytics regression not independently completed.
- Free plan; local CSV data backups verified, not full database backups or rehearsed restores. Backup retention strategy not defined.
- No automated test suite visible in repository. CDN versions, snapshot performance, upstream licensing, odds freshness and future product roadmap can be reviewed separately if requested.
- productionUploader is true after approved release, including on development; local ZIP is not automatically safe. Regression write guard is client-side only.
- Historical migration scripts have fixed baseline checks and must not be rerun for routine imports.

See DEVELOPMENT_GUIDE.md for safe workflow and PROJECT_STATUS.md for evidence and chronology.

## Design and possible future features
The owner is satisfied with the current dark dashboard: easy to use and easy on the eyes. Preserve its visual identity unless a specific redesign is requested. Card photos are a potential future enhancement; Top Drives Records may provide imagery, but availability, licensing, attribution and hosting implications have not been verified. No image integration or commercialisation work is authorised by this note.
