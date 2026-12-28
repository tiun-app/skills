# Changelog

Versions of the `tiun-sdk` skill. The version lives in `metadata.version` in [`skills/tiun-sdk/SKILL.md`](skills/tiun-sdk/SKILL.md).

## 1.3.2

Covers `@tiun/sdk` 0.12.0 and `@tiun/react-native-sdk` 0.5.0.

- Checkout link discovery now defaults to live without asking users to choose an environment. Sandbox is for explicit test requests.

## 1.3.1

Covers `@tiun/sdk` 0.12.0 and `@tiun/react-native-sdk` 0.5.0.

- Agents can suggest a description and cover image for a new checkout link when they have enough context.

## 1.3.0

Covers `@tiun/sdk` 0.12.0 and `@tiun/react-native-sdk` 0.5.0.

- Agents can prepare sandbox through the MCP when a provider first needs it for development or a test checkout link.

## 1.2.0 (2026-12-23)

Covers `@tiun/sdk` 0.12.0 and `@tiun/react-native-sdk` 0.5.0.

- **Checkout links:** when to use a hosted link instead of an integration, the rules for creating and editing one through the MCP, and how to deliver what was sold. Links default to live, with sandbox only when the user asks to test. Cover images can be added, replaced and removed through the MCP.
- **Email-only login:** the one-time code is always sent to the user's email. SMS is gone, and checkout signs in new and returning customers the same way.

## 1.1.0

Covers `@tiun/sdk` 0.12.0 and `@tiun/react-native-sdk` 0.5.0.

- **Repo:** checks on every pull request (`scripts/check.mjs`), maintainer docs (`AGENTS.md`, `STYLEGUIDE.md`), issue templates, and a new README.
- **MCP:** read-only analytics for payments, revenue, time-based sessions, and customers. Optional `mcp:analytics.read` scope ("See your business analytics"). Results are in UTC.

## 1.0.0

The skill as it was before this changelog started: discovery, subscriptions, one-time purchases (limited access and repeat purchases), time-based, server verification, webhooks, frameworks and React Native.
