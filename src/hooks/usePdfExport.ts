import { useState, useCallback } from "react";
import toast from "react-hot-toast";
import { exportEditedPdf, exportPdfViaRasterFallback } from "@/lib/pdfUtils";
import { clearEditorSession } from "@/lib/autoSaveStorage";
import type {
  TextBox,
  ImageOverlayData,
  RedactionData,
  EditorStatus,
} from "@/types/pdf";

interface UsePdfExportParams {
  file: File;
  pdfBuffer: ArrayBuffer | null;
  textBoxes: TextBox[];
  imageOverlays: ImageOverlayData[];
  redactions: RedactionData[];
  setStatus: (status: EditorStatus) => void;
  setStatusMsg: (msg: string) => void;
  setErrorDetail: (detail: string) => void;
}

/**
 * PDF 일반 내보내기 및 안전 모드(래스터 폴백) 내보내기 상태/핸들러 훅.
 */
export function usePdfExport({
  file,
  pdfBuffer,
  textBoxes,
  imageOverlays,
  redactions,
  setStatus,
  setStatusMsg,
  setErrorDetail,
}: UsePdfExportParams) {
  const [exportModal, setExportModal] = useState(false);
  const [exportDefaultName, setExportDefaultName] = useState("");
  const [safeExportModal, setSafeExportModal] = useState(false);
  const [pendingExportName, setPendingExportName] = useState("");

  const handleExport = useCallback(() => {
    if (!pdfBuffer) return;
    let defaultName = file.name;
    if (defaultName.toLowerCase().endsWith(".pdf")) {
      defaultName = defaultName.slice(0, -4);
    }
    setExportDefaultName(defaultName);
    setExportModal(true);
  }, [pdfBuffer, file.name]);

  const handleExportConfirm = useCallback(
    async (exportName: string) => {
      setExportModal(false);
      if (!pdfBuffer) return;

      const trimmed = exportName.trim();
      const finalFileName =
        trimmed === ""
          ? file.name
          : trimmed.toLowerCase().endsWith(".pdf")
            ? trimmed
            : `${trimmed}.pdf`;

      setStatus("rendering");
      setStatusMsg("새 PDF를 생성하는 중 (백그라운드 처리 중)...");
      const toastId = toast.loading("PDF를 생성하고 있습니다. 잠시만 기다려주세요...");
      try {
        await exportEditedPdf(
          pdfBuffer,
          textBoxes,
          imageOverlays,
          redactions,
          1,
          finalFileName,
          { isTrueRedaction: true }
        );
        setStatus("done");
        setStatusMsg("PDF가 다운로드되었습니다.");
        toast.success("성공적으로 저장되었습니다.", { id: toastId });
        clearEditorSession().catch(() => {});
      } catch (e) {
        console.warn("일반 내보내기 실패, 안전 모드 폴백 대기:", e);
        toast.dismiss(toastId);
        setStatus("done");
        setStatusMsg("일반 내보내기 실패 (안전 모드로 저장 가능)");
        setPendingExportName(finalFileName);
        setSafeExportModal(true);
      }
    },
    [pdfBuffer, file.name, textBoxes, imageOverlays, redactions, setStatus, setStatusMsg]
  );

  const handleSafeExportConfirm = useCallback(async () => {
    setSafeExportModal(false);
    if (!pdfBuffer) return;
    setStatus("rendering");
    setStatusMsg("안전 모드로 PDF 생성 중...");
    const toastId = toast.loading("안전 모드(고화질 래스터화)로 PDF를 생성하고 있습니다...");
    try {
      await exportPdfViaRasterFallback(
        pdfBuffer,
        textBoxes,
        imageOverlays,
        redactions,
        pendingExportName || "document_safe.pdf",
        (msg) => setStatusMsg(msg)
      );
      setStatus("done");
      setStatusMsg("PDF가 안전 모드로 저장되었습니다.");
      toast.success("안전 모드로 저장되었습니다.", { id: toastId });
      clearEditorSession().catch(() => {});
    } catch (err: any) {
      console.error("안전 모드 내보내기 실패:", err);
      setStatus("error");
      setStatusMsg("안전 모드 내보내기 실패");
      setErrorDetail(err?.message || String(err));
      toast.error("안전 모드 내보내기에도 실패했습니다.", { id: toastId });
    }
  }, [
    pdfBuffer,
    textBoxes,
    imageOverlays,
    redactions,
    pendingExportName,
    setStatus,
    setStatusMsg,
    setErrorDetail,
  ]);

  return {
    exportModal,
    setExportModal,
    exportDefaultName,
    safeExportModal,
    setSafeExportModal,
    handleExport,
    handleExportConfirm,
    handleSafeExportConfirm,
  };
}
