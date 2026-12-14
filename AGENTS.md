# Instructions for coding assistants

Read README.md, docs/PROJECT_OVERVIEW.md, docs/DEVELOPMENT_GUIDE.md and the latest dated entries in docs/PROJECT_STATUS.md before changing anything. Inspect relevant source; historical notes are not current instructions.

- Work on development; never merge to main or modify production database without explicit owner approval for that release.
- Preserve historical pulls, existing car primary IDs and the eight approved legacy identity mappings. Do not delete legacy records or silently rewrite recorded RQ/rarity.
- Prize and inactive cars must remain excluded from ordinary pack selection. Do not broaden eligibility without owner approval.
- This is a single-owner personal app. Avoid unrelated features, redesigns, paid services and unnecessary complexity.
- Treat browser controls as UX, not security. Maintain owner-only server checks and RLS. Never publish passwords, service-role keys, tokens or raw personal exports.
- Development ZIPs can access production. Check productionUploader and regressionMode before testing; never assume a branch is an isolated database. Do not mutate live pulls or import/rollback live cars during tests.
- Group related changes. Give clear YOUR ACTION instructions, exact links, complete SQL scripts rather than manual edits, expected outcomes and a stopping point.
- Verify changes before claiming success; distinguish code inspection, execution, user-reported results and unresolved checks.
- Update project status after meaningful checkpoints and overview/guide when durable behaviour changes. Do not claim background work is running.

- Retain the current dark dashboard and usability. Card imagery and possible low-cost public access are exploratory only; do not implement without a separate request. Legacy spreadsheet records are incomplete and manually entered, not valid probability samples.
