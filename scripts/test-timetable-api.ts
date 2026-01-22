import axios from "axios";

// Test script to verify the timetable API changes
async function testTimetableAPI() {
  console.log("🧪 Testing Timetable API...\n");

  // Sample student data from your network inspection
  const studentData = {
    PrID: "6664712a86b084b1cb33e4b2",
    CrID: "666473aae88943d812522d92",
    AcYr: "669291a9e22fa158b82ea968",
    DeptID: "666471d086b084b1cb33e4dc",
    SemID: "66740833560d2c34030e0758",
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

  const timetableBody = {
    PrID: studentData.PrID,
    CrID: studentData.CrID,
    AcYr: studentData.AcYr,
    DeptID: studentData.DeptID,
    SemID: studentData.SemID,
    start: dateStr,
    end: dateStr,
    usrTime: timeStr,
    schdlTyp: "slctdSchdl",
    isShowCancelledPeriod: true,
    isFromTt: true,
  };

  console.log("📤 Request Body:");
  console.log(JSON.stringify(timetableBody, null, 2));
  console.log("\n");

  try {
    const response = await axios.post(
      process.env.NEXT_PUBLIC_CAMU_GET_STUDENT_TIMETABLE_URL!,
      timetableBody,
      {
        headers: {
          "Content-Type": "application/json",
          // You'll need to replace this with a valid cookie from the browser
          Cookie: "YOUR_COOKIE_HERE",
        },
      }
    );

    console.log("✅ Success! Status:", response.status);
    console.log("\n📥 Response Data:");
    console.log(JSON.stringify(response.data, null, 2));

    // Parse periods
    if (response.data.output?.data?.[0]?.Periods) {
      const periods = response.data.output.data[0].Periods;
      console.log(`\n📚 Found ${periods.length} periods:`);
      periods.forEach((period: any, index: number) => {
        console.log(
          `${index + 1}. ${period.SubNa} - ${period.StaffNm} (${period.FrTime})`
        );
      });
    }
  } catch (error) {
    if (axios.isAxiosError(error)) {
      console.error("❌ API Error:", error.response?.status);
      console.error("Response:", error.response?.data);
    } else {
      console.error("❌ Error:", error);
    }
  }
}

testTimetableAPI();
