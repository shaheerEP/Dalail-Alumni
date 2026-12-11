import { getCollections, isMongoConfigured } from "@/lib/mongodb";

const DEFAULT_FEE_AMOUNT = 200;

function formatKolkataTimestamp(date = new Date()) {
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getAppSettings(settingsCol) {
  const doc = await settingsCol.findOne({ _id: "app_config" });
  return {
    defaultFee:
      doc?.defaultFee !== undefined && !isNaN(Number(doc.defaultFee))
        ? Number(doc.defaultFee)
        : DEFAULT_FEE_AMOUNT,
    currency: doc?.currency ?? "₹",
  };
}

function formatAlumnus(doc, defaultFee = DEFAULT_FEE_AMOUNT) {
  if (!doc) return null;
  const isReported = Boolean(doc.isReported);
  const feePaid = Boolean(doc.feePaid);
  const batchYear = doc.batchYear || doc.joinedBatch || "";
  const joinedSection = doc.joinedSection || "";
  const joinedSections = Array.isArray(doc.joinedSections)
    ? doc.joinedSections
    : joinedSection
      ? joinedSection
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  return {
    registrationId: (doc.registrationId || "").trim(),
    timestamp: doc.timestamp || "",
    fullName: doc.fullName || "",
    place: doc.place || "",
    district: doc.district || "",
    mobileNumber: doc.mobileNumber || "",
    whatsappNumber: doc.whatsappNumber || "",
    batchYear,
    joinedBatch: doc.joinedBatch || batchYear,
    joinedSection,
    joinedSections,
    hifzStatus: doc.hifzStatus || "",
    leavingYear: doc.leavingYear || "",
    islamicQualification: doc.islamicQualification || "",
    academicQualification: doc.academicQualification || "",
    currentStatus: doc.currentStatus || "Job",
    jobDesignation: doc.jobDesignation || "",
    institutionName: doc.institutionName || "",
    workLocation: doc.workLocation || "",
    willAttend: doc.willAttend || "Yes, I will attend",
    isReported,
    reportedAt: isReported ? doc.reportedAt || null : null,
    reportedBy: isReported ? doc.reportedBy || null : null,
    feePaid,
    feeAmount: feePaid ? (doc.feeAmount ?? defaultFee) : defaultFee,
    feePaidAt: feePaid ? doc.feePaidAt || null : null,
    feeRecordedBy: feePaid ? doc.feeRecordedBy || null : null,
    source: doc.source || "mongodb",
    updatedAt: doc.updatedAtLabel || null,
  };
}

function computeStatsFromList(all, settings) {
  const defaultFee = settings?.defaultFee ?? DEFAULT_FEE_AMOUNT;
  const total = all.length;
  const willAttend = all.filter((a) =>
    (a.willAttend || "").toLowerCase().includes("yes")
  ).length;
  const reported = all.filter((a) => a.isReported).length;
  const pending = total - reported;

  let totalFeeCollected = 0;
  let feePaidCount = 0;

  for (const a of all) {
    if (a.feePaid) {
      feePaidCount++;
      totalFeeCollected += Number(a.feeAmount) || defaultFee;
    }
  }

  const feePendingCount = total - feePaidCount;

  return {
    total,
    willAttend,
    reported,
    pending,
    feeStats: {
      defaultFee,
      currency: settings?.currency ?? "₹",
      totalCollected: totalFeeCollected,
      paidCount: feePaidCount,
      pendingCount: feePendingCount,
      collectionRate: total > 0 ? Math.round((feePaidCount / total) * 100) : 0,
    },
  };
}

// Get live storage status for admin portal
export function getStorageStatus() {
  const hasMongo = isMongoConfigured();
  const isVercel = Boolean(process.env.VERCEL);

  if (hasMongo) {
    return {
      type: "mongodb",
      isPersistent: true,
      isMongoConfigured: true,
      isVercel,
      label: "MongoDB (Permanent)",
      message:
        "All registrations, attendance check-ins, fee records, and qualifications are permanently stored in MongoDB.",
    };
  }

  return {
    type: "unconfigured",
    isPersistent: false,
    isMongoConfigured: false,
    isVercel,
    label: "MongoDB Not Configured",
    message:
      "MONGODB_URI is not set in environment variables. Add MONGODB_URI to enable persistent MongoDB storage.",
  };
}

// Clean phone string to pure digits for robust comparison
export function extractPhoneDigits(phone) {
  if (!phone) return "";
  return phone.toString().replace(/\D/g, "");
}

// Normalize phone check (handles country code like +91 vs 10-digit input)
export function phonesMatch(storedPhone, inputPhone) {
  const storedDigits = extractPhoneDigits(storedPhone);
  const inputDigits = extractPhoneDigits(inputPhone);
  if (!storedDigits || !inputDigits) return false;
  if (storedDigits === inputDigits) return true;
  if (storedDigits.length >= 10 && inputDigits.length >= 10) {
    return storedDigits.slice(-10) === inputDigits.slice(-10);
  }
  return storedDigits.endsWith(inputDigits) || inputDigits.endsWith(storedDigits);
}

// Get qualifications from MongoDB
export async function getQualifications() {
  const { qualifications } = await getCollections();
  const docs = await qualifications
    .find({}, { projection: { _id: 0, type: 1, value: 1 } })
    .toArray();

  const islamic = [];
  const academic = [];

  for (const doc of docs) {
    if (!doc?.value) continue;
    if (doc.type === "islamic") islamic.push(doc.value);
    else if (doc.type === "academic") academic.push(doc.value);
  }

  islamic.sort((a, b) => a.localeCompare(b));
  academic.sort((a, b) => a.localeCompare(b));

  return { islamic, academic };
}

// Save custom qualification to MongoDB (case-insensitive deduplication)
export async function saveQualification(type, value) {
  if (!type || !value || !value.trim()) return;
  const trimmed = value.trim();
  const normalizedType = type.toLowerCase() === "islamic" ? "islamic" : "academic";
  const valueLower = trimmed.toLowerCase();

  const { qualifications } = await getCollections();
  await qualifications.updateOne(
    { type: normalizedType, valueLower },
    {
      $setOnInsert: {
        type: normalizedType,
        value: trimmed,
        valueLower,
        createdAt: new Date(),
      },
    },
    { upsert: true }
  );
}

// Register a new alumnus directly in MongoDB
export async function registerAlumnus(input) {
  const { alumni, settings } = await getCollections();
  const appSettings = await getAppSettings(settings);

  const chosenBatch = (input.joinedBatch || input.batchYear || "").trim();
  const hasNoSection = chosenBatch === "Junior Sharia/Dars" || chosenBatch === "Hifz";
  const chosenSection = hasNoSection
    ? ""
    : (
        input.joinedSection ||
        (Array.isArray(input.joinedSections) ? input.joinedSections.join(", ") : "")
      ).trim();
  const finalSections = hasNoSection
    ? []
    : Array.isArray(input.joinedSections)
      ? input.joinedSections
      : chosenSection
        ? chosenSection
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

  const cleanBatchTag = chosenBatch ? chosenBatch.replace(/[^a-zA-Z0-9]/g, "") : "ALM";
  const now = new Date();
  const timestamp = formatKolkataTimestamp(now);

  let insertedDoc = null;
  let lastErr = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const registrationId = `DKK-${cleanBatchTag}-${randomSuffix}`;
    const registrationIdLower = registrationId.toLowerCase();

    const doc = {
      registrationId,
      registrationIdLower,
      timestamp,
      fullName: input.fullName.trim(),
      place: input.place.trim(),
      district: (input.district || "").trim(),
      mobileNumber: (input.mobileNumber || "").trim(),
      whatsappNumber: (input.whatsappNumber || input.mobileNumber || "").trim(),
      batchYear: chosenBatch,
      joinedBatch: chosenBatch,
      joinedSection: chosenSection,
      joinedSections: finalSections,
      hifzStatus: (input.hifzStatus || "").trim(),
      leavingYear: (input.leavingYear || "").trim(),
      islamicQualification: (input.islamicQualification || "").trim(),
      academicQualification: (input.academicQualification || "").trim(),
      currentStatus: (input.currentStatus || "Job").trim(),
      jobDesignation: (input.jobDesignation || "").trim(),
      institutionName: (input.institutionName || "").trim(),
      workLocation: (input.workLocation || "").trim(),
      willAttend: (input.willAttend || "Yes, I will attend").trim(),
      isReported: false,
      reportedAt: null,
      reportedBy: null,
      reportedTimestamp: null,
      feePaid: false,
      feeAmount: null,
      feePaidAt: null,
      feeRecordedBy: null,
      source: "web_registration",
      createdAt: now,
      updatedAt: now,
    };

    try {
      await alumni.insertOne(doc);
      insertedDoc = doc;
      break;
    } catch (err) {
      if (err?.code === 11000) {
        lastErr = err;
        continue;
      }
      throw err;
    }
  }

  if (!insertedDoc) {
    throw lastErr || new Error("Could not generate a unique Registration ID.");
  }

  // Persist any new qualification options
  await Promise.all([
    insertedDoc.islamicQualification
      ? saveQualification("islamic", insertedDoc.islamicQualification)
      : Promise.resolve(),
    insertedDoc.academicQualification
      ? saveQualification("academic", insertedDoc.academicQualification)
      : Promise.resolve(),
  ]);

  return {
    success: true,
    registrationId: insertedDoc.registrationId,
    data: formatAlumnus(insertedDoc, appSettings.defaultFee),
  };
}

