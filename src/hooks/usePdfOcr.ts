import { useState, useCallback } from "react";
import type { EditorStatus } from "@/types/pdf";

interface UsePdfOcrParams {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  setStatus: (status: EditorStatus) => void;
  setStatusMsg: (msg: string) => void;
  setErrorDetail: (detail: string) => void;
}

/**
 * Tesseract.js 기반 PDF 페이지 OCR 텍스트 추출 커스텀 훅.
 */
export function usePdfOcr({
  canvasRef,
  setStatus,
  setStatusMsg,
  setErrorDetail,
}: UsePdfOcrParams) {
  const [extractedTexts, setExtractedTexts] = useState<string[]>([]);
  const [showTextPanel, setShowTextPanel] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);

  const handleRunOcr = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    try {
      setStatus("ocr");
      setStatusMsg("이미지 노이즈를 제거하고 글자를 전처리하는 중...");
      setOcrProgress(0);

      const { preprocessCanvasForOcr } = await import("@/lib/ocrPreprocess");
      const imageDataUrl = await preprocessCanvasForOcr(canvas);

      setStatusMsg("표/양식 구조를 분석하며 글자를 추출하는 중...");
      const Tesseract = await import("tesseract.js");
      const worker = await Tesseract.createWorker("kor+eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text") {
            const pct = Math.round(m.progress * 100);
            setOcrProgress(pct);
            setStatusMsg(`글자를 추출하는 중... ${pct}%`);
          }
        },
      });
      await worker.setParameters({ tessedit_pageseg_mode: "11" as any });
      const ret = await worker.recognize(imageDataUrl, {}, { text: true, blocks: true });
      await worker.terminate();

      const ocrBlocks: any[] = (ret.data as any)?.blocks || [];
      const texts: string[] = [];
      for (const block of ocrBlocks) {
        for (const para of block?.paragraphs || []) {
          for (const line of para?.lines || []) {
            if (line.text?.trim().length > 0) texts.push(line.text.trim());
          }
        }
      }

      setExtractedTexts(texts);
      setShowTextPanel(true);
      setStatus("done");
      setStatusMsg(
        texts.length === 0
          ? "추출할 텍스트를 찾지 못했습니다."
          : `새롭게 ${texts.length}개의 텍스트 줄을 추출했습니다. (우측 패널 확인)`
      );
    } catch (error: any) {
      console.error("OCR 오류:", error);
      setStatus("done");
      setStatusMsg("텍스트 추출 실패");
      setErrorDetail(error?.message || String(error));
    }
  }, [canvasRef, setStatus, setStatusMsg, setErrorDetail]);

  return {
    extractedTexts,
    setExtractedTexts,
    showTextPanel,
    setShowTextPanel,
    ocrProgress,
    handleRunOcr,
  };
}
