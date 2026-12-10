/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState, Suspense } from "react";
import { ChevronDown, Check, AlertCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { getAssessmentQuestions, submitAssessment, checkAssessmentAccess } from "@/lib/api/asesment";
import { handleApiError, showSuccessToast } from "@/lib/api-error";
import { useTherapistProfile } from "@/context/ProfileTerapisContext";

/* ================= TAB ================= */
const tabs = ["Oral Fasial", "Kemampuan Bahasa"] as const;
type TabType = (typeof tabs)[number];

/* ================= LIDAH ASPEK ================= */
const LIDAH_ASPEK = [
  { title: "Evaluasi Lidah (Istirahat)", range: [135, 139] },
  { title: "Evaluasi Lidah (Keluar)", range: [140, 144] },
  { title: "Evaluasi Lidah (Masuk)", range: [145, 148] },
  { title: "Evaluasi Lidah (Kanan)", range: [149, 151] },
  { title: "Evaluasi Lidah (Kiri)", range: [152, 154] },
  { title: "Evaluasi Lidah (Atas)", range: [155, 157] },
  { title: "Evaluasi Lidah (Bawah)", range: [158, 160] },
  { title: "Evaluasi Lidah (Alternatif)", range: [161, 163] },
];

/* ================= HELPER USIA ANAK (KEMAMPUAN BAHASA) ================= */
function parseAgeInMonths(childAge?: string | null): number | null {
  if (!childAge) return null;
  const yearsMatch = childAge.match(/(\d+)\s*Tahun/i);
  const monthsMatch = childAge.match(/(\d+)\s*Bulan/i);
  if (!yearsMatch && !monthsMatch) return null;
  const years = yearsMatch ? parseInt(yearsMatch[1], 10) : 0;
  const months = monthsMatch ? parseInt(monthsMatch[1], 10) : 0;
  return years * 12 + months;
}

function determineAgeGroupKey(months: number | null): string | null {
  if (months === null) return null;
  if (months <= 6) return "usia_0_6";
  if (months <= 12) return "usia_7_12";
  if (months <= 18) return "usia_13_18";
  if (months <= 24) return "usia_19_24";
  if (months <= 36) return "usia_2_3";
  if (months <= 48) return "usia_3_4";
  if (months <= 60) return "usia_4_5";
  if (months <= 72) return "usia_5_6";
  return "usia_6_7";
}

/* ================= SAFE PARSE ================= */
const parseOptions = (opt: any): string[] => {
  if (Array.isArray(opt)) return opt;
  if (typeof opt === "string") {
    try {
      const parsed = JSON.parse(opt);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

// --- KOMPONEN UTAMA (Wrapper dengan Suspense) ---
export default function AsesmenWicaraPage() {
  return (
    <Suspense fallback={
      <div className="flex h-screen items-center justify-center bg-[#F8FBFB] text-[#1E5C58]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#81B7A9] border-t-transparent"></div>
          <p className="text-sm font-semibold">Memuat Halaman Asesmen...</p>
        </div>
      </div>
    }>
      <AsesmenWicaraContent />
    </Suspense>
  );
}

// --- SUB-KOMPONEN KONTEN ---
function AsesmenWicaraContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { profile } = useTherapistProfile();
  const assessmentId = params.get("assessment_id") || "";

  const [activeTab, setActiveTab] = useState<TabType>("Oral Fasial");
  const [openSection, setOpenSection] = useState<number | null>(0);
  const [sections, setSections] = useState<any[]>([]);
  const [responses, setResponses] = useState<Record<string, any>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [childInfo, setChildInfo] = useState<{ name?: string; age?: string }>({});

  const expectedAgeGroupKey = determineAgeGroupKey(parseAgeInMonths(childInfo.age));

  /* ================= FETCH ================= */
  useEffect(() => {
    const fetchData = async () => {
      let currentExpectedKey = expectedAgeGroupKey;

      if (assessmentId) {
        const access = await checkAssessmentAccess(assessmentId, "wicara", profile);
        if (!access.allowed) {
          setAccessError(access.message || "Akses ke asesmen ini dibatasi.");
          return;
        }
        if (access.detail) {
          const cName = access.detail.child_name || access.detail.nama_pasien;
          const cAge = access.detail.child_age;
          setChildInfo({ name: cName, age: cAge });
          currentExpectedKey = determineAgeGroupKey(parseAgeInMonths(cAge));
        }
      }

      const apiType =
        activeTab === "Oral Fasial" ? "wicara_oral" : "wicara_bahasa";

      const res = await getAssessmentQuestions(apiType);
      const groups = res?.groups ?? [];

      const mapped = groups.map((g: any) => {
        if (g.group_key === "tongue_eval") {
          return {
            title: g.title,
            group_key: g.group_key,
            aspek: LIDAH_ASPEK.map((a) => ({
              title: a.title,
              questions: g.questions
                .filter((q: any) => q.id >= a.range[0] && q.id <= a.range[1])
                .map((q: any) => ({
                  id: q.id,
                  label: q.question_text,
                  options: parseOptions(q.answer_options),
                })),
            })).filter((a) => a.questions.length > 0),
          };
        }

        return {
          title: g.title,
          group_key: g.group_key,
          questions: g.questions.map((q: any) => ({
            id: q.id,
            label: q.question_text,
            options: parseOptions(q.answer_options),
            age_category: q.age_category,
          })),
        };
      });

      setSections(mapped);

      /* ===== INIT RESPONSE ===== */
      if (activeTab === "Kemampuan Bahasa") {
        const init: Record<string, boolean> = {};
        mapped.forEach((s: any) => {
          s.questions?.forEach((q: any) => {
            init[`${s.group_key}-${q.id}`] = false;
          });
        });
        setResponses(init);
      } else {
        setResponses({});
        setNotes({});
      }

      if (activeTab === "Kemampuan Bahasa" && currentExpectedKey) {
        const matchedIdx = mapped.findIndex((s: any) => s.group_key === currentExpectedKey);
        setOpenSection(matchedIdx >= 0 ? matchedIdx : 0);
      } else {
        setOpenSection(0);
      }
    };

    fetchData();
  }, [activeTab]);

  /* ================= HANDLER ================= */
  const handleRadio = (key: string, value: string) =>
    setResponses((p) => ({ ...p, [key]: value }));

  const handleCheckbox = (key: string) =>
    setResponses((p) => ({ ...p, [key]: !p[key] }));

  const handleNote = (key: string, value: string) =>
    setNotes((p) => ({ ...p, [key]: value }));

  /* ================= SUBMIT ================= */
  const handleSubmit = async () => {
    if (!assessmentId) {
      handleApiError(null, "assessment_id tidak ditemukan ❌");
      return;
    }

    const answers: any[] = [];

    sections.forEach((s) => {
      // ===== LIDAH ASPEK =====
      s.aspek?.forEach((a: any) =>
        a.questions.forEach((q: any) => {
          const k = `${s.group_key}-${q.id}`;

          const hasAnswer = responses[k] !== undefined && responses[k] !== null;
          const hasNote = notes[k] && notes[k].trim() !== "";

          if (hasAnswer || hasNote) {
            answers.push({
              question_id: q.id,
              answer: { value: hasAnswer ? responses[k] : null },
              note: hasNote ? notes[k] : "",
            });
          }
        })
      );

      // ===== GROUP NORMAL =====
      s.questions?.forEach((q: any) => {
        const k = `${s.group_key}-${q.id}`;

        if (activeTab === "Oral Fasial") {
          const hasAnswer = responses[k] !== undefined && responses[k] !== null;
          const hasNote = notes[k] && notes[k].trim() !== "";

          if (hasAnswer || hasNote) {
            answers.push({
              question_id: q.id,
              answer: { value: hasAnswer ? responses[k] : null },
              note: hasNote ? notes[k] : "",
            });
          }
        } else {
          // Bahasa: hanya kirim kategori usia yang sesuai (jika diketahui)
          if (expectedAgeGroupKey && s.group_key !== expectedAgeGroupKey) {
            return;
          }
          if (responses[k] === true) {
            answers.push({
              question_id: q.id,
              answer: { value: true },
            });
          }
        }
      });
    });

    const payload = { answers };

    try {
      setLoading(true);
      await submitAssessment(assessmentId, "wicara", payload);

      if (activeTab === "Oral Fasial") {
        showSuccessToast("Jawaban Oral Fasial berhasil disimpan ✅");
        setActiveTab("Kemampuan Bahasa");
      } else {
        showSuccessToast("Jawaban Kemampuan Bahasa berhasil disimpan ✅");
        router.push("/terapis/asessment?type=wicara&status=completed");
      }
    } catch (err: any) {
      console.error("❌ Submit Wicara Assessment error:", err);

      const status = err?.response?.status;
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Terjadi kesalahan";

      if (status === 403) {
        const serverMsg = err?.response?.data?.message || "Anda bukan asesor yang ditugaskan untuk bidang terapi wicara.";
        handleApiError(err, serverMsg);
        return;
      }

      if (status === 401) {
        handleApiError(err, "Sesi Anda telah berakhir. Silakan login kembali.");
        router.push("/auth/login");
        return;
      }

      handleApiError(err, "Gagal menyimpan: " + message);
    } finally {
      setLoading(false);
    }
  };

  if (accessError) {
    return (
      <div className="p-6 md:p-8 space-y-6 text-[#1E5C58] bg-[#F8FBFB] min-h-screen flex items-center justify-center">
        <div className="bg-white rounded-2xl p-8 border border-amber-200 shadow-sm max-w-lg w-full text-center space-y-4">
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-gray-800">Akses Pengisian Asesmen Dibatasi</h2>
          <p className="text-sm text-gray-600 leading-relaxed">{accessError}</p>
          <button
            onClick={() => router.push("/terapis/asessment")}
            className="cursor-pointer bg-[#1E5C58] hover:bg-[#2E8B83] text-white font-semibold px-5 py-2.5 rounded-xl text-xs transition-all shadow-sm"
          >
            Kembali ke Daftar Asesmen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-8 text-[#1E5C58] bg-[#F8FBFB] min-h-screen">
      {/* ================= HEADER ================= */}
      <div className="flex justify-between items-center border-b border-teal-100/50 pb-5">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-[#1E5C58]">
            Form Asesmen Terapi Wicara
          </h1>
          <p className="text-xs md:text-sm text-gray-400 mt-1">
            Lengkapi penilaian fungsi artikulasi dan kemampuan bahasa pasien.
          </p>
        </div>
        <button
          onClick={() => (window.location.href = "/terapis/asessment")}
          className="cursor-pointer inline-flex items-center gap-2 bg-[#1E5C58] hover:bg-[#2E8B83] text-white font-semibold px-4 py-2.5 rounded-xl text-sm transition-all duration-300 shadow-[0_4px_12px_rgba(129,183,169,0.2)] hover:shadow-[0_8px_20px_rgba(30,92,88,0.2)] hover:-translate-y-0.5"
        >
          <span>Kembali</span>
        </button>
      </div>

      {/* ================= TAB NAVIGATION ================= */}
      <div className="flex gap-2 p-1.5 bg-[#EAF4F2]/50 border border-teal-50/50 rounded-2xl w-fit">
        {tabs.map((t) => {
          const isActive = activeTab === t;
          return (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`cursor-pointer px-5 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition-all duration-300 ${
                isActive
                  ? "bg-[#1E5C58] text-white shadow-sm"
                  : "text-[#1E5C58]/80 hover:bg-white/60 hover:text-[#1E5C58]"
              }`}
            >
              {t}
            </button>
          );
        })}
      </div>

      {/* ================= INFO USIA PASIEN (KEMAMPUAN BAHASA) ================= */}
      {activeTab === "Kemampuan Bahasa" && childInfo.age && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-teal-50/70 border border-teal-200/70 text-xs sm:text-sm text-[#1E5C58]">
          <AlertCircle className="w-4 h-4 text-[#2B7A75] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Usia pasien:{" "}
            <span className="font-bold">
              {childInfo.name ? `${childInfo.name} (${childInfo.age})` : childInfo.age}
            </span>
            . Hanya kategori yang bertanda <span className="font-bold">Sesuai Usia Anak</span> yang dapat diisi; kategori usia lainnya ditampilkan sebagai referensi.
          </p>
        </div>
      )}

      {/* ================= SECTIONS ACCORDION ================= */}
      <div className="space-y-3">
        {sections.map((s, i) => {
          const isBahasaTab = activeTab === "Kemampuan Bahasa";
          const isMatchingAge =
            isBahasaTab && Boolean(expectedAgeGroupKey) && s.group_key === expectedAgeGroupKey;
          const isAgeLocked =
            isBahasaTab && Boolean(expectedAgeGroupKey) && s.group_key !== expectedAgeGroupKey;

          return (
          <div 
            key={i} 
            className={`bg-white rounded-xl border shadow-[0_2px_12px_rgba(30,92,88,0.01)] overflow-hidden transition-all duration-300 ${
              isMatchingAge
                ? "border-emerald-300 ring-1 ring-emerald-200/60"
                : isAgeLocked
                ? "border-gray-200 opacity-75"
                : "border-teal-100"
            }`}
          >
            <button
              onClick={() => setOpenSection(openSection === i ? null : i)}
              className={`cursor-pointer w-full px-4 py-2.5 flex justify-between items-center font-bold text-xs sm:text-sm border-b ${
                isAgeLocked
                  ? "bg-gray-50 text-gray-500 border-gray-200/70"
                  : "bg-teal-50/30 text-[#1E5C58] border-teal-100/50"
              }`}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span>{s.title}</span>
                {isMatchingAge && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                    Sesuai Usia Anak
                  </span>
                )}
                {isAgeLocked && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-500 border border-gray-200">
                    Tidak sesuai usia (Terkunci)
                  </span>
                )}
              </div>
              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${openSection === i ? "rotate-180" : ""}`} />
            </button>

            {openSection === i && (
              <div className="p-4 space-y-4">
                
                {/* Evaluasi Lidah (Nested Sub-sections) */}
                {s.aspek?.map((a: any) => (
                  <div key={a.title} className="space-y-2.5">
                    <h4 className="font-extrabold text-xs text-[#1E5C58] border-l-4 border-[#81B7A9] pl-2.5">
                      {a.title}
                    </h4>
                    
                    <div className="grid grid-cols-1 gap-2">
                      {a.questions.map((q: any) => {
                        const k = `${s.group_key}-${q.id}`;
                        return (
                          <div 
                            key={q.id} 
                            className="p-3 bg-teal-50/20 rounded-xl border border-teal-100/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs sm:text-sm"
                          >
                            <p className="font-bold text-gray-700 lg:w-2/5 shrink-0">{q.label}</p>
                            
                            <div className="flex-1 flex flex-col sm:flex-row gap-3 items-center justify-end w-full">
                              <div className="flex flex-wrap gap-1">
                                {q.options.map((o: string) => {
                                  const isSelected = responses[k] === o;
                                  return (
                                    <button
                                      key={o}
                                      type="button"
                                      onClick={() => handleRadio(k, o)}
                                      className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-bold border transition-all duration-200 ${
                                        isSelected
                                          ? "bg-[#1E5C58] text-white border-[#1E5C58]"
                                          : "bg-white text-gray-500 border-teal-100 hover:bg-teal-50/40"
                                      }`}
                                    >
                                      {o}
                                    </button>
                                  );
                                })}
                              </div>
                              
                              <input
                                className="w-full sm:flex-1 border border-teal-100 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#81B7A9] bg-white"
                                placeholder="Catatan tambahan..."
                                value={notes[k] || ""}
                                onChange={(e) => handleNote(k, e.target.value)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {/* Normal Section Questions */}
                {s.questions && s.questions.length > 0 && (
                  <div className="grid grid-cols-1 gap-2">
                    {s.questions.map((q: any) => {
                      const k = `${s.group_key}-${q.id}`;
                      return (
                        <div 
                          key={q.id} 
                          className="p-3 bg-teal-50/20 rounded-xl border border-teal-100/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          {activeTab === "Oral Fasial" ? (
                            <>
                              <p className="font-bold text-gray-700 lg:w-2/5 shrink-0">{q.label}</p>
                              
                              <div className="flex-1 flex flex-col sm:flex-row gap-3 items-center justify-end w-full">
                                <div className="flex flex-wrap gap-1">
                                  {q.options.map((o: string) => {
                                    const isSelected = responses[k] === o;
                                    return (
                                      <button
                                        key={o}
                                        type="button"
                                        onClick={() => handleRadio(k, o)}
                                        className={`cursor-pointer px-3 py-1.5 rounded-lg text-xs font-bold border transition-all duration-200 ${
                                          isSelected
                                            ? "bg-[#1E5C58] text-white border-[#1E5C58]"
                                            : "bg-white text-gray-500 border-teal-100 hover:bg-teal-50/40"
                                        }`}
                                      >
                                        {o}
                                      </button>
                                    );
                                  })}
                                </div>
                                
                                <input
                                  className="w-full sm:flex-1 border border-teal-100 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#81B7A9] bg-white"
                                  placeholder="Catatan tambahan..."
                                  value={notes[k] || ""}
                                  onChange={(e) => handleNote(k, e.target.value)}
                                />
                              </div>
                            </>
                          ) : (
                            <label
                              className={`flex gap-3 items-center w-full py-0.5 ${
                                isAgeLocked ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={isAgeLocked}
                                checked={Boolean(responses[k])}
                                onChange={() => !isAgeLocked && handleCheckbox(k)}
                                className="accent-[#1E5C58] w-4.5 h-4.5 shrink-0 rounded-md disabled:cursor-not-allowed"
                              />
                              <span className={`font-bold text-sm ${isAgeLocked ? "text-gray-400" : "text-gray-700"}`}>
                                {q.label}
                              </span>
                            </label>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

              </div>
            )}
          </div>
          );
        })}
      </div>

      {/* ================= ACTION BUTTONS ================= */}
      <div className="flex justify-end pt-6 border-t border-gray-100">
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="cursor-pointer inline-flex items-center gap-1.5 bg-[#1E5C58] hover:bg-[#2E8B83] text-white px-8 py-2.5 rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition-all disabled:opacity-50"
        >
          {loading ? (
            <span>Menyimpan...</span>
          ) : (
            <>
              <span>Simpan & Selesai</span>
              <Check className="w-4 h-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}