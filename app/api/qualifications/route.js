import { NextResponse } from "next/server";
import { getQualifications, saveQualification } from "@/lib/alumniService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getQualifications();
    return NextResponse.json(data);
  } catch (err) {
    console.error("Error in GET /api/qualifications:", err);
    return NextResponse.json({ islamic: [], academic: [] });
  }
}

export async function POST(request) {
  try {
    const { type, value } = await request.json();
    if (!type || !value || !value.trim()) {
      return NextResponse.json(
        { error: "Type and value are required." },
        { status: 400 }
      );
    }

    await saveQualification(type, value);
    const data = await getQualifications();
    const key = type.toLowerCase() === "islamic" ? "islamic" : "academic";

    return NextResponse.json({
      success: true,
      qualifications: data[key],
      all: data,
    });
  } catch (err) {
    console.error("API error in /api/qualifications:", err);
    return NextResponse.json(
      { error: "Failed to save qualification." },
      { status: 500 }
    );
  }
}
