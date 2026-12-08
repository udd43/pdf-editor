import React, { useState, useRef } from "react";
import {
  Merge,
  Split,
  RotateCw,
  Upload,
  FileText,
  Download,
  Trash2,
  ArrowUp,
  ArrowDown,
  Check,
  Loader2,
} from "lucide-react";
import toast from "react-hot-toast";
import * as pdfjsLib from "pdfjs-dist";
import {
  mergeMultiplePdfs,
  extractPdfPages,
  rotatePdfPages,
} from "@/lib/pdfUtils";
import { saveFile } from "@/lib/saveFile";
import "@/lib/pdfWorker";

interface FileItem {
  id: string;
  file: File;
  numPages: number;
  buffer: ArrayBuffer;
}

interface PageItem {
  pageNumber: number; // 1-based
  selected: boolean;
  rotation: number; // 0, 90, 180, 270
  canvasDataUrl?: string;
}

export default function PdfMergeSplit() {
  const [activeSubTab, setActiveSubTab] = useState<"merge" | "split">("merge");

  // ── Merge state ──
  const [mergeFiles, setMergeFiles] = useState<FileItem[]>([]);
  const [isMerging, setIsMerging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Split & Rotate state ──
  const [splitFile, setSplitFile] = useState<FileItem | null>(null);
  const [splitPages, setSplitPages] = useState<PageItem[]>([]);
  const [isRenderingSplit, setIsRenderingSplit] = useState(false);
  const [isProcessingSplit, setIsProcessingSplit] = useState(false);
  const splitFileInputRef = useRef<HTMLInputElement>(null);

  // ── Merge handlers ──
  const handleAddMergeFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: FileItem[] = [];
    for (const f of Array.from(files)) {
      if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) continue;
      try {
        const buffer = await f.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
        const pdf = await loadingTask.promise;
        newItems.push({
          id: `${Date.now()}-${Math.random()}`,
          file: f,
          numPages: pdf.numPages,
          buffer,
        });
      } catch (err) {
        console.error("PDF load error:", err);
        toast.error(`${f.name} 파일 로딩 실패`);
      }
    }

    setMergeFiles((prev) => [...prev, ...newItems]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const moveMergeFile = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= mergeFiles.length) return;
    const updated = [...mergeFiles];
    const temp = updated[index];
    updated[index] = updated[targetIndex];
    updated[targetIndex] = temp;
    setMergeFiles(updated);
  };

  const removeMergeFile = (id: string) => {
    setMergeFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleMergeConfirm = async () => {
    if (mergeFiles.length < 2) {
      toast.error("합치려면 최소 2개 이상의 PDF 파일이 필요합니다.");
      return;
    }

    setIsMerging(true);
    const toastId = toast.loading("PDF를 합치는 중입니다...");
    try {
      const buffers = mergeFiles.map((f) => f.buffer.slice(0));
      const mergedBuffer = await mergeMultiplePdfs(buffers);

      const blob = new Blob([mergedBuffer], { type: "application/pdf" });
      const result = await saveFile(blob, `merged_${Date.now()}.pdf`, "application/pdf");

      if (result === "cancelled") toast.dismiss(toastId);
      else
        toast.success(
          result === "shared"
            ? "합치기 완료! 공유 창에서 저장해 주세요."
            : "성공적으로 합쳐졌습니다!",
          { id: toastId }
        );
    } catch (err) {
      console.error(err);
      toast.error("PDF 합치기 실패", { id: toastId });
    } finally {
      setIsMerging(false);
    }
  };

  // ── Split & Rotate handlers ──
  const handleLoadSplitFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;

    try {
      setIsRenderingSplit(true);
      const buffer = await f.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: buffer.slice(0) });
      const pdf = await loadingTask.promise;

      const fileItem: FileItem = {
        id: `split-${Date.now()}`,
        file: f,
        numPages: pdf.numPages,
        buffer,
      };

      setSplitFile(fileItem);

      const pages: PageItem[] = [];
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 0.25 });
        if (ctx) {
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: ctx, viewport }).promise;
          pages.push({
            pageNumber: i,
            selected: true,
            rotation: 0,
            canvasDataUrl: canvas.toDataURL("image/png"),
          });
        }
      }

      setSplitPages(pages);
    } catch (err) {
      console.error(err);
      toast.error("PDF 파싱 실패");
    } finally {
      setIsRenderingSplit(false);
      if (splitFileInputRef.current) splitFileInputRef.current.value = "";
    }
  };

  const toggleSelectPage = (pageNumber: number) => {
    setSplitPages((prev) =>
      prev.map((p) =>
        p.pageNumber === pageNumber ? { ...p, selected: !p.selected } : p
      )
    );
  };

  const toggleSelectAll = (select: boolean) => {
    setSplitPages((prev) => prev.map((p) => ({ ...p, selected: select })));
  };

  const rotatePage = (pageNumber: number) => {
    setSplitPages((prev) =>
      prev.map((p) =>
        p.pageNumber === pageNumber
          ? { ...p, rotation: (p.rotation + 90) % 360 }
          : p
      )
    );
  };

  const handleSplitExport = async () => {
    if (!splitFile) return;

    const selectedPages = splitPages.filter((p) => p.selected);
    if (selectedPages.length === 0) {
      toast.error("추출할 페이지를 1개 이상 선택해 주세요.");
      return;
    }

    setIsProcessingSplit(true);
    const toastId = toast.loading("선택한 페이지를 추출 중...");

    try {
      const pageIndices = selectedPages.map((p) => p.pageNumber - 1);
      let newBuffer = await extractPdfPages(
        splitFile.buffer.slice(0),
        pageIndices
      );

      const rotationMap = new Map<number, number>();
      selectedPages.forEach((p, newIdx) => {
        if (p.rotation !== 0) rotationMap.set(newIdx, p.rotation);
      });

      if (rotationMap.size > 0) {
        newBuffer = await rotatePdfPages(newBuffer, rotationMap);
      }

      const blob = new Blob([newBuffer], { type: "application/pdf" });
      const result = await saveFile(
        blob,
        `${splitFile.file.name.replace(/\.pdf$/i, "")}_selected.pdf`,
        "application/pdf"
      );

      if (result === "cancelled") toast.dismiss(toastId);
      else
        toast.success(
          result === "shared"
            ? "준비 완료! 공유 창에서 저장해 주세요."
            : "성공적으로 다운로드되었습니다!",
          { id: toastId }
        );
    } catch (err) {
      console.error(err);
      toast.error("페이지 추출 실패", { id: toastId });
    } finally {
      setIsProcessingSplit(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 flex flex-col gap-6">
      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            PDF 합치기 · 분할 및 회전
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            여러 PDF 문서를 순서대로 병합하거나 원하는 페이지만 추출 및 90° 회전합니다.
          </p>
        </div>

        <div className="inline-flex bg-[#F1F3F7] dark:bg-[#181C26] rounded-lg p-1 border border-[#E2E6EE] dark:border-[#232936] gap-1 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubTab("merge")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === "merge"
                ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                : "text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8]"
            }`}
          >
            <Merge className="w-3.5 h-3.5" />
            PDF 합치기
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("split")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeSubTab === "split"
                ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                : "text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8]"
            }`}
          >
            <Split className="w-3.5 h-3.5" />
            분할 / 회전
          </button>
        </div>
      </div>

      {/* ── SubTab 1: PDF 합치기 ── */}
      {activeSubTab === "merge" && (
        <div className="space-y-5">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[220px] p-8 rounded-xl border border-dashed border-[#CBD2E0] dark:border-[#333B4D] hover:border-[#2563EB] dark:hover:border-[#3B82F6] bg-white dark:bg-[#12151C] transition-colors cursor-pointer flex flex-col items-center justify-center"
          >
            <div className="flex items-center gap-2.5 mb-2">
              <Merge className="w-5 h-5 text-[#2563EB] dark:text-[#3B82F6]" />
              <h2 className="text-base sm:text-lg font-bold text-[#0F141C] dark:text-[#F3F5F8]">
                합칠 PDF 파일을 선택하세요
              </h2>
            </div>
            <p className="text-xs font-mono text-[#697586] dark:text-[#647087] mb-5">
              여러 개의 PDF를 동시에 추가하고 순서를 조정할 수 있습니다
            </p>
            <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors">
              <Upload className="w-3.5 h-3.5" /> PDF 파일 추가
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              multiple
              className="hidden"
              onChange={handleAddMergeFiles}
            />
          </div>

          {mergeFiles.length > 0 && (
            <div className="bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936] p-5 space-y-4">
              <div className="flex justify-between items-center text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                <span>선택된 파일 ({mergeFiles.length}개)</span>
                <span className="font-mono">
                  총 {mergeFiles.reduce((acc, cur) => acc + cur.numPages, 0)}페이지
                </span>
              </div>

              <div className="space-y-2">
                {mergeFiles.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between p-3 bg-[#F8F9FB] dark:bg-[#181C26] rounded-lg border border-[#E2E6EE] dark:border-[#232936]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-[#EFF6FF] dark:bg-[#172554]/50 text-[#2563EB] dark:text-[#60A5FA] text-xs font-mono font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <FileText className="w-4 h-4 text-[#697586] shrink-0" />
                      <div className="truncate">
                        <p className="text-xs font-semibold text-[#0F141C] dark:text-[#F3F5F8] truncate">
                          {item.file.name}
                        </p>
                        <p className="text-xs font-mono text-[#697586] dark:text-[#94A0B8]">
                          {(item.file.size / 1024 / 1024).toFixed(2)} MB &middot;{" "}
                          {item.numPages}페이지
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveMergeFile(idx, "up")}
                        disabled={idx === 0}
                        className="p-2 hover:bg-[#E2E6EE] dark:hover:bg-[#232936] rounded-md text-[#4B5565] dark:text-[#94A0B8] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMergeFile(idx, "down")}
                        disabled={idx === mergeFiles.length - 1}
                        className="p-2 hover:bg-[#E2E6EE] dark:hover:bg-[#232936] rounded-md text-[#4B5565] dark:text-[#94A0B8] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeMergeFile(item.id)}
                        className="p-2 hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20 text-[#DC2626] rounded-md cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-[#E2E6EE] dark:border-[#232936] flex justify-end">
                <button
                  type="button"
                  onClick={handleMergeConfirm}
                  disabled={isMerging || mergeFiles.length < 2}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white font-semibold rounded-lg transition-colors text-xs cursor-pointer"
                >
                  {isMerging ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  PDF 하나로 합치기 저장
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── SubTab 2: PDF 분할 & 회전 ── */}
      {activeSubTab === "split" && (
        <div className="space-y-5">
          {!splitFile ? (
            <div
              onClick={() => splitFileInputRef.current?.click()}
              className="w-full min-h-[240px] p-10 rounded-xl border border-dashed border-[#CBD2E0] dark:border-[#333B4D] hover:border-[#2563EB] dark:hover:border-[#3B82F6] bg-white dark:bg-[#12151C] transition-colors cursor-pointer flex flex-col items-center justify-center"
            >
              {isRenderingSplit ? (
                <Loader2 className="w-7 h-7 text-[#2563EB] animate-spin mb-3" />
              ) : (
                <div className="flex items-center gap-2.5 mb-2">
                  <Split className="w-5 h-5 text-[#2563EB] dark:text-[#3B82F6]" />
                  <h2 className="text-base sm:text-lg font-bold text-[#0F141C] dark:text-[#F3F5F8]">
                    분할 또는 회전할 PDF 파일을 선택하세요
                  </h2>
                </div>
              )}
              <p className="text-xs font-mono text-[#697586] dark:text-[#647087] mb-5">
                {isRenderingSplit
                  ? "페이지 썸네일 생성 중..."
                  : "원하는 페이지만 선택하고 90° 단위로 회전하여 추출"}
              </p>
              {!isRenderingSplit && (
                <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors">
                  <Upload className="w-3.5 h-3.5" /> PDF 파일 선택
                </span>
              )}
              <input
                ref={splitFileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={handleLoadSplitFile}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936]">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span className="font-bold text-sm text-[#0F141C] dark:text-[#F3F5F8] truncate max-w-xs">
                    {splitFile.file.name}
                  </span>
                  <span className="text-xs font-mono text-[#697586] shrink-0">
                    ({splitFile.numPages}페이지)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSelectAll(true)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg hover:border-[#2563EB] cursor-pointer"
                  >
                    전체 선택
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSelectAll(false)}
                    className="px-3 py-1.5 text-xs font-semibold bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg hover:border-[#2563EB] cursor-pointer"
                  >
                    전체 해제
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitFile(null)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg cursor-pointer"
                  >
                    다른 파일
                  </button>
                </div>
              </div>

              {/* Page grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[520px] overflow-y-auto p-1">
                {splitPages.map((page) => (
                  <div
                    key={page.pageNumber}
                    onClick={() => toggleSelectPage(page.pageNumber)}
                    className={`relative border rounded-xl p-2.5 cursor-pointer transition-colors flex flex-col items-center bg-white dark:bg-[#12151C] ${
                      page.selected
                        ? "border-[#2563EB] dark:border-[#3B82F6]"
                        : "border-[#E2E6EE] dark:border-[#232936] opacity-55 hover:opacity-100"
                    }`}
                  >
                    <div className="absolute top-2.5 left-2.5 z-10">
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center text-white border ${
                          page.selected
                            ? "bg-[#2563EB] border-[#2563EB]"
                            : "bg-white dark:bg-[#181C26] border-[#CBD2E0] dark:border-[#333B4D]"
                        }`}
                      >
                        {page.selected && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        rotatePage(page.pageNumber);
                      }}
                      className="absolute top-2.5 right-2.5 p-1.5 bg-white dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-md hover:border-[#2563EB] text-[#4B5565] dark:text-[#94A0B8] z-10 cursor-pointer"
                      title="90도 회전"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>

                    {page.canvasDataUrl && (
                      <div className="w-full h-36 flex items-center justify-center overflow-hidden my-2">
                        <img
                          src={page.canvasDataUrl}
                          alt={`Page ${page.pageNumber}`}
                          className="max-h-full max-w-full object-contain transition-transform"
                          style={{ transform: `rotate(${page.rotation}deg)` }}
                        />
                      </div>
                    )}

                    <span className="text-xs font-mono font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                      {page.pageNumber}p {page.rotation !== 0 && `(${page.rotation}°)`}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-4 flex flex-wrap justify-between items-center gap-3 border-t border-[#E2E6EE] dark:border-[#232936]">
                <span className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                  선택된 페이지:{" "}
                  <span className="font-mono text-[#0F141C] dark:text-[#F3F5F8]">
                    {splitPages.filter((p) => p.selected).length} / {splitPages.length}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={handleSplitExport}
                  disabled={
                    isProcessingSplit ||
                    splitPages.filter((p) => p.selected).length === 0
                  }
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white font-semibold rounded-lg transition-colors text-xs cursor-pointer"
                >
                  {isProcessingSplit ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  선택 페이지 추출 저장
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
