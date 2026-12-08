import React, { useState, useRef, useCallback, useEffect } from "react";
import {
  Upload,
  Image as ImageIcon,
  Download,
  Archive,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileCheck,
  RefreshCw,
  Eye,
  ExternalLink,
  Smartphone,
  Sparkles,
  ArrowRight,
  X,
  FileText,
} from "lucide-react";
import toast from "react-hot-toast";
import { isHeicFile, convertHeicToPng } from "@/lib/imageUtils";
import { useAppStore } from "@/stores/appStore";
import { saveFile } from "@/lib/saveFile";
import { saveFilesAsZip } from "@/lib/zipUtils";

interface HeicItem {
  id: string;
  file: File;
  name: string;
  size: number;
  status: "idle" | "converting" | "done" | "error";
  errorMsg?: string;
  pngBlob?: Blob;
  pngUrl?: string;
  pngSize?: number;
  width?: number;
  height?: number;
}

export default function HeicConverter() {
  const [items, setItems] = useState<HeicItem[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [previewItem, setPreviewItem] = useState<HeicItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { openPdfEditor } = useAppStore();

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // 파일 추가
  const handleFiles = useCallback((files: FileList | File[]) => {
    const fileArray = Array.from(files);
    const validFiles: HeicItem[] = [];

    fileArray.forEach((f) => {
      if (isHeicFile(f)) {
        validFiles.push({
          id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file: f,
          name: f.name,
          size: f.size,
          status: "idle",
        });
      } else {
        toast.error(`'${f.name}'은(는) HEIC/HEIF 파일이 아닙니다.`);
      }
    });

    if (validFiles.length > 0) {
      setItems((prev) => [...prev, ...validFiles]);
      toast.success(`${validFiles.length}개의 HEIC 파일이 추가되었습니다.`);
    }
  }, []);

  // 단일 파일 변환
  const convertSingle = async (item: HeicItem) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === item.id ? { ...it, status: "converting", errorMsg: undefined } : it
      )
    );

    try {
      const pngBlob = await convertHeicToPng(item.file);
      const pngUrl = URL.createObjectURL(pngBlob);

      // 해상도 확인
      const img = new Image();
      img.src = pngUrl;
      await new Promise((resolve) => {
        img.onload = resolve;
      });

      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                status: "done",
                pngBlob,
                pngUrl,
                pngSize: pngBlob.size,
                width: img.width,
                height: img.height,
              }
            : it
        )
      );
      toast.success(`'${item.name}' 변환 완료!`);
    } catch (err: any) {
      console.error("HEIC conversion error:", err);
      setItems((prev) =>
        prev.map((it) =>
          it.id === item.id
            ? {
                ...it,
                status: "error",
                errorMsg: err?.message || "변환에 실패했습니다.",
              }
            : it
        )
      );
      toast.error(`'${item.name}' 변환 실패`);
    }
  };

  // 전체 변환
  const convertAll = async () => {
    const pendingItems = items.filter((it) => it.status === "idle" || it.status === "error");
    if (pendingItems.length === 0) {
      toast("변환할 대기 파일이 없습니다.");
      return;
    }

    toast.loading(`${pendingItems.length}개 파일 변환을 시작합니다...`, { duration: 2000 });
    for (const it of pendingItems) {
      await convertSingle(it);
    }
  };

  // 파일 다운로드
  const downloadPng = async (item: HeicItem) => {
    if (!item.pngUrl) return;
    const baseName = item.name.replace(/\.[^/.]+$/, "");
    try {
      await saveFile(item.pngBlob ?? item.pngUrl, `${baseName}.png`, "image/png");
    } catch (err) {
      console.error(err);
      toast.error("저장 중 오류가 발생했습니다.");
    }
  };

  // 전체 다운로드 (2개 이상이면 단일 ZIP으로 묶어 저장)
  const [isZipping, setIsZipping] = useState(false);

  const downloadAll = async () => {
    const doneItems = items.filter((it) => it.status === "done" && it.pngBlob);
    if (doneItems.length === 0) {
      toast.error("다운로드 가능한 변환 완료 파일이 없습니다.");
      return;
    }

    if (doneItems.length === 1) {
      await downloadPng(doneItems[0]);
      return;
    }

    setIsZipping(true);
    const toastId = toast.loading(`${doneItems.length}개 PNG를 ZIP 파일로 묶는 중...`);
    try {
      const entries = doneItems.map((it) => ({
        name: `${it.name.replace(/\.[^/.]+$/, "")}.png`,
        data: it.pngBlob as Blob,
      }));
      const zipName = `heic_converted_${new Date().toISOString().slice(0, 10)}.zip`;
      const result = await saveFilesAsZip(entries, zipName);
      if (result === "cancelled") {
        toast.dismiss(toastId);
      } else if (result === "shared") {
        toast.success("공유 창에서 ZIP 파일 저장 위치를 선택해 주세요.", { id: toastId });
      } else {
        toast.success(`${doneItems.length}개 PNG가 담긴 ZIP 파일이 저장되었습니다.`, { id: toastId });
      }
    } catch (err) {
      console.error("ZIP 생성 실패:", err);
      toast.error("ZIP 생성 중 오류가 발생했습니다.", { id: toastId });
    } finally {
      setIsZipping(false);
    }
  };

  // PDF 편집기로 바로 열기
  const openInPdfEditor = async (item: HeicItem) => {
    if (!item.pngBlob) return;
    try {
      const { PDFDocument } = await import("pdf-lib");
      const ab = await item.pngBlob.arrayBuffer();
      const pdfDoc = await PDFDocument.create();
      const embeddedImg = await pdfDoc.embedPng(ab);
      const page = pdfDoc.addPage([embeddedImg.width, embeddedImg.height]);
      page.drawImage(embeddedImg, {
        x: 0,
        y: 0,
        width: embeddedImg.width,
        height: embeddedImg.height,
      });
      const pdfBytes = await pdfDoc.save();
      const baseName = item.name.replace(/\.[^/.]+$/, "");
      const pdfFile = new File([pdfBytes as any], `${baseName}.pdf`, {
        type: "application/pdf",
      });
      openPdfEditor(pdfFile);
      toast.success("PDF 편집기로 이동합니다!");
    } catch (err) {
      console.error(err);
      toast.error("PDF 생성 중 오류가 발생했습니다.");
    }
  };

  const [isCreatingPdf, setIsCreatingPdf] = useState(false);

  // 전체 HEIC 이미지를 하나의 통합 PDF로 생성 (다운로드 또는 편집기로 열기)
  const createCombinedPdf = async (action: "download" | "editor" = "download") => {
    if (items.length === 0) {
      toast.error("변환할 파일이 없습니다.");
      return;
    }

    setIsCreatingPdf(true);
    const toastId = toast.loading("HEIC 이미지를 PDF 문서로 생성하는 중...");

    try {
      // 1. 아직 변환되지 않은 파일이 있다면 자동 변환 수행
      let currentItems = [...items];
      const pendingItems = currentItems.filter((it) => it.status !== "done" || !it.pngBlob);

      if (pendingItems.length > 0) {
        toast.loading(`${pendingItems.length}개 파일 자동 변환 중...`, { id: toastId });
        for (const item of pendingItems) {
          try {
            const pngBlob = await convertHeicToPng(item.file);
            const pngUrl = URL.createObjectURL(pngBlob);
            const img = new Image();
            img.src = pngUrl;
            await new Promise((resolve) => {
              img.onload = resolve;
            });

            currentItems = currentItems.map((it) =>
              it.id === item.id
                ? {
                    ...it,
                    status: "done",
                    pngBlob,
                    pngUrl,
                    pngSize: pngBlob.size,
                    width: img.width,
                    height: img.height,
                  }
                : it
            );
          } catch (err) {
            console.error(`Error converting ${item.name}:`, err);
          }
        }
        setItems(currentItems);
      }

      const validItems = currentItems.filter((it) => it.status === "done" && it.pngBlob);
      if (validItems.length === 0) {
        toast.error("변환에 성공한 이미지가 없어 PDF를 생성할 수 없습니다.", { id: toastId });
        setIsCreatingPdf(false);
        return;
      }

      toast.loading(`${validItems.length}장의 사진을 하나의 PDF로 결합하는 중...`, { id: toastId });

      // 2. pdf-lib로 각 이미지를 개별 페이지로 추가
      const { PDFDocument } = await import("pdf-lib");
      const pdfDoc = await PDFDocument.create();

      for (const item of validItems) {
        if (!item.pngBlob) continue;
        const ab = await item.pngBlob.arrayBuffer();
        const embeddedImg = await pdfDoc.embedPng(ab);
        const page = pdfDoc.addPage([embeddedImg.width, embeddedImg.height]);
        page.drawImage(embeddedImg, {
          x: 0,
          y: 0,
          width: embeddedImg.width,
          height: embeddedImg.height,
        });
      }

      const pdfBytes = await pdfDoc.save();
      const filename = `heic_combined_${new Date().toISOString().slice(0, 10)}.pdf`;

      if (action === "download") {
        const blob = new Blob([pdfBytes as any], { type: "application/pdf" });
        const result = await saveFile(blob, filename, "application/pdf");
        if (result === "cancelled") toast.dismiss(toastId);
        else toast.success(`총 ${validItems.length}장의 사진이 담긴 PDF가 ${result === "shared" ? "준비되었습니다!" : "다운로드되었습니다!"}`, { id: toastId });
      } else {
        const blob = new Blob([pdfBytes as any], { type: "application/pdf" });
        const pdfFile = new File([blob], filename, { type: "application/pdf" });
        openPdfEditor(pdfFile);
        toast.success(`총 ${validItems.length}장의 사진으로 PDF 편집기에 열었습니다!`, { id: toastId });
      }
    } catch (err: any) {
      console.error("PDF 일괄 생성 실패:", err);
      toast.error("PDF 생성 중 오류가 발생했습니다.", { id: toastId });
    } finally {
      setIsCreatingPdf(false);
    }
  };

  // 아이템 삭제
  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target?.pngUrl) {
        URL.revokeObjectURL(target.pngUrl);
      }
      return prev.filter((it) => it.id !== id);
    });
  };

  // 전체 비우기
  const clearAll = () => {
    items.forEach((it) => {
      if (it.pngUrl) URL.revokeObjectURL(it.pngUrl);
    });
    setItems([]);
  };

  // 컴포넌트 언마운트 시 메모리 정리
  useEffect(() => {
    return () => {
      items.forEach((it) => {
        if (it.pngUrl) URL.revokeObjectURL(it.pngUrl);
      });
    };
  }, []);

  const totalFiles = items.length;
  const doneFiles = items.filter((it) => it.status === "done").length;
  const isConvertingAny = items.some((it) => it.status === "converting");

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center">
      {/* ── 헤더 ── */}
      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            HEIC → PNG 무손실 변환
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            아이폰으로 촬영된 <span className="font-mono font-semibold text-[#0F141C] dark:text-[#F3F5F8]">.heic</span> 사진을
            표준 <span className="font-mono font-semibold text-[#0F141C] dark:text-[#F3F5F8]">.png</span> 또는 단일 PDF 문서로
            브라우저에서 즉시 변환합니다.
          </p>
        </div>
        <span className="text-xs font-mono text-[#697586] dark:text-[#647087] shrink-0">
          일괄 변환 지원
        </span>
      </div>

      {/* ── 파일 드롭존 ── */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files?.length) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`w-full p-10 sm:p-14 rounded-xl border border-dashed cursor-pointer transition-colors flex flex-col items-center justify-center text-center bg-white dark:bg-[#12151C] group ${
          isDragOver
            ? "border-[#2563EB] bg-[#2563EB]/5"
            : "border-[#CBD2E0] dark:border-[#333B4D] hover:border-[#2563EB] dark:hover:border-[#3B82F6]"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".heic,.heif,.HEIC,.HEIF,image/heic,image/heif"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              handleFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        <div className="flex items-center gap-2.5 mb-2">
          <Smartphone className="w-5 h-5 text-[#2563EB] dark:text-[#3B82F6]" />
          <h2 className="text-lg font-bold text-[#0F141C] dark:text-[#F3F5F8]">
            HEIC 파일을 끌어다 놓거나 클릭하여 선택
          </h2>
        </div>
        <p className="font-mono text-xs text-[#697586] dark:text-[#647087] mb-6">
          여러 파일을 한 번에 선택하여 일괄 변환 가능 (.heic, .heif)
        </p>

        <span className="px-5 py-2.5 rounded-lg bg-[#2563EB] group-hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors">
          사진 파일 선택하기
        </span>
      </div>

      {/* ── 변환 파일 목록 ── */}
      {items.length > 0 && (
        <div className="w-full mt-8 flex flex-col gap-4">
          {/* 상단 컨트롤 바 */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936]">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8]">
                총 {totalFiles}개 파일
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-md bg-[#F1F3F7] dark:bg-[#181C26] text-[#2563EB] dark:text-[#3B82F6] font-mono font-semibold">
                완료 {doneFiles}/{totalFiles}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* 전체를 하나의 PDF로 생성 및 다운로드 */}
              <button
                onClick={() => createCombinedPdf("download")}
                disabled={isCreatingPdf || isConvertingAny}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
                title="모든 HEIC 사진을 하나의 다중 페이지 PDF 문서로 묶어 다운로드합니다"
              >
                {isCreatingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
                <span>전체 PDF 저장</span>
              </button>

              {/* 전체를 하나의 PDF로 만들어 편집기에서 바로 열기 */}
              <button
                onClick={() => createCombinedPdf("editor")}
                disabled={isCreatingPdf || isConvertingAny}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] hover:border-[#2563EB] disabled:opacity-50 text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold transition-colors cursor-pointer"
                title="모든 HEIC 사진으로 PDF를 생성하여 편집기에서 바로 엽니다"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>PDF 편집기로 열기</span>
              </button>

              {doneFiles > 0 && (
                <button
                  onClick={downloadAll}
                  disabled={isZipping}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F141C] dark:bg-[#F3F5F8] hover:opacity-90 disabled:opacity-50 text-white dark:text-[#0F141C] text-xs font-semibold transition-opacity cursor-pointer"
                  title="변환된 PNG 파일들을 저장합니다 (2개 이상은 ZIP 일괄 저장)"
                >
                  {isZipping ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : doneFiles > 1 ? (
                    <Archive className="w-3.5 h-3.5" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{doneFiles > 1 ? `ZIP 일괄 저장 (${doneFiles})` : "PNG 저장"}</span>
                </button>
              )}

              {totalFiles > doneFiles && (
                <button
                  onClick={convertAll}
                  disabled={isConvertingAny}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] hover:border-[#2563EB] disabled:opacity-50 text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isConvertingAny ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>전체 변환</span>
                </button>
              )}

              <button
                onClick={clearAll}
                className="p-2 rounded-lg hover:bg-[#F1F3F7] dark:hover:bg-[#181C26] text-[#697586] hover:text-[#DC2626] transition-colors cursor-pointer"
                title="목록 비우기"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 파일 카드 그리드 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-4 p-4 rounded-xl bg-white dark:bg-[#12151C] border border-[#E2E6EE] dark:border-[#232936] transition-colors"
              >
                {/* 썸네일 영역 */}
                <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-[#F1F3F7] dark:bg-[#181C26] shrink-0 border border-[#E2E6EE] dark:border-[#232936] flex items-center justify-center">
                  {item.pngUrl ? (
                    <img
                      src={item.pngUrl}
                      alt={item.name}
                      className="w-full h-full object-cover cursor-pointer"
                      onClick={() => setPreviewItem(item)}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-[#697586]">
                      {item.status === "converting" ? (
                        <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
                      ) : item.status === "error" ? (
                        <AlertCircle className="w-5 h-5 text-[#DC2626]" />
                      ) : (
                        <Smartphone className="w-5 h-5 text-[#697586]" />
                      )}
                    </div>
                  )}

                  {item.status === "done" && (
                    <span className="absolute bottom-1 right-1 p-0.5 rounded-full bg-[#16A34A] text-white">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                {/* 파일 정보 */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-xs font-bold text-[#0F141C] dark:text-[#F3F5F8] truncate mb-1" title={item.name}>
                    {item.name}
                  </h3>
                  <div className="flex items-center flex-wrap gap-1.5 text-xs text-[#697586] dark:text-[#94A0B8] font-mono mb-2">
                    <span>{formatFileSize(item.size)}</span>
                    {item.status === "done" && item.pngSize && (
                      <>
                        <span>&rarr;</span>
                        <span className="font-semibold text-[#2563EB] dark:text-[#3B82F6]">
                          {formatFileSize(item.pngSize)}
                        </span>
                        {item.width && item.height && (
                          <span className="text-[#697586] dark:text-[#647087]">
                            ({item.width}&times;{item.height})
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {/* 상태 배지 */}
                  {item.status === "idle" && (
                    <button
                      onClick={() => convertSingle(item)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] dark:text-[#3B82F6] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>변환하기</span>
                    </button>
                  )}

                  {item.status === "converting" && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#3B82F6]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>PNG 변환 중...</span>
                    </span>
                  )}

                  {item.status === "error" && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626]">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>{item.errorMsg || "변환 실패"}</span>
                    </span>
                  )}

                  {item.status === "done" && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        onClick={() => downloadPng(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] dark:bg-[#172554]/40 text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/50 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>다운로드</span>
                      </button>
                      <button
                        onClick={() => openInPdfEditor(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F1F3F7] dark:bg-[#181C26] hover:bg-[#E2E6EE] dark:hover:bg-[#232936] text-[#0F141C] dark:text-[#F3F5F8] text-xs font-semibold transition-colors cursor-pointer"
                        title="이 이미지를 새 PDF 문서로 편집기에 불러옵니다"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>PDF로 열기</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 우측 삭제 버튼 */}
                <button
                  onClick={() => removeItem(item.id)}
                  className="p-1.5 rounded-lg text-[#697586] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20 transition-colors shrink-0 cursor-pointer"
                  title="삭제"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 이미지 미리보기 모달 ── */}
      {previewItem?.pngUrl && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white dark:bg-[#12151C] rounded-xl p-4 border border-[#E2E6EE] dark:border-[#232936] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E6EE] dark:border-[#232936]">
              <span className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8] truncate max-w-md">
                {previewItem.name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => downloadPng(previewItem)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> 다운로드
                </button>
                <button
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg hover:bg-[#F1F3F7] dark:hover:bg-[#181C26] text-[#697586] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 flex items-center justify-center">
              <img
                src={previewItem.pngUrl}
                alt={previewItem.name}
                className="max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
