// Copyright 2026 Anthropic PBC
// SPDX-License-Identifier: Apache-2.0
//
// Modified by nextc (see NOTICE.md): written for Claude Code 2.1.280, repaired
// for 2.1.330, state kept in $.state, quiet by default. Load with --plugin-dir.
//
// Replay Theater: records the file edits Claude makes in a turn, then lets you
// step through them in a pane, one diff at a time.

import { atom, read, update } from "claude-code";

const PLUGIN = "nextc-replay";
const PANE_ID = "replay";
const MAX_DIFF_LINES = 12;
const MAX_LCS_LINES = 400;
const MAX_STEPS = 200;
const MAX_LINE_CHARS = 200;
const EDIT_TOOLS = new Set(["Edit", "Write", "MultiEdit"]);

const EMPTY = { pending: [], steps: [], index: 0, isOpen: false, inBand: false, isHintOn: false };

// The tag changes whenever a stored step changes shape: the engine declines a
// value an earlier version stored, which outlives a reload.
const replay = atom({ plugin: "nextc-replay", key: "replay" }, EMPTY, { shape: "replay-1" });

// Writes to the debug log only (`claude --debug`); never shown to the person.
function debug($, where, err) {
  const detail = err instanceof Error ? `${err.message}\n${err.stack ?? ""}` : String(err);
  $.ui.log(`[${PLUGIN} ${where}] ${detail}`, { to: "debug" });
}

function relPath(cwd, path) {
  if (!path) return "(unknown file)";
  if (cwd && path.startsWith(cwd + "/")) return path.slice(cwd.length + 1);
  return path;
}

// SECURITY: file paths and file text come from the model; control, bidi and zero-width
// characters are replaced before they are stored and drawn, so a line cannot draw reordered.
function clean(text) {
  // eslint-disable-next-line no-control-regex
  return String(text).replace(/\t/g, "  ").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").slice(0, MAX_LINE_CHARS);
}

function splitLines(text) {
  if (text === undefined || text === null || text === "") return [];
  const lines = String(text).split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

// A line diff. Small inputs get an LCS diff, so unchanged lines show as
// context; large ones fall back to all-removed then all-added.
function diffLines(oldText, newText) {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  if (a.length > MAX_LCS_LINES || b.length > MAX_LCS_LINES) {
    return [...a.map((t) => ({ op: "-", t })), ...b.map((t) => ({ op: "+", t }))];
  }
  const n = a.length, m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ op: " ", t: a[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ op: "-", t: a[i++] });
    else out.push({ op: "+", t: b[j++] });
  }
  while (i < n) out.push({ op: "-", t: a[i++] });
  while (j < m) out.push({ op: "+", t: b[j++] });
  return trimContext(out);
}

// Keep one line of context around each change, so a long file's Write shows
// the changed lines, not the whole file.
function trimContext(lines) {
  if (!lines.some((l) => l.op !== " ")) return lines.slice(0, MAX_DIFF_LINES);
  const keep = lines.map((l, k) =>
    l.op !== " " || lines[k - 1]?.op && lines[k - 1].op !== " " || lines[k + 1]?.op && lines[k + 1].op !== " ");
  const out = [];
  let skipped = false;
  lines.forEach((l, k) => {
    if (keep[k]) { if (skipped && out.length) out.push({ op: "~", t: "⋯" }); out.push(l); skipped = false; }
    else skipped = true;
  });
  return out;
}

function countChanges(diff) {
  let add = 0, del = 0;
  for (const l of diff) { if (l.op === "+") add++; else if (l.op === "-") del++; }
  return { add, del };
}

// A stored step keeps the lines it can draw plus the counts of the whole diff.
function toStep(tool, file, note, diff) {
  const { add, del } = countChanges(diff);
  const lines = diff.slice(0, MAX_DIFF_LINES).map((l) => ({ op: l.op, t: clean(l.t) }));
  return { tool, file: clean(file), note, add, del, total: diff.length, lines };
}

// What a Write will replace, read before the call: the file is gone after it.
async function textBefore($, e) {
  if (e.tool !== "Write" || !e.file_path) return null;
  try {
    if (await $.fs.exists(e.file_path)) return await $.fs.read(e.file_path);
  } catch (err) { debug($, "textBefore", err); }
  return null;
}

