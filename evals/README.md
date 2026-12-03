# Evals

These check that the skill produces working integrations. Each case scaffolds a fresh app, asks Claude Code to add tiun with the local skill, then grades the code with [`check-case.mjs`](check-case.mjs).

They live outside `skills/`, so they never ship in the published skill.

## Run

```bash
evals/run.sh                       # all cases
evals/run.sh nextjs-subscription   # one case
KEEP=1 evals/run.sh vue-plans      # keep the generated app to inspect it
```

Each case is a real agent run, so run them before a skill release rather than on every PR. The script prints a summary table at the end. Copy it into the **Eval results** section of the main README.

You need the `claude` CLI (signed in), Node 20+, npm and network access.

## Add a case

Add a JSON file to [`cases/`](cases):

| Field | What it is |
|---|---|
| `id` | Same as the file name |
| `framework` | Shown in the results table |
| `scaffold` | Shell command that creates the app in `./app`, with no prompts |
| `prompt` | What the user asks. Give the snippet ID, product IDs and environment, so the skill skips discovery |
| `buildEnv` | Optional env vars for `npm run build` |
| `checks` | List of checks (below) |

Check types:

| `type` | Passes when |
|---|---|
| `grep` | Some source or loaded env file matches `pattern` |
| `grep-all` | Every one of `patterns` matches somewhere |
| `not-grep` | No file matches `pattern` |
| `file-glob` | Some file path matches `pattern` |
| `init-client-only` | Every file that calls `tiun.init()` runs in the browser |
| `build` | `npm run build` succeeds |

Write checks for behavior the skill's rules promise, not for one way of writing the code.
