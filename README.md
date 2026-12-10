# Statebase.WBSps.ca

STATE-A-BASE: the module of the Ward-Beck console that only handles state. What the user names and picks lives
once, here: every window and every machine on one Tap sees the same.

| | |
|---|---|
| **want** | `POST /api/statebase {key: value \| null, …}` → `{rev}`. A change asked for; `null` removes the key. |
| **get** | `GET /api/statebase` → `{rev, values}`: everything that is. |
| **the pipe** | `GET /api/statebase?since=<rev>` → only the changes after that revision. A gone key comes down as `null`. |

What it holds today, from the XTM:

- the placement picked on the map, and its inputs
- every masking tape (text, colour, drawing)
- every position name
- the router's fall-backs and receiver picks

It is kept in `statebase.json` beside the Tap's log, so a `.WBS` console file carries it.

| Folder | |
|---|---|
| `rust/` | the Tap plugin (crate `wbs-statebase`), mounted in the Ward-Beck Audio Tap as `modules/Statebase.WBSps.ca` |
| `web/` | the XTM's client (`statebase.ts`) and the STATE-A-BASE face (`index.ts`, `statebase.css`), mounted in the XTM as `Statebase.WBSps.ca/` |

Test procedure and link check: [TEST.md](TEST.md).

© 2016 Tony Kuzub. Ward-Beck Systems is a trademark. Licensed under the Apache License 2.0; maintainer: i@like.audio
