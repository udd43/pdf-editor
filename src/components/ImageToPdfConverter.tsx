import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileImage,
  Loader2,
  Layers,
} from "lucide-react";
import toast from "react-hot-toast";
import { PDFDocument } from "pdf-lib";
import { isHeicFile, convertHeicToPng } from "@/lib/imageUtils";
import { compressImageFile } from "@/lib/imageCompression";
import { saveFile } from "@/lib/saveFile";

interface ImageFile {
  id: string;
  file: File;
  previewUrl: string;
}

export default function ImageToPdfConverter() {
  const [images, setImages] = useState<ImageFile[]>([]);
  const [optimizeImages, setOptimizeImages] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const urlsRef = useRef<Set<string>>(new Set());

  // 언마운트 시 생성된 모든 Object URL 일괄 정리
  useEffect(() => {
    const urlSet = urlsRef.current;
    return () => {
      urlSet.forEach((url) => URL.revokeObjectURL(url));
      urlSet.clear();
    };
  }, []);

  const registerPreviewUrl = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urlsRef.current.add(url);
    return url;
  };

  const revokePreviewUrl = (url: string) => {
    URL.revokeObjectURL(url);
    urlsRef.current.delete(url);
  };

  const processSelectedFiles = async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0) return;

    const newImages: ImageFile[] = [];
    let hasHeic = false;
    let hasWebp = false;

    for (const f of selectedFiles) {
      if (isHeicFile(f)) {
        hasHeic = true;
        try {
          const pngBlob = await convertHeicToPng(f);
          const pngFile = new File(
            [pngBlob],
            `${f.name.replace(/\.[^/.]+$/, "")}.png`,
            { type: "image/png" }
          );
          newImages.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            file: pngFile,
            previewUrl: registerPreviewUrl(pngFile),
          });
        } catch (err) {
          console.error("HEIC conversion failed:", err);
          toast.error(`'${f.name}' 변환에 실패했습니다.`);
        }
      } else if (f.type === "image/webp" || f.name.toLowerCase().endsWith(".webp")) {
        hasWebp = true;
        try {
          const converted = await compressImageFile(f, {
            fileType: "image/jpeg",
            maxSizeMB: 4,
            maxWidthOrHeight: 4096,
            initialQuality: 0.92,
          });
          newImages.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            file: converted,
            previewUrl: registerPreviewUrl(converted),
          });
        } catch (err) {
          console.error("WebP conversion failed:", err);
          toast.error(`'${f.name}' 변환에 실패했습니다.`);
        }
      } else if (f.type === "image/jpeg" || f.type === "image/png") {
        newImages.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          file: f,
          previewUrl: registerPreviewUrl(f),
        });
      } else {
        toast.error(
          `'${f.name}'은(는) 지원되지 않는 파일입니다. (PNG, JPG, WEBP, HEIC 지원)`
        );
      }
    }

    if (hasHeic) {
      toast.success("HEIC 사진을 PNG로 자동 변환하여 추가했습니다.");
    }
    if (hasWebp) {
      toast.success("WEBP 이미지를 호환 형식으로 변환하여 추가했습니다.");
    }

    if (newImages.length > 0) {
      setImages((prev) => [...prev, ...newImages]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = "";
    await processSelectedFiles(selectedFiles);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files || []);
    await processSelectedFiles(droppedFiles);
  };

  const removeImage = (id: string) => {
    setImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) revokePreviewUrl(target.previewUrl);
      return prev.filter((img) => img.id !== id);
    });
  };

  const clearAllImages = () => {
    images.forEach((img) => revokePreviewUrl(img.previewUrl));
    setImages([]);
  };

  const moveImage = (index: number, direction: "up" | "down") => {
    const newImages = [...images];
    if (direction === "up" && index > 0) {
      [newImages[index - 1], newImages[index]] = [
        newImages[index],
        newImages[index - 1],
      ];
    } else if (direction === "down" && index < newImages.length - 1) {
      [newImages[index + 1], newImages[index]] = [
        newImages[index],
        newImages[index + 1],
      ];
    }
    setImages(newImages);
  };

  const handleConvert = async () => {
    if (images.length === 0) return;
    setIsProcessing(true);
    const toastId = toast.loading(
      optimizeImages ? "이미지 최적화 및 PDF 생성 중..." : "PDF 변환 중..."
    );

    try {
      const pdfDoc = await PDFDocument.create();

      for (const imgData of images) {
        const sourceFile = optimizeImages
          ? await compressImageFile(imgData.file, {
              maxSizeMB: 1.0,
              maxWidthOrHeight: 2048,
              fileType: "image/jpeg",
              initialQuality: 0.85,
            })
          : imgData.file;

        const buffer = await sourceFile.arrayBuffer();
        let pdfImage;

        if (sourceFile.type === "image/png") {
          pdfImage = await pdfDoc.embedPng(buffer);
        } else if (sourceFile.type === "image/jpeg") {
          pdfImage = await pdfDoc.embedJpg(buffer);
        } else {
          continue;
        }

        const { width, height } = pdfImage.scale(1);
        const page = pdfDoc.addPage([width, height]);
        page.drawImage(pdfImage, {
          x: 0,
          y: 0,
          width,
          height,
        });
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes as any], { type: "application/pdf" });
      const result = await saveFile(
        blob,
        `merged_images_${Date.now()}.pdf`,
        "application/pdf"
      );
      if (result === "cancelled") toast.dismiss(toastId);
      else
        toast.success(
          result === "shared"
            ? "PDF 변환 완료! 공유 창에서 저장해 주세요."
            : "PDF 변환이 완료되었습니다.",
          { id: toastId }
        );
    } catch (error) {
      console.error(error);
      toast.error("PDF 변환 중 오류가 발생했습니다.", { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-4 flex flex-col gap-6">
      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            이미지 → PDF 변환
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            여러 장의 스캔본과 사진을 순서대로 배열하여 하나의 PDF 문서로 묶습니다.
          </p>
        </div>
        <span className="text-xs font-mono text-[#697586] dark:text-[#647087] shrink-0">
          PNG &middot; JPG &middot; WEBP &middot; HEIC
        </span>
      </div>

      {/* 단일 서피스 드롭존 */}
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center w-full min-h-[220px] p-8 rounded-xl border border-dashed cursor-pointer transition-colors ${
          isDragging
            ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#172554]/20"
            : "border-[#CBD2E0] dark:border-[#333B4D] hover:border-[#2563EB] dark:hover:border-[#3B82F6] bg-white dark:bg-[#12151C]"
        }`}
      >
        <div className="flex items-center gap-2.5 mb-2">
          <Layers className="w-5 h-5 text-[#2563EB] dark:text-[#3B82F6]" />
          <h2 className="text-base sm:text-lg font-bold text-[#0F141C] dark:text-[#F3F5F8]">
            PDF로 묶을 이미지를 선택하거나 끌어다 놓으세요
          </h2>
        </div>
        <p className="text-xs font-mono text-[#697586] dark:text-[#647087] mb-5">
          여러 장 동시 업로드 가능 &middot; 원본 비율 유지
        </p>
        <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors">
          <Upload className="w-3.5 h-3.5" /> 이미지 추가
        </span>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png, image/jpeg, image/webp, .heic, .heif, .HEIC, .HEIF"
          className="hidden"
          onChange={handleFileChange}
        />
      </label>

      {images.length > 0 && (
        <div className="w-full bg-white dark:bg-[#12151C] p-5 rounded-xl border border-[#E2E6EE] dark:border-[#232936] flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8]">
              업로드된 이미지 ({images.length}장)
            </h2>
            <label className="inline-flex items-center gap-2 text-xs text-[#4B5565] dark:text-[#94A0B8] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={optimizeImages}
                onChange={(e) => setOptimizeImages(e.target.checked)}
                className="w-4 h-4 rounded accent-[#2563EB]"
              />
              <span>이미지 용량 자동 최적화 (경량 PDF)</span>
            </label>
          </div>

          <div className="flex flex-col gap-2 max-h-[420px] overflow-y-auto pr-1">
            {images.map((img, idx) => (
              <div
                key={img.id}
                className="flex items-center gap-3 bg-[#F8F9FB] dark:bg-[#181C26] p-3 rounded-lg border border-[#E2E6EE] dark:border-[#232936]"
              >
                <span className="text-[#697586] dark:text-[#94A0B8] font-mono text-xs w-5 text-center shrink-0">
                  {idx + 1}
                </span>
                <img
                  src={img.previewUrl}
                  alt={img.file.name}
                  className="w-14 h-14 object-cover rounded-md border border-[#E2E6EE] dark:border-[#232936] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[#0F141C] dark:text-[#F3F5F8] truncate">
                    {img.file.name}
                  </p>
                  <p className="text-xs font-mono text-[#697586] dark:text-[#94A0B8] mt-0.5">
                    {(img.file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveImage(idx, "up")}
                    disabled={idx === 0}
                    className="p-2 text-[#4B5565] dark:text-[#94A0B8] hover:bg-[#E2E6EE] dark:hover:bg-[#232936] rounded-md disabled:opacity-30 transition-colors cursor-pointer"
                    title="위로 이동"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveImage(idx, "down")}
                    disabled={idx === images.length - 1}
                    className="p-2 text-[#4B5565] dark:text-[#94A0B8] hover:bg-[#E2E6EE] dark:hover:bg-[#232936] rounded-md disabled:opacity-30 transition-colors cursor-pointer"
                    title="아래로 이동"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeImage(img.id)}
                    className="p-2 text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/20 rounded-md ml-1 transition-colors cursor-pointer"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E6EE] dark:border-[#232936]">
            <button
              type="button"
              onClick={clearAllImages}
              className="text-xs font-semibold text-[#697586] hover:text-[#DC2626] transition-colors cursor-pointer"
            >
              전체 삭제
            </button>
            <button
              type="button"
              onClick={handleConvert}
              disabled={isProcessing}
              className="flex items-center gap-2 bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-6 py-2.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileImage className="w-4 h-4" />
              )}
              {isProcessing ? "변환 중..." : "PDF로 병합하기"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
