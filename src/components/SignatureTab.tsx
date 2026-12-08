import React, { useState, useEffect, useCallback } from "react";
import { Trash2, Undo2, Download, Type, Edit3 } from "lucide-react";
import toast from "react-hot-toast";
import { ConfirmModal } from "./Modal";
import { saveFile } from "@/lib/saveFile";
import { exportCanvasAlphaCroppedPng } from "@/lib/signatureCanvas";
import { useSignatureDrawing } from "@/hooks/useSignatureDrawing";

const FONTS = [
  { name: "Nanum Pen Script", label: "나눔 펜" },
  { name: "Nanum Brush Script", label: "나눔 브러쉬" },
  { name: "Hi Melody", label: "하이 멜로디" },
  { name: "Caveat", label: "영문 필기체" },
];

const PRESET_COLORS = [
  { value: "#000000", label: "검정" },
  { value: "#EF4444", label: "빨강" },
  { value: "#2563EB", label: "파랑" },
  { value: "#16A34A", label: "초록" },
];

const WIDTHS = [
  { value: 2, label: "가늘게" },
  { value: 4, label: "보통" },
  { value: 6, label: "굵게" },
  { value: 10, label: "아주 굵게" },
];

const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 400;

export default function SignatureTab() {
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typedText, setTypedText] = useState("");
  const [selectedFont, setSelectedFont] = useState(FONTS[0].name);
  const [penWidth, setPenWidth] = useState(4);
  const [penColor, setPenColor] = useState("#000000");
  const [confirmClear, setConfirmClear] = useState(false);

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
    enabled: mode === "draw",
    penColor,
    penWidth,
  });

  const drawTextOnCanvas = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (mode === "type" && typedText) {
      const fontString = `80px "${selectedFont}"`;
      try {
        await document.fonts.load(fontString);
      } catch (e) {
        console.error("Font load error", e);
      }

      ctx.font = fontString;
      ctx.fillStyle = penColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(typedText, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
    }
  }, [canvasRef, typedText, selectedFont, penColor, mode]);

  useEffect(() => {
    if (mode === "draw") {
      redrawStrokes();
    } else {
      drawTextOnCanvas();
    }
  }, [mode, redrawStrokes, drawTextOnCanvas]);

  const handleClear = () => {
    if (mode === "draw") {
      if (strokes.length > 0) setConfirmClear(true);
    } else {
      setTypedText("");
    }
  };

  const handleClearConfirm = () => {
    setConfirmClear(false);
    clear();
    toast.success("서명이 초기화되었습니다.");
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (mode === "draw" && strokes.length === 0) {
      toast.error("그려진 서명이 없습니다.");
      return;
    }
    if (mode === "type" && !typedText) {
      toast.error("입력된 텍스트가 없습니다.");
      return;
    }

    const cropped = exportCanvasAlphaCroppedPng(canvas, 16);
    if (!cropped) {
      toast.error("다운로드할 이미지가 없습니다.");
      return;
    }

    saveFile(cropped.dataUrl, `signature-${Date.now()}.png`, "image/png")
      .then((result) => {
        if (result === "shared")
          toast.success("공유 창에서 '이미지 저장'을 선택해 주세요.");
        else if (result === "downloaded")
          toast.success("투명 PNG 이미지가 저장되었습니다.");
      })
      .catch(() => toast.error("저장 중 오류가 발생했습니다."));
  };

  const isEmpty = mode === "draw" ? strokes.length === 0 : typedText.length === 0;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-6">
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Nanum+Brush+Script&family=Nanum+Pen+Script&family=Hi+Melody&display=swap');
      `,
        }}
      />

      <div className="w-full border-b border-[#E2E6EE] dark:border-[#232936] pb-5 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F141C] dark:text-[#F3F5F8] tracking-tight">
            서명 제작
          </h1>
          <p className="text-sm text-[#4B5565] dark:text-[#94A0B8] mt-1">
            직접 필기하거나 손글씨 서체로 변환하여 빈 여백이 자동 제거된 투명 PNG 서명을 만듭니다.
          </p>
        </div>

        <div className="inline-flex bg-[#F1F3F7] dark:bg-[#181C26] p-1 rounded-lg border border-[#E2E6EE] dark:border-[#232936] gap-1 shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setMode("draw")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              mode === "draw"
                ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                : "text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8]"
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            직접 그리기
          </button>
          <button
            type="button"
            onClick={() => setMode("type")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              mode === "type"
                ? "bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] shadow-2xs"
                : "text-[#4B5565] dark:text-[#94A0B8] hover:text-[#0F141C] dark:hover:text-[#F3F5F8]"
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            텍스트 서명
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#12151C] rounded-xl border border-[#E2E6EE] dark:border-[#232936] overflow-hidden w-full">
        {/* 툴바 */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-[#F8F9FB] dark:bg-[#181C26] border-b border-[#E2E6EE] dark:border-[#232936]">
          {mode === "draw" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                굵기
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WIDTHS.map((w) => (
                  <button
                    key={w.value}
                    type="button"
                    onClick={() => setPenWidth(w.value)}
                    className={`px-3 py-2 text-xs rounded-lg transition-colors font-semibold cursor-pointer ${
                      penWidth === w.value
                        ? "bg-[#2563EB] text-white"
                        : "bg-white dark:bg-[#12151C] border border-[#E2E6EE] dark:border-[#232936] text-[#4B5565] dark:text-[#94A0B8] hover:border-[#2563EB]"
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === "type" && (
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[220px]">
              <input
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder="서명할 이름을 입력하세요 (예: 홍길동)"
                className="flex-1 min-w-[180px] max-w-xs px-3 py-2 border border-[#E2E6EE] dark:border-[#232936] bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] rounded-lg outline-none focus:border-[#2563EB] text-xs"
              />
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
                  폰트
                </span>
                <select
                  value={selectedFont}
                  onChange={(e) => setSelectedFont(e.target.value)}
                  className="px-3 py-2 border border-[#E2E6EE] dark:border-[#232936] bg-white dark:bg-[#12151C] text-[#0F141C] dark:text-[#F3F5F8] rounded-lg outline-none focus:border-[#2563EB] text-xs"
                  style={{ fontFamily: selectedFont }}
                >
                  {FONTS.map((f) => (
                    <option
                      key={f.name}
                      value={f.name}
                      style={{ fontFamily: f.name, fontSize: "15px" }}
                    >
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8]">
              색상
            </span>
            <div className="flex items-center gap-2">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setPenColor(c.value)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform cursor-pointer ${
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
                className="w-8 h-8 rounded-full border border-[#CBD2E0] dark:border-[#333B4D] cursor-pointer overflow-hidden p-0 bg-transparent"
                title="사용자 지정 색상"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {mode === "draw" && (
              <button
                type="button"
                onClick={undo}
                disabled={strokes.length === 0}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#4B5565] dark:text-[#94A0B8] bg-white dark:bg-[#12151C] border border-[#E2E6EE] dark:border-[#232936] rounded-lg hover:border-[#2563EB] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" /> 되돌리기
              </button>
            )}
            <button
              type="button"
              onClick={handleClear}
              disabled={isEmpty}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#DC2626] bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> 지우기
            </button>
          </div>
        </div>

        {/* 캔버스 */}
        <div className="p-4 sm:p-6 bg-[#F1F3F7] dark:bg-[#0B0D11]">
          <div className="relative rounded-lg overflow-hidden border border-dashed border-[#CBD2E0] dark:border-[#333B4D] mx-auto w-full aspect-[2/1] sm:aspect-auto sm:max-h-[400px] bg-white">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className={`block w-full h-full touch-none ${
                mode === "draw" ? "cursor-crosshair" : "cursor-default"
              }`}
              onMouseDown={handlePointerDown}
              onMouseMove={handlePointerMove}
              onMouseUp={handlePointerUp}
              onMouseLeave={handlePointerUp}
              onTouchStart={handlePointerDown}
              onTouchMove={handlePointerMove}
              onTouchEnd={handlePointerUp}
            />
            {((mode === "draw" && strokes.length === 0 && !isDrawing) ||
              (mode === "type" && !typedText)) && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-[#697586] text-xs font-medium select-none bg-[#F8F9FB]/90 px-4 py-2 rounded-lg border border-[#E2E6EE]">
                  {mode === "draw"
                    ? "이 영역에 서명을 그려보세요"
                    : "위 입력칸에 이름을 입력하면 서명이 생성됩니다"}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 푸터 */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 py-4 border-t border-[#E2E6EE] dark:border-[#232936] bg-white dark:bg-[#12151C] text-center sm:text-left">
          <p className="text-xs text-[#697586] dark:text-[#94A0B8]">
            저장 시 빈 여백은 자동으로 잘라내어 투명 배경 PNG로 출력됩니다.
          </p>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isEmpty}
            className="flex items-center gap-2 px-5 py-2.5 text-xs text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg disabled:opacity-40 transition-colors font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> 투명 PNG 저장
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmClear}
        title="서명 초기화"
        message="모든 서명을 지우시겠습니까? 이 작업은 되돌릴 수 없습니다."
        confirmLabel="지우기"
        cancelLabel="취소"
        variant="danger"
        onConfirm={handleClearConfirm}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
