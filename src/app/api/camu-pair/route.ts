/**
 * CAMU OAuth pairing endpoint (Path B — see MIGRATION_PLAN.md §Phase 3).
 *
 * The first time a user connects their Bennett account, the frontend obtains
 * a Microsoft refresh token (via Device Code Flow or the bookmarklet fallback)
 * and POSTs it here. We:
 *
 *   1. Validate the refresh token end-to-end:
 *      Microsoft `/token` (refresh-token grant) → CAMU `/login/validate`.
 *   2. Generate a fresh per-user DEK and envelope-encrypt the rotated refresh
 *      token under it. The DEK itself is wrapped with the master key from
 *      `ENCRYPTION_KEY` (env var).
 *   3. Upsert the User row with the new ciphertext, fresh connect.sid cookie,
 *      and `authMode: 'oauth'`.
 *
 * The plaintext refresh token never touches the database — only ciphertext
 * is persisted, and only the master key (out-of-band in env vars) can unwrap
 * the per-user DEK that decrypts it.
 */

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import type { Prisma } from "@/generated/prisma/client.js";
import { prisma } from "@/lib/prisma";
import { decodeKeyBase64, encryptForUser } from "@/lib/cryptoServer";
import {
  CamuRejectedError,
  InvalidGrantError,
  TransientError,
  validateAndExchange,
} from "@/lib/msoauth";

interface PairRequestBody {
  refreshToken?: string;
}

/** Shape we extract out of `output.data.logindetails`. */
interface LoginDetailsShape {
  Email?: string;
  Student?: Array<{ StuID?: string }>;
}

