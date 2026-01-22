import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export async function GET() {
  try {
    console.log(`Proxying warmup GET request to: ${BACKEND_API_URL}/api/warmup`);

    const response = await fetch(`${BACKEND_API_URL}/api/warmup`, {
      method: "GET",
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Error proxying to backend:", error);
    return NextResponse.json(
      { error: "Failed to communicate with backend", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}

// POST endpoint for authenticated admin warmup with more details
export async function POST() {
  try {
    const { userId: clerkId, getToken } = await auth();

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getToken();
    if (!token) {
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    console.log(`Proxying warmup POST request to: ${BACKEND_API_URL}/api/warmup`);

    const response = await fetch(`${BACKEND_API_URL}/api/warmup`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
      },
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error("Error proxying to backend:", error);
    return NextResponse.json(
      { error: "Failed to communicate with backend", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
