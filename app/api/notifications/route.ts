
import { NextResponse } from "next/server";
import { getRecentActivity } from "@/lib/db/dashboard";

export async function GET() {
  try {
    const activities = await getRecentActivity(8);

    return NextResponse.json(activities, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Failed to load notifications:", error);

    return NextResponse.json(
      { error: "Unable to load notifications" },
      { status: 500 }
    );
  }
}
