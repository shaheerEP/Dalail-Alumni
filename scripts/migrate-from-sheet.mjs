import fs from "fs";
import path from "path";
import { getCollections, getMongoClient } from "../lib/mongodb.js";

const SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/18kiHRVuWO2kEKvSFIa2XVjmN2GkpVgqnAEXCZogdkJ4/export?format=csv";

function loadLocalEnv() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((v) => v !== "")) {
        rows.push(row);
      }
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== "")) {
      rows.push(row);
    }
  }

  return rows;
}

function cleanPhone(val) {
  return (val || "").toString().replace(/^'/, "").trim();
}

async function fetchSheetRows() {
  const res = await fetch(SHEET_CSV_URL, {
    headers: { "User-Agent": "Dalailul-Khairath-Migration" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Google Sheet CSV: HTTP ${res.status}`);
  }
  const csvText = await res.text();
  const rows = parseCSV(csvText);
  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const regIdIdx = headers.findIndex((h) => h.includes("registration id"));
  const nameIdx = headers.findIndex((h) => h.includes("name") && !h.includes("institution"));
  const placeIdx = headers.findIndex((h) => h.includes("place"));
  const districtIdx = headers.findIndex((h) => h.includes("district"));
  const mobileIdx = headers.findIndex((h) => h.includes("mobile"));
  const whatsappIdx = headers.findIndex((h) => h.includes("whatsapp"));
  const batchIdx = headers.findIndex((h) => h.includes("batch"));
  const sectionIdx = headers.findIndex((h) => h.includes("section") || h.includes("hs"));
  const hifzIdx = headers.findIndex((h) => h.includes("hifz"));
  const islamicIdx = headers.findIndex((h) => h.includes("islamic"));
  const academicIdx = headers.findIndex((h) => h.includes("academic"));
  const statusIdx = headers.findIndex((h) => h.includes("current status") || h.includes("status"));
  const jobIdx = headers.findIndex((h) => h.includes("job") || h.includes("designation"));
  const instIdx = headers.findIndex((h) => h.includes("institution") || h.includes("organization"));
  const locIdx = headers.findIndex((h) => h.includes("location"));
  const attendIdx = headers.findIndex((h) => h.includes("attend") && !h.includes("status"));

  const reportedIdx = headers.findIndex(
    (h) => h.includes("attendance status") || h.includes("reported status") || h === "attendance" || h === "reported"
  );
  const reportedAtIdx = headers.findIndex((h) => h.includes("reported at") || h.includes("checkin time"));
  const feeStatusIdx = headers.findIndex((h) => h.includes("fee status") || h.includes("fee paid") || h === "fee");
  const feeAmountIdx = headers.findIndex((h) => h.includes("fee amount"));
  const reportedByIdx = headers.findIndex((h) => h.includes("reported by"));

  const mergedById = new Map();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < 3) continue;

    const regId = ((regIdIdx !== -1 ? row[regIdIdx] : row[1]) || "").trim();
    const fullName = ((nameIdx !== -1 ? row[nameIdx] : row[2]) || "").trim();

    if (
      !regId ||
      !fullName ||
      fullName.toLowerCase().includes("full name") ||
      regId.toLowerCase().includes("registration id")
    ) {
      continue;
    }

    const regLower = regId.toLowerCase();
    const existing = mergedById.get(regLower);

    const batch = ((batchIdx !== -1 ? row[batchIdx] : "") || "").trim();
    const sectionStr = ((sectionIdx !== -1 ? row[sectionIdx] : "") || "").trim();
    const joinedSections = sectionStr
      ? sectionStr
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const isReported =
      reportedIdx !== -1 && (row[reportedIdx] || "").trim().toLowerCase().includes("reported");
    const reportedAt = reportedAtIdx !== -1 && row[reportedAtIdx] ? row[reportedAtIdx].trim() : null;
    const feePaid =
      feeStatusIdx !== -1 && (row[feeStatusIdx] || "").trim().toLowerCase().includes("paid");
    const feeAmount =
      feeAmountIdx !== -1 && !isNaN(Number(row[feeAmountIdx])) && Number(row[feeAmountIdx]) > 0
        ? Number(row[feeAmountIdx])
        : null;
    const reportedBy = reportedByIdx !== -1 && row[reportedByIdx] ? row[reportedByIdx].trim() : null;

    const nextDoc = {
      registrationId: regId,
      registrationIdLower: regLower,
      timestamp: (row[0] || "").trim(),
      fullName,
      place: ((placeIdx !== -1 ? row[placeIdx] : "") || "").trim() || existing?.place || "",
      district: ((districtIdx !== -1 ? row[districtIdx] : "") || "").trim() || existing?.district || "",
      mobileNumber: cleanPhone(mobileIdx !== -1 ? row[mobileIdx] : "") || existing?.mobileNumber || "",
      whatsappNumber: cleanPhone(whatsappIdx !== -1 ? row[whatsappIdx] : "") || existing?.whatsappNumber || "",
      batchYear: batch || existing?.batchYear || "",
      joinedBatch: batch || existing?.joinedBatch || "",
      joinedSection: sectionStr,
      joinedSections,
      hifzStatus: ((hifzIdx !== -1 ? row[hifzIdx] : "") || "").trim() || existing?.hifzStatus || "",
      leavingYear: existing?.leavingYear || "",
      islamicQualification:
        ((islamicIdx !== -1 ? row[islamicIdx] : "") || "").trim() || existing?.islamicQualification || "",
      academicQualification:
        ((academicIdx !== -1 ? row[academicIdx] : "") || "").trim() || existing?.academicQualification || "",
      currentStatus: ((statusIdx !== -1 ? row[statusIdx] : "") || "").trim() || existing?.currentStatus || "Job",
      jobDesignation: ((jobIdx !== -1 ? row[jobIdx] : "") || "").trim() || existing?.jobDesignation || "",
      institutionName: ((instIdx !== -1 ? row[instIdx] : "") || "").trim() || existing?.institutionName || "",
      workLocation: ((locIdx !== -1 ? row[locIdx] : "") || "").trim() || existing?.workLocation || "",
      willAttend:
        ((attendIdx !== -1 ? row[attendIdx] : "") || "").trim() ||
        existing?.willAttend ||
        "Yes, I will attend",
      sheetReported: isReported,
      sheetReportedAt: reportedAt,
      sheetReportedBy: reportedBy,
      sheetFeePaid: feePaid,
      sheetFeeAmount: feeAmount,
    };

    mergedById.set(regLower, nextDoc);
  }

  return Array.from(mergedById.values());
}

async function runMigration() {
  loadLocalEnv();

  console.log("Fetching Google Sheet CSV...");
  const sheetAlumni = await fetchSheetRows();
  console.log(`Parsed ${sheetAlumni.length} unique valid alumni records from Google Sheet.`);

  const { db, alumni, qualifications, settings } = await getCollections();
  console.log(`Connected to MongoDB database: "${db.databaseName}"`);

  const now = new Date();
  let upsertedCount = 0;
  let updatedCount = 0;

  for (const item of sheetAlumni) {
    const {
      sheetReported,
      sheetReportedAt,
      sheetReportedBy,
      sheetFeePaid,
      sheetFeeAmount,
      ...profileFields
    } = item;

    const setFields = {
      ...profileFields,
      source: "google_sheet_migration",
      updatedAt: now,
    };

    const setOnInsertFields = {
      createdAt: now,
      isReported: Boolean(sheetReported),
      reportedAt: sheetReported ? sheetReportedAt : null,
      reportedBy: sheetReported ? sheetReportedBy : null,
      reportedTimestamp: sheetReported ? now.getTime() : null,
      feePaid: Boolean(sheetFeePaid),
      feeAmount: sheetFeePaid ? (sheetFeeAmount ?? 200) : null,
      feePaidAt: sheetFeePaid ? sheetReportedAt : null,
      feeRecordedBy: sheetFeePaid ? sheetReportedBy : null,
    };

    // If sheet columns explicitly mark reported/paid, apply them as well
    if (sheetReported) {
      setFields.isReported = true;
      setFields.reportedAt = sheetReportedAt;
      setFields.reportedBy = sheetReportedBy;
      delete setOnInsertFields.isReported;
      delete setOnInsertFields.reportedAt;
      delete setOnInsertFields.reportedBy;
      delete setOnInsertFields.reportedTimestamp;
      setFields.reportedTimestamp = now.getTime();
    }
    if (sheetFeePaid) {
      setFields.feePaid = true;
      setFields.feeAmount = sheetFeeAmount ?? 200;
      setFields.feePaidAt = sheetReportedAt;
      setFields.feeRecordedBy = sheetReportedBy;
      delete setOnInsertFields.feePaid;
      delete setOnInsertFields.feeAmount;
      delete setOnInsertFields.feePaidAt;
      delete setOnInsertFields.feeRecordedBy;
    }

    const res = await alumni.updateOne(
      { registrationIdLower: item.registrationIdLower },
      {
        $set: setFields,
        $setOnInsert: setOnInsertFields,
      },
      { upsert: true }
    );

    if (res.upsertedCount > 0) upsertedCount++;
    else if (res.modifiedCount > 0) updatedCount++;
  }

  // Migrate unique qualifications from sheet alumni
  const qualEntries = [];
  const seenQuals = new Set();

  for (const item of sheetAlumni) {
    for (const [type, rawVal] of [
      ["islamic", item.islamicQualification],
      ["academic", item.academicQualification],
    ]) {
      const val = (rawVal || "").trim();
      if (!val || val.length <= 1 || val.toLowerCase().includes("qualification")) continue;
      const key = `${type}:${val.toLowerCase()}`;
      if (!seenQuals.has(key)) {
        seenQuals.add(key);
        qualEntries.push({ type, value: val, valueLower: val.toLowerCase() });
      }
    }
  }

  let qualsInserted = 0;
  for (const q of qualEntries) {
    const res = await qualifications.updateOne(
      { type: q.type, valueLower: q.valueLower },
      {
        $setOnInsert: {
          type: q.type,
          value: q.value,
          valueLower: q.valueLower,
          createdAt: now,
        },
      },
      { upsert: true }
    );
    if (res.upsertedCount > 0) qualsInserted++;
  }

  // Ensure app settings document exists
  await settings.updateOne(
    { _id: "app_config" },
    {
      $setOnInsert: {
        _id: "app_config",
        defaultFee: 200,
        currency: "₹",
        createdAt: now,
      },
      $set: { updatedAt: now },
    },
    { upsert: true }
  );

  const [totalAlumni, withDistrict, totalIslamic, totalAcademic] = await Promise.all([
    alumni.countDocuments(),
    alumni.countDocuments({ district: { $ne: "" } }),
    qualifications.countDocuments({ type: "islamic" }),
    qualifications.countDocuments({ type: "academic" }),
  ]);

  console.log("Migration completed:");
  console.log(`  Alumni inserted: ${upsertedCount}, updated: ${updatedCount}, total in DB: ${totalAlumni}`);
  console.log(`  Alumni with District populated: ${withDistrict}`);
  console.log(`  Qualifications inserted: ${qualsInserted} (Islamic: ${totalIslamic}, Academic: ${totalAcademic})`);
}

runMigration()
  .then(async () => {
    const client = await getMongoClient();
    await client.close();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Migration failed:", err);
    try {
      const client = await getMongoClient();
      await client.close();
    } catch {}
    process.exit(1);
  });
