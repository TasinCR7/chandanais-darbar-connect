import React, { useEffect, useRef, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Download,
  FileImage,
  Search,
  CheckCircle2,
  XCircle,
  Copy,
  ShieldCheck,
  Loader2,
  Phone,
  Hash,
  Settings,
} from "lucide-react";
import SEO from "@/components/SEO";
import SectionTitle from "@/components/SectionTitle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CertificatePreviewFrame } from "@/components/CertificatePreviewFrame";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhoneNumber } from "@/utils/phoneUtils";
import {
  downloadCertificatePDF,
  downloadCertificatePNG,
  getCertificateVerifyUrl,
  type VolunteerCertificate,
} from "@/lib/certificate";

const Certificates = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = (searchParams.get("code") || "").trim();

  // Verification / Lookup state
  const [searchMode, setSearchMode] = useState<"code" | "phone">("code");
  const [query, setQuery] = useState(initialCode);
  const [searching, setSearching] = useState(false);
  const [searchAttempted, setSearchAttempted] = useState(false);
  const [verifiedList, setVerifiedList] = useState<VolunteerCertificate[]>([]);
  const [selectedVerified, setSelectedVerified] = useState<VolunteerCertificate | null>(null);
  const [verifyExporting, setVerifyExporting] = useState<"pdf" | "png" | null>(null);
  const verifyExportRef = useRef<HTMLDivElement>(null);

  const { isStaff } = useAuth();
  const { toast } = useToast();

  // Auto-verify if ?code=... is present in URL (e.g. from QR code scan)
  useEffect(() => {
    if (!initialCode) return;
    let cancelled = false;
    const run = async () => {
      setSearching(true);
      setSearchAttempted(true);
      try {
        const { data, error } = await (supabase.rpc as any)("verify_volunteer_certificate", {
          p_code: initialCode,
        });
        if (cancelled) return;
        if (error) {
          console.error("Verify certificate RPC error:", error);
          setVerifiedList([]);
          setSelectedVerified(null);
        } else {
          const rows = (Array.isArray(data) ? data : data ? [data] : []) as VolunteerCertificate[];
          setVerifiedList(rows);
          setSelectedVerified(rows[0] ?? null);
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Verify error:", err);
          setVerifiedList([]);
          setSelectedVerified(null);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [initialCode]);

  const handleExport = async (
    kind: "pdf" | "png",
    cert: VolunteerCertificate
  ) => {
    if (!verifyExportRef.current) return;

    setVerifyExporting(kind);
    try {
      if (kind === "pdf") {
        await downloadCertificatePDF(verifyExportRef.current, cert);
      } else {
        await downloadCertificatePNG(verifyExportRef.current, cert);
      }
      toast({
        title: kind === "pdf" ? "PDF ডাউনলোড সম্পন্ন" : "ছবি (PNG) ডাউনলোড সম্পন্ন",
        description: `${cert.volunteer_name} — ${cert.certificate_code}`,
      });
    } catch (err) {
      console.error("Certificate export error:", err);
      toast({
        title: "ডাউনলোড ব্যর্থ",
        description: "সার্টিফিকেট তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।",
        variant: "destructive",
      });
    } finally {
      setVerifyExporting(null);
    }
  };

  const handleCopyVerifyLink = (code: string) => {
    const url = getCertificateVerifyUrl(code);
    navigator.clipboard?.writeText(url).then(() => {
      toast({
        title: "ভেরিফিকেশন লিংক কপি হয়েছে",
        description: url,
      });
    });
  };

  const handleVerifySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    setSearching(true);
    setSearchAttempted(true);
    try {
      if (searchMode === "code") {
        setSearchParams({ code: trimmed.toUpperCase() }, { replace: true });
        const { data, error } = await (supabase.rpc as any)("verify_volunteer_certificate", {
          p_code: trimmed,
        });
        if (error) throw error;
        const rows = (Array.isArray(data) ? data : data ? [data] : []) as VolunteerCertificate[];
        setVerifiedList(rows);
        setSelectedVerified(rows[0] ?? null);
      } else {
        const cleanPhone = normalizePhoneNumber(trimmed);
        if (cleanPhone.length < 10) {
          toast({
            title: "সঠিক নম্বর দিন",
            description: "কমপক্ষে ১০-১১ ডিজিটের মোবাইল নম্বর লিখুন।",
            variant: "destructive",
          });
          setSearching(false);
          return;
        }
        const { data, error } = await (supabase.rpc as any)(
          "search_volunteer_certificates_by_phone",
          { p_phone: cleanPhone }
        );
        if (error) throw error;
        const rows = (Array.isArray(data) ? data : data ? [data] : []) as VolunteerCertificate[];
        setVerifiedList(rows);
        setSelectedVerified(rows[0] ?? null);
      }
    } catch (err: any) {
      console.error("Certificate search error:", err);
      toast({
        title: "অনুসন্ধান ব্যর্থ",
        description: err?.message || "সার্টিফিকেট খুঁজতে সমস্যা হয়েছে।",
        variant: "destructive",
      });
      setVerifiedList([]);
      setSelectedVerified(null);
    } finally {
      setSearching(false);
    }
  };

  return (
    <>
      <SEO
        title="স্বেচ্ছাসেবক সনদ যাচাই"
        description="চন্দনাইশ দরবার শরীফের স্বেচ্ছাসেবক সম্মাননা সনদপত্র অনলাইন QR কোড, সনদ নম্বর বা মোবাইল নম্বর দিয়ে যাচাই ও ডাউনলোড করুন।"
        keywords="স্বেচ্ছাসেবক সার্টিফিকেট যাচাই, চন্দনাইশ দরবার শরীফ সনদ, volunteer certificate verify"
        canonical="/certificates"
      />

      <div className="py-14 md:py-20 islamic-pattern min-h-screen font-bengali">
        <div className="container mx-auto px-4 max-w-5xl space-y-8">
          <SectionTitle
            arabic="تَحَقُّقُ الشَّهَادَة"
            title="স্বেচ্ছাসেবক সনদ যাচাই"
            subtitle="সনদ নম্বর বা মোবাইল নম্বর দিয়ে দরবার শরীফের অফিসিয়াল স্বেচ্ছাসেবক সনদ যাচাই ও ডাউনলোড করুন"
          />

          {/* Search Box */}
          <div className="max-w-2xl mx-auto bg-card/80 border border-gold/25 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-center gap-2 text-gold text-xs font-bold mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>অফিসিয়াল সনদ যাচাই পোর্টাল / Official Verification Portal</span>
            </div>

            <div className="flex gap-2 justify-center">
              <button
                type="button"
                onClick={() => {
                  setSearchMode("code");
                  setQuery("");
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                  searchMode === "code"
                    ? "bg-gold/15 border-gold text-gold"
                    : "border-gold/15 text-muted-foreground hover:text-cream"
                }`}
              >
                <Hash className="w-3.5 h-3.5" /> সনদ নম্বর দিয়ে
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchMode("phone");
                  setQuery("");
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all ${
                  searchMode === "phone"
                    ? "bg-gold/15 border-gold text-gold"
                    : "border-gold/15 text-muted-foreground hover:text-cream"
                }`}
              >
                <Phone className="w-3.5 h-3.5" /> মোবাইল নম্বর দিয়ে
              </button>
            </div>

            <form onSubmit={handleVerifySearch} className="flex flex-col sm:flex-row gap-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  searchMode === "code"
                    ? "সনদ নম্বর লিখুন (যেমন: CDS-VOL-2026-XXXXX)"
                    : "নিবন্ধিত মোবাইল নম্বর লিখুন (যেমন: ০১৭XXXXXXXX)"
                }
                className="bg-background/60 border-gold/25 font-mono text-base h-11"
              />
              <Button
                type="submit"
                disabled={searching || !query.trim()}
                className="bg-gold-gradient text-primary-foreground font-bold h-11 px-6 shrink-0"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Search className="w-4 h-4 mr-2" />
                )}
                যাচাই করুন
              </Button>
            </form>

            {isStaff && (
              <div className="pt-2 border-t border-gold/10 flex justify-end">
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 text-xs text-gold hover:underline font-semibold"
                >
                  <Settings className="w-3.5 h-3.5" />
                  অ্যাডমিন প্যানেল থেকে নতুন সনদ তৈরি ও পরিচালনা করুন →
                </Link>
              </div>
            )}
          </div>

          {/* Not Found */}
          {searchAttempted && !searching && verifiedList.length === 0 && (
            <div className="max-w-2xl mx-auto bg-card/60 border border-destructive/30 rounded-2xl p-8 text-center">
              <XCircle className="w-12 h-12 text-destructive mx-auto mb-3" />
              <h3 className="text-lg font-bold text-cream mb-1">
                কোনো সনদ পাওয়া যায়নি
              </h3>
              <p className="text-sm text-muted-foreground">
                অনুগ্রহ করে সঠিক সনদ নম্বর বা মোবাইল নম্বর দিয়ে আবার চেষ্টা করুন।
              </p>
            </div>
          )}

          {/* Multiple certificates selector (for phone search) */}
          {verifiedList.length > 1 && (
            <div className="max-w-4xl mx-auto flex flex-wrap gap-2 justify-center">
              {verifiedList.map((item) => (
                <button
                  key={item.certificate_code}
                  type="button"
                  onClick={() => setSelectedVerified(item)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                    selectedVerified?.certificate_code === item.certificate_code
                      ? "bg-gold-gradient text-primary-foreground border-gold"
                      : "bg-card/60 border-gold/20 text-cream hover:border-gold/50"
                  }`}
                >
                  {item.event_name} ({item.certificate_code})
                </button>
              ))}
            </div>
          )}

          {/* Verified Certificate Display */}
          {selectedVerified && (
            <div className="max-w-4xl mx-auto bg-card/80 border border-gold/25 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold/15 pb-4">
                <div className="flex items-center gap-3">
                  {selectedVerified.status === "revoked" ? (
                    <div className="flex items-center gap-2 text-destructive bg-destructive/10 border border-destructive/30 px-3.5 py-1.5 rounded-full text-sm font-bold">
                      <XCircle className="w-4 h-4" /> বাতিলকৃত সনদ (Revoked)
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-1.5 rounded-full text-sm font-bold">
                      <CheckCircle2 className="w-4 h-4" /> যাচাইকৃত অফিসিয়াল সনদ ✓
                    </div>
                  )}
                  <span className="font-mono text-xs text-gold">
                    {selectedVerified.certificate_code}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-gold/25 overflow-hidden">
                    {(
                      [
                        { id: "bilingual", label: "বাংলা+EN" },
                        { id: "bn", label: "বাংলা" },
                        { id: "en", label: "English" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setSelectedVerified({ ...selectedVerified, language: opt.id })
                        }
                        className={`px-2.5 py-1 text-xs font-bold transition-colors ${
                          (selectedVerified.language || "bilingual") === opt.id
                            ? "bg-gold text-primary-foreground"
                            : "bg-background/60 text-muted-foreground hover:text-cream"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopyVerifyLink(selectedVerified.certificate_code)}
                    className="border-gold/30 text-gold"
                  >
                    <Copy className="w-3.5 h-3.5 mr-1.5" /> লিংক কপি
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleExport("pdf", selectedVerified)}
                    disabled={verifyExporting !== null}
                    className="bg-gold-gradient text-primary-foreground font-bold"
                  >
                    {verifyExporting === "pdf" ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleExport("png", selectedVerified)}
                    disabled={verifyExporting !== null}
                    className="border-gold/30 text-gold"
                  >
                    {verifyExporting === "png" ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    ) : (
                      <FileImage className="w-3.5 h-3.5 mr-1.5" />
                    )}
                    PNG
                  </Button>
                </div>
              </div>

              <CertificatePreviewFrame
                certificate={selectedVerified}
                exportRef={verifyExportRef}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Certificates;
