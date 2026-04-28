import { NextResponse } from "next/server";
import {
  createPreference,
  listPreferences,
} from "@/features/preferences/repository";
import { createPreferenceSchema } from "@/features/preferences/schema";

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: listPreferences(),
  });
}

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = createPreferenceSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_PREFERENCE",
          message: "Preference label, type, and weight are required.",
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: createPreference(parsed.data),
  });
}
