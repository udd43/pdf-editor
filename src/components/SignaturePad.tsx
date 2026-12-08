import React, { useState, useEffect } from "react";
import { X, Trash2, Check, Undo2, Download, PenTool } from "lucide-react";
import toast from "react-hot-toast";
import { saveFile } from "@/lib/saveFile";
import { exportStrokesToCroppedPng } from "@/lib/signatureCanvas";
import { useSignatureDrawing } from "@/hooks/useSignatureDrawing";

interface SignaturePadProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dataUrl: string, width: number, height: number) => void;
}

const CANVAS_WIDTH = 560;
const CANVAS_HEIGHT = 280;

const PRESET_COLORS = [
  { value: "#000000", label: "검정" },
  { value: "#FFFFFF", label: "흰색" },
  { value: "#EF4444", label: "빨강" },
  { value: "#2563EB", label: "파랑" },
  { value: "#16A34A", label: "초록" },
];

const WIDTHS = [
  { value: 1, label: "가늘게" },
  { value: 3, label: "보통" },
  { value: 5, label: "굵게" },
  { value: 8, label: "아주 굵게" },
];

export default function SignaturePad({
  isOpen,
  onClose,
  onSave,
}: SignaturePadProps) {
  const [penWidth, setPenWidth] = useState(3);
  const [penColor, setPenColor] = useState("#000000");

  const {
    canvasRef,
    isDrawing,
    strokes,
    redrawStrokes,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    undo,
    clear,
  } = useSignatureDrawing({
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    enabled: isOpen,
    penColor,
    penWidth,
  });

  useEffect(() => {
    redrawStrokes();
  }, [redrawStrokes]);

  // 모달이 열릴 때 초기화
  useEffect(() => {
    if (isOpen) {
      clear();
    }
  }, [isOpen, clear]);

  const handleClear = () => {
    clear();
    toast.success("초기화되었습니다.");
  };

  const handleSave = () => {
    if (strokes.length === 0) {
      toast.error("그려진 내용이 없습니다.");
      return;
    }

    const cropped = exportStrokesToCroppedPng(
      strokes,
      CANVAS_WIDTH,
      CANVAS_HEIGHT,
      8
    );
    if (!cropped) {
      toast.error("저장할 이미지가 없습니다.");
      return;
    }

    onSave(cropped.dataUrl, cropped.width, cropped.height);
    toast.success("PDF에 서명이 추가되었습니다.");
    onClose();
  };

  const handleDownload = () => {
    if (strokes.length === 0) {
      toast.error("그려진 내용이 없습니다.");
      return;
    }

    const cropped = exportStrokesToCroppedPng(
      strokes,
      CANVAS_WIDTH,
      CANVAS_HEIGHT,
      8
    );
    if (!cropped) {
      toast.error("다운로드할 이미지가 없습니다.");
      return;
    }

    saveFile(cropped.dataUrl, `signature-${Date.now()}.png`, "image/png")
      .then((result) => {
        if (result === "shared")
          toast.success("공유 창에서 '이미지 저장'을 선택해 주세요.");
        else if (result === "downloaded")
          toast.success("이미지가 저장되었습니다.");
      })
      .catch(() => toast.error("저장 중 오류가 발생했습니다."));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936] w-full max-w-[640px] overflow-hidden flex flex-col max-h-[90vh]">
        {/* 헤더 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E2E6EE] dark:border-[#232936] bg-[#F8F9FB] dark:bg-[#181C26]">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-[#2563EB] dark:text-[#3B82F6]" />
            <h2 className="text-sm font-bold text-[#0F141C] dark:text-[#F3F5F8]">
              서명 / 직접 그리기
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-[#E2E6EE] dark:hover:bg-[#232936] rounded-lg transition-colors cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4 text-[#4B5565] dark:text-[#94A0B8]" />
          </button>
        </div>

        {/* 도구 모음 */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-5 py-3 border-b border-[#E2E6EE] dark:border-[#232936] bg-[#F8F9FB] dark:bg-[#181C26] overflow-y-auto max-h-[30vh]">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#4B5565] dark:text-[#94A0B8] font-semibold mr-1">
              굵기
            </span>
            {WIDTHS.map((w) => (
              <button
                key={w.value}
                type="button"
                onClick={() => setPenWidth(w.value)}
                className={`px-2.5 py-1.5 text-xs rounded-md transition-colors font-semibold cursor-pointer ${
                  penWidth === w.value
                    ? "bg-[#2563EB] text-white"
                    : "bg-white dark:bg-[#12151C] border border-[#E2E6EE] dark:border-[#232936] text-[#4B5565] dark:text-[#94A0B8] hover:border-[#2563EB]"
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#4B5565] dark:text-[#94A0B8] font-semibold mr-1">
              색상
            </span>
            {PRESET_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setPenColor(c.value)}
                className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                  penColor === c.value
                    ? "border-[#2563EB] scale-105"
                    : "border-[#CBD2E0] dark:border-[#333B4D]"
                }`}
                style={{ backgroundColor: c.value }}
                title={c.label}
                aria-label={c.label}
              />
            ))}
            <input
              type="color"
              value={penColor}
              onChange={(e) => setPenColor(e.target.value)}
              className="w-7 h-7 rounded-full border border-[#CBD2E0] dark:border-[#333B4D] cursor-pointer overflow-hidden p-0 bg-transparent"
              title="사용자 지정 색상"
            />
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={undo}
              disabled={strokes.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8] bg-white dark:bg-[#12151C] border border-[#E2E6EE] dark:border-[#232936] rounded-lg hover:border-[#2563EB] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" /> 되돌리기
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokes.length === 0}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> 지우기
            </button>
          </div>
        </div>

        {/* 캔버스 영역 */}
        <div className="p-4 sm:p-5 bg-[#F1F3F7] dark:bg-[#0B0D11] overflow-y-auto">
          <div className="relative rounded-lg overflow-hidden border border-dashed border-[#CBD2E0] dark:border-[#333B4D] w-full bg-white">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className="block w-full cursor-crosshair touch-none"
              style={{ aspectRatio: `${CANVAS_WIDTH}/${CANVAS_HEIGHT}` }}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
            />
            {strokes.length === 0 && !isDrawing && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-[#697586] text-xs font-medium select-none">
                  여기에 서명 또는 그림을 그려주세요
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 하단 버튼 */}
        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-[#E2E6EE] dark:border-[#232936] bg-white dark:bg-[#12151C] shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            disabled={strokes.length === 0}
            className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8] bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg hover:border-[#2563EB] disabled:opacity-40 transition-colors mr-auto cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> PNG 저장
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8] bg-[#F8F9FB] dark:bg-[#181C26] border border-[#E2E6EE] dark:border-[#232936] rounded-lg hover:border-[#2563EB] transition-colors cursor-pointer"
          >
            취소
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={strokes.length === 0}
            className="flex items-center gap-1.5 px-5 py-2 text-xs text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg disabled:opacity-40 transition-colors font-semibold cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" /> PDF에 삽입
          </button>
        </div>
      </div>
    </div>
  );
}
