# Notice

`nextc-context` is MIT licensed (see `license` in `.claude-plugin/plugin.json`), with one file under the Apache License 2.0.

## hooks/lib/weather.ts

- Origin: `token-weather.mjs` from `https://github.com/anthropics/claude-code-playground`, commit `569c5283d9a0a7ee7938df85bb32e4f48cbb8c86`, folder `claude-code/mods/`.
- Copyright 2026 Anthropic PBC. Licensed under the Apache License, Version 2.0 (`SPDX-License-Identifier: Apache-2.0`). The licence text is in `LICENSE-APACHE-2.0.txt`. The upstream project ships no `NOTICE` file.
- Taken from it: the idea of a forecast icon, the history of the last 12 turn-end readings, the relative bar chart and the change since the last turn.
- Changed by nextc:
  - Rewritten in TypeScript as pure functions (`iconFor`, `pushReading`, `chart`, `deltaText`); the history lives in session state, not in a module variable.
  - One scale instead of two: the icon follows the row's own level (clear below half of `heavy_percent`, cloudy below heavy, showers at heavy, storm at act now), where upstream used five fixed bands at 25, 50, 75 and 90 percent and a fifth glyph.
  - Token counts use the row's own formatter; the forecast words and the accent colours (yellow, cyan, blue, magenta, red) are not used.
  - No own band: the pieces are segments of the context row, which the survey and width handling of the row apply to.
  - Upstream read `hasSurvey` and `bodyColumns` from the event; on this Claude Code build they are under `props`.
  - A chart needs two readings; one reading, or no change since the last turn, draws nothing.
