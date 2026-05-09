/**
 * Pair-time OAuth helper. Forwards a bookmarklet-captured Microsoft refresh
 * token to the Lambda backend (ap-south-1), which performs the actual
 * MS `/token` + CAMU `/login/validate` exchange and returns the rotated
 * refresh token, fresh `connect.sid` cookie, and `logindetails` payload.
 *
 * Why a Lambda hop instead of calling MS directly from Vercel:
 *   The Bennett tenant's Conditional Access policy includes a location-based
 *   block. Vercel `sin1` (Singapore) egress IPs trigger AADSTS53003 ("Access
 *   has been blocked by Conditional Access policies"). Lambda runs in
 *   `ap-south-1` (Mumbai) which presents an Indian IP and satisfies the
 *   policy. The actual refresh-token grant + CAMU validation logic lives in
 *   `backend-go-v3/internal/services/msoauth.go::ExchangeRefreshTokenAndValidatePair`.
 *
 * Vercel still owns the master encryption key — Lambda returns the rotated RT
 * in plaintext over TLS-gated internal channel, and the camu-pair endpoint
 * envelope-encrypts before persisting. The plaintext never lands in our DB.
 *
 * Error classification:
 *   - InvalidGrantError  — Lambda returned 409 (MS rejected the RT).
 *   - CamuRejectedError  — Lambda returned 502 (MS accepted, CAMU said no).
 *   - TransientError     — network / 5xx / unexpected; safe to retry.
 */

/** Configuration for the pair flow. msTokenURL/camuValidateURL are unused
 *  now (Lambda owns those endpoints) but retained so existing callers don't
 *  need a signature change. */
export interface MSOAuthConfig {
  msClientID: string;
  msTokenURL: string;
  camuValidateURL: string;
}

/** Result of a successful `validateAndExchange` call. */
export interface ValidateAndExchangeResult {
  /** Full Cookie header value, joined `name=value; …` pairs. */
  cookie: string;
  /** Computed from the `connect.sid` Set-Cookie's Expires attribute. */
  cookieExpiresAt: Date;
  /** Plaintext rotated refresh token from Microsoft. */
  newRefreshToken: string;
  /**
   * `output.data.logindetails` from CAMU's response. Used by the pairing
   * endpoint to populate `User.email` and `User.stuID`.
   */
  loginDetails: Record<string, unknown>;
  /**
   * `output.data.progressionData` from CAMU. Index 0 carries
   * PrID/CrID/AcYr/DeptID/SemID — required by the Lambda schedule backfill
   * cron's CAMU /api/Timetable/get body. Vercel stores progressionData[0]
   * (flattened) as `User.userObject` so existing handlers + the new backfill
   * can read these IDs at the top level.
   */
  progressionData?: Record<string, unknown>[];
}

/** Microsoft 400 invalid_grant — user must re-pair. */
export class InvalidGrantError extends Error {
  constructor(message = "refresh token invalid; user must re-pair") {
    super(message);
    this.name = "InvalidGrantError";
  }
}

/** CAMU rejected the access token — downstream policy issue, not a token issue. */
export class CamuRejectedError extends Error {
  constructor(message = "CAMU /login/validate rejected the access token") {
    super(message);
    this.name = "CamuRejectedError";
  }
}

/** Network-level / 5xx error — retry-safe. */
export class TransientError extends Error {
  constructor(message = "transient error, retry safe") {
    super(message);
    this.name = "TransientError";
  }
}

interface LambdaExchangeOK {
  refreshToken: string;
  cookie: string;
  cookieExpiresAt: string;
  loginDetails: Record<string, unknown>;
  progressionData?: Record<string, unknown>[];
}

interface LambdaExchangeError {
  error?: string;
  message?: string;
}

/**
 * Forwards `refreshToken` to Lambda's `/api/internal/exchange-ms-token`.
 * The actual MS + CAMU calls happen in ap-south-1 to satisfy Bennett's CA
 * location policy.
 *
 * Throws `InvalidGrantError`, `CamuRejectedError`, or `TransientError` —
 * see the class doc-comments for semantics.
 */
export async function validateAndExchange(
  _cfg: MSOAuthConfig,
  refreshToken: string,
): Promise<ValidateAndExchangeResult> {
  const apiBase = process.env.NEXT_PUBLIC_API_URL;
  const internalKey = process.env.INTERNAL_API_KEY;
  if (!apiBase || !internalKey) {
    throw new TransientError(
      "NEXT_PUBLIC_API_URL or INTERNAL_API_KEY env var missing — cannot reach Lambda",
    );
  }

  const url = `${apiBase.replace(/\/$/, "")}/api/internal/exchange-ms-token`;

  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-Key": internalKey,
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
  } catch (err) {
    throw new TransientError(
      `lambda exchange-ms-token network: ${(err as Error).message}`,
    );
  }

  const bodyText = await resp.text();

  if (resp.status === 200) {
    let parsed: LambdaExchangeOK;
    try {
      parsed = JSON.parse(bodyText) as LambdaExchangeOK;
    } catch (err) {
      throw new TransientError(
        `lambda exchange-ms-token decode: ${(err as Error).message}`,
      );
    }
    if (
      !parsed.refreshToken ||
      !parsed.cookie ||
      !parsed.cookieExpiresAt ||
      !parsed.loginDetails
    ) {
      throw new TransientError(
        "lambda exchange-ms-token returned incomplete response",
      );
    }
    return {
      cookie: parsed.cookie,
      cookieExpiresAt: new Date(parsed.cookieExpiresAt),
      newRefreshToken: parsed.refreshToken,
      loginDetails: parsed.loginDetails,
      progressionData: parsed.progressionData,
    };
  }

  if (resp.status === 409) {
    let parsed: LambdaExchangeError = {};
    try {
      parsed = JSON.parse(bodyText) as LambdaExchangeError;
    } catch {
      // best-effort decode; fall through to generic message
    }
    throw new InvalidGrantError(
      parsed.message ?? "ms says invalid_grant",
    );
  }

  if (resp.status === 502) {
    let parsed: LambdaExchangeError = {};
    try {
      parsed = JSON.parse(bodyText) as LambdaExchangeError;
    } catch {
      // ignore
    }
    throw new CamuRejectedError(
      parsed.message ?? "CAMU rejected the access token",
    );
  }

  // 503 / 5xx / unexpected → transient
  throw new TransientError(
    `lambda exchange-ms-token status=${resp.status} body=${truncate(bodyText, 200)}`,
  );
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + "…";
}
