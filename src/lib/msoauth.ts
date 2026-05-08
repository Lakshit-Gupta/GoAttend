/**
 * TypeScript port of `backend-go-v3/internal/services/msoauth.go`.
 *
 * Used **only at pairing time** to validate that a freshly-obtained Microsoft
 * refresh token actually works end-to-end:
 *
 *   [user-supplied refresh token]
 *     ↓ Microsoft refresh-token grant against the tenant /token endpoint
 *   [new access_token + new (rotated) refresh_token]
 *     ↓ POST /login/validate against CAMU with the access token
 *   [fresh connect.sid cookie + logindetails JSON]
 *
 * Cron and lazy-refresh paths stay in Go (`internal/services/msoauth.go`).
 * This file exists because the pairing endpoint runs in Next.js (Clerk auth
 * is native there) and must validate the token before storing it.
 *
 * Error classification mirrors the Go side:
 *   - `InvalidGrantError`  — Microsoft 400 invalid_grant; user must re-pair.
 *   - `CamuRejectedError`  — Microsoft accepted us but CAMU rejected it.
 *   - `TransientError`     — network/5xx; retry-safe.
 */

/** Configuration for the OAuth chain. Mirrors `config.Config` fields used here. */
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
   * endpoint to populate `User.email`, `User.stuID`, and `User.userObject`.
   */
  loginDetails: Record<string, unknown>;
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

interface MSTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  scope?: string;
  token_type?: string;
}

interface MSErrorResponse {
  error?: string;
  error_description?: string;
}

/**
 * Hits Microsoft `/token` (refresh-token grant), then CAMU `/login/validate`
 * with the access token. Returns the rotated refresh token, fresh connect.sid
 * cookie header, and the loginDetails payload.
 *
 * Throws `InvalidGrantError`, `CamuRejectedError`, or `TransientError` on
 * failure — see the class doc-comments for semantics.
 */
export async function validateAndExchange(
  cfg: MSOAuthConfig,
  refreshToken: string,
): Promise<ValidateAndExchangeResult> {
  const tokenResp = await exchangeRefreshToken(cfg, refreshToken);
  const { cookie, cookieExpiresAt, loginDetails } =
    await exchangeAccessTokenForCAMUSession(cfg, tokenResp.access_token);

  return {
    cookie,
    cookieExpiresAt,
    newRefreshToken: tokenResp.refresh_token,
    loginDetails,
  };
}

/**
 * Microsoft refresh-token grant. Returns the parsed token response on 200,
 * throws an `InvalidGrantError` on 400 invalid_grant, `TransientError` on
 * 5xx / network errors.
 */
async function exchangeRefreshToken(
  cfg: MSOAuthConfig,
  refreshToken: string,
): Promise<MSTokenResponse> {
  const form = new URLSearchParams({
    client_id: cfg.msClientID,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    scope: "openid profile User.Read offline_access",
  });

  let resp: Response;
  try {
    resp = await fetch(cfg.msTokenURL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        // SPA-issued tokens require a CORS request (AADSTS9002327). Spoofing
        // Origin lets Microsoft's pipeline treat this like a browser request.
        // Worst case: error message changes; best case: redemption succeeds.
        Origin: "https://student.bennetterp.camu.in",
      },
      body: form.toString(),
    });
  } catch (err) {
    throw new TransientError(`ms /token network: ${(err as Error).message}`);
  }

  const bodyText = await resp.text();

  if (resp.status === 200) {
    let parsed: MSTokenResponse;
    try {
      parsed = JSON.parse(bodyText) as MSTokenResponse;
    } catch (err) {
      throw new TransientError(`ms /token decode: ${(err as Error).message}`);
    }
    if (!parsed.access_token || !parsed.refresh_token) {
      throw new TransientError("ms /token returned incomplete response");
    }
    return parsed;
  }

  if (resp.status === 400) {
    let parsed: MSErrorResponse = {};
    try {
      parsed = JSON.parse(bodyText) as MSErrorResponse;
    } catch {
      // best-effort decode; fall through to the generic 400 path below
    }
    if (parsed.error === "invalid_grant") {
      throw new InvalidGrantError(
        `ms says invalid_grant: ${parsed.error_description ?? ""}`,
      );
    }
    // Any other 400 is also unrecoverable — same caller treatment.
    throw new InvalidGrantError(
      `ms /token 400 error=${parsed.error ?? ""} description=${parsed.error_description ?? ""}`,
    );
  }

  // 5xx and unexpected codes are retryable.
  throw new TransientError(
    `ms /token status=${resp.status} body=${truncate(bodyText, 200)}`,
  );
}

/**
 * POSTs the Microsoft access token to CAMU's `/login/validate`, parses the
 * response, and extracts the new connect.sid cookie + loginDetails.
 *
 * Returns the full Cookie header value (joined name=value pairs ready to
 * stamp on outbound CAMU requests), the connect.sid Expires time, and the
 * `output.data.logindetails` payload.
 */
