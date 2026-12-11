"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Users,
  QrCode,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  LogOut,
  Lock,
  User,
  ShieldCheck,
  Phone,
  MessageSquare,
  Building,
  GraduationCap,
  MapPin,
  Calendar,
  Eye,
  X,
  Camera,
  CameraOff,
  RefreshCw,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  ArrowUpDown,
  IndianRupee,
  Wallet,
  Download,
  Pencil,
  Plus,
  Check,
} from "lucide-react";
import { BATCH_OPTIONS, DISTRICT_OPTIONS } from "@/data/options";

// Audio confirmation sound generator using Web Audio API
function playScanSound(success = true) {
  try {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (success) {
      // Pleasant double chime for success
      const osc1 = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc1.type = "sine";
      osc2.type = "sine";
      osc1.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc2.frequency.setValueAtTime(880, audioCtx.currentTime + 0.1); // A5

      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(audioCtx.destination);

      osc1.start(audioCtx.currentTime);
      osc1.stop(audioCtx.currentTime + 0.1);
      osc2.start(audioCtx.currentTime + 0.1);
      osc2.stop(audioCtx.currentTime + 0.35);
    } else {
      // Warning sound
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.25);
    }
  } catch (e) {
    // AudioContext may be restricted by browser until user gesture
  }
}

