# nextc-agents

A mod for Claude Code that shows who is working on what. It has two parts: an agents pane that opens when you ask for it, and one dim summary row above the prompt while agents exist. Nothing opens, collapses or pops up by itself, and the mod raises no toast.

It only observes. It never denies, rewrites or approves a tool call, an agent spawn or a turn, and it sends nothing to an agent.

## What it shows

**The row**, drawn above the prompt only while the roster holds a running, pending, waiting or idle agent (or a workflow loop that made a tool call in the last minute) and the pane is not open:

```
agents: 2 running, 1 idle · tasks 1/3 done · /nextc-crew
```

With no agents, or once every agent is done, there is no row. Narrow windows drop the task count and the command hint first.

**The pane**, opened with `/nextc-crew`: one line per agent (two in a narrow pane), teams first, children under the agent that spawned them. Each line says who, what it was asked to do or the task it is on, its status, how long it has run, its progress (its own todo list, else its share of the team's tasks), how many tool calls it made and its current tool. A team's shared task list heads its block, with the tasks nobody owns underneath. Buttons: Collapse and Expand.

## Command

`/nextc-crew [off]`

- `/nextc-crew` opens the pane. Where no pane can be shown (no room, or no screen such as `claude -p`), it answers with the same content as text.
- `/nextc-crew off` closes the pane.

## Options

None.

## What it reads and writes

- Reads: the engine's agent list, the tool calls of agent loops (a tool name and its file name or description, never a command line), the task tools (`TaskCreate`, `TaskUpdate`, `TaskList`) and each agent's `TodoWrite`.
- Writes: session state only, nothing on disk, nothing stored between sessions. `/clear` and a resumed session start it from zero and close the pane.
- Timer: a 5-second roster refresh, only while the pane is open and an agent is working.
- Where no surface draws, nothing is read and no timer starts.

## Install

```
claude plugin install nextc-agents@nextc-claude
```

Needs Claude Code 2.1.323 or later. If the old `nextc-hud` plugin is installed, uninstall it first (`claude plugin uninstall nextc-hud@nextc-claude`): its agents pane and this one would both draw.

## Known limits

- Model-written text (descriptions, task subjects) is stripped of control characters and cut to 60 characters before it is shown.
- Workflow agents and engine forks are not in the roster; they count only as "unlisted" for a minute after their last tool call.
- What split-pane teammates report to the roster is unverified.
- The pane's and the row's look has not been checked on a real screen; the tests cover the content on the terminal and desktop surfaces.
