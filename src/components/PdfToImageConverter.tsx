import React, { useState, useRef, useEffect } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  FileImage,
  Download,
  Archive,
  Loader2,
  RotateCcw,
  Check,
  Upload,
} from "lucide-react";
import toast from "react-hot-toast";
import { saveFile } from "@/lib/saveFile";
import { saveFilesAsZip } from "@/lib/zipUtils";

import "@/lib/pdfWorker";

interface RenderedPage {
  pageNumber: number;
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

type ImageFormat = "png" | "jpeg";
type RenderScale = 1 | 2 | 3;

export default function PdfToImageConverter() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [format, setFormat] = useState<ImageFormat>("png");
  const [scale, setScale] = useState<RenderScale>(2);
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [isRendering, setIsRendering] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  // 언마운트 시 Object URL 정리
  useEffect(() => {
    return () => {
      pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, [pages]);

  const clearPages = (prev: RenderedPage[]) => {
    prev.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  };

  const renderPdfToImages = async (
    file: File,
    targetFormat: ImageFormat,
    targetScale: RenderScale
  ) => {
    setIsRendering(true);
    setProgressText("PDF 문서를 불러오는 중...");

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const total = pdf.numPages;

      const rendered: RenderedPage[] = [];
      const mimeType = targetFormat === "png" ? "image/png" : "image/jpeg";
      const quality = targetFormat === "jpeg" ? 0.92 : undefined;

      for (let pageNum = 1; pageNum <= total; pageNum++) {
        setProgressText(`페이지 변환 중 (${pageNum} / ${total})`);
        const page = await pdf.getPage(pageNum);
        const viewport = page.getViewport({ scale: targetScale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;

        // JPG 변환 시 투명 배경을 흰색으로 채움
        if (targetFormat === "jpeg") {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        await page.render({ canvasContext: ctx, viewport }).promise;

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("이미지 생성 실패"))),
            mimeType,
            quality
          );
        });

        rendered.push({
          pageNumber: pageNum,
          blob,
          previewUrl: URL.createObjectURL(blob),
          width: canvas.width,
          height: canvas.height,
        });
      }

      setPages((prev) => {
        clearPages(prev);
        return rendered;
      });
      setSelectedPages(new Set(rendered.map((p) => p.pageNumber)));
      toast.success(`총 ${rendered.length}페이지가 이미지로 변환되었습니다.`);
    } catch (err) {
      console.error("PDF → 이미지 변환 실패:", err);
      toast.error("PDF를 이미지로 변환하는 중 오류가 발생했습니다.");
    } finally {
      setIsRendering(false);
      setProgressText("");
    }
  };

  const handleFile = (file: File) => {
    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      toast.error("PDF 파일만 업로드할 수 있습니다.");
      return;
    }
    setPdfFile(file);
    renderPdfToImages(file, format, scale);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) handleFile(f);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFile(f);
  };

  const handleOptionChange = (
    nextFormat: ImageFormat,
    nextScale: RenderScale
  ) => {
    setFormat(nextFormat);
    setScale(nextScale);
    if (pdfFile) {
      renderPdfToImages(pdfFile, nextFormat, nextScale);
    }
  };

  const toggleSelect = (pageNumber: number) => {
    setSelectedPages((prev) => {
      const next = new Set(prev);
      if (next.has(pageNumber)) next.delete(pageNumber);
      else next.add(pageNumber);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedPages.size === pages.length) {
      setSelectedPages(new Set());
    } else {
      setSelectedPages(new Set(pages.map((p) => p.pageNumber)));
    }
  };

  const getBaseName = () =>
    (pdfFile?.name || "document").replace(/\.pdf$/i, "");

  const getExt = () => (format === "png" ? "png" : "jpg");

  const handleDownloadSingle = async (page: RenderedPage) => {
    const filename = `${getBaseName()}_p${page.pageNumber}.${getExt()}`;
    try {
      const result = await saveFile(
        page.blob,
        filename,
        format === "png" ? "image/png" : "image/jpeg"
      );
      if (result === "shared") {
        toast.success("공유 창에서 '이미지 저장'을 선택해 주세요.");
      } else if (result === "opened") {
        toast("새 탭에서 이미지를 길게 눌러 저장해 주세요.");
      }
    } catch (err) {
      console.error("이미지 저장 실패:", err);
      toast.error("이미지 저장 중 오류가 발생했습니다.");
    }
  };

  const handleDownloadSelected = async () => {
    const targets = pages.filter((p) => selectedPages.has(p.pageNumber));
    if (targets.length === 0) {
      toast.error("저장할 페이지를 선택해 주세요.");
      return;
    }

    if (targets.length === 1) {
      await handleDownloadSingle(targets[0]);
      return;
    }

    setIsZipping(true);
    const toastId = toast.loading(`${targets.length}장을 ZIP 파일로 묶는 중...`);
    try {
      const entries = targets.map((p) => ({
        name: `${getBaseName()}_p${p.pageNumber}.${getExt()}`,
        data: p.blob,
      }));
      const result = await saveFilesAsZip(entries, `${getBaseName()}_images.zip`);
      if (result === "cancelled") {
        toast.dismiss(toastId);
      } else if (result === "shared") {
        toast.success("공유 창에서 ZIP 파일 저장 위치를 선택해 주세요.", { id: toastId });
      } else {
        toast.success(`${targets.length}장이 담긴 ZIP 파일이 저장되었습니다.`, { id: toastId });
      }
    } catch (err) {
      console.error("ZIP 생성 실패:", err);
      toast.error("ZIP 파일 생성 중 오류가 발생했습니다.", { id: toastId });
    } finally {
      setIsZipping(false);
    }
  };

  const handleReset = () => {
    clearPages(pages);
    setPages([]);
    setSelectedPages(new Set());
    setPdfFile(null);
    setProgressText("");
  };

  return (
    <div className="flex flex-col items-center w-full max-w-4xl mx-auto px-4 py-4">
      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            PDF → 이미지 변환
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            PDF 문서의 각 페이지를 고화질 PNG 또는 JPG 이미지로 변환하여 저장합니다.
          </p>
        </div>
        <span className="text-xs font-mono text-[#697586] dark:text-[#647087] shrink-0">
          PNG &middot; JPG 페이지 추출
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={handleFileChange}
      />

      {!pdfFile && (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`w-full min-h-[320px] p-10 sm:p-14 rounded-xl border border-dashed transition-colors cursor-pointer flex flex-col items-center justify-center ${
            isDragging
              ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/20"
              : "border-[#CBD2E0] dark:border-[#333B4D] hover:border-[#2563EB] dark:hover:border-[#3B82F6] bg-white dark:bg-[#12151C]"
          }`}
        >
          <div className="flex items-center gap-2.5 mb-2">
            <FileImage className="w-5 h-5 text-[#2563EB] dark:text-[#3B82F6]" />
            <h2 className="text-lg font-bold text-[#0F141C] dark:text-[#F3F5F8]">
              이미지로 변환할 PDF 파일을 선택하세요
            </h2>
          </div>
          <p className="font-mono text-xs text-[#697586] dark:text-[#647087] text-center mb-6">
            모든 페이지를 브라우저에서 안전하게 변환합니다
          </p>
          <button
            type="button"
            className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs transition-colors cursor-pointer"
          >
            PDF 파일 선택
          </button>
        </div>
      )}

      {pdfFile && (
        <div className="w-full flex flex-col gap-5">
          {/* 상단 파일 정보 및 옵션 바 */}
          <div className="w-full bg-white dark:bg-[#12151C] p-4 rounded-xl border border-[#E2E6EE] dark:border-[#232936] flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8] truncate max-w-xs sm:max-w-md">
                  {pdfFile.name}
                </h2>
                <p className="text-xs text-[#697586] dark:text-[#647087] mt-0.5">
                  총 {pages.length}페이지 &middot; {selectedPages.size}페이지 선택됨
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={isRendering}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold hover:border-[#2563EB] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> 초기화
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isRendering}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold hover:border-[#2563EB] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" /> 다른 PDF
                </button>
              </div>
            </div>

            {/* 포맷 / 해상도 / 저장 제어 */}
            <div className="pt-3 border-t border-[#E2E6EE] dark:border-[#232936] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                    형식
                  </span>
                  <div className="inline-flex bg-[#F1F3F7] dark:bg-[#181C26] rounded-lg p-0.5 border border-[#E2E6EE] dark:border-[#232936]">
                    {(["png", "jpeg"] as ImageFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        disabled={isRendering}
                        onClick={() => handleOptionChange(fmt, scale)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          format === fmt
                            ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                            : "text-[#4B5565] dark:text-[#94A0B8]"
                        }`}
                      >
                        {fmt === "png" ? "PNG" : "JPG"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                    화질
                  </span>
                  <div className="inline-flex bg-[#F1F3F7] dark:bg-[#181C26] rounded-lg p-0.5 border border-[#E2E6EE] dark:border-[#232936]">
                    {([1, 2, 3] as RenderScale[]).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        disabled={isRendering}
                        onClick={() => handleOptionChange(format, sc)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                          scale === sc
                            ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                            : "text-[#4B5565] dark:text-[#94A0B8]"
                        }`}
                      >
                        {sc}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {pages.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    disabled={isRendering}
                    className="px-3.5 py-2 rounded-lg bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold hover:border-[#2563EB] transition-colors cursor-pointer"
                  >
                    {selectedPages.size === pages.length
                      ? "전체 해제"
                      : "전체 선택"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadSelected}
                  disabled={isRendering || isZipping || selectedPages.size === 0}
                  className="flex items-center gap-2 px-5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isZipping ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : selectedPages.size > 1 ? (
                    <Archive className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {selectedPages.size > 1
                    ? `ZIP 일괄 저장 (${selectedPages.size}장)`
                    : selectedPages.size === 1
                      ? "선택한 1장 저장"
                      : "이미지 저장"}
                </button>
              </div>
            </div>
          </div>

          {/* 로딩 상태 */}
          {isRendering && (
            <div className="w-full py-16 bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936] flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 text-[#2563EB] animate-spin" />
              <p className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                {progressText || "변환 중..."}
              </p>
            </div>
          )}

          {/* 변환 결과 그리드 */}
          {!isRendering && pages.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {pages.map((page) => {
                const isSelected = selectedPages.has(page.pageNumber);
                return (
                  <div
                    key={page.pageNumber}
                    className={`bg-white dark:bg-[#12151C] rounded-xl border overflow-hidden transition-colors flex flex-col ${
                      isSelected
                        ? "border-[#2563EB] dark:border-[#3B82F6]"
                        : "border-[#E2E6EE] dark:border-[#232936]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSelect(page.pageNumber)}
                      className="w-full px-3.5 py-2.5 bg-[#F1F3F7] dark:bg-[#181C26] border-b border-[#E2E6EE] dark:border-[#232936] flex items-center justify-between cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-[#0F141C] dark:text-[#F3F5F8] font-mono">
                        Page {page.pageNumber}
                      </span>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                          isSelected
                            ? "bg-[#2563EB] border-[#2563EB] text-white"
                            : "bg-white dark:bg-[#12151C] border-[#CBD2E0] dark:border-[#333B4D]"
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>

                    <div
                      onClick={() => toggleSelect(page.pageNumber)}
                      className="p-3 flex-1 flex items-center justify-center bg-[#F8F9FB] dark:bg-[#0B0D11] min-h-[220px] cursor-pointer"
                    >
                      <img
                        src={page.previewUrl}
                        alt={`Page ${page.pageNumber}`}
                        className="max-w-full max-h-[280px] object-contain shadow-2xs"
                      />
                    </div>

                    <div className="px-3.5 py-2.5 border-t border-[#E2E6EE] dark:border-[#232936] flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-[#697586] dark:text-[#647087]">
                        {page.width}&times;{page.height}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadSingle(page)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F1F3F7] dark:bg-[#181C26] hover:bg-[#2563EB] hover:text-white text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> 저장
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
