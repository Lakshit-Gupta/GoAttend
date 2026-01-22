import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

// Compare OLD vs NEW approach side-by-side
async function compareApproaches() {
  console.log("\n🔬 ===== COMPARISON: OLD vs NEW APPROACH =====\n");

  const userObject = {
    "_id": "695a0a077f01e779b54a4967",
    "StFl": "A",
    "frmPrg": false,
    "CrAt": "2026-01-04T06:34:47.938Z",
    "MoAt": "2026-01-04T06:34:47.938Z",
    "OID": "663474b11dd0e9412a1f793f",
    "InId": "663474b11dd0e9412a1f793f",
    "PrID": "6664712a86b084b1cb33e4b2",
    "CrID": "666473aae88943d812522d92",
    "DeptID": "666471d086b084b1cb33e4dc",
    "AcYr": "669291a9e22fa158b82ea968",
    "semRstd": "66740833560d2c34030e0758",
    "StuID": "668c1a0cb26adcc7e79eb066",
    "progstdt": "2026-01-04T06:34:47.762Z",
    "stustatus": "Progressed",
    "__v": 0,
    "CmProgID": "695a0a077f01e779b54a4967",
    "InName": "Bennett University",
    "studStsNm": "Active",
    "FNa": "LAKSHIT",
    "LNa": "GUPTA",
    "Sex": "M",
    "SemID": "66740833560d2c34030e0758",
  };

  const today = new Date();
  const dateStr = today.toISOString().split("T")[0];
  const timeStr = today.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).replace(/\//g, "-");

  // OLD APPROACH
  const oldRequestBody = {
    ...(userObject as object),
    start: dateStr,
    end: dateStr,
    usrTime: `${dateStr}, ${today.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`,
    schdlTyp: "slctdSchdl",
    isShowCancelledPeriod: true,
    isFromTt: true,
  };

  // NEW APPROACH
  const newRequestBody = {
    PrID: (userObject as any).PrID,
    CrID: (userObject as any).CrID,
    AcYr: (userObject as any).AcYr,
    DeptID: (userObject as any).DeptID,
    SemID: (userObject as any).SemID,
    start: dateStr,
    end: dateStr,
    usrTime: timeStr,
    schdlTyp: "slctdSchdl",
    isShowCancelledPeriod: true,
    isFromTt: true,
  };

  console.log("📊 COMPARISON TABLE:\n");
  console.log("┌─────────────────────────┬──────────┬──────────┐");
  console.log("│ Metric                  │ OLD ❌   │ NEW ✅   │");
  console.log("├─────────────────────────┼──────────┼──────────┤");
  console.log(`│ Total Fields            │ ${Object.keys(oldRequestBody).length.toString().padEnd(8)} │ ${Object.keys(newRequestBody).length.toString().padEnd(8)} │`);
  console.log(`│ Request Size (bytes)    │ ${JSON.stringify(oldRequestBody).length.toString().padEnd(8)} │ ${JSON.stringify(newRequestBody).length.toString().padEnd(8)} │`);
  console.log("└─────────────────────────┴──────────┴──────────┘\n");

  console.log("❌ OLD Request includes these UNNECESSARY fields:");
  const unnecessaryFields = Object.keys(oldRequestBody).filter(
    key => !Object.keys(newRequestBody).includes(key)
  );
  console.log(`   ${unnecessaryFields.slice(0, 10).join(", ")}...`);
  console.log(`   (${unnecessaryFields.length} unnecessary fields total)\n`);

  console.log("✅ NEW Request includes ONLY these REQUIRED fields:");
  console.log(`   ${Object.keys(newRequestBody).join(", ")}\n`);

  console.log("\n📤 OLD Request Body (truncated):");
  console.log(JSON.stringify(oldRequestBody, null, 2).substring(0, 400) + "...\n");

  console.log("\n📤 NEW Request Body (complete):");
  console.log(JSON.stringify(newRequestBody, null, 2) + "\n");

  console.log("\n💡 KEY DIFFERENCE:");
  console.log("   OLD: Spreads entire userObject → API receives unexpected fields");
  console.log("   NEW: Extracts only 5 IDs → API receives exactly what it expects\n");

  // Now test with actual API (if cookie is provided)
  const cookie = process.env.TEST_COOKIE || "YOUR_COOKIE_HERE";
  
  if (cookie === "YOUR_COOKIE_HERE") {
    console.log("\n⚠️  To test with real API:");
    console.log("   1. Open browser DevTools → Network tab");
    console.log("   2. Copy your cookie value");
    console.log("   3. Replace 'YOUR_COOKIE_HERE' in the scripts\n");
    return;
  }

  console.log("\n🧪 Testing with REAL API...\n");
  
  // Test NEW approach
  console.log("Testing NEW (correct) approach:");
  try {
    const response = await axios.post(
      process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
      newRequestBody,
      {
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
        },
      }
    );
    console.log("✅ NEW Approach: SUCCESS! Status:", response.status);
    console.log(`   Found ${response.data.output?.data?.[0]?.Periods?.length || 0} periods\n`);
  } catch (error) {
    console.error("❌ NEW Approach failed:", axios.isAxiosError(error) ? error.response?.status : error);
  }

  // Test OLD approach
  console.log("Testing OLD (wrong) approach:");
  try {
    const response = await axios.post(
      process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
      oldRequestBody,
      {
        headers: {
          "Content-Type": "application/json",
          Cookie: cookie,
        },
      }
    );
    console.log("✅ OLD Approach: Unexpectedly succeeded! Status:", response.status);
  } catch (error) {
    console.error("❌ OLD Approach failed (as expected):", axios.isAxiosError(error) ? error.response?.status : error);
  }
}

compareApproaches();
