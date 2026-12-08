import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import * as pdfjsLib from "pdfjs-dist";
import { saveEditorSession } from "@/lib/autoSaveStorage";
import { useAppStore } from "@/stores/appStore";
import type { TextBox, ImageOverlayData, RedactionData } from "@/types/pdf";

interface UsePdfAutoSaveParams {
  file: File;
  pdfDoc: pdfjsLib.PDFDocumentProxy | null;
  pdfBuffer: ArrayBuffer | null;
  numPages: number;
  currentPage: number;
  textBoxes: TextBox[];
  imageOverlays: ImageOverlayData[];
  redactions: RedactionData[];
  setTextBoxes: React.Dispatch<React.SetStateAction<TextBox[]>>;
  setImageOverlays: React.Dispatch<React.SetStateAction<ImageOverlayData[]>>;
  setRedactions: React.Dispatch<React.SetStateAction<RedactionData[]>>;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
}

/**
 * PDF 편집 세션의 IndexedDB 자동 저장 및 복구를 담당하는 커스텀 훅.
 */
export function usePdfAutoSave({
  file,
  pdfDoc,
  pdfBuffer,
  numPages,
  currentPage,
  textBoxes,
  imageOverlays,
  redactions,
  setTextBoxes,
  setImageOverlays,
  setRedactions,
  setCurrentPage,
}: UsePdfAutoSaveParams) {
  const recoveredSession = useAppStore((state) => state.recoveredSession);
  const setRecoveredSession = useAppStore((state) => state.setRecoveredSession);
  const isRecoveredAppliedRef = useRef(false);

  // 복구 세션 적용
  useEffect(() => {
    if (recoveredSession && pdfDoc && !isRecoveredAppliedRef.current) {
      isRecoveredAppliedRef.current = true;
      if (recoveredSession.textBoxes && recoveredSession.textBoxes.length > 0) {
        setTextBoxes(recoveredSession.textBoxes);
      }
      if (recoveredSession.imageOverlays && recoveredSession.imageOverlays.length > 0) {
        setImageOverlays(recoveredSession.imageOverlays);
      }
      if (recoveredSession.redactions && recoveredSession.redactions.length > 0) {
        setRedactions(recoveredSession.redactions);
      }
      if (recoveredSession.currentPage && recoveredSession.currentPage <= numPages) {
        setCurrentPage(recoveredSession.currentPage);
      }
      setRecoveredSession(null);
      toast.success("이전 작업 내용을 성공적으로 복구했습니다.");
    }
  }, [
    recoveredSession,
    pdfDoc,
    numPages,
    setTextBoxes,
    setImageOverlays,
    setRedactions,
    setCurrentPage,
    setRecoveredSession,
  ]);

  // 디바운스 자동 저장
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!pdfBuffer || !file) return;

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        await saveEditorSession({
          fileName: file.name,
          fileSize: file.size,
          fileBuffer: pdfBuffer.slice(0),
          textBoxes,
          imageOverlays,
          redactions,
          currentPage,
          updatedAt: Date.now(),
        });
      } catch (err) {
        console.warn("Auto-save failed:", err);
      }
    }, 1200);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [pdfBuffer, file, textBoxes, imageOverlays, redactions, currentPage]);
}
