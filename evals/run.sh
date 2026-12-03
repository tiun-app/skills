#!/usr/bin/env bash
#
# Runs the skill evals: for each case, scaffold a fresh app, let Claude Code integrate tiun
# with the local skill, then grade the result with check-case.mjs.
#
#   evals/run.sh                    all cases
#   evals/run.sh nextjs-subscription react-one-time
#
# Needs: the `claude` CLI (signed in), Node 20+, npm, network. Each case costs a real agent run,
# so run this before a skill release, not on every PR. Results land in evals/results/ (ignored
# by git); copy the summary table into the README.
#
# Optional: KEEP=1 keeps the scaffolded apps, MODEL=<id> picks the model.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CASES_DIR="$ROOT/evals/cases"
command -v claude >/dev/null || { echo "error: the claude CLI is not installed" >&2; exit 1; }
mkdir -p "$ROOT/evals/results"
# One folder per run, so runs started in the same minute never mix results.
RESULTS_DIR="$(mktemp -d "$ROOT/evals/results/$(date +%Y-%m-%d-%H%M)-XXXX")"
SKILL_DIR="$ROOT/skills/tiun-sdk"


if [ "$#" -gt 0 ]; then ids=("$@"); else ids=(); for f in "$CASES_DIR"/*.json; do ids+=("$(basename "$f" .json)"); done; fi

HEADLESS_SUFFIX="

This is a non-interactive evaluation run in a throwaway app: nobody can answer questions. Make the changes directly, without asking for confirmation, and do not commit."

field() { node -e 'const c=require(process.argv[1]); process.stdout.write(String(c[process.argv[2]] ?? ""))' "$1" "$2"; }

for id in "${ids[@]}"; do
  case_file="$CASES_DIR/$id.json"
  [ -f "$case_file" ] || { echo "error: no case $id" >&2; exit 1; }
  work="$(mktemp -d)"
  echo
  echo "=== $id  ($work)"

  # Scaffold. stdin from /dev/null so a scaffolder never waits on a prompt.
  if ! (cd "$work" && eval "$(field "$case_file" scaffold)" </dev/null >"$work/scaffold.log" 2>&1); then
    echo "FAIL  scaffold (see $work/scaffold.log)"
    echo "{\"id\":\"$id\",\"passed\":0,\"total\":0,\"error\":\"scaffold failed\"}" > "$RESULTS_DIR/$id.json"
    continue
  fi
  app="$work/app"
  (cd "$app" && npm install --no-audit --no-fund >"$work/install.log" 2>&1)

  # The skill under test, as a project skill. The MCP is deliberately absent: the prompts are
  # fully specified, so the skill should skip discovery and use the IDs given. --strict-mcp-config
  # below keeps the maintainer's own MCP servers (a real tiun account) out of the run.
  mkdir -p "$app/.claude/skills"
  cp -R "$SKILL_DIR" "$app/.claude/skills/tiun-sdk"

  # A failed agent run (not signed in, rate limit) says nothing about the skill: record it as an
  # error instead of grading an untouched app.
  # The run is headless, so nobody can answer "should I go ahead?". The suffix also overrides
  # personal CLAUDE.md rules like "ask before editing", which the CLI loads from ~/.claude.
  if ! (cd "$app" && claude -p "$(field "$case_file" prompt)$HEADLESS_SUFFIX" \
      ${MODEL:+--model "$MODEL"} \
      --strict-mcp-config \
      --permission-mode acceptEdits \
      --allowedTools "Read,Edit,Write,Glob,Grep,Bash(npm install:*),Bash(npm i:*)" \
      >"$work/claude.log" 2>&1); then
    echo "ERROR claude run failed: $(tail -1 "$work/claude.log")"
    echo "{\"id\":\"$id\",\"passed\":0,\"total\":0,\"error\":\"claude run failed\"}" > "$RESULTS_DIR/$id.json"
    [ "${KEEP:-0}" = "1" ] || rm -rf "$work"
    continue
  fi

  node "$ROOT/evals/check-case.mjs" "$case_file" "$app" --json "$RESULTS_DIR/$id.json" || true

  [ "${KEEP:-0}" = "1" ] || rm -rf "$work"
done

echo
echo "Results: $RESULTS_DIR"
echo
echo "| Case | Framework | Passed |"
echo "|---|---|---|"
for f in "$RESULTS_DIR"/*.json; do
  node -e 'const r=require(process.argv[1]); console.log(`| ${r.id} | ${r.framework ?? ""} | ${r.error ? `error: ${r.error}` : `${r.passed}/${r.total}`} |`)' "$f"
done
