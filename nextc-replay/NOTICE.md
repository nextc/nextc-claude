# Notice

`hooks/replay-theater.mjs` is derived from `replay-theater.mjs` in https://github.com/anthropics/claude-code-playground, folder `claude-code/mods/`, commit `569c5283d9a0a7ee7938df85bb32e4f48cbb8c86`.

Copyright 2026 Anthropic PBC. Licensed under the Apache License, Version 2.0 (SPDX: Apache-2.0); the text is in `LICENSE`. The upstream repository has no NOTICE file. The first two lines of the file are upstream's copyright and SPDX lines, kept as they were. This is not an official Anthropic product.

## Changes made

1. Header: added a line saying the file was modified (see this notice), and the explanation that it was repaired for Claude Code 2.1.330.
2. Band and pane hooks read `e.props.hasSurvey`, `e.props.bodyColumns` and `e.props.maxRows` (upstream read them off `e`, as in Claude Code 2.1.280). The band hook returns `next(e)` while `e.props.hasSurvey` is true, so it does not draw over a survey.
3. State moved from module variables to a `$.state` atom (`nextc-replay` / `replay`, shape tag `replay-1`), so it survives a reload. Rendering reads it with `read`, writes use `update`; the explicit `ui.invalidate` calls are gone because a state write redraws readers.
4. The command is `/nextc-replay` (upstream: `/replay`) and the pane id is `replay` (upstream: `replay-theater`). Registering the command is inside a `try`, and a failure goes to the debug log.
5. An edit is recorded after the call and only when it was not denied and did not fail (upstream recorded before the call). A `Write` reads the old file text before the call and builds the diff from it afterwards.
6. A stored step keeps at most the 12 diff lines it can draw plus its counts (added, removed, total lines); a turn keeps at most 200 steps. Stored lines are cut to 200 characters and control characters are replaced by spaces.
7. Nothing is recorded where no surface draws.
8. The hint row is optional (option `hint`, default off), shown from the end of a main-loop turn with edits until the next turn starts, and hidden while a replay is open.
9. Colours: the accent colours (magenta, cyan) are removed; headings are bold, the current step is inverse and other steps dim. Green and red stay on added and removed diff lines and counts. The border is dim.
10. The replay and the hint clear when the session ends with reason `clear` or `resume`.
11. The `tool.call` and `ui.close` hooks have a pass-through `.catch`; caught errors are written to the debug log only.
12. Added `engines` (`claude-code >=2.1.323`), a `types` declaration, a test file and a README. The upstream note that the band is one per session is dropped: each plugin has its own row.
13. Stored text also has bidi and zero-width characters (U+200B-U+200F, U+202A-U+202E, U+2066-U+2069) replaced by spaces, so an edited line cannot draw reordered (item 6 covered control characters only).
