import { NextResponse } from "next/server";
import axios from "axios";
import { prisma } from "@/lib/prisma";
import { auth } from "@clerk/nextjs/server";

export async function POST(request: Request) {
  try {
    const { userId: clerkId } = await auth();

    if (!clerkId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { email, password, whatsappNumber } = await request.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    let waNumber: string | undefined;
    if (whatsappNumber && whatsappNumber.trim().length === 10) {
      waNumber = whatsappNumber.trim();
    }

    console.log("🔐 Attempting CAMU login for:", email);

    const response = await axios.post(process.env.NEXT_PUBLIC_CAMU_LOGIN_URL!, {
      dtype: "M",
      Email: email,
      pwd: password,
    });

    console.log("📦 CAMU Response status:", response.status);
    console.log("📦 CAMU Response data:", JSON.stringify(response.data, null, 2));

    // Check if login was successful - CAMU returns specific structure on success
    if (!response.data || 
        !response.data.output || 
        !response.data.output.data || 
        !response.data.output.data.logindetails ||
        response.data.output.status === "error" ||
        response.data.output.status === "failure") {
      console.log("❌ Invalid credentials - CAMU returned no login details");
      return NextResponse.json(
        { error: "Invalid CAMU credentials. Please check your email and password." },
        { status: 401 }
      );
    }

    const loginDetails = response.data.output.data.logindetails;
    
    // Additional validation - check if Student array exists and has data
    if (!loginDetails.Student || !Array.isArray(loginDetails.Student) || loginDetails.Student.length === 0) {
      console.log("❌ Invalid credentials - No student data found");
      return NextResponse.json(
        { error: "Invalid credentials - No student data found" },
        { status: 401 }
      );
    }

    console.log("✅ Login successful for:", email, "StuID:", loginDetails.Student[0].StuID);
    console.log("🍪 Cookie from response:", response.headers["set-cookie"]);

    await prisma.user.upsert({
      where: { clerkId },
      update: {
        email,
        password,
        whatsappNumber: waNumber,
        userData: loginDetails,
        stuID: loginDetails.Student[0].StuID,
        cookie: response.headers["set-cookie"]?.join("; "),
      },
      create: {
        clerkId,
        email,
        password,
        whatsappNumber: waNumber,
        userData: loginDetails,
        stuID: loginDetails.Student[0].StuID,
        cookie: response.headers["set-cookie"]?.join("; "),
      },
    });

    return NextResponse.json({
      message: "Correct credentials",
      userData: loginDetails,
    });
  } catch (error) {
    console.error("❌ CAMU login error:", error);
    
    // Check if it's an axios error with response
    if (axios.isAxiosError(error)) {
      console.error("Axios error response:", error.response?.data);
      if (error.response?.status === 401 || error.response?.status === 403) {
        return NextResponse.json(
          { error: "Invalid CAMU credentials" },
          { status: 401 }
        );
      }
    }
    
    return NextResponse.json(
      { error: "Failed to validate credentials. Please try again." },
      { status: 500 }
    );
  }
}
