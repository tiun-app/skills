---
description: Walk through switching this project's tiun integration from sandbox to live
---

Use the tiun-sdk skill to move this project from sandbox to live., and confirm with the user before changing anything.

Go through each item and say what you found:

1. Live snippet ID from the dashboard's live view (with the tiun MCP, the live row of `get_providers`).
2. Every product ID switched to its `p-live-...` counterpart, and each live product exists (with the MCP, `get_products` for the live row). Creating a missing live product is a write to the user's real account: follow the MCP rules in `references/mcp.md`.
3. Web: remove `sandbox: true` from `init`. React Native: remove the sandbox `host`.
4. The production domain is registered in **Settings → Environment setup** for live (React Native: the App scheme for live).
5. Backend: live API key and `https://api.tiun.live`, kept server-only. Webhook endpoints registered for live.
6. Keep sandbox for local development. Live is blocked on `localhost`.
7. Run the checks in `references/doctor.md` against the live configuration.

$ARGUMENTS
