---
description: Explain how to test this project's tiun checkout in sandbox
---

Use the tiun-sdk skill to help the user test checkout in sandbox. First confirm the project runs in sandbox (`sandbox: true` and `p-test-...` product IDs on web, the sandbox `host` in React Native). If it doesn't, say so and stop.

Then tell the user:

- Sandbox payments are simulated, and `localhost` works on any port.
- Pay with Stripe's test card `4242 4242 4242 4242`, any future expiry date and any CVC.
- A new customer confirms a phone number with an SMS code the first time.
- To test a first purchase of a one-time product again, use a new email address: one-time purchases can't be cancelled.
- After paying, `userChange` fires with `event: 'checkout'` and the product appears in `productAccess` (for a repeatable product, check `checkProductAccess(productId, { referenceId })`).

If the purchase doesn't unlock the page, run the checks in `references/doctor.md`.

$ARGUMENTS
