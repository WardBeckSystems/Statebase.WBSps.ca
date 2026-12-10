# Test: STATE-A-BASE

The console's one copy of names and picks in the Tap: want (POST), get (GET), the pipe of changes.

## Automated

From the XTM ([XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca), where this repo is a submodule):

```sh
node tools/module-test.mjs Statebase.WBSps.ca
```

It runs what [test/module-test.json](test/module-test.json) lists:

- links: every link in this repo's Markdown and HTML resolves, files tracked by git, `#anchors` on their headings
- rust: `cargo test` of `wbs-statebase` in the Audio Tap's checkout
- browser: the XTM built and opened headless, TIMING → STATE-A-BASE pressed: at least 1 modules; STATE-A-BASE shown; `.sb-row`; no part spilling out of a module, no script error
- api (when the Tap answers on :8467, GET only): `/api/statebase` answers 200 JSON with the listed keys

Exit 0: every part passed or was skipped. A failure says why under the summary table; the screenshot is in the scratch folder.

## By hand

Start the Audio Tap (`http://localhost:8467`) and open the XTM.

1. Open TIMING → STATE-A-BASE: the red screen shows REV and KEYS.
2. Name an M494 line (INTERCOM) or a masking tape: a new row comes down the pipe (revision, key, value), newest on top.
3. Open a second XTM window: the same name shows there.
4. Stop the Tap: the module says NO TAP and keeps its own copy.
5. `curl http://localhost:8467/api/statebase` lists every value; `?since=<rev>` only the changes after it.

## Links

[.github/workflows/links.yml](.github/workflows/links.yml) checks every Markdown link on each push, pull request and weekly
(two at a time; a 429 counts as fine). Outside links from here: add `--external` to the command above.
