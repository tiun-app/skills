# Doctor: verify an integration

Run this after you finish an integration, or when the user says "it doesn't work", "checkout won't open", or "verify my setup". Read the code, run the checks in order, then report one line per check: `OK`, `FAIL` with the fix, or `SKIP` with the reason. Propose fixes and wait for a yes before changing code.

Most tiun failures are environment mismatches, so the first checks catch most problems.

## 1. Environment lines up

Find every `tiun.init(...)` (web) or `TiunConfig` (React Native) and the product IDs the code passes to `checkout()`, `checkProductAccess()` and `productAccess.includes()`.

| Check | OK when | Fix |
|---|---|---|
| Flag vs snippet | Web: `sandbox: true` with a sandbox snippet ID, or no flag with a live snippet ID. RN: `host: 'https://api-sandbox.tiun.live'` with a sandbox snippet ID, or no `host` with a live one | Use the snippet ID from the same dashboard view as the flag |
| Flag vs product IDs | Sandbox uses only `p-test-...`, live uses only `p-live-...` | Swap to the product ID from the matching environment |
| Live on `localhost` | Live config isn't being tested on `localhost`, where checkout won't load | Live is blocked on `localhost`. Test locally with sandbox, or on the registered live domain |
| Server base URL | The backend's API base URL and API key are from the same environment as the token (`https://api-sandbox.tiun.live` or `https://api.tiun.live`) | Use the key and base URL of the token's environment |

**With the MCP:** call `get_providers` and `get_products` and confirm the snippet ID and every product ID exist in the environment the code targets, and that each product's `pricingType` matches how the code uses it (`Subscription` / `OneTime` → `checkout`, `TimeBased` → `start`).

**Without the MCP:** ask the user to compare the IDs with the dashboard, with the Sandbox toggle set to the environment the code uses.

## 2. Config is where the runtime reads it

| Check | OK when | Fix |
|---|---|---|
| Env file | Values are in a file the bundler loads (`.env.local`, `.env`, `runtimeConfig.public`), not only in `.env.example` | See the per-host table in [installation.md](installation.md#where-to-put-snippetid-per-host) |
| Public prefix | Next.js `NEXT_PUBLIC_*`, Vite `VITE_*`, Astro `PUBLIC_*` | Rename the variable |
| Hosted site | A deployed site's domain is in **Settings → Environment setup** for its environment (a sandbox staging site goes in the sandbox view) | Register the domain (one per environment, more through support@tiun.io) |

## 3. Init and events

| Check | OK when | Fix |
|---|---|---|
| Client only | `init` runs in the browser: inside `useEffect` / `onMounted` / `onMount`, or in a `*.client.ts` plugin. `'use client'` alone isn't enough: Next.js still renders client components on the server | Move the call into a mount hook or a client-only plugin (Rule 1) |
| Listener order | `tiun.on('userChange' \| 'paywallShow' \| 'paywallHide', ...)` is registered before or synchronously after `init` | Register the listener first |
| No forbidden config | No `baseUrl` in `init`, no `window.tiun = ...`, `language` is `en`, `de` or `fr` | Remove them (Rules 14, 20, 15) |

## 4. Access logic

| Check | OK when | Fix |
|---|---|---|
| Access updates | Access is re-checked on every `userChange`, not read once from `tiun.user`, so the app unlocks right after payment | Derive access in the listener (Rule 3) |
| Repeatable products | A repeatable one-time product is checked with `checkProductAccess(productId, { referenceId })`, with the same `referenceId` passed to `checkout()` | Check per reference (Rule 13) |
| Time-based | The page starts locked and `setContent()` runs on every route change | See [time-based.md](time-based.md#common-mistakes) |

## 5. Server, if there is one

| Check | OK when | Fix |
|---|---|---|
| Server check | Before returning paid data, the backend checks with tiun using `X-TIUN-API-KEY` and fails closed: `POST /live_api/s2s/v2/users/verification` for signed-in users, or `PATCH /live_api/s2s/v1/sessions/{sessionId}/status` for time-based sessions | See [server-verification.md](server-verification.md) |
| Key stays server-side | `TIUN_API_KEY` has no public prefix and never reaches the browser | Move it to server-only config |
| Webhooks | Handlers confirm state with an S2S call before acting, and reply 2xx | See [webhooks.md](webhooks.md) |

## 6. React Native only

Check the scheme in three places: the dashboard **App scheme** for the environment `host` points at, the native registration (`Info.plist`, Android intent filter with `singleTask`, `RCTLinkingManager` forwarding), and `returnUrl`. See Rule 19 and [react-native.md](react-native.md#troubleshooting).

## Report format

```
tiun doctor
OK    init runs client-only (app/tiun-provider.tsx)
FAIL  product p-live-pro used with sandbox: true -> use p-test-pro
OK    access re-checked on userChange
SKIP  server checks: no backend in this project
```

End with the fixes in order and ask before applying them. If everything passes and checkout still fails, ask the user to test in sandbox with the test card and turn on `debug: true` in `init()`, then see [troubleshooting.md](troubleshooting.md).
