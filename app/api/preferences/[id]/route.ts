import { NextResponse } from "next/server";
import {
  deletePreference,
  updatePreference,
} from "@/features/preferences/repository";
import { updatePreferenceSchema } from "@/features/preferences/schema";

type RouteContext = {
  params: Promise<{
    id: string;
  }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const json = await request.json().catch(() => null);
  const parsed = updatePreferenceSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_PREFERENCE_UPDATE",
          message: "Preference update payload is invalid.",
        },
      },
      { status: 400 },
    );
  }

  const preference = updatePreference(id, parsed.data);

  if (!preference) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "PREFERENCE_NOT_FOUND",
          message: "Preference was not found.",
        },
      },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, data: preference });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  const deleted = deletePreference(id);

  if (!deleted) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "PREFERENCE_NOT_FOUND",
          message: "Preference was not found.",
        },
      },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true, data: { deleted: true } });
}
