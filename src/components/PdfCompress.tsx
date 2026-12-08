import React, { useState, useRef } from "react";
import {
  Archive,
  Upload,
  Download,
  Mail,
  FileText,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import toast from "react-hot-toast";
import * as pdfjsLib from "pdfjs-dist";
import { compressPdfBuffer } from "@/lib/pdfUtils";
import { saveFile } from "@/lib/saveFile";
import "@/lib/pdfWorker";

interface CompressItem {
  file: File;
  originalSize: number; // bytes
  numPages: number;
  buffer: ArrayBuffer;
}

export default function PdfCompress() {
  const [compressItem, setCompressItem] = useState<CompressItem | null>(null);
  const [qualityLevel, setQualityLevel] = useState<"high" | "medium" | "low">(
    "medium"
  );
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressedResult, setCompressedResult] = useState<{
    buffer: ArrayBuffer;
    size: number;
    filename: string;
    autoRetried?: boolean;
  } | null>(null);

  const TARGET_SIZE_MB = 20; // 메일 전송 목표 용량 (MB)
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;

    try {
      const buffer = await f.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
      const pdf = await loadingTask.promise;

      setCompressItem({
        file: f,
        originalSize: f.size,
        numPages: pdf.numPages,
        buffer,
      });
      setCompressedResult(null);
    } catch (err) {
      console.error(err);
      toast.error("PDF 파일 파싱에 실패했습니다.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCompress = async () => {
    if (!compressItem) return;

    setIsCompressing(true);
    const toastId = toast.loading("PDF를 압축하는 중입니다...");

    try {
      const q =
        qualityLevel === "high" ? 0.8 : qualityLevel === "medium" ? 0.6 : 0.4;
      const scale =
        qualityLevel === "high" ? 1.4 : qualityLevel === "medium" ? 1.1 : 0.9;

      let compressedBuf = await compressPdfBuffer(
        compressItem.buffer.slice(0),
        q,
        scale
      );
      let autoRetried = false;

      const TARGET_BYTES = TARGET_SIZE_MB * 1024 * 1024;
      if (compressedBuf.byteLength > TARGET_BYTES && qualityLevel !== "low") {
        toast.loading(
          `결과가 ${TARGET_SIZE_MB}MB 초과 → 강도를 높여 자동 재압축 중...`,
          { id: toastId }
        );
        compressedBuf = await compressPdfBuffer(
          compressItem.buffer.slice(0),
          0.3,
          0.85
        );
        autoRetried = true;
      }

      setCompressedResult({
        buffer: compressedBuf,
        size: compressedBuf.byteLength,
        filename: `${compressItem.file.name.replace(/\.pdf$/i, "")}_compressed.pdf`,
        autoRetried,
      });

      toast.success("PDF 압축이 완료되었습니다.", { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error("PDF 압축 중 오류가 발생했습니다.", { id: toastId });
    } finally {
      setIsCompressing(false);
    }
  };

  const handleDownload = () => {
    if (!compressedResult) return;
    const blob = new Blob([compressedResult.buffer], {
      type: "application/pdf",
    });
    saveFile(blob, compressedResult.filename, "application/pdf").catch(() =>
      toast.error("저장 중 오류가 발생했습니다.")
    );
  };

  const handleShareOrMail = async () => {
    if (!compressedResult) return;

    const blob = new Blob([compressedResult.buffer], {
      type: "application/pdf",
    });
    const file = new File([blob], compressedResult.filename, {
      type: "application/pdf",
    });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: "압축된 PDF 문서",
          text: "압축 처리된 PDF 문서입니다.",
        });
        toast.success("공유가 완료되었습니다.");
        return;
      } catch (err) {
        console.warn("Share cancelled or failed:", err);
      }
    }

    const subject = encodeURIComponent(`[PDF 서류] ${compressedResult.filename}`);
    const body = encodeURIComponent(
      `안녕하세요.\n\n요청하신 PDF 서류 (${compressedResult.filename}) 압축 파일입니다.\n다운로드받은 파일을 메일에 첨부하여 발송해주세요.`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
    toast.success("메일 작성창을 열었습니다. 저장된 파일을 메일에 첨부해주세요.");
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  };

  const calculateReductionRatio = () => {
    if (!compressItem || !compressedResult) return 0;
    const ratio =
      ((compressItem.originalSize - compressedResult.size) /
        compressItem.originalSize) *
      100;
    return Math.max(0, Math.round(ratio));
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 flex flex-col gap-6">
      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            PDF 용량 압축
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            이메일 첨부 및 전자결재 업로드 제한에 맞춰 PDF 용량을 경량화합니다.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#2563EB] dark:text-[#3B82F6] shrink-0">
          <Mail className="w-3.5 h-3.5" /> 메일 첨부 목표 {TARGET_SIZE_MB}MB 이하
        </span>
      </div>

      {!compressItem ? (
        <div
          onClick={() => fileInputRef.current?.click()}
          className="w-full min-h-[260px] p-10 rounded-xl border border-dashed border-[#CBD2E0] dark:border-[#333B4D] hover:border-[#2563EB] dark:hover:border-[#3B82F6] bg-white dark:bg-[#12151C] transition-colors cursor-pointer flex flex-col items-center justify-center"
        >
          <div className="flex items-center gap-2.5 mb-2">
            <Archive className="w-5 h-5 text-[#2563EB] dark:text-[#3B82F6]" />
            <h2 className="text-base sm:text-lg font-bold text-[#0F141C] dark:text-[#F3F5F8]">
              압축할 PDF 파일을 선택하세요
            </h2>
          </div>
          <p className="text-xs font-mono text-[#697586] dark:text-[#647087] mb-5">
            20MB 초과 시 자동으로 압축 강도를 재조정합니다
          </p>
          <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors">
            <Upload className="w-3.5 h-3.5" /> PDF 파일 선택
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={handleFileSelect}
          />
        </div>
      ) : (
        <div className="space-y-5">
          {/* 선택된 파일 정보 */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936]">
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-5 h-5 text-[#2563EB] shrink-0" />
              <div className="min-w-0">
                <p className="font-bold text-sm text-[#0F141C] dark:text-[#F3F5F8] truncate max-w-xs sm:max-w-md">
                  {compressItem.file.name}
                </p>
                <p className="text-xs text-[#697586] dark:text-[#94A0B8] mt-0.5">
                  원본 크기{" "}
                  <span className="font-mono font-semibold text-[#0F141C] dark:text-[#F3F5F8]">
                    {formatSize(compressItem.originalSize)}
                  </span>{" "}
                  &middot; {compressItem.numPages}페이지
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCompressItem(null);
                setCompressedResult(null);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8] bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg cursor-pointer"
            >
              다른 파일
            </button>
          </div>

          {/* 압축 강도 선택 */}
          <div className="bg-white dark:bg-[#12151C] p-5 rounded-xl border border-[#E2E6EE] dark:border-[#232936] space-y-4">
            <h2 className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8]">
              압축 강도 선택
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: "high", title: "보통 압축 (고화질)", desc: "문서 가독성과 화질 유지" },
                { id: "medium", title: "권장 압축 (균형)", desc: "용량과 화질의 표준 균형" },
                { id: "low", title: "최대 압축 (최소 용량)", desc: "메일 첨부 및 경량 전송용" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setQualityLevel(item.id as "high" | "medium" | "low")}
                  className={`p-4 rounded-lg border text-left transition-colors cursor-pointer ${
                    qualityLevel === item.id
                      ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/30"
                      : "border-[#E2E6EE] dark:border-[#232936] bg-[#F8F9FB] dark:bg-[#181C26] hover:border-[#CBD2E0]"
                  }`}
                >
                  <p className="font-bold text-xs text-[#0F141C] dark:text-[#F3F5F8] mb-1">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#697586] dark:text-[#94A0B8]">
                    {item.desc}
                  </p>
                </button>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleCompress}
                disabled={isCompressing}
                className="flex items-center gap-2 px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white font-semibold rounded-lg transition-colors text-xs cursor-pointer"
              >
                {isCompressing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Archive className="w-4 h-4" />
                )}
                PDF 압축 실행
              </button>
            </div>
          </div>

          {/* 압축 결과 */}
          {compressedResult && (
            <div className="p-5 bg-white dark:bg-[#12151C] border border-[#2563EB] dark:border-[#3B82F6] rounded-xl space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-[#0F141C] dark:text-[#F3F5F8] font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                <span>
                  압축 완료 ({calculateReductionRatio()}% 절감)
                </span>
                {compressedResult.autoRetried && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 bg-[#EFF6FF] dark:bg-[#172554]/40 text-[#2563EB] dark:text-[#60A5FA] rounded-md">
                    자동 강화 압축 적용됨
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 bg-[#F8F9FB] dark:bg-[#181C26] p-4 rounded-lg border border-[#E2E6EE] dark:border-[#232936]">
                <div>
                  <p className="text-xs text-[#697586] dark:text-[#94A0B8]">
                    압축 완료된 크기
                  </p>
                  <p
                    className={`text-lg font-mono font-bold mt-0.5 ${
                      compressedResult.size > TARGET_SIZE_MB * 1024 * 1024
                        ? "text-[#DC2626]"
                        : "text-[#16A34A] dark:text-[#4ADE80]"
                    }`}
                  >
                    {formatSize(compressedResult.size)}
                    <span className="ml-2 text-xs font-sans font-semibold">
                      {compressedResult.size <= TARGET_SIZE_MB * 1024 * 1024
                        ? `${TARGET_SIZE_MB}MB 이하`
                        : `${TARGET_SIZE_MB}MB 초과`}
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#697586] dark:text-[#94A0B8]">
                    절감된 용량
                  </p>
                  <p className="text-sm font-mono font-bold text-[#16A34A] dark:text-[#4ADE80] mt-0.5">
                    -{formatSize(Math.max(0, compressItem.originalSize - compressedResult.size))}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold rounded-lg transition-colors text-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  압축 파일 저장
                </button>

                <button
                  type="button"
                  onClick={handleShareOrMail}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-[#F8F9FB] dark:bg-[#181C26] hover:border-[#2563EB] text-[#0F141C] dark:text-[#F3F5F8] border border-[#E2E6EE] dark:border-[#232936] font-semibold rounded-lg transition-colors text-xs cursor-pointer"
                >
                  <Mail className="w-4 h-4 text-[#2563EB]" />
                  이메일 전송 / 공유하기
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