// Turns one finished tool call into one or more steps.
async function stepsFor($, e, before) {
  let cwd = "";
  try { cwd = await $.session.cwd(); } catch { /* keep the full path */ }
  const file = relPath(cwd, e.file_path);
  if (e.tool === "Edit") {
    return [toStep("Edit", file, e.replace_all ? "replace all" : "", diffLines(e.old_string, e.new_string))];
  }
  if (e.tool === "MultiEdit" && Array.isArray(e.edits)) {
    return e.edits.map((ed, k) =>
      toStep("MultiEdit", file, `edit ${k + 1} of ${e.edits.length}`, diffLines(ed.old_string, ed.new_string)));
  }
  if (e.tool === "Write") {
    return [toStep("Write", file, before === null ? "new file" : "rewrite", diffLines(before ?? "", e.content))];
  }
  return [];
}

function hintText(count) {
  return `▶ Replay: ${count} edit${count === 1 ? "" : "s"} (press r)`;
}

async function openReplay($) {
  const { steps } = await read($, replay);
  if (!steps.length) return false;
  await update($, replay, (s) => ({ ...s, index: 0, isOpen: true, inBand: false }));
  // The pane only takes the keyboard while nothing else holds it. Hide the
  // band first (it held the keys if its button was pressed), then open.
  await $.clock.sleep(200);
  const rows = Math.min(MAX_DIFF_LINES + 8, 22);
  const placed = await $.ui.open({ id: PANE_ID, title: "Replay Theater", focus: true, closeOnEscape: true, rows, columns: 58 });
  // No room for a pane (a narrow terminal): draw the replay in the band.
  await update($, replay, (s) => ({ ...s, inBand: placed?.isPlaced === false }));
  return true;
}

// The replay view: one step at a time. Drawn in the Pane, or in the band
// above the prompt when the surface can't place a pane.
async function replayView($, e, inBand) {
  const { Box, Text, Button } = $.ui.resolve(e);
  const { steps, index } = await read($, replay);
  const total = steps.length;
  if (!total) return Text({ dimColor: true, children: "No edits to replay." });
  const maxDiff = inBand ? Math.max(3, Math.min(MAX_DIFF_LINES, (e.props.maxRows || 20) - 7)) : MAX_DIFF_LINES;
  const k = Math.max(0, Math.min(index, total - 1));
  const step = steps[k];
  const width = Math.max(40, (e.props.bodyColumns || 100) - 4);
  const shown = step.lines.slice(0, maxDiff);

  // Green and red stay on a diff's added and removed lines; everything else is neutral.
  const diffRows = shown.map((l, n) => {
    const color = l.op === "+" ? "green" : l.op === "-" ? "red" : undefined;
    const line = `${l.op === "~" ? " " : l.op} ${l.t}`.slice(0, width);
    return Text({ key: `d${n}`, color, dimColor: l.op === " " || l.op === "~", wrap: "truncate-end", children: line });
  });
  if (step.total > maxDiff) diffRows.push(Text({ key: "more", dimColor: true, children: `  … ${step.total - maxDiff} more lines` }));
  if (!shown.length) diffRows.push(Text({ key: "empty", dimColor: true, children: "  (no line changes)" }));

  // The step list: one cell per step, the current one highlighted.
  const strip = steps.map((s, n) =>
    Text({ key: `s${n}`, inverse: n === k, dimColor: n !== k, children: ` ${n + 1} ` }));

  const go = (to) => update($, replay, (s) => ({ ...s, index: Math.max(0, Math.min(to, s.steps.length - 1)) }));
  const close = async () => {
    const { inBand: wasInBand } = await read($, replay);
    await update($, replay, (s) => ({ ...s, isOpen: false, inBand: false }));
    if (!wasInBand) $.ui.close({ id: PANE_ID });
  };

  return Box({
    flexDirection: "column", borderStyle: "round", borderDimColor: true, paddingX: 1,
    children: [
      Box({ flexDirection: "row", justifyContent: "space-between", children: [
        Text({ bold: true, children: "▶ Replay Theater" }),
        Text({ bold: true, children: `step ${k + 1} of ${total}` }),
      ] }),
      Box({ flexDirection: "row", children: strip }),
      Text({ bold: true, wrap: "truncate-start", children: step.file }),
      Box({ flexDirection: "row", gap: 2, children: [
        Text({ dimColor: true, children: `${step.tool}${step.note ? " · " + step.note : ""}` }),
        Text({ color: "green", children: `+${step.add}` }),
        Text({ color: "red", children: `-${step.del}` }),
      ] }),
      Box({ flexDirection: "column", marginTop: 1, children: diffRows }),
      Box({ flexDirection: "row", gap: 2, marginTop: 1, children: [
        Button({ key: "prev", label: "◀ Prev", hotkey: "p", onPress: () => go(k - 1) }),
        Button({ key: "next", label: "Next ▶", hotkey: "n", autoFocus: true, onPress: () => go(k + 1) }),
        Button({ key: "close", label: "Close", hotkey: "c", onPress: close }),
      ] }),
    ],
  });
}

