
import { connection, NextResponse } from "next/server";
import { getRecentActivity } from "@/lib/db/dashboard";

export async function GET() {
  // Wait for a request before reading session cookies. Keep this outside the
  // catch so Next.js can stop prerendering without logging a false API failure.
  await connection();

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
