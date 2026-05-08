/**
 * Phase 6 — polls Microsoft for Device Code Flow completion.
 *
 * Browser sends the `device_code` returned from `/api/camu-device-init` on
 * each poll (typically every `interval` seconds — Microsoft tells us). This
 * route:
 *
 *   1. POSTs to Microsoft's `/oauth2/v2.0/token` endpoint with
 *      `grant_type=urn:ietf:params:oauth:grant-type:device_code`.
 *   2. Microsoft replies with one of:
 *        - `authorization_pending` (user hasn't finished sign-in yet)
 *        - `slow_down`             (we're polling too fast)
 *        - `expired_token`         (user took too long; restart)
 *        - `access_denied`         (user clicked cancel)
 *        - 200 with `access_token` + `refresh_token` (success!)
 *   3. On success, we forward the `refresh_token` server-side to the existing
 *      `/api/camu-pair` route. This means the plaintext refresh token never
 *      crosses the browser, even briefly.
 *
 * The client receives a normalised `{ status: 'pending' | 'slow_down' |
 * 'expired' | 'denied' | 'success' | 'error', ... }` payload.
 */

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { headers, cookies } from "next/headers";

interface PollRequestBody {
  device_code?: string;
}

interface MSTokenSuccess {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

interface MSTokenError {
  error?: string;
  error_description?: string;
}

export async function POST(request: Request) {
  // ── Clerk auth ──────────────────────────────────────────────────────────
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── parse body ──────────────────────────────────────────────────────────
  let body: PollRequestBody;
  try {
    body = (await request.json()) as PollRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const deviceCode = body.device_code;
  if (!deviceCode || typeof deviceCode !== "string") {
    return NextResponse.json(
      { error: "Missing device_code in body" },
      { status: 400 },
    );
  }

  // ── env-var validation ─────────────────────────────────────────────────
  const tenantID = process.env.MS_TENANT_ID;
  const clientID = process.env.MS_CLIENT_ID;
  if (!tenantID || !clientID) {
    console.error("[camu-device-poll] MS_TENANT_ID or MS_CLIENT_ID env var not set");
    return NextResponse.json(
      {
        error:
          "Server misconfigured: MS_TENANT_ID and MS_CLIENT_ID must be set.",
      },
      { status: 500 },
    );
  }

  // ── poll Microsoft ─────────────────────────────────────────────────────
  const url = `https://login.microsoftonline.com/${tenantID}/oauth2/v2.0/token`;
  const form = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    client_id: clientID,
    device_code: deviceCode,
  });

  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
    });
  } catch (err) {
    console.error("[camu-device-poll] network error:", err);
    return NextResponse.json(
      { status: "error", error: "Could not reach Microsoft." },
      { status: 503 },
    );
  }

  const bodyText = await resp.text();

  // 200 = signed in. Forward the refresh_token to /api/camu-pair internally.
  if (resp.status === 200) {
    let parsed: MSTokenSuccess;
    try {
      parsed = JSON.parse(bodyText) as MSTokenSuccess;
    } catch (err) {
      console.error("[camu-device-poll] could not parse success body:", err);
      return NextResponse.json(
        { status: "error", error: "Microsoft returned an unexpected response." },
        { status: 502 },
      );
    }

    if (!parsed.refresh_token) {
      console.error(
        "[camu-device-poll] success response missing refresh_token",
        Object.keys(parsed),
      );
      return NextResponse.json(
        {
          status: "error",
          error:
            "Microsoft did not return a refresh token. Make sure offline_access is in the requested scopes.",
        },
        { status: 502 },
      );
    }

    // Forward to /api/camu-pair on the same origin. We construct the URL from
    // the inbound request's host header so this works in dev, preview, and
    // production. We forward the Clerk session cookie so /api/camu-pair sees
    // the same authenticated user.
    let pairResp: Response;
    try {
      const h = await headers();
      const c = await cookies();
      // Use forwarded host first (Vercel sets `x-forwarded-host`), fall back to host.
      const host = h.get("x-forwarded-host") ?? h.get("host");
      const proto = h.get("x-forwarded-proto") ?? "https";
      if (!host) {
        throw new Error("could not determine host header");
      }
      const cookieHeader = c
        .getAll()
        .map((ck) => `${ck.name}=${ck.value}`)
        .join("; ");
      pairResp = await fetch(`${proto}://${host}/api/camu-pair`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: cookieHeader,
        },
        body: JSON.stringify({ refreshToken: parsed.refresh_token }),
      });
    } catch (err) {
      console.error("[camu-device-poll] internal /api/camu-pair fetch failed:", err);
      return NextResponse.json(
        {
          status: "error",
          error: "Internal pairing call failed.",
        },
        { status: 500 },
      );
    }

    let pairData: { success?: boolean; email?: string; stuID?: string; error?: string } = {};
    try {
      pairData = await pairResp.json();
    } catch {
      // tolerate empty / malformed response — we still know the status.
    }

    if (!pairResp.ok || !pairData.success) {
      console.error(
        "[camu-device-poll] /api/camu-pair returned error:",
        pairResp.status,
        pairData.error,
      );
      return NextResponse.json(
        {
          status: "error",
          error: pairData.error ?? "Pairing failed.",
        },
        { status: pairResp.status >= 400 ? pairResp.status : 502 },
      );
    }

    return NextResponse.json({
      status: "success",
      email: pairData.email,
      stuID: pairData.stuID,
    });
  }

  // Non-200: parse the error body.
  let parsed: MSTokenError = {};
  try {
    parsed = JSON.parse(bodyText) as MSTokenError;
  } catch {
    // fall through; we'll surface a generic error below
  }

  switch (parsed.error) {
    case "authorization_pending":
      return NextResponse.json({ status: "pending" });
    case "slow_down":
      return NextResponse.json({ status: "slow_down" });
    case "expired_token":
      return NextResponse.json(
        { status: "expired", error: "The device code has expired. Please try again." },
        { status: 200 },
      );
    case "authorization_declined":
    case "access_denied":
      return NextResponse.json(
        { status: "denied", error: "Sign-in was cancelled. Please try again." },
        { status: 200 },
      );
    case "bad_verification_code":
      console.error("[camu-device-poll] bad_verification_code:", parsed.error_description);
      return NextResponse.json(
        { status: "error", error: "Invalid device code." },
        { status: 400 },
      );
    default:
      console.error(
        "[camu-device-poll] Microsoft returned error:",
        resp.status,
        parsed.error,
        parsed.error_description,
      );
      return NextResponse.json(
        {
          status: "error",
          error: parsed.error_description ?? `Microsoft error: ${parsed.error ?? resp.status}`,
        },
        { status: 502 },
      );
  }
}
