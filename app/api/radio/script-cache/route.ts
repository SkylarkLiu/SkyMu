import { NextResponse } from "next/server";
import { radioScriptCacheRequestSchema } from "@/features/radio/schema";
import { deleteCachedRadioScript } from "@/features/radio/script-cache";

export async function DELETE(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = radioScriptCacheRequestSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_RADIO_SCRIPT_CACHE_INPUT",
          message: "Current track is required to clear radio script cache.",
        },
      },
      { status: 400 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: await deleteCachedRadioScript(parsed.data),
  });
}
