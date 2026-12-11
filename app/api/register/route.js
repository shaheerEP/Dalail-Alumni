import { NextResponse } from "next/server";
import { registerAlumnus } from "@/lib/alumniService";
import { getCollections } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request) {
  try {
    const body = await request.json();

    const {
      fullName,
      place,
      district,
      mobileNumber,
      whatsappNumber,
      batchYear,
      joinedBatch,
      joinedSection,
      joinedSections,
      hifzStatus,
      leavingYear,
      islamicQualification,
      academicQualification,
      currentStatus,
      jobDesignation,
      institutionName,
      workLocation,
      willAttend,
    } = body;

    // Validation
    if (!fullName?.trim()) {
      return NextResponse.json({ error: "Full Name is required." }, { status: 400 });
    }
    if (!place?.trim()) {
      return NextResponse.json({ error: "Place is required." }, { status: 400 });
    }
    if (!district?.trim()) {
      return NextResponse.json({ error: "District is required." }, { status: 400 });
    }
    const cleanMobileDigits = (mobileNumber || "").replace(/\D/g, "");
    if (!cleanMobileDigits || cleanMobileDigits.length < 7 || cleanMobileDigits.length > 16) {
      return NextResponse.json(
        { error: "Please enter a valid mobile number with country code." },
        { status: 400 }
      );
    }
    const chosenBatch = (joinedBatch || batchYear || "").trim();
    if (!chosenBatch) {
      return NextResponse.json({ error: "Joined with Batch is required." }, { status: 400 });
    }

    const result = await registerAlumnus({
      fullName,
      place,
      district,
      mobileNumber: mobileNumber?.trim() || cleanMobileDigits,
      whatsappNumber: whatsappNumber?.trim() || mobileNumber?.trim() || cleanMobileDigits,
      batchYear: chosenBatch,
      joinedBatch: chosenBatch,
      joinedSection,
      joinedSections,
      hifzStatus,
      leavingYear,
      islamicQualification,
      academicQualification,
      currentStatus,
      jobDesignation,
      institutionName,
      workLocation,
      willAttend,
    });

    return NextResponse.json({
      success: true,
      message: "Registration completed successfully!",
      registrationId: result.registrationId,
      storage: "mongodb",
      data: result.data,
    });
  } catch (error) {
    console.error("API error in /api/register:", error);
    return NextResponse.json(
      { error: "An unexpected error occurred while processing registration." },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const { db, alumni } = await getCollections();
    const totalSubmissions = await alumni.countDocuments();

    return NextResponse.json({
      status: "online",
      storage: "mongodb",
      database: db.databaseName,
      totalSubmissions,
    });
  } catch (error) {
    console.error("Error in GET /api/register:", error);
    return NextResponse.json(
      { status: "error", storage: "mongodb", error: error.message },
      { status: 500 }
    );
  }
}
