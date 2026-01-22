import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export async function POST(request: Request) {
  try {
    const { userId: clerkId, getToken } = await auth();

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get Clerk JWT token to forward to backend
    const token = await getToken();
    if (!token) {
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    const body = await request.json();

    console.log(`Proxying mark-attendance request to: ${BACKEND_API_URL}/api/mark-attendance`);

    // Forward request to Lambda backend
    const response = await fetch(`${BACKEND_API_URL}/api/mark-attendance`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(body),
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
