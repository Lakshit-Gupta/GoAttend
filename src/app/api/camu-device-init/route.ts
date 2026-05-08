/**
 * Phase 6 — initiates the Microsoft OAuth Device Code Flow.
 *
 * Browser flow:
 *   1. User clicks "Connect Bennett Account".
 *   2. Frontend POSTs to this endpoint (no body).
 *   3. We POST to Microsoft's tenant-specific `/oauth2/v2.0/devicecode` endpoint
 *      using CAMU's `client_id`, scope `openid profile User.Read offline_access`.
 *   4. Microsoft returns `{ device_code, user_code, verification_uri, expires_in,
 *      interval, message }`. We forward the relevant fields back to the
 *      browser; the browser displays `user_code` + `verification_uri` and then
 *      starts polling `/api/camu-device-poll` with the `device_code`.
 *
 * Device-code storage:
 *   We round-trip the `device_code` through the client (it's sent back on each
 *   poll). This is the simplest viable approach for an MVP; we don't need
 *   server-side cache, Redis, or per-user keying. The trade-off: the
 *   `device_code` is briefly visible to the browser's JS context (in memory,
 *   not persisted). Since Clerk-auth gates both `/init` and `/poll`, an
 *   attacker would need a session cookie to start one anyway, and the
 *   `device_code` alone yields nothing without the user actually completing
 *   the Microsoft sign-in. If we ever need to harden, swap to a server-side
 *   cache keyed by clerkId.
 *
 * On Microsoft errors (network, 4xx, 5xx) we surface a generic error to the
 * client and log details server-side.
 */

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";

interface MSDeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
  message?: string;
}

interface MSErrorResponse {
  error?: string;
  error_description?: string;
}

export async function POST() {
  // ── Clerk auth ──────────────────────────────────────────────────────────
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── env-var validation ─────────────────────────────────────────────────
  const tenantID = process.env.MS_TENANT_ID;
  const clientID = process.env.MS_CLIENT_ID;
  if (!tenantID || !clientID) {
    console.error("[camu-device-init] MS_TENANT_ID or MS_CLIENT_ID env var not set");
    return NextResponse.json(
      {
        error:
          "Server misconfigured: MS_TENANT_ID and MS_CLIENT_ID must be set.",
      },
      { status: 500 },
    );
  }

  const url = `https://login.microsoftonline.com/${tenantID}/oauth2/v2.0/devicecode`;
  const form = new URLSearchParams({
    client_id: clientID,
    scope: "openid profile User.Read offline_access",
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
    console.error("[camu-device-init] network error:", err);
    return NextResponse.json(
      { error: "Could not reach Microsoft. Try again shortly." },
      { status: 503 },
    );
  }

  const bodyText = await resp.text();

  if (resp.status !== 200) {
    let parsed: MSErrorResponse = {};
    try {
      parsed = JSON.parse(bodyText) as MSErrorResponse;
    } catch {
      // ignore decode failure
    }
    console.error(
      "[camu-device-init] Microsoft device-code endpoint failed:",
      resp.status,
      parsed.error,
      parsed.error_description,
    );
    // AADSTS7000218 = device-code grant disabled on the app registration.
    if (parsed.error_description?.includes("AADSTS7000218")) {
      return NextResponse.json(
        {
          error:
            "Device Code Flow is disabled on this Microsoft application. Use the bookmarklet fallback.",
          code: "device_code_disabled",
        },
        { status: 400 },
      );
    }
    return NextResponse.json(
      {
        error: `Microsoft rejected the device-code request: ${parsed.error ?? resp.status}`,
      },
      { status: 502 },
    );
  }

  let parsed: MSDeviceCodeResponse;
  try {
    parsed = JSON.parse(bodyText) as MSDeviceCodeResponse;
  } catch (err) {
    console.error("[camu-device-init] could not parse Microsoft response:", err);
    return NextResponse.json(
      { error: "Microsoft returned an unexpected response." },
      { status: 502 },
    );
  }

  if (
    !parsed.device_code ||
    !parsed.user_code ||
    !parsed.verification_uri ||
    typeof parsed.expires_in !== "number" ||
    typeof parsed.interval !== "number"
  ) {
    console.error(
      "[camu-device-init] Microsoft response missing required fields",
      Object.keys(parsed),
    );
    return NextResponse.json(
      { error: "Microsoft returned an incomplete device-code response." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    device_code: parsed.device_code,
    user_code: parsed.user_code,
    verification_uri: parsed.verification_uri,
    expires_in: parsed.expires_in,
    interval: parsed.interval,
  });
}
