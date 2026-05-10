# msoauth.ts

> **Path**: `src/lib/msoauth.ts`
> **Last reviewed**: 2026-05-10
> **Owner**: maintainer

## What it does

Pair-time TS client for the OAuth chain. Forwards a plaintext Microsoft refresh token to Lambda's `/api/internal/exchange-ms-token` (which performs the actual MS + CAMU exchange from `ap-south-1`), then maps Lambda's status codes to typed errors.

## Key exports / functions

- `validateAndExchange(cfg, refreshToken) Promise<ValidateAndExchangeResult>` — sole entry. POSTs `{refreshToken}` to Lambda with `X-Internal-Key`. Throws one of three typed errors on failure.
- `MSOAuthConfig` — `{ msClientID, msTokenURL, camuValidateURL }`. The two URL fields are unused now (Lambda owns those endpoints) but retained so existing callers don't need a signature change.
- `ValidateAndExchangeResult` — `{ cookie, cookieExpiresAt, newRefreshToken, loginDetails, progressionData? }`. `cookie` is the joined `name=value; ...` Cookie header. `progressionData[0]` carries PrID/CrID/AcYr/DeptID/SemID.
- `InvalidGrantError` — Lambda 409 (MS rejected the RT). Caller MUST surface "re-pair" UX.
- `CamuRejectedError` — Lambda 502 (MS accepted, CAMU said no). Downstream policy issue.
- `TransientError` — Lambda 503 / network / decode error. Safe to retry.

## Status code map (Lambda → TS error)

| Lambda status | Throws |
|---|---|
| 200 | (returns `ValidateAndExchangeResult`) |
| 409 | `InvalidGrantError` (message = MS error_description) |
| 502 | `CamuRejectedError` |
| 503 / 5xx / unexpected | `TransientError` |

## Depends on

- Internal: nothing local — pure HTTP client.
- External: standard `fetch`.
- Env vars: `NEXT_PUBLIC_API_URL`, `INTERNAL_API_KEY`.

## Gotchas

- **Why a Lambda hop instead of calling MS directly**: Bennett tenant Conditional Access blocks Vercel `sin1` (Singapore) egress with AADSTS53003. Lambda runs in `ap-south-1` (Mumbai = India IP). Don't refactor to call MS from Vercel — verified blocking failure (memory: `aadsts53003_conditional_access.md`).
- **Plaintext RT in transit only**: Vercel → Lambda over TLS, `X-Internal-Key`-gated. Vercel still owns the master encryption key; Lambda returns the rotated RT in plaintext and the camu-pair handler envelope-encrypts before persist.
- **Required-field check in 200 path**: `refreshToken`, `cookie`, `cookieExpiresAt`, `loginDetails` MUST be present or we throw `TransientError`. Don't loosen this — a partial response means Lambda hit an unhandled edge case.
- **`_cfg` is unused** but kept in the signature. Removing it is a breaking change for any caller (currently only `route.ts`).
- **`cookieExpiresAt` is parsed via `new Date(...)`** — Lambda emits RFC3339, JS parses both RFC3339 + ISO8601 OK. Don't switch to a non-standard format.
- **`InvalidGrantError.message` carries the raw MS `error_description`** — `route.ts` matches AADSTS substrings against it. Don't strip / normalize.
- **No retry logic.** Caller (`route.ts`) decides whether to retry on `TransientError` (currently doesn't — surfaces 503 to user).

## Common reasons it gets edited

- Lambda adds a new status code that needs typed-error mapping.
- New required field in `ValidateAndExchangeResult` (must also extend the Lambda response in `ExchangeMSTokenInternal`).
- Adding optional retry / timeout config.
- Tightening the `progressionData` shape (currently `Record<string, unknown>[]`).
