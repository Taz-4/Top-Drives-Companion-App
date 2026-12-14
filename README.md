# Top Drives Companion App

Personal, unofficial browser-based pack logger and analytics companion for Top Drives. Single-owner application, not a public multi-user service.

[Open the live app](https://taz-4.github.io/Top-Drives-Companion-App/). Sign in with the authorised Supabase account. No installation required.

## Features
- Pack Logger: record cards and pack metadata, review recent pulls, edit/delete and undo.
- Analytics & Statistics: rarity, expected odds, luck, duplicates and RQ.
- Calendar Heatmap: browse activity by date.
- Pack Search: filter historical packs and pulls.
- Car Database: upload source JSON, review changes, import and manage rollback.

## Documentation
- [Project overview](docs/PROJECT_OVERVIEW.md): architecture, behaviour and design decisions.
- [Development guide](docs/DEVELOPMENT_GUIDE.md): safe testing and releases.
- [Project status](docs/PROJECT_STATUS.md): dated checkpoints and outstanding verification.
- [AI instructions](AGENTS.md): standing project rules.
- [Original production release checklist](docs/PRODUCTION_RELEASE.md): historical migration reference, not a recurring procedure.

GitHub Pages serves main. Supabase stores persistent data. Do not run historical migration scripts or expose credentials. Development changes belong on development until explicitly approved.
