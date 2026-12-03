# Writing the tiun skill

The reader is a coding agent in the middle of a task. It needs to know what to do, what never to do, and where to look next. Write for that.

## Structure

- **SKILL.md** has, in order: what tiun is, Step 0 discovery, the routing table ("When to do what"), numbered load-bearing rules, one minimal example, and decision cues.
- **References** each cover one topic. Start with when to use the file, then the flow, then code, then "Common mistakes".
- **Commands** are a few lines that say which reference to follow. They never repeat its content.

## Patterns that work

- **Numbered rules** for things that break integrations: bold the rule, then one or two sentences on why and what to do instead. Refer to them by number elsewhere ("Rule 18").
- **Decision cues**: `User says "..." → do this. Route to x.md.` Use the words users actually type.
- **Symptom → cause → fix tables** for troubleshooting. Start from what the user sees.
- **Ask, don't guess** when a choice changes the generated code (pricing model, environment, repeat purchases). Say so explicitly.
- **Version gates** next to the feature: "`tiun.checkProductAccess()` (`@tiun/sdk` 0.12.0+)".

## Wording

- Short sentences. Active voice. Say what to do before what not to do, unless the "never" is the point.
- Use the docs' names exactly: `productAccess`, `referenceId`, **Settings → Environment setup**.
- Code in backticks. Dashboard paths in bold.
- No marketing, no comparisons with other providers, no "simply" or "just".
- Placeholders like `YOUR_SNIPPET_ID` and `p-test-pro`, never real IDs.

## Code samples

- Copy them from docs.tiun.io, or reduce a docs sample. Don't invent APIs, fields, events or endpoints.
- Keep them minimal: the tiun part only, with the framework part as small as it can be.