export function register(on, options) {
  const isHintWanted = options?.hint === true;

  // Slash command: /nextc-replay opens the pane.
  on("session.start", async ($, e, next) => {
    const r = await next(e);
    try {
      await $.command.register({ name: "nextc-replay", description: "Replay Theater: step through the last turn's file edits" });
    } catch (err) { debug($, "command.register", err); }
    return r;
  });

  on("command.run", { command: "nextc-replay" }, async ($) => {
    const opened = await openReplay($);
    if (!opened) return { text: "Replay Theater: no edits in the last turn to replay." };
    const { steps } = await read($, replay);
    return { text: `Replay Theater: ${steps.length} edit${steps.length === 1 ? "" : "s"}` };
  });

  // Record an edit after the call, and only if it ran: a refused or failed edit
  // changed nothing, so it is not a step. Never blocks or alters the call.
  on("tool.call", async ($, e, next) => {
    if (!EDIT_TOOLS.has(e.tool)) return next(e);
    let before = null;
    try {
      if ((await $.session.surfaces()).length === 0) return next(e);
      before = await textBefore($, e);
    } catch (err) { debug($, "tool.call before", err); }
    const r = await next(e);
    try {
      if (!r?.deny && !r?.isError) {
        const steps = await stepsFor($, e, before);
        if (steps.length) await update($, replay, (s) => ({ ...s, pending: [...s.pending, ...steps].slice(0, MAX_STEPS) }));
      }
    } catch (err) { debug($, "tool.call record", err); }
    return r;
  }).catch(($, e, next) => next(e));

  // A new main-loop turn starts: drop the hint and any half-recorded turn.
  on("turn.start", async ($, e, next) => {
    if (!e.agentId) await update($, replay, (s) => ({ ...s, pending: [], isHintOn: false }));
    return next(e);
  });

  // At the end of a main-loop turn, the pending edits become the replay.
  on("turn.complete", async ($, e, next) => {
    const r = await next(e);
    if (e.agentId) return r;
    await update($, replay, (s) =>
      s.pending.length
        ? { ...s, steps: s.pending, pending: [], index: 0, isOpen: false, inBand: false, isHintOn: isHintWanted }
        : s);
    return r;
  });

  // A cleared or resumed conversation has no edits to replay.
  on("session.end", async ($, e, next) => {
    if (e.reason === "clear" || e.reason === "resume") await update($, replay, () => EMPTY);
    return next(e);
  });

  // The band above the prompt: the replay when the pane has no room, else the
  // hint with a button that opens the pane (only when the hint option is on).
  on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e);
    const s = await read($, replay);
    if (s.isOpen && s.inBand) return replayView($, e, true);
    if (!s.isHintOn || !s.steps.length || s.isOpen) return next(e);
    const { Box, Text, Button } = $.ui.resolve(e);
    return Box({
      flexDirection: "row", gap: 2, paddingX: 1,
      children: [
        Text({ dimColor: true, children: hintText(s.steps.length) }),
        Button({ key: "open-replay", label: "Replay", hotkey: "r", onPress: () => openReplay($) }),
      ],
    });
  });

  // The pane.
  on("ui.render", { component: "Pane" }, ($, e, next) => {
    if (e.requestId !== PANE_ID) return next(e);
    return replayView($, e, false);
  });

  // The person closed the pane (Escape): keep our flag in step.
  on("ui.close", async ($, e, next) => {
    if (e.id === PANE_ID || e.requestId === PANE_ID) await update($, replay, (s) => ({ ...s, isOpen: false, inBand: false }));
    return next(e);
  }).catch(($, e, next) => next(e));
}
