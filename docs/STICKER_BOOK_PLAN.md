# Sticker book development plan

## Scope and collection rules

Use the current dark dashboard and a dedicated Sticker Book tab. Collection
means a car has been logged at least once, regardless of its current in-game
garage ownership. The initial album is for active, packable cars. Legacy
spreadsheet records and prize cars remain separate unless the owner explicitly
changes this scope. Unresolved pull identities are reported for review.

The car master table is the catalogue. Pull records remain the source of truth
for collection ownership and duplicates. The internal car ID stays stable and
source GUID/RID and verified aliases support identity resolution. No matching
by display name alone. Historical RQ and rarity stay as logged. Future sticker
placement state must be stored independently of catalogue metadata and must
not create ownership in the absence of a confirmed pull.

## Stage 1: read-only collection audit

Run docs/sticker-book-collection-audit.sql once in the isolated test project's
SQL editor and once in the live project's SQL editor. It is a single SELECT
and returns aggregate counts only. Do not run historic migration scripts.
The read-only audit needs no schema change and does not write to either project.
Record actual counts, completion, unresolved rows and rarity breakdown.
If identity conflicts exist, investigate and report before including those
pulls in progress. The first test seed should show 7 packable cars, 5 collected,
2 outstanding and 600 eligible pulls. Actual test values can differ after
previous owner tests.

The audit fixture checks that IDs, aliases, RID/GUID matches and conflicting
identities are handled consistently. Name/RQ/rarity candidates are indicative
only and require review. The old pack_pulls table is counted separately.

## Subsequent stages

1. Review audit results. Add explicit brand and model metadata sourced from
   TDR's JSON and a stable image reference mechanism. Plan a versioned,
   additive staging migration including comparison, verified backups,
   import and rollback coverage. Do not re-key existing cars or rewrite pulls.
2. Build the read-only sticker book using the same definition as the audit.
   Include manufacturer completion, rarity, RQ, year, search and status filters.
   Validate complete retrieval, mobile layout and performance in the isolated
   app at https://taz-4.github.io/Top-Drives-Companion-App-Test/.
3. Add optional placement state with existing history placed by default and
   newly collected cars awaiting placement. Retest duplicates, edits, deletions,
   undo, catalogue imports, rollback, cache invalidation and logout.
4. Integrate shared car details into the Logger, Search, Analytics and Calendar.
   Use lazy loading and an image fallback so image availability cannot affect
   collection counts or block logging.
5. Review design and test results before any explicitly approved production
   schema change and release.

TDR source JSON already provides brand, onlyName, guid and rid. The prior
catalogue inspection found every one of 6,483 cars had a matching JPEG named
by its RID. RID is an identifier, so never reconstruct it from model name
or year. No image files will be added or storage purchased during Stage 1.
Image rights and hosting approach still need resolution before use; the album
can be built and tested with original placeholders meanwhile. Coordinate image
metadata changes and cache invalidation with the existing import workflow.
