# Working on the tiun skills repo

This repo publishes one Agent Skill, `skills/tiun-sdk`, plus slash commands, plugin manifests and the MCP config. Agents read the skill to write real payment code, so a wrong sentence here becomes a broken checkout somewhere else.

## Rules

1. **Stay upstream-faithful.** Every API name, field, endpoint and code pattern must match [docs.tiun.io](https://docs.tiun.io) ([llms-full.txt](https://docs.tiun.io/llms-full.txt)). If the docs don't cover something, the skill points to the docs or support@tiun.io. It doesn't invent a snippet.
2. **One skill for now.** Don't split `tiun-sdk` into several skills. An agent that loads only one of them can skip a rule and break an integration. Revisit this when migration flows are added.
3. **Keep SKILL.md small.** It's loaded in full every time the skill triggers: at most 500 lines and about 6,500 tokens (`node scripts/check.mjs` measures it). SKILL.md holds discovery, routing, the load-bearing rules and decision cues. Everything else goes in `references/`. When you add to SKILL.md, move something out.
4. **Every reference is routed.** A new file in `references/` gets a row in SKILL.md's "When to do what" table and in the README's "What the skill covers" table. The checks fail otherwise.
5. **Don't weaken a load-bearing rule silently.** `scripts/check.mjs` has a list of rules (`INVARIANTS`) that must stay in the skill. If a docs change really retires one, change the rule and the invariant in the same PR and say why.
6. **No marketing in instructions.** The skill tells agents what to do. It doesn't pitch tiun or compare it to other providers.
7. **Nothing secret, anywhere.** No real snippet IDs, API keys or customer data in the skill, commands, evals or tests.

## Layout

| Path | What |
|---|---|
| `skills/tiun-sdk/` | The published skill. Only this folder ships (`scripts/build-skills.sh`) |
| `commands/` | Slash commands for the Claude Code and Cursor plugins. Keep them thin: point at a reference, don't copy it |
| `.claude-plugin/`, `.cursor-plugin/`, `.mcp.json` | Plugin manifests and MCP config. The checks keep them in agreement |
| `evals/` | Test cases and runner. Not published |
| `scripts/` | `check.mjs` (repo checks), `build-skills.sh` and `deploy-skills.sh` (publishing) |

## Before a pull request

```bash
node scripts/check.mjs
node --test scripts/*.test.mjs
```

CI runs both, plus the publish build, on every pull request.

For a change to the skill's content:

1. Bump `metadata.version` in `skills/tiun-sdk/SKILL.md` (patch for wording, minor for new guidance, major when old guidance becomes wrong).
2. Add an entry to `CHANGELOG.md`, with the SDK versions it covers.
3. Before a release, run `evals/run.sh` and paste the summary into the README's "Eval results".

## Syncing with the docs

A bot opens pull requests here when the docs, the backend or the snippet change. Review them like any other pull request: the checks above still apply.
