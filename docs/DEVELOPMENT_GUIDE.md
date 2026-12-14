# Development and maintenance guide

## Starting a task
Read AGENTS.md, PROJECT_OVERVIEW.md and latest PROJECT_STATUS.md. Inspect actual branch heads and relevant source. Ask owner only for missing requirements that materially affect the task. Agree scope and acceptance criteria; prefer grouped changes.

## Branches and testing
main/root publishes the live GitHub Pages app. Use development for changes and download its ZIP, extract into a fresh folder and open index.html for browser testing. Both branches use the same Supabase project. Current productionUploader=true on development too; do not use normal development mode for live imports or pack mutations. For car regression use ?regression=1 and verify banner and test RPC selection; it uses test cars and blocks pulls writes in client code, but is not a server security boundary. Do not assume all other operations are isolated. For write tests beyond car manager, arrange a separate test dataset/backend with owner approval.

Before release inspect diffs, validate JavaScript syntax where tooling permits, check SQL delimiters and transaction boundaries, verify login and read-only historical views, search/selection, relevant analytics and error handling. For car manager use test schema to verify valid/invalid input, conflicts, stale preview, duplicate import, history persistence, rollback/cancel and prize/legacy identity behaviour. Do not repeat previously passed tests unless affected by changes.

## Database changes
Inspect actual schema and grants before drafting SQL. Preserve IDs and pulls. Use transactions and explicit constraints; rehearse compatible migration with ROLLBACK where safe, remembering rehearsal is not a full functional test. Provide complete immutable commit-linked SQL, never ask owner to repair snippets. Obtain explicit approval before permanent execution. Historical production migration and rehearsal scripts are one-time records, not reusable update commands.

Before production mutation freeze relevant writes, export complete cars/pulls data locally, verify row counts and primary IDs, capture schema/policies and rollback plan appropriate to change. Free-plan CSVs are not full backups. Do not commit exports. Baselines must reflect current counts, not the December 2026 snapshot.

## Release
Confirm owner approval, exact commit and migration compatibility. Coordinate database permissions and authenticated app deployment to minimise outage. Check GitHub Actions Pages build for intended SHA; browser cache may serve old interface temporarily. Verify live login, historical records, changed features and relevant database integrity. If permission denied, check deployed version/session and RLS; do not restore anonymous access as a quick fix. If failure, stop and assess; reverting code alone does not undo database changes.

## Routine car updates
Use live Car Database tab, upload source JSON, review comparison, confirm LIVE import, refresh comparison/history. Stop on missing/conflict/error; do not bypass checks. No routine SQL. Rollback only for a genuine recovery need, latest applied import and subject to server safeguards. Keep local source and backups.

## Handover
Update PROJECT_STATUS.md after meaningful milestones with commit, actual test results, outstanding risks and next action. Update overview for durable architecture or business-rule changes. Clearly label user-reported evidence versus independent checks. Keep owner instructions short, with exact links, expected results and stop conditions.

Suggested new-chat prompt: Read AGENTS.md, docs/PROJECT_OVERVIEW.md, docs/DEVELOPMENT_GUIDE.md and docs/PROJECT_STATUS.md in Taz-4/Top-Drives-Companion-App development. Inspect relevant code before changes. Continue only the requested task; do not change main or production without explicit approval.
