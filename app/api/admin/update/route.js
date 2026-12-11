import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { updateAlumnusRecord } from "@/lib/alumniService";
import { isValidSession } from "@/app/api/admin/auth/route";

export const dynamic = "force-dynamic";

const ADMIN_COOKIE_NAME = "dkk_admin_session";

export async function POST(request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

    if (!isValidSession(token)) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 401 });
    }

    const body = await request.json();
    const { registrationId, ...fieldsToUpdate } = body;

    if (!registrationId || !String(registrationId).trim()) {
      return NextResponse.json(
        { error: "Registration ID is required." },
        { status: 400 }
      );
    }

    if (fieldsToUpdate.fullName !== undefined && !String(fieldsToUpdate.fullName).trim()) {
      return NextResponse.json(
        { error: "Full Name cannot be empty." },
        { status: 400 }
      );
    }

    if (fieldsToUpdate.place !== undefined && !String(fieldsToUpdate.place).trim()) {
      return NextResponse.json(
        { error: "Place cannot be empty." },
        { status: 400 }
      );
    }

    const result = await updateAlumnusRecord(registrationId, fieldsToUpdate);
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, no-cache, must-revalidate" },
    });
  } catch (error) {
    console.error("Error in POST /api/admin/update:", error);
    return NextResponse.json(
      { error: "Failed to update student details." },
      { status: 500 }
    );
  }
}