// Get all consolidated alumni sorted alphabetically
export async function getAllAlumni() {
  const { alumni, settings } = await getCollections();
  const [docs, appSettings] = await Promise.all([
    alumni.find({}, { projection: { _id: 0 } }).toArray(),
    getAppSettings(settings),
  ]);

  const results = docs.map((doc) => formatAlumnus(doc, appSettings.defaultFee));
  results.sort((a, b) => (a.fullName || "").localeCompare(b.fullName || ""));
  return results;
}

// Single-pass loader for admin dashboard
export async function getAdminDashboardData(recentLimit = 30) {
  const { alumni, settings } = await getCollections();
  const [docs, appSettings] = await Promise.all([
    alumni.find({}, { projection: { _id: 0 } }).toArray(),
    getAppSettings(settings),
  ]);

  const all = docs.map((doc) => formatAlumnus(doc, appSettings.defaultFee));
  all.sort((a, b) => (a.fullName || "").localeCompare(b.fullName || ""));

  const stats = computeStatsFromList(all, appSettings);

  const reportedDocs = docs.filter((d) => Boolean(d.isReported));
  reportedDocs.sort((a, b) => {
    const timeA =
      a.reportedTimestamp || (a.reportedAt ? Date.parse(a.reportedAt) : 0) || 0;
    const timeB =
      b.reportedTimestamp || (b.reportedAt ? Date.parse(b.reportedAt) : 0) || 0;
    if (timeA && timeB && timeA !== timeB) {
      return timeB - timeA;
    }
    return (b.reportedAt || "").localeCompare(a.reportedAt || "");
  });

  const recentCheckins = reportedDocs.slice(0, recentLimit).map((doc) => {
    const a = formatAlumnus(doc, appSettings.defaultFee);
    return {
      registrationId: a.registrationId,
      fullName: a.fullName,
      batchYear: a.batchYear,
      joinedSection: a.joinedSection,
      place: a.place,
      district: a.district,
      reportedAt: a.reportedAt,
      reportedBy: a.reportedBy,
      feePaid: a.feePaid,
      feeAmount: a.feeAmount,
      feePaidAt: a.feePaidAt,
    };
  });

  return {
    alumni: all,
    stats,
    recentCheckins,
    storageStatus: getStorageStatus(),
  };
}