export default function AdminPage() {
  // Auth state
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [adminUser, setAdminUser] = useState("");

  // Dashboard Data
  const [alumni, setAlumni] = useState([]);
  const [stats, setStats] = useState({ total: 0, willAttend: 0, reported: 0, pending: 0 });
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [activeTab, setActiveTab] = useState("scanner"); // "scanner" | "roster"

  // Scanner state
  const [scannerActive, setScannerActive] = useState(false);
  const [scanResultModal, setScanResultModal] = useState(null); // { alumnus, alreadyReported, reportedAt }
  const [errorModal, setErrorModal] = useState(null); // { title, message, details, registrationId, markFee }
  const [manualIdInput, setManualIdInput] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [recentCheckins, setRecentCheckins] = useState([]);
  const scannerRef = useRef(null);
  const lastScanMapRef = useRef(new Map()); // Map<registrationId, timestamp>
  const isProcessingScanRef = useRef(false);

  // Fee state
  const [autoMarkFee, setAutoMarkFee] = useState(false);
  const autoMarkFeeRef = useRef(false);
  const [showFeeSettingsModal, setShowFeeSettingsModal] = useState(false);
  const [newFeeInput, setNewFeeInput] = useState(200);
  const [feeUpdatingId, setFeeUpdatingId] = useState(null);

  // Roster Filters state
  const [searchTerm, setSearchTerm] = useState("");
  const [filterBatch, setFilterBatch] = useState("all");
  const [filterSection, setFilterSection] = useState("all");
  const [filterDistrict, setFilterDistrict] = useState("all");
  const [filterPlace, setFilterPlace] = useState("all");
  const [filterReporting, setFilterReporting] = useState("all"); // "all" | "reported" | "pending"
  const [filterAttendance, setFilterAttendance] = useState("all"); // "all" | "yes" | "no"
  const [filterStatus, setFilterStatus] = useState("all"); // "all" | "Job" | "Study" | "Business"
  const [filterHifz, setFilterHifz] = useState("all"); // "all" | "Hafiz" | "Not Hafiz"
  const [filterFee, setFilterFee] = useState("all"); // "all" | "paid" | "unpaid"
  const [filterIslamicQual, setFilterIslamicQual] = useState("all");
  const [filterAcademicQual, setFilterAcademicQual] = useState("all");
  const [filterWorkLocation, setFilterWorkLocation] = useState("all");

  // Modal for Viewing / Editing Single Alumnus Full Details
  const [selectedAlumnusDetail, setSelectedAlumnusDetail] = useState(null);
  const [editingAlumnus, setEditingAlumnus] = useState(null);
  const [editFormData, setEditFormData] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [qualOptions, setQualOptions] = useState({ islamic: [], academic: [] });

  // 1. Check Session Auth on Mount
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/admin/auth");
        const data = await res.json();
        if (data.authenticated) {
          setIsAuthenticated(true);
          setAdminUser(data.username || "Admin");
        }
      } catch (err) {
        console.error("Auth check error:", err);
      } finally {
        setIsCheckingAuth(false);
      }
    }
    checkAuth();
  }, []);

  // 2. Fetch Alumni Data when Authenticated
  const fetchDashboardData = async () => {
    setIsLoadingData(true);
    try {
      const res = await fetch(`/api/admin/alumni?_t=${Date.now()}`, {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
          Pragma: "no-cache",
        },
      });
      if (res.ok) {
        const data = await res.json();
        setAlumni(data.alumni || []);
        setStats(data.stats || { total: 0, willAttend: 0, reported: 0, pending: 0 });
        if (Array.isArray(data.recentCheckins)) {
          setRecentCheckins(data.recentCheckins);
        }
      } else if (res.status === 401) {
        setIsAuthenticated(false);
      }
    } catch (err) {
      console.error("Fetch data error:", err);
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchDashboardData();
      fetch("/api/qualifications")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            setQualOptions({
              islamic: data.islamic || [],
              academic: data.academic || [],
            });
          }
        })
        .catch(() => {});
    }
  }, [isAuthenticated]);

  // Open Edit Student Modal
  const openEditAlumnusModal = (alumnus) => {
    if (!alumnus) return;
    setEditFormData({
      fullName: alumnus.fullName || "",
      place: alumnus.place || "",
      district: alumnus.district || "",
      mobileNumber: alumnus.mobileNumber || "",
      whatsappNumber: alumnus.whatsappNumber || alumnus.mobileNumber || "",
      batchYear: alumnus.batchYear || alumnus.joinedBatch || "Batch 1",
      joinedSection: alumnus.joinedSection || "",
      hifzStatus: alumnus.hifzStatus || "Not Hafiz",
      islamicQualification: alumnus.islamicQualification || "",
      academicQualification: alumnus.academicQualification || "",
      currentStatus: alumnus.currentStatus || "Job",
      jobDesignation: alumnus.jobDesignation || "",
      institutionName: alumnus.institutionName || "",
      workLocation: alumnus.workLocation || "",
      willAttend: alumnus.willAttend || "Yes, I will attend",
    });
    setEditErrors({});
    setEditingAlumnus(alumnus);
  };

  // Save Admin Edits to Student Details
  const handleSaveAdminEdit = async (e) => {
    e.preventDefault();
    if (!editingAlumnus) return;

    if (!editFormData.fullName?.trim()) {
      setEditErrors({ fullName: "Full name is required." });
      return;
    }
    if (!editFormData.place?.trim()) {
      setEditErrors({ place: "Place is required." });
      return;
    }

    setIsSavingEdit(true);
    setEditErrors({});

    try {
      const res = await fetch("/api/admin/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
        },
        body: JSON.stringify({
          registrationId: editingAlumnus.registrationId,
          ...editFormData,
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.alumnus) {
        const updated = data.alumnus;
        const targetIdLower = updated.registrationId.trim().toLowerCase();

        setAlumni((prev) =>
          prev.map((item) =>
            item.registrationId?.trim().toLowerCase() === targetIdLower ? updated : item
          )
        );
        setRecentCheckins((prev) =>
          prev.map((item) =>
            item.registrationId?.trim().toLowerCase() === targetIdLower
              ? {
                  ...item,
                  fullName: updated.fullName,
                  batchYear: updated.batchYear || updated.joinedBatch,
                  joinedSection: updated.joinedSection,
                  place: updated.place,
                  district: updated.district,
                }
              : item
          )
        );
        setSelectedAlumnusDetail((prev) =>
          prev && prev.registrationId?.trim().toLowerCase() === targetIdLower
            ? updated
            : prev
        );
        setEditingAlumnus(null);
        fetchDashboardData();
      } else {
        setEditErrors({
          submit: data?.error || "Failed to update student details.",
        });
      }
    } catch (err) {
      console.error("Admin edit save error:", err);
      setEditErrors({ submit: "Connection error. Please try again." });
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Handle Login
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setIsAuthenticated(true);
        setAdminUser(data.username);
      } else {
        setLoginError(data.error || "Invalid username or password");
      }
    } catch (err) {
      console.error("Login error:", err);
      setLoginError("Connection error. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  // Handle Logout
  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch (err) {}
    setIsAuthenticated(false);
    setAdminUser("");
    setAlumni([]);
  };

  // Handle Reporting a Registration ID with optional fee marking
  const processReportCheckin = async (registrationId, markFee = false) => {
    if (!registrationId || !registrationId.trim()) return false;

    const cleanId = registrationId.trim();
    const normalizedId = cleanId.toUpperCase();
    isProcessingScanRef.current = true;
    lastScanMapRef.current.set(normalizedId, Date.now());

    try {
      const res = await fetch("/api/admin/report", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
        },
        body: JSON.stringify({
          registrationId: cleanId,
          markFeePaid: Boolean(markFee),
          feeAmount: stats.feeStats?.defaultFee ?? 200,
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        setErrorModal(null);
        playScanSound(!data.alreadyReported);
        setScanResultModal({
          alumnus: data.alumnus,
          alreadyReported: data.alreadyReported,
          reportedAt: data.reportedAt,
        });

        // Add to recent check-ins list immediately
        if (data.alumnus) {
          setRecentCheckins((prev) => {
            const filtered = prev.filter(
              (item) => item.registrationId?.trim().toLowerCase() !== cleanId.toLowerCase()
            );
            return [
              {
                registrationId: data.alumnus.registrationId,
                fullName: data.alumnus.fullName,
                batchYear: data.alumnus.batchYear || data.alumnus.joinedBatch,
                reportedAt: data.reportedAt,
                feePaid: Boolean(data.alumnus.feePaid),
                feeAmount: data.alumnus.feeAmount,
              },
              ...filtered.slice(0, 24),
            ];
          });
        }

        // Refresh data to confirm server-side state
        fetchDashboardData();
        return true;
      } else {
        playScanSound(false);
        const errorTitle = data?.alreadyReported
          ? "Attendee Already Reported"
          : "Database Persistence Error";
        const errorMsg =
          data?.error ||
          (res.status !== 200
            ? `Server error (${res.status}: ${res.statusText || "Database Error"})`
            : "Check-in could not be confirmed in the database.");
        const errorDetails = data?.details || (data?.code ? `Code: ${data.code}` : null);

        setErrorModal({
          title: errorTitle,
          message: errorMsg,
          details: errorDetails,
          registrationId: cleanId,
          markFee,
        });
        return false;
      }
    } catch (err) {
      console.error("Check-in error:", err);
      playScanSound(false);
      setErrorModal({
        title: "Connection / Network Error",
        message: err.message || "Failed to communicate with database server.",
        details: "Network connection failed. The check-in was NOT recorded in the database.",
        registrationId: cleanId,
        markFee,
      });
      return false;
    } finally {
      isProcessingScanRef.current = false;
    }
  };

  // Toggle alumnus fee status directly
  const toggleAlumnusFee = async (registrationId, paid, amount) => {
    if (!registrationId) return;
    setFeeUpdatingId(registrationId);

    try {
      const res = await fetch("/api/admin/fee", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache",
        },
        body: JSON.stringify({
          registrationId,
          paid,
          amount: amount !== undefined ? amount : (stats.feeStats?.defaultFee ?? 200),
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        if (paid) playScanSound(true);

        // Optimistically update alumni list
        setAlumni((prev) =>
          prev.map((item) => {
            if (item.registrationId?.trim().toLowerCase() === registrationId.trim().toLowerCase()) {
              return {
                ...item,
                feePaid: paid,
                feeAmount: data.amount,
                feePaidAt: data.paidAt,
              };
            }
            return item;
          })
        );

        // Also update recent check-ins list if item is present
        setRecentCheckins((prev) =>
          prev.map((item) => {
            if (item.registrationId?.trim().toLowerCase() === registrationId.trim().toLowerCase()) {
              return {
                ...item,
                feePaid: paid,
                feeAmount: data.amount,
                feePaidAt: data.paidAt,
              };
            }
            return item;
          })
        );

        // Also update scan result modal if it shows this alumnus
        if (scanResultModal?.alumnus?.registrationId?.trim().toLowerCase() === registrationId.trim().toLowerCase()) {
          setScanResultModal((prev) => ({
            ...prev,
            alumnus: {
              ...prev.alumnus,
              feePaid: paid,
              feeAmount: data.amount,
              feePaidAt: data.paidAt,
            },
          }));
        }

        fetchDashboardData();
      } else {
        playScanSound(false);
        setErrorModal({
          title: "Fee Update Failed",
          message: data?.error || "Failed to update fee record in database.",
          details: data?.details || null,
          registrationId,
        });
      }
    } catch (err) {
      console.error("Fee update error:", err);
      playScanSound(false);
      setErrorModal({
        title: "Connection / Network Error",
        message: err.message || "Failed to reach server to update fee record.",
        details: "Network connection error.",
        registrationId,
      });
    } finally {
      setFeeUpdatingId(null);
    }
  };

  // Update default meet fee setting
  const handleUpdateDefaultFee = async (e) => {
    e.preventDefault();
    const val = Number(newFeeInput);
    if (isNaN(val) || val < 0) {
      alert("Please enter a valid positive number for fee.");
      return;
    }

    try {
      const res = await fetch("/api/admin/fee", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defaultFee: val }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setShowFeeSettingsModal(false);
        fetchDashboardData();
      } else {
        alert(data.error || "Failed to update default fee.");
      }
    } catch (err) {
      console.error("Default fee update error:", err);
      alert("Network error saving default fee.");
    }
  };

  // Export full attendance and fee report as CSV
  const exportReportToCSV = () => {
    if (!alumni || alumni.length === 0) {
      alert("No alumni data to export.");
      return;
    }

    const headers = [
      "Registration ID",
      "Full Name",
      "Place",
      "District",
      "Batch",
      "Section",
      "Mobile",
      "WhatsApp",
      "Current Status",
      "Designation / Job",
      "Institution",
      "Will Attend",
      "Attendance Status",
      "Reported At",
      "Fee Status",
      "Fee Amount (INR)",
      "Fee Paid At",
    ];

    const escapeCSV = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = filteredAlumni.map((a) => [
      escapeCSV(a.registrationId),
      escapeCSV(a.fullName),
      escapeCSV(a.place),
      escapeCSV(a.district),
      escapeCSV(a.batchYear || a.joinedBatch),
      escapeCSV(a.joinedSection),
      escapeCSV(a.mobileNumber),
      escapeCSV(a.whatsappNumber),
      escapeCSV(a.currentStatus),
      escapeCSV(a.jobDesignation),
      escapeCSV(a.institutionName),
      escapeCSV(a.willAttend),
      escapeCSV(a.isReported ? "Reported Present" : "Pending"),
      escapeCSV(a.reportedAt || ""),
      escapeCSV(a.feePaid ? "PAID" : "UNPAID"),
      escapeCSV(a.feePaid ? (a.feeAmount || stats.feeStats?.defaultFee || 0) : 0),
      escapeCSV(a.feePaidAt || ""),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8,\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `DKK-Alumni-Meet-Report-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Manual Check-in Submission
  const handleManualCheckin = async (e) => {
    e.preventDefault();
    if (!manualIdInput.trim()) return;
    setManualLoading(true);
    await processReportCheckin(manualIdInput.trim(), autoMarkFeeRef.current);
    setManualIdInput("");
    setManualLoading(false);
  };

  // Undo Check-in
  const handleUndoReporting = async (registrationId) => {
    if (!registrationId || !confirm(`Are you sure you want to unmark attendance for ${registrationId}?`)) return;

    try {
      const res = await fetch("/api/admin/unreport", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        fetchDashboardData();
        setRecentCheckins((prev) =>
          prev.filter((item) => item.registrationId?.trim().toLowerCase() !== registrationId.trim().toLowerCase())
        );
        lastScanMapRef.current.delete(registrationId.toUpperCase());
      } else {
        setErrorModal({
          title: "Undo Check-in Failed",
          message: data?.error || "Failed to remove attendance record from database.",
          registrationId,
        });
      }
    } catch (err) {
      console.error("Undo error:", err);
      setErrorModal({
        title: "Connection Error",
        message: err.message || "Failed to communicate with database server.",
        registrationId,
      });
    }
  };

  // QR Scanner Lifecycle management
  useEffect(() => {
    let html5QrCode = null;

    if (isAuthenticated && activeTab === "scanner" && scannerActive) {
      // Dynamic import to avoid SSR errors
      import("html5-qrcode")
        .then(({ Html5Qrcode }) => {
          const qrCodeId = "admin-qr-reader";
          const qrRegion = document.getElementById(qrCodeId);
          if (!qrRegion) return;

          html5QrCode = new Html5Qrcode(qrCodeId);
          scannerRef.current = html5QrCode;

          const config = {
            fps: 10,
            qrbox: { width: 250, height: 250 },
            aspectRatio: 1.0,
          };

          html5QrCode
            .start(
              { facingMode: "environment" }, // Prefer back camera on mobile
              config,
              (decodedText) => {
                // Extracted QR payload
                let cleanId = decodedText.trim();
                // If the QR contains prefix or URL, extract ID
                if (cleanId.includes("DKK-")) {
                  const match = cleanId.match(/DKK-[A-Za-z0-9-]+/i);
                  if (match) cleanId = match[0];
                }

                const normalizedId = cleanId.toUpperCase();
                const now = Date.now();
                const lastScanTime = lastScanMapRef.current.get(normalizedId) || 0;

                // 5-second suppression for the SAME QR:
                // If the same QR was scanned less than 5 seconds ago, ignore completely
                if (now - lastScanTime < 5000) {
                  return;
                }

                // If a scan request is currently in-flight, avoid concurrent race conditions
                if (isProcessingScanRef.current) {
                  return;
                }

                // Update cooldown timestamp immediately to debounce rapid camera frames
                lastScanMapRef.current.set(normalizedId, now);

                processReportCheckin(cleanId, autoMarkFeeRef.current);
              },
              (errorMessage) => {
                // Minor scanning errors while reading frames (expected)
              }
            )
            .catch((err) => {
              console.error("Failed to start camera scanner:", err);
              setScannerActive(false);
              alert(
                "Unable to access camera. Please allow camera permissions in your browser or use Manual Check-in."
              );
            });
        })
        .catch((e) => console.error("Html5Qrcode load error", e));
    }

    return () => {
      if (scannerRef.current) {
        try {
          scannerRef.current
            .stop()
            .then(() => scannerRef.current.clear())
            .catch(() => {});
        } catch (e) {}
        scannerRef.current = null;
      }
    };
  }, [isAuthenticated, activeTab, scannerActive]);

  // Dynamic unique filter options derived from loaded alumni
  const filterOptions = useMemo(() => {
    const buildUnique = (getter) => {
      const map = new Map();
      for (const item of alumni) {
        const raw = (getter(item) || "").trim();
        if (!raw) continue;
        const key = raw.toLowerCase();
        if (!map.has(key)) map.set(key, raw);
      }
      return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
    };

    return {
      districts: buildUnique((a) => a.district),
      places: buildUnique((a) => a.place),
      islamicQuals: buildUnique((a) => a.islamicQualification),
      academicQuals: buildUnique((a) => a.academicQualification),
      workLocations: buildUnique((a) => a.workLocation),
    };
  }, [alumni]);

  // Filtered Alumni for Roster Hub
  const filteredAlumni = useMemo(() => {
    return alumni.filter((item) => {
      // 1. Search Query
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesAny = [
          item.fullName,
          item.registrationId,
          item.place,
          item.district,
          item.mobileNumber,
          item.whatsappNumber,
          item.jobDesignation,
          item.institutionName,
          item.workLocation,
          item.islamicQualification,
          item.academicQualification,
        ].some((val) => (val || "").toLowerCase().includes(q));
        if (!matchesAny) {
          return false;
        }
      }

      // 2. Batch Filter
      if (filterBatch !== "all") {
        const b = item.batchYear || item.joinedBatch || "";
        if (b !== filterBatch) return false;
      }

      // 3. Section Filter
      if (filterSection !== "all") {
        const sec = (item.joinedSection || "").trim().toLowerCase();
        if (filterSection === "__EMPTY__") {
          if (sec) return false;
        } else if (filterSection === "HS") {
          if (!sec.includes("hs")) return false;
        } else if (filterSection === "BS") {
          if (!sec.includes("bs")) return false;
        } else if (filterSection === "BOTH") {
          if (!(sec.includes("hs") && sec.includes("bs")) && !sec.includes("both")) {
            return false;
          }
        }
      }

      // 4. District Filter
      if (filterDistrict !== "all") {
        const dist = (item.district || "").trim();
        if (filterDistrict === "__EMPTY__") {
          if (dist) return false;
        } else if (dist.toLowerCase() !== filterDistrict.toLowerCase()) {
          return false;
        }
      }

      // 5. Place Filter
      if (filterPlace !== "all") {
        const placeVal = (item.place || "").trim();
        if (placeVal.toLowerCase() !== filterPlace.toLowerCase()) return false;
      }

      // 6. Reporting Filter
      if (filterReporting === "reported" && !item.isReported) return false;
      if (filterReporting === "pending" && item.isReported) return false;

      // 7. Attendance Filter
      if (filterAttendance === "yes") {
        if (!(item.willAttend || "").toLowerCase().includes("yes")) return false;
      } else if (filterAttendance === "no") {
        if ((item.willAttend || "").toLowerCase().includes("yes")) return false;
      }

      // 8. Current Status / Occupation Filter
      if (filterStatus !== "all" && item.currentStatus !== filterStatus) {
        return false;
      }

      // 9. Hifz Status Filter
      if (filterHifz !== "all" && item.hifzStatus !== filterHifz) {
        return false;
      }

      // 10. Fee Status Filter
      if (filterFee === "paid" && !item.feePaid) return false;
      if (filterFee === "unpaid" && item.feePaid) return false;

      // 11. Islamic Qualification Filter
      if (filterIslamicQual !== "all") {
        const iq = (item.islamicQualification || "").trim();
        if (filterIslamicQual === "__EMPTY__") {
          if (iq) return false;
        } else if (iq.toLowerCase() !== filterIslamicQual.toLowerCase()) {
          return false;
        }
      }

      // 12. Academic Qualification Filter
      if (filterAcademicQual !== "all") {
        const aq = (item.academicQualification || "").trim();
        if (filterAcademicQual === "__EMPTY__") {
          if (aq) return false;
        } else if (aq.toLowerCase() !== filterAcademicQual.toLowerCase()) {
          return false;
        }
      }

      // 13. Work / Study Location Filter
      if (filterWorkLocation !== "all") {
        const wl = (item.workLocation || "").trim();
        if (filterWorkLocation === "__EMPTY__") {
          if (wl) return false;
        } else if (wl.toLowerCase() !== filterWorkLocation.toLowerCase()) {
          return false;
        }
      }

      return true;
    });
  }, [
    alumni,
    searchTerm,
    filterBatch,
    filterSection,
    filterDistrict,
    filterPlace,
    filterReporting,
    filterAttendance,
    filterStatus,
    filterHifz,
    filterFee,
    filterIslamicQual,
    filterAcademicQual,
    filterWorkLocation,
  ]);

  // ----------------------------------------------------
  // RENDER: Loading or Login Screen
  // ----------------------------------------------------
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#192200] text-white">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-[#fff000]" />
          <p className="text-sm font-medium text-[#e8edd7]">Loading Admin Portal...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center bg-[#f5f7eb] px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl p-7 sm:p-8 border border-[#719100]/15">
          <div className="text-center mb-6">
            <div className="w-16 h-20 rounded-2xl bg-[#eef2dc]/60 mx-auto shadow-sm p-2 flex items-center justify-center mb-3 border border-[#719100]/15">
              <Image src="/logo.png" alt="Logo" width={140} height={170} className="object-contain" priority />
            </div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#719100]">
              Dalailul Khairath Kakkidippuram
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#192200] mt-0.5">
              Admin Portal Login
            </h1>
            <p className="text-xs text-[#576b2d] mt-1">
              LINKUP 2026 Reporting & Management Console
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#2d3a00] mb-1.5">
                Admin Username
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Enter username"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-sm text-[#192200] font-medium focus:bg-[#fbfdf4] focus:border-[#719100] outline-none transition-all"
                  required
                  autoFocus
                />
                <User className="w-4 h-4 text-[#6e8242] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#2d3a00] mb-1.5">
                Admin Password
              </label>
              <div className="relative">
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-sm text-[#192200] font-medium focus:bg-[#fbfdf4] focus:border-[#719100] outline-none transition-all"
                  required
                />
                <Lock className="w-4 h-4 text-[#6e8242] absolute left-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {loginError && (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium border border-red-200">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white font-bold text-sm shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 mt-2"
            >
              {loginLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin text-[#fff000]" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Sign In to Admin Panel</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-black/[0.06] text-center">
            <Link href="/" className="text-xs text-[#719100] hover:underline font-semibold">
              ← Return to Alumni Registration
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ----------------------------------------------------
  // RENDER: Authenticated Admin Dashboard
  // ----------------------------------------------------
  const reportRate = stats.total > 0 ? Math.round((stats.reported / stats.total) * 100) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f7eb]">
      {/* Top Navbar */}
      <nav className="bg-gradient-to-r from-[#141b00] via-[#202b00] to-[#2d3a00] text-white border-b border-[#719100]/30 sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-11 rounded-lg bg-white p-1 shadow-sm flex items-center justify-center">
              <img src="/logo.png" alt="Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white leading-tight">
                LINKUP 2026 • Admin Console
              </h1>
              <p className="text-[10px] sm:text-xs text-[#fff000] font-medium">
                Dalailul Khairath Kakkidippuram
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Fee Setting Button / Pill */}
            <button
              type="button"
              onClick={() => {
                setNewFeeInput(stats.feeStats?.defaultFee ?? 200);
                setShowFeeSettingsModal(true);
              }}
              title={`Meet Fee: ₹${stats.feeStats?.defaultFee ?? 200} (Click to edit)`}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-[#e8edd7] border border-[#719100]/30 transition-all cursor-pointer shadow-xs"
            >
              <IndianRupee className="w-3.5 h-3.5 text-[#fff000]" />
              <span>{stats.feeStats?.defaultFee ?? 200}</span>
              <Pencil className="w-2.5 h-2.5 text-[#fff000]/70" />
            </button>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[11px] font-bold text-[#e8edd7] border border-[#719100]/30">
              <ShieldCheck className="w-3.5 h-3.5 text-[#fff000]" />
              <span>{adminUser}</span>
            </span>

            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-red-500/30 hover:text-red-200 text-xs font-bold text-[#e8edd7] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6 space-y-6">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-[#719100]/15">
            <div className="flex items-center justify-between text-[#576b2d] mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Registered</span>
              <Users className="w-4 h-4 text-[#719100]" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#192200]">{stats.total}</div>
            <p className="text-[11px] text-[#576b2d] mt-0.5">Alumni enrolled</p>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-[#719100]/15">
            <div className="flex items-center justify-between text-[#576b2d] mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Will Attend</span>
              <CheckCircle2 className="w-4 h-4 text-[#719100]" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#2d3a00]">{stats.willAttend}</div>
            <p className="text-[11px] text-[#576b2d] mt-0.5">Confirmed arrival</p>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-[#719100]/15">
            <div className="flex items-center justify-between text-[#576b2d] mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Reported Present</span>
              <span className="text-xs font-black text-[#719100]">{reportRate}%</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#192200]">{stats.reported}</div>
            <div className="w-full bg-[#eef2dc] h-1.5 rounded-full mt-2 overflow-hidden">
              <div
                className="bg-[#719100] h-full rounded-full transition-all duration-500"
                style={{ width: `${reportRate}%` }}
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-[#719100]/15">
            <div className="flex items-center justify-between text-[#576b2d] mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Pending Arrival</span>
              <Clock className="w-4 h-4 text-[#8e7b16]" />
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#2d3a00]">{stats.pending}</div>
            <p className="text-[11px] text-[#576b2d] mt-0.5">Yet to report</p>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-[#719100]/15 col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-[#576b2d] mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                <IndianRupee className="w-3.5 h-3.5 text-[#719100]" />
                <span>Fees</span>
              </span>
              <span className="text-xs font-black text-[#719100]">
                {stats.feeStats?.collectionRate || 0}%
              </span>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#192200]">
              ₹{(stats.feeStats?.totalCollected || 0).toLocaleString("en-IN")}
            </div>
            <div className="flex items-center justify-between text-[11px] mt-1 text-[#576b2d]">
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold" title="Paid count">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                {stats.feeStats?.paidCount || 0}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-bold" title="Unpaid count">
                <Clock className="w-3 h-3 text-amber-600" />
                {stats.feeStats?.pendingCount || 0}
              </span>
            </div>
            <div className="w-full bg-[#eef2dc] h-1.5 rounded-full mt-2 overflow-hidden">
              <div
                className="bg-[#719100] h-full rounded-full transition-all duration-500"
                style={{ width: `${stats.feeStats?.collectionRate || 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-[#719100]/20 pb-1">
          <button
            onClick={() => setActiveTab("scanner")}
            className={`px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === "scanner"
                ? "bg-[#192200] text-white shadow-md"
                : "bg-white text-[#576b2d] hover:bg-[#eef2dc]"
            }`}
          >
            <QrCode className={`w-4 h-4 ${activeTab === "scanner" ? "text-[#fff000]" : "text-[#719100]"}`} />
            <span>QR Scanner & Reporting</span>
          </button>

          <button
            onClick={() => setActiveTab("roster")}
            className={`px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === "roster"
                ? "bg-[#192200] text-white shadow-md"
                : "bg-white text-[#576b2d] hover:bg-[#eef2dc]"
            }`}
          >
            <Users className={`w-4 h-4 ${activeTab === "roster" ? "text-[#fff000]" : "text-[#719100]"}`} />
            <span>Registered Alumni Roster</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
              activeTab === "roster" ? "bg-[#719100] text-white" : "bg-[#eef2dc] text-[#192200]"
            }`}>
              {alumni.length}
            </span>
          </button>

          <button
            onClick={exportReportToCSV}
            title="Download CSV Report with Attendance & Fee Records"
            className="ml-auto p-2.5 rounded-xl bg-white hover:bg-[#eef2dc] text-[#576b2d] border border-[#719100]/15 transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-[#719100]" />
            <span className="hidden sm:inline text-xs font-bold text-[#192200]">Report</span>
          </button>

          <button
            onClick={fetchDashboardData}
            title="Refresh Data"
            className="p-2.5 rounded-xl bg-white hover:bg-[#eef2dc] text-[#576b2d] border border-[#719100]/15 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingData ? "animate-spin text-[#719100]" : ""}`} />
          </button>
        </div>

        {/* TAB 1: QR SCANNER & REPORTING */}
        {activeTab === "scanner" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Col: Camera & Manual Scanner */}
            <div className="lg:col-span-7 space-y-5">
              <div className="bg-white rounded-3xl p-5 sm:p-7 shadow-sm border border-[#719100]/15">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-[#192200] flex items-center gap-2">
                      <Camera className="w-5 h-5 text-[#719100]" />
                      <span>Live Pass QR Scanner</span>
                    </h2>
                    <p className="text-xs text-[#576b2d]">
                      Point attendee&apos;s pass QR code at the camera to report attendance instantly.
                    </p>
                  </div>

                  <button
                    onClick={() => setScannerActive(!scannerActive)}
                    className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                      scannerActive
                        ? "bg-red-50 text-red-600 hover:bg-red-100 border border-red-200"
                        : "bg-gradient-to-r from-[#719100] to-[#556e00] text-white hover:opacity-95 shadow-md"
                    }`}
                  >
                    {scannerActive ? (
                      <>
                        <CameraOff className="w-4 h-4" />
                        <span>Stop Camera</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-4 h-4" />
                        <span>Start Camera</span>
                      </>
                    )}
                  </button>
                </div>

                {/* QR Scanner Viewport */}
                {scannerActive ? (
                  <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-w-sm mx-auto shadow-inner border border-[#719100]/30">
                    <div id="admin-qr-reader" className="w-full h-full" />
                    <div className="absolute inset-x-0 bottom-3 text-center pointer-events-none">
                      <span className="px-3 py-1 rounded-full bg-black/75 text-[11px] text-[#fff000] font-medium backdrop-blur-sm">
                        Align QR code inside box
                      </span>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => setScannerActive(true)}
                    className="border-2 border-dashed border-[#719100]/30 rounded-2xl p-10 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-[#fbfdf4] transition-colors"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#eef2dc] text-[#719100] flex items-center justify-center mb-3">
                      <QrCode className="w-7 h-7" />
                    </div>
                    <h3 className="text-sm font-bold text-[#192200]">Camera Scanner is Inactive</h3>
                    <p className="text-xs text-[#576b2d] mt-1 max-w-xs">
                      Click &ldquo;Start Camera&rdquo; to use your device&apos;s camera to scan student passes automatically.
                    </p>
                    <button
                      type="button"
                      className="mt-4 px-4 py-2 rounded-xl bg-[#192200] hover:bg-[#2d3a00] text-white text-xs font-bold transition-colors"
                    >
                      Enable Camera Now
                    </button>
                  </div>
                )}

                {/* Fallback Manual Check-in */}
                <div className="mt-6 pt-5 border-t border-black/[0.06]">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#2d3a00]">
                      Quick Manual Check-in
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !autoMarkFee;
                        setAutoMarkFee(next);
                        autoMarkFeeRef.current = next;
                      }}
                      title={
                        autoMarkFee
                          ? `Collect Fee (₹${stats.feeStats?.defaultFee ?? 200}) is ON for scans & check-in. Click to toggle OFF.`
                          : `Collect Fee is OFF for scans & check-in. Click to toggle ON.`
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all border cursor-pointer ${
                        autoMarkFee
                          ? "bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs"
                          : "bg-[#eef2dc] text-[#576b2d] border-[#719100]/20"
                      }`}
                    >
                      <IndianRupee className="w-3 h-3 text-emerald-600" />
                      <span>{stats.feeStats?.defaultFee ?? 200}</span>
                      {autoMarkFee ? (
                        <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
                      ) : (
                        <X className="w-3 h-3 text-stone-400" />
                      )}
                    </button>
                  </div>
                  <form onSubmit={handleManualCheckin} className="flex gap-2">
                    <input
                      type="text"
                      value={manualIdInput}
                      onChange={(e) => setManualIdInput(e.target.value)}
                      placeholder="Enter Registration ID (e.g. DKK-Batch5-1279)"
                      className="flex-1 px-4 py-3 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs sm:text-sm font-mono font-medium text-[#192200] focus:bg-[#fbfdf4] focus:border-[#719100] outline-none"
                    />
                    <button
                      type="submit"
                      disabled={manualLoading || !manualIdInput.trim()}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                    >
                      {manualLoading ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-[#fff000]" />
                      ) : (
                        <span>Check In</span>
                      )}
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* Right Col: Recent Check-in Feed */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm border border-[#719100]/15">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-black uppercase tracking-wider text-[#192200] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#719100]" />
                    <span>Recent Check-ins Today</span>
                  </h3>
                  <span className="text-xs font-bold text-[#576b2d]">
                    {recentCheckins.length} recorded
                  </span>
                </div>

                {recentCheckins.length > 0 ? (
                  <div className="divide-y divide-black/[0.05] max-h-[460px] overflow-y-auto">
                    {recentCheckins.map((item, idx) => (
                      <div
                        key={`${item.registrationId}-${idx}`}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <h4 className="font-bold text-[#192200] truncate">{item.fullName}</h4>
                          <div className="flex items-center gap-2 text-[11px] text-[#576b2d] mt-0.5">
                            <span className="font-mono text-[#719100] font-bold">
                              {item.registrationId}
                            </span>
                            <span>•</span>
                            <span>{item.batchYear}</span>
                          </div>
                          <span className="text-[10px] text-[#719100] font-semibold">
                            Reported: {item.reportedAt}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleAlumnusFee(item.registrationId, !item.feePaid)}
                            title={
                              item.feePaid
                                ? `Fee Paid ₹${item.feeAmount || (stats.feeStats?.defaultFee ?? 200)} (Click to unmark)`
                                : `Unpaid (Click to mark ₹${stats.feeStats?.defaultFee ?? 200} Paid)`
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border transition-colors cursor-pointer ${
                              item.feePaid
                                ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                : "bg-[#f4f6ea] text-stone-600 border-[#719100]/20 hover:border-emerald-300 hover:text-emerald-800"
                            }`}
                          >
                            <IndianRupee className="w-2.5 h-2.5 text-emerald-600" />
                            <span>{item.feeAmount || (stats.feeStats?.defaultFee ?? 200)}</span>
                            {item.feePaid ? (
                              <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[3]" />
                            ) : (
                              <Plus className="w-2.5 h-2.5 text-stone-400" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleUndoReporting(item.registrationId)}
                            className="text-[11px] text-[#6e8242] hover:text-red-600 font-semibold px-2 py-1 rounded hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
                          >
                            Undo
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 text-[#6e8242]">
                    <Users className="w-8 h-8 mx-auto mb-2 text-[#6e8242]/50" />
                    <p className="text-xs font-semibold">No check-ins recorded yet today.</p>
                    <p className="text-[11px] mt-1 text-[#576b2d]">
                      Scanned or manually reported attendees will appear here in real time.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: REGISTERED ALUMNI ROSTER & FILTER HUB */}
        {activeTab === "roster" && (
          <div className="space-y-4">
            {/* Filter Hub Card */}
            <div className="bg-white rounded-3xl p-5 shadow-sm border border-[#719100]/15 space-y-4">
              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#6e8242] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by Name, Reg ID, Place, District, Mobile, Job, Institution, Qualification..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs sm:text-sm text-[#192200] font-medium focus:bg-[#fbfdf4] focus:border-[#719100] outline-none transition-all"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#6e8242] hover:text-[#192200] cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Filter Dropdowns Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1 text-xs">
                {/* Batch Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Batch
                  </label>
                  <select
                    value={filterBatch}
                    onChange={(e) => setFilterBatch(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Batches</option>
                    {BATCH_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Section Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Section
                  </label>
                  <select
                    value={filterSection}
                    onChange={(e) => setFilterSection(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Sections</option>
                    <option value="HS">HS</option>
                    <option value="BS">BS</option>
                    <option value="BOTH">Both (HS &amp; BS)</option>
                    <option value="__EMPTY__">No Section</option>
                  </select>
                </div>

                {/* District Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    District
                  </label>
                  <select
                    value={filterDistrict}
                    onChange={(e) => setFilterDistrict(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Districts</option>
                    {filterOptions.districts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                    <option value="__EMPTY__">Not Specified</option>
                  </select>
                </div>

                {/* Reporting Status Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Reporting
                  </label>
                  <select
                    value={filterReporting}
                    onChange={(e) => setFilterReporting(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Reporting</option>
                    <option value="reported">Reported Present</option>
                    <option value="pending">Pending Check-in</option>
                  </select>
                </div>

                {/* Fee Status Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1 flex items-center gap-1">
                    <IndianRupee className="w-3 h-3 text-[#719100]" />
                    <span>Fee</span>
                  </label>
                  <select
                    value={filterFee}
                    onChange={(e) => setFilterFee(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Fees</option>
                    <option value="paid">₹ Paid</option>
                    <option value="unpaid">₹ Unpaid</option>
                  </select>
                </div>

                {/* Will Attend Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Will Attend
                  </label>
                  <select
                    value={filterAttendance}
                    onChange={(e) => setFilterAttendance(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Intentions</option>
                    <option value="yes">Yes, Will Attend</option>
                    <option value="no">Cannot Attend</option>
                  </select>
                </div>

                {/* Current Status Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Occupation
                  </label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Occupations</option>
                    <option value="Job">Job</option>
                    <option value="Study">Study</option>
                    <option value="Business">Business</option>
                  </select>
                </div>

                {/* Hifz Status Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Hifz Status
                  </label>
                  <select
                    value={filterHifz}
                    onChange={(e) => setFilterHifz(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Hifz</option>
                    <option value="Hafiz">Hafiz</option>
                    <option value="Not Hafiz">Not Hafiz</option>
                  </select>
                </div>

                {/* Place Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Place
                  </label>
                  <select
                    value={filterPlace}
                    onChange={(e) => setFilterPlace(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Places</option>
                    {filterOptions.places.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Islamic Qualification Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Islamic Qual.
                  </label>
                  <select
                    value={filterIslamicQual}
                    onChange={(e) => setFilterIslamicQual(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Islamic Quals</option>
                    {filterOptions.islamicQuals.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                    <option value="__EMPTY__">Not Specified</option>
                  </select>
                </div>

                {/* Academic Qualification Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Academic Qual.
                  </label>
                  <select
                    value={filterAcademicQual}
                    onChange={(e) => setFilterAcademicQual(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Academic Quals</option>
                    {filterOptions.academicQuals.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                    <option value="__EMPTY__">Not Specified</option>
                  </select>
                </div>

                {/* Work / Study Location Filter */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1">
                    Work Location
                  </label>
                  <select
                    value={filterWorkLocation}
                    onChange={(e) => setFilterWorkLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-[#192200] font-medium outline-none focus:border-[#719100]"
                  >
                    <option value="all">All Locations</option>
                    {filterOptions.workLocations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                    <option value="__EMPTY__">Not Specified</option>
                  </select>
                </div>
              </div>

              {/* Filter feedback & clear */}
              <div className="flex items-center justify-between text-xs text-[#576b2d] pt-1">
                <span>
                  Showing <strong className="text-[#192200]">{filteredAlumni.length}</strong> of{" "}
                  <strong>{alumni.length}</strong> alumni
                </span>
                {(filterBatch !== "all" ||
                  filterSection !== "all" ||
                  filterDistrict !== "all" ||
                  filterPlace !== "all" ||
                  filterReporting !== "all" ||
                  filterAttendance !== "all" ||
                  filterStatus !== "all" ||
                  filterHifz !== "all" ||
                  filterFee !== "all" ||
                  filterIslamicQual !== "all" ||
                  filterAcademicQual !== "all" ||
                  filterWorkLocation !== "all" ||
                  searchTerm) && (
                  <button
                    onClick={() => {
                      setFilterBatch("all");
                      setFilterSection("all");
                      setFilterDistrict("all");
                      setFilterPlace("all");
                      setFilterReporting("all");
                      setFilterAttendance("all");
                      setFilterStatus("all");
                      setFilterHifz("all");
                      setFilterFee("all");
                      setFilterIslamicQual("all");
                      setFilterAcademicQual("all");
                      setFilterWorkLocation("all");
                      setSearchTerm("");
                    }}
                    className="text-[#719100] hover:underline font-bold cursor-pointer"
                  >
                    Reset all filters
                  </button>
                )}
              </div>
            </div>

            {/* Roster Table / Card View */}
            <div className="bg-white rounded-3xl shadow-sm border border-[#719100]/15 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#192200] text-[#e8edd7] font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3.5 px-4">Reg ID</th>
                      <th className="py-3.5 px-4">Alumnus, Place &amp; District</th>
                      <th className="py-3.5 px-4">Batch / Section</th>
                      <th className="py-3.5 px-4">Phone & WhatsApp</th>
                      <th className="py-3.5 px-4">Hifz & Status</th>
                      <th className="py-3.5 px-4">Will Attend?</th>
                      <th className="py-3.5 px-4 text-center">
                        <span title="Fee Status" className="inline-flex items-center justify-center">
                          <IndianRupee className="w-3.5 h-3.5 text-[#fff000]" />
                        </span>
                      </th>
                      <th className="py-3.5 px-4">Meet Reporting</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.05] text-[#2d3a00]">
                    {filteredAlumni.map((alumnus) => {
                      const isAttending = (alumnus.willAttend || "").toLowerCase().includes("yes");
                      return (
                        <tr
                          key={alumnus.registrationId}
                          className="hover:bg-[#fbfdf4] transition-colors"
                        >
                          {/* Reg ID */}
                          <td className="py-3.5 px-4 font-mono font-bold text-[#192200] whitespace-nowrap">
                            {alumnus.registrationId}
                          </td>

                          {/* Name & Place */}
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-[#192200] uppercase">
                              {alumnus.fullName}
                            </div>
                            <div className="text-[11px] text-[#576b2d]">
                              {[alumnus.place, alumnus.district].filter(Boolean).join(", ") || "—"}
                            </div>
                          </td>

                          {/* Batch / Section */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-semibold text-[#2d3a00]">
                              {alumnus.batchYear || alumnus.joinedBatch}
                            </span>
                            {alumnus.joinedSection && (
                              <span className="ml-1 text-[11px] text-[#576b2d]">
                                ({alumnus.joinedSection})
                              </span>
                            )}
                          </td>

                          {/* Phone & WhatsApp links */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[#192200]">
                                {alumnus.mobileNumber || "—"}
                              </span>
                              {alumnus.whatsappNumber && (
                                <a
                                  href={`https://wa.me/${alumnus.whatsappNumber.replace(/\D/g, "")}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  title="Open WhatsApp"
                                  className="text-[#719100] hover:text-[#5c7700]"
                                >
                                  <MessageSquare className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                          </td>

                          {/* Hifz & Status */}
                          <td className="py-3.5 px-4">
                            <div className="font-medium text-[#192200]">
                              {alumnus.hifzStatus || "—"}
                            </div>
                            <div className="text-[11px] text-[#576b2d] truncate max-w-[140px]">
                              {alumnus.currentStatus}: {alumnus.jobDesignation || alumnus.institutionName || ""}
                            </div>
                          </td>

                          {/* Will Attend? */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                isAttending
                                  ? "bg-[#eef2dc] text-[#2d3a00] border border-[#719100]/30"
                                  : "bg-red-50 text-red-700 border border-red-200"
                              }`}
                            >
                              {isAttending ? "Yes" : "Cannot Attend"}
                            </span>
                          </td>

                          {/* Fee Status */}
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {alumnus.feePaid ? (
                              <button
                                type="button"
                                disabled={feeUpdatingId === alumnus.registrationId}
                                onClick={() => toggleAlumnusFee(alumnus.registrationId, false)}
                                title={`Paid ₹${alumnus.feeAmount || (stats.feeStats?.defaultFee ?? 200)} (${alumnus.feePaidAt || ""}) • Click to undo`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-red-50 text-emerald-800 hover:text-red-700 border border-emerald-300 hover:border-red-300 font-mono text-[11px] font-bold transition-all cursor-pointer group shadow-xs disabled:opacity-50"
                              >
                                <IndianRupee className="w-3 h-3 text-emerald-600 group-hover:hidden" />
                                <span className="group-hover:hidden">{alumnus.feeAmount || (stats.feeStats?.defaultFee ?? 200)}</span>
                                <Check className="w-3 h-3 text-emerald-600 stroke-[3] group-hover:hidden" />
                                <RotateCcw className="w-3 h-3 text-red-600 hidden group-hover:inline" />
                                <span className="hidden group-hover:inline text-[10px]">Undo</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={feeUpdatingId === alumnus.registrationId}
                                onClick={() => toggleAlumnusFee(alumnus.registrationId, true)}
                                title={`Unpaid • Click to mark ₹${stats.feeStats?.defaultFee ?? 200} Paid`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f4f6ea] hover:bg-emerald-50 text-[#576b2d] hover:text-emerald-800 border border-[#719100]/20 hover:border-emerald-300 font-mono text-[11px] font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50"
                              >
                                <IndianRupee className="w-3 h-3 text-stone-400" />
                                <span>{stats.feeStats?.defaultFee ?? 200}</span>
                                <Plus className="w-3 h-3 text-[#719100]" />
                              </button>
                            )}
                          </td>

                          {/* Reporting Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {alumnus.isReported ? (
                              <div>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#eef2dc] text-[#2d3a00] border border-[#719100]/30">
                                  <CheckCircle2 className="w-3 h-3 text-[#719100]" />
                                  <span>Reported</span>
                                </span>
                                <div className="text-[10px] text-[#576b2d] mt-0.5">
                                  {alumnus.reportedAt}
                                </div>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => processReportCheckin(alumnus.registrationId, false)}
                                  className="px-3 py-1 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white font-bold text-[11px] shadow-sm transition-all cursor-pointer flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Present</span>
                                </button>
                                {!alumnus.feePaid && (
                                  <button
                                    type="button"
                                    onClick={() => processReportCheckin(alumnus.registrationId, true)}
                                    title={`Mark Present & Collect ₹${stats.feeStats?.defaultFee ?? 200} Fee`}
                                    className="p-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer flex items-center gap-0.5 px-2 text-[10px] font-black"
                                  >
                                    <IndianRupee className="w-3 h-3" />
                                    <span>+</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedAlumnusDetail(alumnus)}
                                className="p-1.5 rounded-lg text-[#719100] hover:bg-[#eef2dc] transition-colors cursor-pointer"
                                title="View Full Details"
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openEditAlumnusModal(alumnus)}
                                className="p-1.5 rounded-lg text-[#576b2d] hover:text-[#192200] hover:bg-[#eef2dc] transition-colors cursor-pointer"
                                title="Edit Student Details"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              {alumnus.isReported && (
                                <button
                                  type="button"
                                  onClick={() => handleUndoReporting(alumnus.registrationId)}
                                  className="p-1.5 rounded-lg text-[#6e8242] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                  title="Undo Check-in"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredAlumni.length === 0 && (
                <div className="text-center py-12 text-[#576b2d]">
                  <p className="text-sm font-bold text-[#192200]">No alumni records match your filters.</p>
                  <p className="text-xs mt-1">Try relaxing your search terms or filter selections.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ----------------------------------------------------
          MODAL: Scan / Reporting Result Card
      ---------------------------------------------------- */}
      {scanResultModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 border border-[#719100]/20">
            <div
              className={`p-6 text-white text-center ${
                scanResultModal.alreadyReported
                  ? "bg-gradient-to-br from-amber-600 to-amber-700"
                  : "bg-gradient-to-br from-[#141b00] via-[#202b00] to-[#2d3a00]"
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-white/10 mx-auto flex items-center justify-center mb-3">
                {scanResultModal.alreadyReported ? (
                  <AlertTriangle className="w-8 h-8 text-[#fff000]" />
                ) : (
                  <CheckCircle2 className="w-8 h-8 text-[#fff000]" />
                )}
              </div>

              <span className="text-xs font-black uppercase tracking-wider text-[#fff000]">
                {scanResultModal.alreadyReported
                  ? "⚠️ Already Reported"
                  : "Check-in Successful!"}
              </span>
              <h3 className="text-xl sm:text-2xl font-black uppercase mt-1 text-white">
                {scanResultModal.alumnus?.fullName || "Registered Attendee"}
              </h3>
              <p className="text-xs text-[#e8edd7] mt-1">
                {scanResultModal.alreadyReported
                  ? `Previously marked present at ${scanResultModal.reportedAt}. Cannot report again.`
                  : `Checked in just now (${scanResultModal.reportedAt})`}
              </p>
            </div>

            <div className="p-6 space-y-3 text-xs bg-white">
              <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                <span className="font-bold text-[#576b2d]">Registration ID:</span>
                <span className="font-mono font-black text-[#192200]">
                  {scanResultModal.alumnus?.registrationId}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-black/[0.05]">
                <span className="font-bold text-[#576b2d] flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5 text-[#719100]" />
                  <span>Fee:</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    toggleAlumnusFee(
                      scanResultModal.alumnus?.registrationId,
                      !scanResultModal.alumnus?.feePaid
                    )
                  }
                  title={
                    scanResultModal.alumnus?.feePaid
                      ? "Fee is Paid (Click to unmark)"
                      : "Fee is Unpaid (Click to mark Paid)"
                  }
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all border cursor-pointer ${
                    scanResultModal.alumnus?.feePaid
                      ? "bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs"
                      : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-emerald-50 hover:text-emerald-800"
                  }`}
                >
                  <IndianRupee className="w-3 h-3 text-emerald-600" />
                  <span>
                    {scanResultModal.alumnus?.feeAmount ||
                      stats.feeStats?.defaultFee ||
                      200}
                  </span>
                  {scanResultModal.alumnus?.feePaid ? (
                    <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
                  ) : (
                    <Plus className="w-3 h-3 text-amber-600" />
                  )}
                </button>
              </div>

              <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                <span className="font-bold text-[#576b2d]">Batch & Section:</span>
                <span className="font-bold text-[#719100]">
                  {scanResultModal.alumnus?.batchYear || scanResultModal.alumnus?.joinedBatch}{" "}
                  {scanResultModal.alumnus?.joinedSection
                    ? `(${scanResultModal.alumnus.joinedSection})`
                    : ""}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                <span className="font-bold text-[#576b2d]">Place &amp; District:</span>
                <span className="font-medium text-[#192200]">
                  {[scanResultModal.alumnus?.place, scanResultModal.alumnus?.district].filter(Boolean).join(", ") || "—"}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                <span className="font-bold text-[#576b2d]">Mobile Number:</span>
                <span className="font-mono font-medium text-[#192200]">
                  {scanResultModal.alumnus?.mobileNumber || "—"}
                </span>
              </div>

              <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                <span className="font-bold text-[#576b2d]">Hifz Status:</span>
                <span className="font-medium text-[#192200]">
                  {scanResultModal.alumnus?.hifzStatus || "—"}
                </span>
              </div>

              <div className="flex justify-between py-1.5">
                <span className="font-bold text-[#576b2d]">Current Status:</span>
                <span className="font-medium text-[#192200]">
                  {scanResultModal.alumnus?.currentStatus}:{" "}
                  {scanResultModal.alumnus?.jobDesignation ||
                    scanResultModal.alumnus?.institutionName ||
                    "—"}
                </span>
              </div>

              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => setScanResultModal(null)}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white font-bold text-xs uppercase tracking-wider shadow-md transition-all cursor-pointer"
                >
                  Close & Ready Next Scan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ----------------------------------------------------
          MODAL: Database Persistence & Check-in Error Modal
      ---------------------------------------------------- */}
      {errorModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 border-2 border-red-500">
            {/* Header Banner */}
            <div className="p-6 bg-gradient-to-br from-red-600 to-red-800 text-white text-center">
              <div className="w-16 h-16 rounded-2xl bg-white/15 mx-auto flex items-center justify-center mb-3">
                <AlertTriangle className="w-9 h-9 text-white stroke-[2.5]" />
              </div>

              <span className="text-[11px] font-black uppercase tracking-wider text-red-200 bg-red-950/40 px-3 py-1 rounded-full inline-block">
                Database Error Notice
              </span>
              <h3 className="text-xl font-black uppercase mt-2 text-white">
                {errorModal.title || "Check-in Not Recorded"}
              </h3>
              <p className="text-xs text-red-100 mt-1">
                Attendance was NOT confirmed in database storage
              </p>
            </div>

            {/* Error Body */}
            <div className="p-6 space-y-4 text-xs bg-white">
              {errorModal.registrationId && (
                <div className="flex items-center justify-between py-2 px-3.5 rounded-xl bg-stone-100 border border-stone-200">
                  <span className="font-bold text-stone-600">Registration ID:</span>
                  <span className="font-mono font-black text-stone-900 text-sm">
                    {errorModal.registrationId}
                  </span>
                </div>
              )}

              {/* The Real Issue Details */}
              <div className="p-4 rounded-2xl bg-red-50 border border-red-200 space-y-2">
                <div className="text-[10px] font-black uppercase tracking-wider text-red-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-600 inline-block animate-pulse"></span>
                  <span>The Real Issue:</span>
                </div>
                <div className="text-xs font-semibold text-red-950 break-words font-mono bg-white/80 p-2.5 rounded-xl border border-red-200/60 shadow-xs">
                  {errorModal.message}
                </div>
                {errorModal.details && (
                  <div className="text-[11px] text-red-700/90 font-mono break-words bg-red-100/60 p-2 rounded-lg border border-red-200">
                    <span className="font-bold">Details: </span>
                    {errorModal.details}
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] leading-relaxed">
                <strong>Important:</strong> Because this check-in did not reach the database, refreshing the page will show this member as <u>Pending / Not Reported</u>. Please retry once network or storage is accessible.
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setErrorModal(null)}
                  className="flex-1 py-3 rounded-xl border border-stone-300 hover:bg-stone-100 font-bold text-xs uppercase tracking-wider text-stone-700 transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
                {errorModal.registrationId && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = errorModal.registrationId;
                      const fee = errorModal.markFee;
                      setErrorModal(null);
                      processReportCheckin(id, fee);
                    }}
                    className="flex-1 py-3 rounded-xl bg-gradient-to-r from-red-600 to-red-700 hover:opacity-95 text-white font-bold text-xs uppercase tracking-wider shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry Check-in</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ----------------------------------------------------
          MODAL: Full Alumnus Details Modal
      ---------------------------------------------------- */}
      {selectedAlumnusDetail && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden border border-[#719100]/20">
            <div className="bg-gradient-to-r from-[#141b00] via-[#202b00] to-[#2d3a00] text-white p-5 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#fff000]">
                  Alumnus Profile Record
                </span>
                <h3 className="text-lg font-black uppercase text-white">
                  {selectedAlumnusDetail.fullName}
                </h3>
              </div>
              <button
                onClick={() => setSelectedAlumnusDetail(null)}
                className="p-1 rounded-full text-[#e8edd7] hover:text-[#fff000] hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#eef2dc]/60 p-4 rounded-2xl border border-[#719100]/15">
                <div>
                  <span className="text-[10px] font-bold text-[#576b2d] uppercase">
                    Registration ID
                  </span>
                  <p className="font-mono font-bold text-sm text-[#192200]">
                    {selectedAlumnusDetail.registrationId}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#576b2d] uppercase">
                    Reporting Status
                  </span>
                  <p className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.isReported ? (
                      <span className="text-[#719100] font-black flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Present</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 font-bold">Pending Check-in</span>
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-[#576b2d] uppercase flex items-center gap-1">
                    <IndianRupee className="w-3 h-3 text-[#719100]" />
                    <span>Fee Status</span>
                  </span>
                  <div className="mt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextPaid = !selectedAlumnusDetail.feePaid;
                        await toggleAlumnusFee(
                          selectedAlumnusDetail.registrationId,
                          nextPaid
                        );
                        setSelectedAlumnusDetail((prev) =>
                          prev
                            ? {
                                ...prev,
                                feePaid: nextPaid,
                                feeAmount:
                                  prev.feeAmount ||
                                  stats.feeStats?.defaultFee ||
                                  200,
                              }
                            : null
                        );
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        selectedAlumnusDetail.feePaid
                          ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                          : "bg-amber-50 text-amber-800 border-amber-300 hover:bg-emerald-50 hover:text-emerald-800"
                      }`}
                    >
                      <IndianRupee className="w-3 h-3 text-emerald-600" />
                      <span>
                        {selectedAlumnusDetail.feeAmount ||
                          stats.feeStats?.defaultFee ||
                          200}
                      </span>
                      {selectedAlumnusDetail.feePaid ? (
                        <Check className="w-3 h-3 text-emerald-600 stroke-[3]" />
                      ) : (
                        <Plus className="w-3 h-3 text-amber-600" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Batch:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.batchYear || selectedAlumnusDetail.joinedBatch}
                  </span>
                </div>
                {!["Junior Sharia/Dars", "Hifz"].includes(selectedAlumnusDetail.batchYear) && !["Junior Sharia/Dars", "Hifz"].includes(selectedAlumnusDetail.joinedBatch) && (
                  <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                    <span className="font-semibold text-[#576b2d]">Section (HS / BS):</span>
                    <span className="font-bold text-[#192200]">
                      {selectedAlumnusDetail.joinedSection || "—"}
                    </span>
                  </div>
                )}
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Place:</span>
                  <span className="font-bold text-[#192200]">{selectedAlumnusDetail.place || "—"}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">District:</span>
                  <span className="font-bold text-[#192200]">{selectedAlumnusDetail.district || "—"}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Mobile:</span>
                  <span className="font-mono font-bold text-[#192200]">
                    {selectedAlumnusDetail.mobileNumber || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">WhatsApp:</span>
                  <span className="font-mono font-bold text-[#192200]">
                    {selectedAlumnusDetail.whatsappNumber || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Hifz Status:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.hifzStatus || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Islamic Qualification:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.islamicQualification || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Academic Qualification:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.academicQualification || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Current Status:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.currentStatus || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Designation / Job:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.jobDesignation || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Institution / Org:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.institutionName || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Work Location:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.workLocation || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-black/[0.05]">
                  <span className="font-semibold text-[#576b2d]">Will Attend Meet?:</span>
                  <span className="font-bold text-[#192200]">
                    {selectedAlumnusDetail.willAttend || "—"}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="font-semibold text-[#576b2d]">Registered At:</span>
                  <span className="text-[#576b2d]">{selectedAlumnusDetail.timestamp || "—"}</span>
                </div>
              </div>

              <div className="pt-3 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedAlumnusDetail;
                    setSelectedAlumnusDetail(null);
                    openEditAlumnusModal(target);
                  }}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white font-bold text-xs cursor-pointer transition-all flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAlumnusDetail(null)}
                  className="flex-1 py-3 rounded-xl bg-[#eef2dc] hover:bg-[#e0e7c5] text-[#192200] font-bold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ----------------------------------------------------
          MODAL: Fee Settings (Set Default Meet Fee)
      ---------------------------------------------------- */}
      {showFeeSettingsModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xs rounded-3xl shadow-2xl overflow-hidden border border-[#719100]/20 animate-in fade-in zoom-in-95 duration-150">
            <div className="bg-gradient-to-r from-[#141b00] via-[#202b00] to-[#2d3a00] p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                  <IndianRupee className="w-4 h-4 text-[#fff000]" />
                </div>
                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                  Meet Fee Setting
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowFeeSettingsModal(false)}
                className="p-1 rounded-full text-[#e8edd7] hover:text-[#fff000] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUpdateDefaultFee} className="p-5 space-y-4">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#576b2d] mb-1.5 flex items-center gap-1">
                  <IndianRupee className="w-3 h-3 text-[#719100]" />
                  <span>Fee Amount (₹)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-sm text-[#719100]">
                    ₹
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    autoFocus
                    value={newFeeInput}
                    onChange={(e) => setNewFeeInput(e.target.value)}
                    placeholder="200"
                    className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-base font-bold font-mono text-[#192200] outline-none focus:bg-[#fbfdf4] focus:border-[#719100]"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowFeeSettingsModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-[#eef2dc] hover:bg-[#e0e7c5] text-[#192200] text-xs font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ----------------------------------------------------
          MODAL: Edit Student Details
      ---------------------------------------------------- */}
      {editingAlumnus && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden border border-[#719100]/25 animate-in fade-in zoom-in-95 duration-150 my-6">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-[#141b00] via-[#202b00] to-[#2d3a00] text-white p-4 sm:p-5 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#fff000]">
                  Admin Student Editor
                </span>
                <h3 className="text-base sm:text-lg font-black uppercase text-white flex items-center gap-2 mt-0.5">
                  <Pencil className="w-4 h-4 text-[#fff000]" />
                  <span>Edit Student Details</span>
                </h3>
                <span className="text-[11px] font-mono text-[#d8ec78] font-semibold">
                  {editingAlumnus.registrationId}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingAlumnus(null)}
                className="p-1.5 rounded-full text-[#d8ec78] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveAdminEdit}>
              <div className="p-4 sm:p-6 space-y-4 max-h-[68vh] overflow-y-auto text-xs">
                {editErrors.submit && (
                  <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium border border-red-200">
                    {editErrors.submit}
                  </div>
                )}

                {/* Full Name */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editFormData.fullName || ""}
                    onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-bold text-[#192200] uppercase focus:bg-white focus:border-[#719100] outline-none"
                    required
                  />
                  {editErrors.fullName && (
                    <p className="text-[10px] text-red-600 mt-1">{editErrors.fullName}</p>
                  )}
                </div>

                {/* Place & District */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      Place <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={editFormData.place || ""}
                      onChange={(e) => setEditFormData({ ...editFormData, place: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-bold text-[#192200] uppercase focus:bg-white focus:border-[#719100] outline-none"
                      required
                    />
                    {editErrors.place && (
                      <p className="text-[10px] text-red-600 mt-1">{editErrors.place}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      District
                    </label>
                    <input
                      type="text"
                      list="admin-edit-district-options"
                      value={editFormData.district || ""}
                      onChange={(e) => setEditFormData({ ...editFormData, district: e.target.value })}
                      placeholder="e.g. Malappuram, Kozhikode..."
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-bold text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                    <datalist id="admin-edit-district-options">
                      {DISTRICT_OPTIONS.map((dist) => (
                        <option key={dist} value={dist} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Batch & Section */}
                <div
                  className={`grid gap-3 ${
                    editFormData.batchYear === "Junior Sharia/Dars" ||
                    editFormData.batchYear === "Hifz"
                      ? "grid-cols-1"
                      : "grid-cols-1 sm:grid-cols-2"
                  }`}
                >
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      Joined with Batch
                    </label>
                    <select
                      value={editFormData.batchYear || ""}
                      onChange={(e) => {
                        const newBatch = e.target.value;
                        setEditFormData({
                          ...editFormData,
                          batchYear: newBatch,
                          ...(newBatch === "Junior Sharia/Dars" || newBatch === "Hifz"
                            ? { joinedSection: "" }
                            : {}),
                        });
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-bold text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    >
                      {BATCH_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  {editFormData.batchYear !== "Junior Sharia/Dars" &&
                    editFormData.batchYear !== "Hifz" && (
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                          Section (HS / BS)
                        </label>
                        <select
                          value={editFormData.joinedSection || ""}
                          onChange={(e) =>
                            setEditFormData({ ...editFormData, joinedSection: e.target.value })
                          }
                          className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-bold text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                        >
                          <option value="HS">HS</option>
                          <option value="BS">BS</option>
                          <option value="Both (HS & BS)">Both (HS & BS)</option>
                          <option value="HS, BS">HS, BS</option>
                          <option value="">None / Other</option>
                        </select>
                      </div>
                    )}
                </div>

                {/* Mobile & WhatsApp */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      Mobile Number
                    </label>
                    <input
                      type="tel"
                      value={editFormData.mobileNumber || ""}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, mobileNumber: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-mono font-bold text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={editFormData.whatsappNumber || ""}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, whatsappNumber: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-mono font-bold text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                  </div>
                </div>

                {/* Hifz Status */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1.5">
                    Hifz Status
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditFormData({ ...editFormData, hifzStatus: "Hafiz" })}
                      className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                        editFormData.hifzStatus === "Hafiz"
                          ? "bg-[#719100] text-white shadow-xs"
                          : "bg-[#eef2dc] text-[#576b2d] hover:bg-[#e4ebce]"
                      }`}
                    >
                      Hafiz
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditFormData({ ...editFormData, hifzStatus: "Not Hafiz" })}
                      className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                        editFormData.hifzStatus === "Not Hafiz"
                          ? "bg-[#2d3a00] text-white shadow-xs"
                          : "bg-[#eef2dc] text-[#576b2d] hover:bg-[#e4ebce]"
                      }`}
                    >
                      Not Hafiz
                    </button>
                  </div>
                </div>

                {/* Islamic & Academic Qualifications */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      Islamic Qualification
                    </label>
                    <input
                      type="text"
                      list="admin-edit-islamic-quals"
                      value={editFormData.islamicQualification || ""}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, islamicQualification: e.target.value })
                      }
                      placeholder="e.g. Saquafi, Noorani..."
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-medium text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                    <datalist id="admin-edit-islamic-quals">
                      {qualOptions.islamic.map((q, i) => (
                        <option key={i} value={q} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      Academic Qualification
                    </label>
                    <input
                      type="text"
                      list="admin-edit-academic-quals"
                      value={editFormData.academicQualification || ""}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, academicQualification: e.target.value })
                      }
                      placeholder="e.g. BA, B.Tech, MBA..."
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-medium text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                    <datalist id="admin-edit-academic-quals">
                      {qualOptions.academic.map((q, i) => (
                        <option key={i} value={q} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Current Status */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1.5">
                    Current Status
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Job", "Study", "Business"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEditFormData({ ...editFormData, currentStatus: st })}
                        className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                          editFormData.currentStatus === st
                            ? "bg-[#719100] text-white shadow-xs"
                            : "bg-[#eef2dc] text-[#576b2d] hover:bg-[#e4ebce]"
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Designation / Course & Institution */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      {editFormData.currentStatus === "Study"
                        ? "Course / Degree"
                        : "Job / Designation"}
                    </label>
                    <input
                      type="text"
                      value={editFormData.jobDesignation || ""}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, jobDesignation: e.target.value })
                      }
                      placeholder={
                        editFormData.currentStatus === "Study"
                          ? "e.g. B.Sc Computer Science"
                          : "e.g. Software Engineer / Teacher"
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-medium text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                      {editFormData.currentStatus === "Study"
                        ? "College / University"
                        : "Company / Institution Name"}
                    </label>
                    <input
                      type="text"
                      value={editFormData.institutionName || ""}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, institutionName: e.target.value })
                      }
                      placeholder="e.g. Calicut University / ABC Corp"
                      className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-medium text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                    />
                  </div>
                </div>

                {/* Work Location */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1">
                    Work / Study Location
                  </label>
                  <input
                    type="text"
                    value={editFormData.workLocation || ""}
                    onChange={(e) =>
                      setEditFormData({ ...editFormData, workLocation: e.target.value })
                    }
                    placeholder="e.g. Dubai / Calicut / Bangalore"
                    className="w-full px-3 py-2.5 rounded-xl bg-[#eef2dc] border border-[#719100]/20 text-xs font-medium text-[#192200] focus:bg-white focus:border-[#719100] outline-none"
                  />
                </div>

                {/* Attendance */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#2d3a00] mb-1.5">
                    Will attend LINKUP 2026?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditFormData({ ...editFormData, willAttend: "Yes, I will attend" })
                      }
                      className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                        (editFormData.willAttend || "").toLowerCase().includes("yes")
                          ? "bg-[#719100] text-white shadow-xs"
                          : "bg-[#eef2dc] text-[#576b2d] hover:bg-[#e4ebce]"
                      }`}
                    >
                      Yes, I will attend
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditFormData({ ...editFormData, willAttend: "Cannot attend" })
                      }
                      className={`py-2 px-3 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                        !(editFormData.willAttend || "").toLowerCase().includes("yes")
                          ? "bg-[#2d3a00] text-white shadow-xs"
                          : "bg-[#eef2dc] text-[#576b2d] hover:bg-[#e4ebce]"
                      }`}
                    >
                      Cannot attend
                    </button>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:p-5 bg-[#fbfdf4] border-t border-[#719100]/15 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingAlumnus(null)}
                  disabled={isSavingEdit}
                  className="px-4 py-2.5 rounded-xl border border-[#719100]/20 text-[#576b2d] font-bold text-xs hover:bg-[#eef2dc] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#719100] to-[#556e00] hover:opacity-95 text-white font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  {isSavingEdit ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#fff000]" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
