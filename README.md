# FAULT//LINE

*Find structure among the chaos.*

FAULT//LINE is an offline desktop app for tracking apartment maintenance: properties, buildings, units, rooms, the fixtures inside them, and the issues attached to each one. Built by QCPUNKS.

## What it does

- Browse the same records as a node graph, cards or a list.
- Track fixtures by count, or promote one to an individual record ("kitchen outlet beside sink").
- Log issues against a unit, room, fixture group or single fixture, and keep the resolution history.
- Record occupancy changes on a timeline, with corrections that keep the original entry.
- Duplicate a unit's layout or apply a template without copying its history.
- Export a unit summary to CSV.

Unknown counts stay unknown instead of becoming zero, and resolving an issue never silently marks a fixture as good.

## Privacy and data

- No account, telemetry or network requests.
- Records are stored unencrypted in the app's local storage, so anyone with access to your computer account can read them.
- Do not store resident names, access codes or passwords.
- There is no full backup and restore yet. CSV export is a summary and cannot rebuild your workspace.

All bundled demo data is fictional.

## Run it

Requires Node.js, Rust and the [Tauri 2 Linux prerequisites](https://v2.tauri.app/start/prerequisites/).

```sh
npm ci
npm run tauri dev
```

Choose **My workspace** in the top bar to enter your own records.

```sh
npm test                            # domain tests
npm run tauri build -- --no-bundle  # release binary
```

## Built with

Tauri 2, Rust, React 18, TypeScript and Vite.

## Status

Early release. SQLite storage, backup and restore, stock tracking, work orders and preventive maintenance are currently being re designed
and will be included during the transition into the new year

## License

Copyright Jevante Boxley. All Rights Reserved.
Copyright QCPUNKS. All Rights Reserved.
