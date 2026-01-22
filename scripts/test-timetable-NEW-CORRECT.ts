import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

// ✅ NEW CORRECT APPROACH - Extract only 5 required fields
async function testNewCorrectApproach() {
  console.log("\n✅ ===== TESTING NEW (CORRECT) APPROACH =====");
  console.log("Extracting only 5 required fields from userObject\n");

  // Simulate the full userObject from database (same data as old approach)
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
    "studSts": "A",
    "FNa": "LAKSHIT",
    "LNa": "GUPTA",
    "Sex": "M",
    "SemID": "66740833560d2c34030e0758",
    // ...50+ more fields ignored
  };

  const today = new Date();
  const dateStr = today.toISOString().split("T")[0];
  const timeStr = today
    .toLocaleString("en-GB", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/\//g, "-");

  // ✅ NEW WAY - Extract only 5 fields
  const timetableBody = {
    PrID: (userObject as any).PrID,       // Extract only this
    CrID: (userObject as any).CrID,       // Extract only this
    AcYr: (userObject as any).AcYr,       // Extract only this
    DeptID: (userObject as any).DeptID,   // Extract only this
    SemID: (userObject as any).SemID,     // Extract only this
    start: dateStr,
    end: dateStr,
    usrTime: timeStr,
    schdlTyp: "slctdSchdl",
    isShowCancelledPeriod: true,
    isFromTt: true,
  };

  console.log("📤 Request Body (COMPLETE):");
  console.log(JSON.stringify(timetableBody, null, 2));
  console.log(`\n✅ Total fields being sent: ${Object.keys(timetableBody).length}\n`);

  try {
    const response = await axios.post(
      process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
      timetableBody,
      {
        headers: {
          "Content-Type": "application/json",
          // Add your cookie from browser DevTools
          Cookie: "YOUR_COOKIE_HERE",
        },
      }
    );

    console.log("\n✅ Success! Status:", response.status);
    
    // Parse periods
    if (response.data.output?.data?.[0]?.Periods) {
      const periods = response.data.output.data[0].Periods;
      console.log(`\n📚 Found ${periods.length} periods today:\n`);
      periods.forEach((period: any, index: number) => {
        const start = new Date(period.start).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        const end = new Date(period.end).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        console.log(`${index + 1}. ${start} - ${end}: ${period.SubNa}`);
        console.log(`   Faculty: ${period.StaffNm}`);
        console.log(`   Location: ${period.Location}\n`);
      });
    }
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error("❌ API Error:", error.response?.status);
      console.error("❌ Error Message:", error.response?.data || error.message);
    } else {
      console.error("❌ Error:", error);
    }
  }
}

testNewCorrectApproach();
