import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export async function POST(request: Request) {
  const timings: Record<string, number> = {};
  const startTotal = Date.now();

  try {
    // 1. Auth timing
    const authStart = Date.now();
    const { userId: clerkId, getToken } = await auth();
    timings.auth = Date.now() - authStart;

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Get token timing
    const tokenStart = Date.now();
    const token = await getToken();
    timings.getToken = Date.now() - tokenStart;

    if (!token) {
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    // 3. Parse body
    const bodyStart = Date.now();
    const body = await request.json();
    timings.parseBody = Date.now() - bodyStart;

    console.log(`🚀 [MARK-ATTENDANCE] Starting request`);
    console.log(`📍 Backend URL: ${BACKEND_API_URL}/api/mark-attendance`);
    console.log(`📦 QR Value: ${body.qrValue?.substring(0, 50)}...`);
    console.log(`⏱️ Auth: ${timings.auth}ms, Token: ${timings.getToken}ms`);

    // 4. Lambda call timing (this is the big one)
    const lambdaStart = Date.now();
    const response = await fetch(`${BACKEND_API_URL}/api/mark-attendance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    timings.lambdaCall = Date.now() - lambdaStart;

    // 5. Parse response timing
    const parseStart = Date.now();
    const data = await response.json();
    timings.parseResponse = Date.now() - parseStart;

    timings.total = Date.now() - startTotal;

    console.log(`✅ [MARK-ATTENDANCE] Response received`);
    console.log(`⏱️ TIMINGS:`);
    console.log(`   - Auth:          ${timings.auth}ms`);
    console.log(`   - Get Token:     ${timings.getToken}ms`);
    console.log(`   - Parse Body:    ${timings.parseBody}ms`);
    console.log(`   - Lambda Call:   ${timings.lambdaCall}ms (includes cold start + CAMU API)`);
    console.log(`   - Parse Response:${timings.parseResponse}ms`);
    console.log(`   - TOTAL:         ${timings.total}ms`);
    console.log(`📊 Response status: ${response.status}`);
    console.log(`📊 Response data: ${JSON.stringify(data).substring(0, 200)}`);

    // Include timings in response for debugging
    return NextResponse.json(
      { ...data, _timings: timings },
      { status: response.status }
    );
  } catch (error) {
    timings.total = Date.now() - startTotal;
    console.error(`❌ [MARK-ATTENDANCE] Error after ${timings.total}ms:`, error);
    return NextResponse.json(
      { 
        error: "Failed to communicate with backend", 
        details: error instanceof Error ? error.message : "Unknown error",
        _timings: timings
      },
      { status: 500 }
    );
  }
}