export async function POST(request: Request) {
  // ── Step 0: auth ──────────────────────────────────────────────────────────
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── Step 1: parse body ────────────────────────────────────────────────────
  let body: PairRequestBody;
  try {
    body = (await request.json()) as PairRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }
  const refreshToken = body.refreshToken;
  if (!refreshToken || typeof refreshToken !== "string") {
    return NextResponse.json(
      { error: "Missing refreshToken in body" },
      { status: 400 },
    );
  }

  // Diagnostic preview only — never log the full secret.
  console.log(
    `[camu-pair] received refreshToken len=${refreshToken.length} prefix=${refreshToken.slice(0, 12)}... suffix=...${refreshToken.slice(-8)}`,
  );

  // ── Step 2: load + validate the master encryption key ────────────────────
  const masterKeyB64 = process.env.ENCRYPTION_KEY;
  if (!masterKeyB64) {
    console.error("[camu-pair] ENCRYPTION_KEY env var not set");
    return NextResponse.json(
      {
        error:
          "Server misconfigured: ENCRYPTION_KEY is not set. Generate one via the admin Master Key button and add it to env vars.",
      },
      { status: 500 },
    );
  }
  let masterKey: Buffer;
  try {
    masterKey = decodeKeyBase64(masterKeyB64);
  } catch {
    console.error(
      "[camu-pair] ENCRYPTION_KEY env var is malformed (must be base64-encoded 32 bytes)",
    );
    return NextResponse.json(
      {
        error:
          "Server misconfigured: ENCRYPTION_KEY must be a base64-encoded 32-byte value.",
      },
      { status: 500 },
    );
  }

  // ── Step 3: hit Microsoft + CAMU end-to-end ──────────────────────────────
  const msTenantID = process.env.MS_TENANT_ID;
  const msClientID = process.env.MS_CLIENT_ID;
  if (!msTenantID || !msClientID) {
    console.error("[camu-pair] MS_TENANT_ID or MS_CLIENT_ID env var not set");
    return NextResponse.json(
      {
        error:
          "Server misconfigured: MS_TENANT_ID and MS_CLIENT_ID env vars must be set.",
      },
      { status: 500 },
    );
  }

  const cfg = {
    msClientID,
    msTokenURL: `https://login.microsoftonline.com/${msTenantID}/oauth2/v2.0/token`,
    camuValidateURL:
      process.env.NEXT_PUBLIC_CAMU_LOGIN_URL ??
      "https://student.bennetterp.camu.in/login/validate",
  };

  let validateResult;
  try {
    validateResult = await validateAndExchange(cfg, refreshToken);
  } catch (err) {
    if (err instanceof InvalidGrantError) {
      console.warn("[camu-pair] InvalidGrant:", err.message);

      // Surface the specific Microsoft AADSTS code so the user knows whether
      // it's a stale token (recoverable by re-signing-in to CAMU) vs a
      // tenant Conditional Access policy (recoverable only by interactive
      // Microsoft sign-in elsewhere) vs a deleted account.
      const msg = err.message || "";
      let userMsg =
        "Pairing token is invalid. Please re-authenticate with Microsoft.";
      let httpStatus = 400;

      if (msg.includes("AADSTS53003")) {
        // Conditional Access policy block. Refresh-token grant can't satisfy
        // policies that demand interactive auth (MFA, device compliance,
        // sign-in frequency). User must do an interactive Microsoft sign-in
        // (open office.com or Outlook) within the last few minutes, THEN
        // re-do the bookmarklet pair.
        userMsg =
          "Microsoft requires you to sign in interactively first. Open office.com (or any Microsoft app), sign in with your college account, then re-do the pair within 10 minutes.";
        httpStatus = 403;
      } else if (msg.includes("AADSTS70008") || msg.includes("AADSTS70043")) {
        // Refresh token expired — happens if user idled past the 22.9h SPA
        // sliding window before re-pairing.
        userMsg =
          "The pairing token has expired. Sign in to your college portal again, then click the bookmarklet within a minute.";
      } else if (msg.includes("AADSTS50034") || msg.includes("AADSTS50057")) {
        // Account doesn't exist / disabled.
        userMsg =
          "Your Microsoft account isn't accepted by the college tenant. Check that you're using the correct college email.";
        httpStatus = 403;
      }

      return NextResponse.json({ error: userMsg }, { status: httpStatus });
    }
    if (err instanceof CamuRejectedError) {
      console.error("[camu-pair] CAMU rejected token:", err.message);
      return NextResponse.json(
        { error: "CAMU rejected the token. Please re-pair." },
        { status: 502 },
      );
    }
    if (err instanceof TransientError) {
      console.error("[camu-pair] Transient error:", err.message);
      return NextResponse.json(
        { error: "Upstream service temporarily unavailable. Try again shortly." },
        { status: 503 },
      );
    }
    console.error("[camu-pair] Unexpected error:", err);
    return NextResponse.json(
      { error: "Unexpected error during pairing." },
      { status: 500 },
    );
  }

  // ── Step 4: extract identity from CAMU's logindetails ────────────────────
  const loginDetails = validateResult.loginDetails as LoginDetailsShape;
  const email = loginDetails.Email;
  const stuID = loginDetails.Student?.[0]?.StuID;
  if (!email || !stuID) {
    console.error(
      "[camu-pair] CAMU logindetails missing Email or Student[0].StuID",
      Object.keys(loginDetails ?? {}),
    );
    return NextResponse.json(
      { error: "CAMU did not return a complete student profile." },
      { status: 502 },
    );
  }

  // ── Step 5: envelope-encrypt the rotated refresh token ──────────────────
  //
  // NOTE: legacy (unprefixed) format by default. To opt into the v1 DEK
  // version-byte format (#28), pass `true` as the 3rd arg to encryptForUser
  // AND set DEK_VERSIONING_ENABLED=true on the Lambda env so the Go side
  // also stamps the prefix on rotation-time re-wraps. Both decoders accept
  // both formats unconditionally, so the flip is one-way safe.
  let encryptedDEK: string;
  let encryptedToken: string;
  try {
    const out = encryptForUser(masterKey, validateResult.newRefreshToken);
    encryptedDEK = out.encryptedDEK;
    encryptedToken = out.encryptedToken;
  } catch (err) {
    console.error("[camu-pair] encryptForUser failed:", err);
    return NextResponse.json(
      { error: "Server error encrypting credentials." },
      { status: 500 },
    );
  }

  // ── Step 6: upsert User row ──────────────────────────────────────────────
  const now = new Date();
  try {
    await prisma.user.upsert({
      where: { clerkId },
      update: {
        email,
        stuID,
        userObject: loginDetails as unknown as Prisma.InputJsonValue,
        cookie: validateResult.cookie,
        cookieExpiresAt: validateResult.cookieExpiresAt,
        msRefreshToken: encryptedToken,
        encryptedDEK,
        msRefreshTokenIssuedAt: now,
        authMode: "oauth",
      },
      create: {
        clerkId,
        email,
        stuID,
        userObject: loginDetails as unknown as Prisma.InputJsonValue,
        cookie: validateResult.cookie,
        cookieExpiresAt: validateResult.cookieExpiresAt,
        msRefreshToken: encryptedToken,
        encryptedDEK,
        msRefreshTokenIssuedAt: now,
        authMode: "oauth",
      },
    });
  } catch (err) {
    console.error("[camu-pair] Prisma upsert failed:", err);
    return NextResponse.json(
      { error: "Failed to persist pairing record." },
      { status: 500 },
    );
  }

  console.log(
    `[camu-pair] paired clerkId=${clerkId} stuID=${stuID} email=${email}`,
  );
  return NextResponse.json({ success: true, stuID, email });
}