// Read fees settings and records
export async function getFees() {
  const { alumni, settings } = await getCollections();
  const [appSettings, paidDocs] = await Promise.all([
    getAppSettings(settings),
    alumni
      .find(
        { feePaid: true },
        {
          projection: {
            _id: 0,
            registrationId: 1,
            feePaid: 1,
            feeAmount: 1,
            feePaidAt: 1,
            feeRecordedBy: 1,
          },
        }
      )
      .toArray(),
  ]);

  const records = {};
  for (const doc of paidDocs) {
    if (doc.registrationId) {
      records[doc.registrationId] = {
        paid: true,
        amount: doc.feeAmount ?? appSettings.defaultFee,
        paidAt: doc.feePaidAt || null,
        recordedBy: doc.feeRecordedBy || "Admin",
      };
    }
  }

  return {
    settings: appSettings,
    records,
  };
}

// Update global fee settings
export async function updateFeeSettings({ defaultFee }) {
  const parsed = Number(defaultFee);
  if (isNaN(parsed) || parsed < 0) {
    return { success: false, error: "Invalid fee amount." };
  }

  const { settings } = await getCollections();
  const updated = await settings.findOneAndUpdate(
    { _id: "app_config" },
    {
      $set: {
        defaultFee: parsed,
        updatedAt: new Date(),
      },
      $setOnInsert: {
        currency: "₹",
        createdAt: new Date(),
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  return {
    success: true,
    settings: {
      defaultFee: Number(updated?.defaultFee ?? parsed),
      currency: updated?.currency ?? "₹",
    },
  };
}

// Mark or unmark fee as paid for an alumnus
export async function setAlumnusFeeStatus(
  registrationId,
  { paid = true, amount, adminName = "Admin" }
) {
  if (!registrationId) {
    return { success: false, error: "Registration ID is required." };
  }

  const id = registrationId.trim();
  const idLower = id.toLowerCase();
  const { alumni, settings } = await getCollections();
  const appSettings = await getAppSettings(settings);
  const defaultFee = appSettings.defaultFee;

  const parsedAmount =
    amount !== undefined && !isNaN(Number(amount)) && Number(amount) >= 0
      ? Number(amount)
      : defaultFee;

  const now = new Date();
  const nowFormatted = formatKolkataTimestamp(now);

  const updateFields = paid
    ? {
        feePaid: true,
        feeAmount: parsedAmount,
        feePaidAt: nowFormatted,
        feeRecordedBy: adminName,
        updatedAt: now,
      }
    : {
        feePaid: false,
        feeAmount: null,
        feePaidAt: null,
        feeRecordedBy: null,
        updatedAt: now,
      };

  const updated = await alumni.findOneAndUpdate(
    { registrationIdLower: idLower },
    { $set: updateFields },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  if (!updated) {
    return {
      success: false,
      error: `Registration record "${id}" not found in database.`,
      details: "Fee status could not be updated because the Registration ID does not exist.",
    };
  }

  return {
    success: true,
    paid: Boolean(paid),
    amount: parsedAmount,
    paidAt: paid ? nowFormatted : null,
    registrationId: updated.registrationId,
  };
}

// Public search by typed name spellings (returns minimal safe fields)
export async function searchAlumniByName(searchQuery) {
  if (!searchQuery || !searchQuery.trim()) return [];

  const query = searchQuery.trim();
  const tokens = query.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const { alumni } = await getCollections();

  const filter =
    tokens.length === 1
      ? { fullName: { $regex: escapeRegex(tokens[0]), $options: "i" } }
      : {
          $or: [
            { fullName: { $regex: escapeRegex(query), $options: "i" } },
            {
              $and: tokens.map((token) => ({
                fullName: { $regex: escapeRegex(token), $options: "i" },
              })),
            },
          ],
        };

  const matched = await alumni
    .find(filter, {
      projection: {
        _id: 0,
        registrationId: 1,
        fullName: 1,
        batchYear: 1,
        joinedBatch: 1,
        joinedSection: 1,
        place: 1,
        district: 1,
        currentStatus: 1,
      },
    })
    .toArray();

  matched.sort((a, b) => (a.fullName || "").localeCompare(b.fullName || ""));

  return matched.map((a) => ({
    registrationId: a.registrationId,
    fullName: a.fullName,
    batchYear: a.batchYear || a.joinedBatch || "",
    joinedSection: a.joinedSection || "",
    place: a.place || "",
    district: a.district || "",
    currentStatus: a.currentStatus || "",
  }));
}

// Verify mobile number and retrieve pass
export async function verifyMobileAndGetPass(registrationId, mobileNumber) {
  if (!registrationId || !mobileNumber) {
    return { success: false, error: "Registration ID and Mobile Number are required." };
  }

  const { alumni, settings } = await getCollections();
  const [doc, appSettings] = await Promise.all([
    alumni.findOne(
      { registrationIdLower: registrationId.trim().toLowerCase() },
      { projection: { _id: 0 } }
    ),
    getAppSettings(settings),
  ]);

  if (!doc) {
    return {
      success: false,
      error: "Registration record not found. Please verify your details.",
    };
  }

  const matchesMobile = phonesMatch(doc.mobileNumber, mobileNumber);
  const matchesWhatsapp = phonesMatch(doc.whatsappNumber, mobileNumber);

  if (!matchesMobile && !matchesWhatsapp) {
    return {
      success: false,
      error: "The mobile number entered does not match the registered record for this name.",
    };
  }

  return {
    success: true,
    alumnus: formatAlumnus(doc, appSettings.defaultFee),
  };
}

// Mark attendance / reporting with optional fee marking (atomic check-in)
export async function markReporting(
  registrationId,
  adminName = "Admin",
  markFeePaid = false,
  customFeeAmount = null
) {
  if (!registrationId) {
    return { success: false, error: "Registration ID is required." };
  }

  const id = registrationId.trim();
  const idLower = id.toLowerCase();
  const { alumni, settings } = await getCollections();
  const appSettings = await getAppSettings(settings);
  const defaultFee = appSettings.defaultFee;

  const existing = await alumni.findOne(
    { registrationIdLower: idLower },
    { projection: { _id: 0 } }
  );

  if (!existing) {
    return {
      success: false,
      error: `Registration ID "${id}" was not found in the database.`,
      details: "Please check the QR code or Registration ID and try again.",
    };
  }

  if (existing.isReported) {
    const formatted = formatAlumnus(existing, defaultFee);
    return {
      success: true,
      alreadyReported: true,
      alumnus: formatted,
      reportedAt: formatted.reportedAt,
      feePaid: formatted.feePaid,
      feeAmount: formatted.feeAmount,
      feePaidAt: formatted.feePaidAt,
      message: `Already reported at ${formatted.reportedAt}. Cannot report again.`,
    };
  }

  const now = new Date();
  const nowFormatted = formatKolkataTimestamp(now);
  const parsedFeeAmount =
    customFeeAmount !== null && !isNaN(Number(customFeeAmount)) && Number(customFeeAmount) >= 0
      ? Number(customFeeAmount)
      : defaultFee;

  const updateSet = {
    isReported: true,
    reportedAt: nowFormatted,
    reportedBy: adminName,
    reportedTimestamp: now.getTime(),
    updatedAt: now,
  };

  if (markFeePaid) {
    updateSet.feePaid = true;
    updateSet.feeAmount = parsedFeeAmount;
    updateSet.feePaidAt = nowFormatted;
    updateSet.feeRecordedBy = adminName;
  }

  const updatedDoc = await alumni.findOneAndUpdate(
    { registrationIdLower: idLower, isReported: { $ne: true } },
    { $set: updateSet },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  if (!updatedDoc) {
    // Concurrent request beat us to it
    const latest = await alumni.findOne(
      { registrationIdLower: idLower },
      { projection: { _id: 0 } }
    );
    const formatted = formatAlumnus(latest, defaultFee);
    return {
      success: true,
      alreadyReported: true,
      alumnus: formatted,
      reportedAt: formatted?.reportedAt || nowFormatted,
      feePaid: Boolean(formatted?.feePaid),
      feeAmount: formatted?.feeAmount ?? defaultFee,
      feePaidAt: formatted?.feePaidAt || null,
      message: `Already reported at ${formatted?.reportedAt || nowFormatted}. Cannot report again.`,
    };
  }

  const formatted = formatAlumnus(updatedDoc, defaultFee);
  return {
    success: true,
    alreadyReported: false,
    alumnus: formatted,
    reportedAt: formatted.reportedAt,
    feePaid: formatted.feePaid,
    feeAmount: formatted.feeAmount,
    feePaidAt: formatted.feePaidAt,
    message: "Attendance marked successfully!",
  };
}

// Unmark attendance / reporting
export async function unmarkReporting(registrationId) {
  if (!registrationId) {
    return { success: false, error: "Registration ID is required." };
  }

  const idLower = registrationId.trim().toLowerCase();
  const { alumni } = await getCollections();

  await alumni.updateOne(
    { registrationIdLower: idLower },
    {
      $set: {
        isReported: false,
        reportedAt: null,
        reportedBy: null,
        reportedTimestamp: null,
        updatedAt: new Date(),
      },
    }
  );

  return { success: true, message: "Attendance report undone." };
}

// Get recent check-ins sorted by check-in time descending
export async function getRecentCheckins(limit = 30) {
  const { alumni, settings } = await getCollections();
  const [docs, appSettings] = await Promise.all([
    alumni
      .find({ isReported: true }, { projection: { _id: 0 } })
      .sort({ reportedTimestamp: -1, updatedAt: -1 })
      .limit(limit)
      .toArray(),
    getAppSettings(settings),
  ]);

  return docs.map((doc) => {
    const a = formatAlumnus(doc, appSettings.defaultFee);
    return {
      registrationId: a.registrationId,
      fullName: a.fullName,
      batchYear: a.batchYear,
      joinedSection: a.joinedSection,
      place: a.place,
      district: a.district,
      reportedAt: a.reportedAt,
      reportedBy: a.reportedBy,
      feePaid: a.feePaid,
      feeAmount: a.feeAmount,
      feePaidAt: a.feePaidAt,
    };
  });
}

// Overall summary statistics with fee reporting
export async function getAlumniStats() {
  const { alumni, settings } = await getCollections();
  const [docs, appSettings] = await Promise.all([
    alumni
      .find(
        {},
        {
          projection: {
            _id: 0,
            willAttend: 1,
            isReported: 1,
            feePaid: 1,
            feeAmount: 1,
          },
        }
      )
      .toArray(),
    getAppSettings(settings),
  ]);

  return computeStatsFromList(docs, appSettings);
}

// Update existing alumnus record details
export async function updateAlumnusRecord(registrationId, updatePayload) {
  if (!registrationId || !registrationId.trim()) {
    return { success: false, error: "Registration ID is required." };
  }

  const idLower = registrationId.trim().toLowerCase();
  const { alumni, settings } = await getCollections();
  const [existing, appSettings] = await Promise.all([
    alumni.findOne({ registrationIdLower: idLower }, { projection: { _id: 0 } }),
    getAppSettings(settings),
  ]);

  if (!existing) {
    return { success: false, error: "Alumnus record not found." };
  }

  const chosenBatch = (
    updatePayload.batchYear ||
    updatePayload.joinedBatch ||
    existing.batchYear ||
    existing.joinedBatch ||
    ""
  ).trim();
  const hasNoSection = chosenBatch === "Junior Sharia/Dars" || chosenBatch === "Hifz";
  const chosenSection = hasNoSection
    ? ""
    : (updatePayload.joinedSection !== undefined
        ? updatePayload.joinedSection
        : existing.joinedSection || ""
      ).trim();
  const finalSections = hasNoSection
    ? []
    : chosenSection
      ? chosenSection
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const now = new Date();
  const updatedAtLabel = formatKolkataTimestamp(now);

  const pickStr = (field, fallback = "") =>
    updatePayload[field] !== undefined ? String(updatePayload[field]).trim() : fallback;

  const updateFields = {
    fullName: pickStr("fullName", existing.fullName || ""),
    place: pickStr("place", existing.place || ""),
    district: pickStr("district", existing.district || ""),
    mobileNumber: pickStr("mobileNumber", existing.mobileNumber || ""),
    whatsappNumber: pickStr("whatsappNumber", existing.whatsappNumber || ""),
    batchYear: chosenBatch,
    joinedBatch: chosenBatch,
    joinedSection: chosenSection,
    joinedSections: finalSections,
    hifzStatus: pickStr("hifzStatus", existing.hifzStatus || ""),
    leavingYear: pickStr("leavingYear", existing.leavingYear || ""),
    islamicQualification: pickStr("islamicQualification", existing.islamicQualification || ""),
    academicQualification: pickStr("academicQualification", existing.academicQualification || ""),
    currentStatus: pickStr("currentStatus", existing.currentStatus || "Job"),
    jobDesignation: pickStr("jobDesignation", existing.jobDesignation || ""),
    institutionName: pickStr("institutionName", existing.institutionName || ""),
    workLocation: pickStr("workLocation", existing.workLocation || ""),
    willAttend: pickStr("willAttend", existing.willAttend || "Yes, I will attend"),
    updatedAt: now,
    updatedAtLabel,
  };

  const updated = await alumni.findOneAndUpdate(
    { registrationIdLower: idLower },
    { $set: updateFields },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  await Promise.all([
    updateFields.islamicQualification
      ? saveQualification("islamic", updateFields.islamicQualification)
      : Promise.resolve(),
    updateFields.academicQualification
      ? saveQualification("academic", updateFields.academicQualification)
      : Promise.resolve(),
  ]);

  return {
    success: true,
    alumnus: formatAlumnus(updated, appSettings.defaultFee),
    message: "Details updated successfully!",
  };
}
