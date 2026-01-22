import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

// ❌ OLD WRONG APPROACH - Spreading entire userObject
async function testOldWrongApproach() {
  console.log("\n❌ ===== TESTING OLD (WRONG) APPROACH =====");
  console.log("Spreading entire userObject with 50+ fields\n");

  // Simulate the full userObject from database (your actual data)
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
    "CrName": "Bachelor of Technology (Computer Science and Engineering)",
    "CrCode": "B.Tech.(CSE)",
    "DepName": "School of Computer Science Engineering & Technology",
    "DeptCode": "SCSET",
    "studStsNm": "Active",
    "studSts": "A",
    "FNa": "LAKSHIT",
    "LNa": "GUPTA",
    "Sex": "M",
    "SemID": "66740833560d2c34030e0758",
    // ...50+ more fields
  };

  const today = new Date();

  // ❌ OLD WAY - Spread entire object
  const requestBody = {
    ...(userObject as object),  // Sends ALL 50+ fields!
    start: today.toISOString().split("T")[0],
    end: today.toISOString().split("T")[0],
    usrTime: `${today.toISOString().split("T")[0]}, ${today.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    })}`,
    schdlTyp: "slctdSchdl",
    isShowCancelledPeriod: true,
    isFromTt: true,
  };

  console.log("📤 Request Body (first 500 chars):");
  console.log(JSON.stringify(requestBody, null, 2).substring(0, 500));
  console.log("...\n");
  console.log(`⚠️  Total fields being sent: ${Object.keys(requestBody).length}\n`);

  try {
    const response = await axios.post(
      process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
      requestBody,
      {
        headers: {
          "Content-Type": "application/json",
          // Add your cookie from browser DevTools
          Cookie: "YOUR_COOKIE_HERE",
        },
      }
    );

    console.log("✅ Success! Status:", response.status);
    console.log("Response:", JSON.stringify(response.data).substring(0, 200));
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error("❌ API Error:", error.response?.status);
      console.error("❌ Error Message:", error.response?.data || error.message);
      console.error("\n⚠️  This likely fails because of too many unexpected fields!\n");
    } else {
      console.error("❌ Error:", error);
    }
  }
}

testOldWrongApproach();
