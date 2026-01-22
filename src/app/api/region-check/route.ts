import { NextResponse } from "next/server";

export async function GET() {
  // Vercel provides region info in headers
  const region = process.env.VERCEL_REGION || "unknown";
  
  return NextResponse.json({
    region: region,
    vercelRegion: process.env.VERCEL_REGION,
    timestamp: new Date().toISOString(),
    message: region === "sin1" ? "✅ Running in Singapore!" : "⚠️ Not in Singapore"
  });
}
