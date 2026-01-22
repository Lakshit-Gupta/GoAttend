import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const BACKEND_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ batchId: string }> }
) {
  try {
    const { userId: clerkId, getToken } = await auth();

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = await getToken();
    if (!token) {
      return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
    }

    const { batchId } = await params;

    if (!batchId) {
      return NextResponse.json(
        { error: "Missing batch ID" },
        { status: 400 }
      );
    }

    console.log(`Proxying attendance-status request to: ${BACKEND_API_URL}/api/attendance-status/${batchId}`);

    const response = await fetch(`${BACKEND_API_URL}/api/attendance-status/${batchId}`, {
      method: "GET",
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
      isComplete,
      summary,
      logs: logs.map((log) => ({
        id: log.id,
        userName: log.userName,
        stuID: log.stuID,
        status: log.status,
        error: log.error,
      })),
    });
  } catch (error) {
    console.error("Error fetching attendance status:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