async function exchangeAccessTokenForCAMUSession(
  cfg: MSOAuthConfig,
  accessToken: string,
): Promise<{
  cookie: string;
  cookieExpiresAt: Date;
  loginDetails: Record<string, unknown>;
}> {
  const body = {
    Email: "",
    dtype: "w",
    pwd: "",
    t: accessToken,
    authSrc: "ms",
    isEncr: true,
  };

  let resp: Response;
  try {
    // Headers captured verbatim from the browser flow — see test_path_b.py.
    resp = await fetch(cfg.camuValidateURL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/plain, */*",
        appversion: "v2",
        clienttzofst: "330",
        Origin: "https://student.bennetterp.camu.in",
        Referer: "https://student.bennetterp.camu.in/v2",
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    throw new TransientError(
      `camu /login/validate network: ${(err as Error).message}`,
    );
  }

  const respText = await resp.text();

  if (resp.status !== 200) {
    throw new CamuRejectedError(
      `camu /login/validate status=${resp.status} body=${truncate(respText, 200)}`,
    );
  }

  // CAMU sometimes returns 200 with `output.errors != null` for soft failures.
  let parsed: {
    output?: {
      data?: { logindetails?: Record<string, unknown> } | null;
      errors?: unknown;
    };
  };
  try {
    parsed = JSON.parse(respText);
  } catch (err) {
    throw new CamuRejectedError(
      `camu response not JSON: ${(err as Error).message}`,
    );
  }
  const loginDetails = parsed.output?.data?.logindetails;
  if (!loginDetails) {
    throw new CamuRejectedError(
      `camu returned no logindetails: errors=${JSON.stringify(parsed.output?.errors)}`,
    );
  }

  // Parse Set-Cookie. fetch in Node 20+ exposes it via headers.getSetCookie().
  const setCookies = getSetCookieHeaders(resp);
  const cookieParts: string[] = [];
  let connectSidExpires: Date | undefined;
  let connectSidMaxAge: number | undefined;
  let sawConnectSID = false;

  for (const sc of setCookies) {
    const parsedCookie = parseSetCookie(sc);
    if (!parsedCookie) continue;
    cookieParts.push(`${parsedCookie.name}=${parsedCookie.value}`);
    if (parsedCookie.name === "connect.sid") {
      sawConnectSID = true;
      connectSidExpires = parsedCookie.expires;
      connectSidMaxAge = parsedCookie.maxAge;
    }
  }

  if (!sawConnectSID) {
    throw new CamuRejectedError(
      "camu /login/validate did not set connect.sid",
    );
  }

  // Determine cookie expiry. Prefer Expires, fall back to MaxAge, default 30 days.
  let cookieExpiresAt: Date;
  if (connectSidExpires) {
    cookieExpiresAt = connectSidExpires;
  } else if (connectSidMaxAge !== undefined && connectSidMaxAge > 0) {
    cookieExpiresAt = new Date(Date.now() + connectSidMaxAge * 1000);
  } else {
    cookieExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  }

  return {
    cookie: cookieParts.join("; "),
    cookieExpiresAt,
    loginDetails,
  };
}

/**
 * Returns all Set-Cookie header values from a fetch Response, normalised to
 * an array. Node 20+ exposes `Headers.getSetCookie()`; fall back to splitting
 * the comma-joined header for older runtimes.
 */
function getSetCookieHeaders(resp: Response): string[] {
  const headers = resp.headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  // Best-effort fallback. Note: naive comma-split breaks on Expires=...,...
  // dates — but Node 20+ runtimes (which Next.js requires) all expose
  // getSetCookie, so this branch is only here for type-safety.
  const raw = resp.headers.get("set-cookie");
  return raw ? [raw] : [];
}

interface ParsedCookie {
  name: string;
  value: string;
  expires?: Date;
  maxAge?: number;
}

/**
 * Parse a single Set-Cookie header value into name + value + expiry attrs.
 * Returns undefined if the header doesn't have a `name=value` pair.
 */
function parseSetCookie(setCookie: string): ParsedCookie | undefined {
  const segments = setCookie.split(";").map((s) => s.trim());
  if (segments.length === 0) return undefined;
  const first = segments[0];
  const eq = first.indexOf("=");
  if (eq < 0) return undefined;
  const name = first.slice(0, eq).trim();
  const value = first.slice(eq + 1).trim();
  if (!name) return undefined;

  const out: ParsedCookie = { name, value };
  for (let i = 1; i < segments.length; i++) {
    const seg = segments[i];
    const segEq = seg.indexOf("=");
    const attr = (segEq < 0 ? seg : seg.slice(0, segEq)).trim().toLowerCase();
    const attrVal = segEq < 0 ? "" : seg.slice(segEq + 1).trim();
    if (attr === "expires" && attrVal) {
      const d = new Date(attrVal);
      if (!isNaN(d.getTime())) {
        out.expires = d;
      }
    } else if (attr === "max-age" && attrVal) {
      const n = parseInt(attrVal, 10);
      if (!isNaN(n)) {
        out.maxAge = n;
      }
    }
  }
  return out;
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + "…";
}
