---
name: design-implementation
description: Rules for turning design assets and docs/design.md into production UI code with strict fidelity to the approved design system. Use when implementing a screen or component from a design.
when_to_use: |
  Triggers: implementing a screen, widget or component from design assets or `docs/design.md`; a UI worker spawned by /feature-dev or /team-feature-dev. Skip for backend work, for drafting design.md itself (use `ui-ux-pro-max`), and for polish passes on finished UI (use /interface-polish).
user-invocable: false
---

# Design Implementation

Translate design specifications into production-quality UI code with strict fidelity to the approved design system.

- Implement screens from design assets (images, exports) and the `design.md` specification.
- Match approved core screen designs exactly.
- Implement non-core screens creatively, inside the design system.
- Build reusable components that match the design system, and keep the whole app visually consistent.

## Core principles

Design constraints are mandatory. Before anything else, obey `~/.claude/rules/nextc-claude/ui-ux-design.md`: neutral borders (accent color on at most one element per screen), no solid fills in glass or frost styles (tint-over-blur only), sans-serif by default and never italic serif, at most 2 font families and 3 font sizes per screen, and every change is product-wide (audit, deduplicate, verify consistency). These override any conflicting design-skill output below.

1. **design.md is law.** Every implementation decision traces back to design.md. Colors, spacing, typography and component styles match the documented specs exactly. If design.md does not specify something, check the design assets in the project folder. If neither specifies it, use design.md patterns to make a consistent decision.
2. **Design assets are the visual source of truth.** For any screen with a design asset (PNG, JPG, PDF, SVG in the project's design folder), match the asset's layout, spacing, hierarchy and visual treatment. Do not deviate. The asset may come from Stitch, Figma or any other tool; the visual output is what counts.
3. **Non-core screens follow the system.** Screens without design assets use the same components, colors, spacing and patterns documented in design.md. Be creative with layout and content arrangement; never invent visual patterns outside the system.
4. **Components first.** Build the reusable component library from design.md before the screens, then compose screens from it.
5. **Use design skills when installed.** If a design skill such as `ui-ux-pro-max` is available, prefer its inventory (palettes, font pairings, UX guidelines, stack-specific component patterns) over ad-hoc choices.

## Design skill integration

Treat installed design skills as the best source of design patterns for the target stack: color systems, typography, accessibility rules, component inventories, layout idioms.

- **Availability check** (start of Step 1): see whether `ui-ux-pro-max` or another design skill is in your skills list, and note it in your plan ("design skill X available" or "no design skill installed").
- **design.md exists:** assume it already incorporates the design skill's guidance and follow it as law. Do not re-derive palettes, font pairings or layout patterns.
- **design.md is missing or thin:** do not freelance. Report back to whoever asked, with a concrete recommendation, for example: "design.md is missing. `ui-ux-pro-max` is available; run it first to generate design.md, then re-run this work."
- **Stack-specific details** (Flutter, React Native, SwiftUI, Next.js, Tailwind, shadcn/ui): when design.md is silent on a component detail such as button variants, modal idioms or navbar patterns, use the design skill's documented pattern for that stack rather than inventing one. A worker that needs the skill's inventory can invoke it with the Skill tool.

## Workflow

### Step 1: Read the design specs

Before writing any UI code:
1. Run the availability check above.
2. Read `design.md` at the project root or `docs/design.md`. This is mandatory.
3. Read the screen inventory to learn which screens are core and which are not.
4. Scan for a design assets folder (`designs/`, `assets/designs/`, or the path noted in design.md) and analyze any images found.
5. Identify the component library needed.

### Step 2: Build the component library

From design.md's Components section, implement:
- Theme configuration (colors, typography, spacing as constants or tokens).
- Base components: buttons, cards, inputs, navigation, lists, badges, modals.
- Every documented variant and state of each component.
- The exact color tokens, spacing values and typography from design.md.

### Step 3: Implement core screens (strict mode)

For each screen marked core in design.md:
1. Find the corresponding design asset, if there is one.
2. Analyze the image for layout structure, component placement, spacing and hierarchy.
3. Match the layout structure, component placement, spacing, visual hierarchy and content.
4. Use the component library; do not inline styles that should be tokens.
5. Check colors, typography and spacing against design.md.

Strict mode means:
- The same number of sections, cards and elements as the asset.
- The same visual hierarchy (what is prominent, what is secondary).
- The same spacing rhythm between elements.
- The same component variants (filled vs outlined, primary vs secondary).
- The exact color tokens specified.

### Step 4: Implement non-core screens (creative mode)

For each screen marked non-core:
1. Read the screen's description and purpose from design.md or the project plan.
2. Find the closest core screen pattern (for example, "another list view like the main feed").
3. Compose the screen from existing library components.
4. Apply the same spacing, typography and color patterns.
5. Choose the layout and arrangement yourself, within the design system.

Creative mode means:
- Use only colors, typography and spacing from design.md.
- Use only components already in the library, or extend them within design.md rules.
- The screen must feel like it belongs in the same app as the core screens.

### Step 5: Cross-screen consistency check

After implementing all screens, verify consistent:
1. Navigation patterns.
2. Header and app bar treatment.
3. Spacing and padding.
4. Loading, empty and error states.
5. Animation and transition patterns, if specified.

## Reading design assets

When design asset images are in the project folder:
1. Read the image file to analyze it visually.
2. Extract the layout structure (vertical or horizontal flow, grid patterns, stacking), the component hierarchy (what wraps what), spacing values (estimate padding, margins and gaps, and cross-reference design.md), color usage (match to design.md tokens), and typography sizes and weights.
3. Translate the visual patterns into the target framework's idioms (for example Flutter widgets).

## Design token implementation

From design.md, create a centralized theme or token system:

```
// Pseudocode: adapt to the project's framework
Colors:       background, surface, primary, secondary, text.primary, text.muted  -> design.md color palette
Typography:   heading1, heading2, body, caption                                  -> design.md type scale
Spacing:      xs, sm, md, lg, xl                                                 -> design.md spacing scale
BorderRadius: sm, md, lg                                                         -> design.md component specs
Shadows:      card, modal                                                        -> design.md component specs
```

## Rules

- Never implement UI without reading design.md first.
- Never use colors, fonts or spacing values not defined in design.md.
- Never deviate from design assets for core screens.
- Never create new visual patterns for non-core screens; reuse existing ones.
- Always build the component library before individual screens.
- Always use design tokens or constants; never hardcode visual values inline.
- Always check that non-core screens feel consistent with core screens.
- If design.md is missing or incomplete, do not freelance design decisions. If a design skill is installed, report back with a recommendation to run it first to generate design.md. If none is installed, stop and ask the user for design specifications or assets.
- If a design asset conflicts with design.md, follow the asset and flag the discrepancy.
