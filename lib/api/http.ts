import { NextResponse } from "next/server";

/** Every API error uses this shape: { "error": "Human-readable message" } */
export function apiError(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

/** Parse a JSON body; returns null if the body is missing or not JSON. */
export async function readJson<T = Record<string, unknown>>(
  request: Request,
): Promise<T | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as T) : null;
  } catch {
    return null;
  }
}

// Codes raised by the household RPCs (see supabase/migrations/*_auth_households.sql)
const RPC_ERRORS: Record<string, [number, string]> = {
  NOT_AUTHENTICATED: [401, "You need to log in first."],
  INVALID_NAME: [400, "Please enter a name between 1 and 60 characters."],
  INVALID_INVITE_CODE: [404, "That invite code doesn't match any household."],
  ALREADY_IN_HOUSEHOLD: [409, "You're already in a household. Leave it first to join another."],
  NOT_IN_HOUSEHOLD: [403, "You're not in a household yet."],
  NOT_OWNER: [403, "Only the household owner can do that."],
  MEMBER_NOT_FOUND: [404, "That person isn't in your household."],
  CANNOT_REMOVE_SELF: [400, "Use \"Leave household\" to remove yourself."],
};

/** Turn a Supabase/Postgres error into an API response. */
export function dbError(error: { message?: string } | null | undefined) {
  const message = error?.message ?? "";
  for (const [code, [status, text]] of Object.entries(RPC_ERRORS)) {
    if (message.includes(code)) return apiError(status, text);
  }
  console.error("[api] database error:", error);
  return apiError(500, "Something went wrong. Please try again.");
}
