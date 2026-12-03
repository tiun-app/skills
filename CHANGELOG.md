# Changelog

Versions of the `tiun-sdk` skill. The version lives in `metadata.version` in [`skills/tiun-sdk/SKILL.md`](skills/tiun-sdk/SKILL.md).

## 1.1.0 (unreleased)

Covers `@tiun/sdk` 0.12.0 and `@tiun/react-native-sdk` 0.5.0.

- **Doctor.** New `references/doctor.md`: a checklist for verifying an integration, used after integrating or when something doesn't work.
- **Slash commands** for the Claude Code and Cursor plugins: `/tiun-sdk:doctor`, `/tiun-sdk:go-live`, `/tiun-sdk:test-checkout`.
- **Repo:** checks on every pull request (`scripts/check.mjs`), evals (`evals/`), maintainer docs (`AGENTS.md`, `STYLEGUIDE.md`), and a new README.

## 1.0.0

The skill as it was before this changelog started: discovery, subscriptions, one-time purchases (limited access and repeat purchases), time-based, server verification, webhooks, frameworks and React Native.
