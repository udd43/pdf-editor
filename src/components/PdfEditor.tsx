import React, { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import { Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { mergePdfs } from "@/lib/pdfUtils";
import { PromptModal, ConfirmModal, ExportModal } from "./Modal";
import { koreanToRoman } from "@/lib/romanize";
import { TextBox, ImageOverlayData, RedactionData, EditorStatus } from "@/types/pdf";
export type { TextBox, ImageOverlayData, RedactionData, EditorStatus };
import SignaturePad from "./SignaturePad";
import { isHeicFile, convertHeicToPng, removeImageBackground } from "@/lib/imageUtils";
import { usePdfElements } from "@/hooks/usePdfElements";
import { usePdfRenderer } from "@/hooks/usePdfRenderer";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { usePdfAutoSave } from "@/hooks/usePdfAutoSave";
import { usePdfOcr } from "@/hooks/usePdfOcr";
import { usePdfExport } from "@/hooks/usePdfExport";
import { usePdfPageManager } from "@/hooks/usePdfPageManager";
import { usePdfCanvasInteraction } from "@/hooks/usePdfCanvasInteraction";
import MacroForm from "./pdf/MacroForm";
import PdfToolbar from "./pdf/PdfToolbar";
import PdfCanvas from "./pdf/PdfCanvas";
import PdfSidebar from "./pdf/PdfSidebar";
import PdfOcrPanel from "./pdf/PdfOcrPanel";
import type { PatchInfo } from "./MagicEraser";
import "@/lib/pdfWorker";

const MagicEraser = React.lazy(() => import("./MagicEraser"));

type Status = EditorStatus;

interface PdfEditorProps {
  file: File;
  isCorporateMode?: boolean;
}

export default function PdfEditor({ file, isCorporateMode = false }: PdfEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const [status, setStatus] = useState<Status>("rendering");
  const [statusMsg, setStatusMsg] = useState("PDF를 렌더링하는 중...");
  const [, setErrorDetail] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [romanizeModal, setRomanizeModal] = useState(false);
  const [isEraserOpen, setIsEraserOpen] = useState(false);
  const [eraserInitialImage, setEraserInitialImage] = useState<string | null>(null);

  const isCorporateDoc =
    isCorporateMode &&
    (file.name.startsWith("doc_") || file.name.includes("법인") || file.name.includes("확인서"));
  const isShareholderFile =
    isCorporateMode && (file.name === "doc_shareholder.pdf" || file.name.includes("주주명부"));
  const isCorpOwnerFile =
    isCorporateMode && (file.name === "doc_corp_owner.pdf" || file.name.includes("지배자"));
  const isPersonalRepFile =
    isCorporateMode && (file.name === "doc_personal_rep.pdf" || file.name.includes("공동대표"));
  const [isMacroFormOpen, setIsMacroFormOpen] = useState(
    isShareholderFile || isCorpOwnerFile || isPersonalRepFile
  );

  // 언마운트 시 생성된 Blob URL 정리
  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const trackBlobUrl = (url?: string | null) => {
    if (url && url.startsWith("blob:")) {
      blobUrlsRef.current.add(url);
    }
  };

  // ── Core Editor Hooks ──
  const {
    textBoxes, setTextBoxes, imageOverlays, setImageOverlays, redactions, setRedactions,
    selectedImageId, setSelectedImageId, selectedTextId, setSelectedTextId,
    selectedRedactionId, setSelectedRedactionId, nextId, setNextId,
    addRedaction, updateRedaction, removeRedaction, undo, redo, saveHistory, resetElements,
  } = usePdfElements();

  const {
    extractedTexts,
    setExtractedTexts,
    showTextPanel,
    setShowTextPanel,
    handleRunOcr,
  } = usePdfOcr({
    canvasRef,
    setStatus,
    setStatusMsg,
    setErrorDetail,
  });

  const {
    pdfDoc, setPdfDoc, pdfBuffer, setPdfBuffer,
    currentPage, setCurrentPage, numPages, setNumPages,
    scale, handleZoom,
  } = usePdfRenderer({
    file, setStatus, setStatusMsg, setErrorDetail, resetElements, setExtractedTexts,
  });

  useKeyboardShortcuts({
    status, selectedImageId, selectedTextId, selectedRedactionId,
    imageOverlays, textBoxes, redactions,
    undo, redo, saveHistory, nextId, currentPage,
    setTextBoxes, setImageOverlays, setRedactions,
    setNextId, setSelectedImageId, setSelectedTextId, setSelectedRedactionId,
  });

  usePdfAutoSave({
    file, pdfDoc, pdfBuffer, numPages, currentPage,
    textBoxes, imageOverlays, redactions,
    setTextBoxes, setImageOverlays, setRedactions, setCurrentPage,
  });

  const {
    exportModal, setExportModal, exportDefaultName,
    safeExportModal, setSafeExportModal,
    handleExport, handleExportConfirm, handleSafeExportConfirm,
  } = usePdfExport({
    file, pdfBuffer, textBoxes, imageOverlays, redactions,
    setStatus, setStatusMsg, setErrorDetail,
  });

  const {
    dragTargetPage, dragPosition,
    handleDeletePage, handleThumbDragStart, handleThumbDragOver, handleThumbDrop,
  } = usePdfPageManager({
    pdfBuffer, numPages, currentPage,
    setPdfBuffer, setPdfDoc, setNumPages, setCurrentPage,
    setTextBoxes, setImageOverlays,
  });

  const {
    draggingTextId, resizingTextId,
    isRedactMode, setIsRedactMode, redactColor, drawingRedaction,
    handleToggleRedact, handleTextDragStart, handleTextResizeStart,
    handleRedactMouseDown, handleRedactMouseMove, handleRedactMouseUp,
  } = usePdfCanvasInteraction({
    canvasWrapperRef, scale, currentPage,
    textBoxes, imageOverlays, redactions,
    setTextBoxes, setSelectedTextId, setSelectedImageId,
    addRedaction, saveHistory,
  });

  // ── Render current page ──
  useEffect(() => {
    let isMounted = true;
    const renderPage = async () => {
      if (!pdfDoc) return;
      try {
        setStatus("rendering");
        setStatusMsg(`PDF 페이지 ${currentPage}/${numPages} 렌더링 중...`);
        const page = await pdfDoc.getPage(currentPage);
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) throw new Error("Canvas를 찾을 수 없습니다.");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("2D Context 생성 실패");
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        await page.render({ canvasContext: context, viewport } as any).promise;
        if (!isMounted) return;
        setStatus("done");
        setStatusMsg("PDF 로딩 완료. 필요한 곳을 더블클릭하거나 텍스트를 추가하세요.");
      } catch (error: any) {
        console.error("PDF 렌더링 오류:", error);
        if (isMounted) {
          setStatus("error");
          setStatusMsg("렌더링 오류 발생");
          setErrorDetail(error?.message || String(error));
        }
      }
    };
    renderPage();
    return () => {
      isMounted = false;
    };
  }, [currentPage, scale, pdfDoc, numPages]);

  // ── Utility: Optimized image coordinates ──
  const getOptimizedImageCoords = useCallback(
    (imgW: number, imgH: number, currentImagesCount: number) => {
      const canvas = canvasRef.current;
      const canvasW = canvas ? canvas.width / scale : 500;
      const canvasH = canvas ? canvas.height / scale : 700;
      const maxW = Math.min(300, canvasW * 0.4);
      const maxH = Math.min(300, canvasH * 0.4);
      let w = imgW;
      let h = imgH;
      const ratio = imgW / imgH;
      if (w > maxW) {
        w = maxW;
        h = w / ratio;
      }
      if (h > maxH) {
        h = maxH;
        w = h * ratio;
      }
      const offset = (currentImagesCount % 5) * 25;
      const x = Math.max(10, Math.min(canvasW - w - 10, (canvasW - w) / 2 + offset));
      const y = Math.max(10, Math.min(canvasH - h - 10, (canvasH - h) / 2 + offset));
      return { w, h, x, y };
    },
    [scale]
  );

  // ── Clipboard paste ──
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (status !== "done") return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (!blob) continue;
          const reader = new FileReader();
          reader.onload = (ev) => {
            const dataUrl = ev.target?.result as string;
            const img = new Image();
            img.onload = () => {
              const { w, h, x, y } = getOptimizedImageCoords(
                img.width,
                img.height,
                imageOverlays.length
              );
              const newOverlay: ImageOverlayData = {
                id: `paste-${Date.now()}`,
                originalSrc: dataUrl,
                displaySrc: dataUrl,
                removedBgSrc: null,
                x,
                y,
                width: w,
                height: h,
                pageIndex: currentPage,
              };
              setImageOverlays((prev) => [...prev, newOverlay]);
              setSelectedImageId(newOverlay.id);
              setStatusMsg("클립보드에서 이미지가 붙여넣기되었습니다.");
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(blob);
          break;
        }
      }
    };
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [status, imageOverlays.length, currentPage, getOptimizedImageCoords, setImageOverlays, setSelectedImageId]);

  // ── Drag & Drop (file drop on canvas) ──
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (status !== "done") return;
    setIsDragOver(true);
  };
  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (status !== "done") return;
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;

    const droppedFile = files[0];
    if (
      droppedFile.type === "application/pdf" ||
      droppedFile.name.toLowerCase().endsWith(".pdf")
    ) {
      try {
        setStatus("rendering");
        setStatusMsg("PDF 병합 중...");
        const droppedBuffer = await droppedFile.arrayBuffer();
        const mergedBuffer = await mergePdfs(pdfBuffer!, droppedBuffer);
        setPdfBuffer(mergedBuffer);
        const loadingTask = pdfjsLib.getDocument({ data: mergedBuffer });
        const pdf = await loadingTask.promise;
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
        setStatus("done");
        setStatusMsg("PDF가 성공적으로 병합되었습니다.");
      } catch (err: any) {
        console.error("PDF 병합 오류:", err);
        setStatus("error");
        setStatusMsg("PDF 병합 실패");
        setErrorDetail(err?.message || String(err));
      }
      return;
    }

    if (isHeicFile(droppedFile) || droppedFile.type.startsWith("image/")) {
      const wrapper = canvasWrapperRef.current;
      if (!wrapper) return;
      const rect = wrapper.getBoundingClientRect();
      const dropX = (e.clientX - rect.left) / scale;
      const dropY = (e.clientY - rect.top) / scale;

      let fileToLoad: Blob = droppedFile;
      if (isHeicFile(droppedFile)) {
        const toastId = toast.loading("아이폰 HEIC 이미지를 변환하는 중...");
        try {
          fileToLoad = await convertHeicToPng(droppedFile);
          toast.success("HEIC 변환 완료", { id: toastId });
        } catch {
          toast.error("HEIC 이미지 변환 실패", { id: toastId });
          return;
        }
      }

      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target?.result as string;
        const img = new Image();
        img.onload = () => {
          const canvas = canvasRef.current;
          const canvasW = canvas ? canvas.width / scale : 500;
          const canvasH = canvas ? canvas.height / scale : 700;
          const maxW = Math.min(300, canvasW * 0.4);
          const maxH = Math.min(300, canvasH * 0.4);
          let w = img.width;
          let h = img.height;
          const ratio = img.width / img.height;
          if (w > maxW) {
            w = maxW;
            h = w / ratio;
          }
          if (h > maxH) {
            h = maxH;
            w = h * ratio;
          }
          const x = Math.max(10, Math.min(canvasW - w - 10, dropX - w / 2));
          const y = Math.max(10, Math.min(canvasH - h - 10, dropY - h / 2));
          const newOverlay: ImageOverlayData = {
            id: `drop-${Date.now()}`,
            originalSrc: dataUrl,
            displaySrc: dataUrl,
            removedBgSrc: null,
            x,
            y,
            width: w,
            height: h,
            pageIndex: currentPage,
          };
          setImageOverlays((prev) => [...prev, newOverlay]);
          setSelectedImageId(newOverlay.id);
          setStatusMsg("이미지가 드롭된 위치에 추가되었습니다.");
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(fileToLoad);
    }
  };

  // ── Text handlers ──
  const handleTextChange = useCallback(
    (id: string, newText: string) => {
      saveHistory(textBoxes, imageOverlays, redactions);
      setTextBoxes((prev) =>
        prev.map((b) => (b.id === id ? { ...b, text: newText, isEdited: true } : b))
      );
    },
    [setTextBoxes, saveHistory, textBoxes, imageOverlays, redactions]
  );

  const handleDeleteBox = useCallback(
    (id: string) => {
      saveHistory(textBoxes, imageOverlays, redactions);
      setTextBoxes((prev) => prev.filter((b) => b.id !== id));
      setSelectedTextId((prev) => (prev === id ? null : prev));
    },
    [setTextBoxes, saveHistory, textBoxes, imageOverlays, redactions, setSelectedTextId]
  );

  const handleFontSizeChange = useCallback(
    (id: string, delta: number) => {
      saveHistory(textBoxes, imageOverlays, redactions);
      setTextBoxes((prev) =>
        prev.map((b) =>
          b.id === id
            ? { ...b, fontSize: Math.max(1, Math.min(72, b.fontSize + delta)), isEdited: true }
            : b
        )
      );
    },
    [setTextBoxes, saveHistory, textBoxes, imageOverlays, redactions]
  );

  const handleFontFamilyChange = useCallback(
    (id: string, fontFamily: string) => {
      saveHistory(textBoxes, imageOverlays, redactions);
      setTextBoxes((prev) =>
        prev.map((b) => (b.id === id ? { ...b, fontFamily, isEdited: true } : b))
      );
    },
    [setTextBoxes, saveHistory, textBoxes, imageOverlays, redactions]
  );

  const handleToggleTransparent = useCallback(
    (id: string) => {
      saveHistory(textBoxes, imageOverlays, redactions);
      setTextBoxes((prev) =>
        prev.map((b) =>
          b.id === id ? { ...b, isTransparent: !b.isTransparent, isEdited: true } : b
        )
      );
    },
    [setTextBoxes, saveHistory, textBoxes, imageOverlays, redactions]
  );

  // ── Add text & Romanize ──
  const handleAddText = (isTransparent: boolean = false, initialText: string = "텍스트 입력") => {
    if (status !== "done") return;
    saveHistory(textBoxes, imageOverlays, redactions);
    const newBox: TextBox = {
      id: `new-${nextId}`,
      text: initialText,
      x: 100 + (nextId % 5) * 20,
      y: 100 + (nextId % 5) * 20,
      width: Math.min(400, Math.max(200, initialText.length * 14)),
      height: 36 + (initialText.split("\n").length - 1) * 20,
      fontSize: 16,
      isEdited: true,
      isNew: true,
      isTransparent,
      fontFamily: "NotoSansKR",
      pageIndex: currentPage,
    };
    setTextBoxes((prev) => [...prev, newBox]);
    setSelectedTextId(newBox.id);
    setSelectedImageId(null);
    setNextId((prev) => prev + 1);
  };

  const handleAddRomanizedName = () => {
    if (status !== "done") return;
    setRomanizeModal(true);
  };

  const handleRomanizeConfirm = (koreanName: string) => {
    setRomanizeModal(false);
    if (!koreanName || koreanName.trim() === "") return;
    const romanized = koreanToRoman(koreanName.trim())
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
    handleAddText(true, romanized);
  };

  const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (status !== "done") return;
    saveHistory(textBoxes, imageOverlays, redactions);
    const wrapper = canvasWrapperRef.current;
    if (!wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    const newBox: TextBox = {
      id: `new-${nextId}`,
      text: "텍스트 입력",
      x: x - 100,
      y: y - 18,
      width: 200,
      height: 36,
      fontSize: 16,
      isEdited: true,
      isNew: true,
      fontFamily: "NotoSansKR",
      pageIndex: currentPage,
    };
    setTextBoxes((prev) => [...prev, newBox]);
    setSelectedTextId(newBox.id);
    setSelectedImageId(null);
    setNextId((prev) => prev + 1);
  };

  // ── Image & AI handlers ──
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    if (!imgFile) return;
    e.target.value = "";

    let fileToLoad: Blob = imgFile;
    if (isHeicFile(imgFile)) {
      const toastId = toast.loading("아이폰 HEIC 이미지를 PNG로 변환하는 중...");
      try {
        fileToLoad = await convertHeicToPng(imgFile);
        toast.success("HEIC 변환 완료", { id: toastId });
      } catch {
        toast.error("HEIC 이미지 변환 실패", { id: toastId });
        return;
      }
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const { w, h, x, y } = getOptimizedImageCoords(
          img.width,
          img.height,
          imageOverlays.length
        );
        const newOverlay: ImageOverlayData = {
          id: `img-${Date.now()}`,
          originalSrc: dataUrl,
          displaySrc: dataUrl,
          removedBgSrc: null,
          x,
          y,
          width: w,
          height: h,
          pageIndex: currentPage,
        };
        setImageOverlays((prev) => [...prev, newOverlay]);
        setSelectedImageId(newOverlay.id);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(fileToLoad);
  };

  const handleBgRemoveUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    let imgFile = e.target.files?.[0];
    if (!imgFile) return;
    e.target.value = "";

    if (isHeicFile(imgFile)) {
      const toastId = toast.loading("아이폰 HEIC 이미지를 변환하는 중...");
      try {
        const pngBlob = await convertHeicToPng(imgFile);
        imgFile = new File(
          [pngBlob],
          `${imgFile.name.replace(/\.[^/.]+$/, "")}.png`,
          { type: "image/png" }
        );
        toast.success("HEIC 변환 완료", { id: toastId });
      } catch {
        toast.error("HEIC 이미지 변환 실패", { id: toastId });
        return;
      }
    }

    setIsRemovingBg(true);
    setStatusMsg("배경을 제거하는 중...");
    try {
      const { resultUrl, originalUrl, originalWidth, originalHeight } =
        await removeImageBackground(imgFile);
      trackBlobUrl(resultUrl);
      trackBlobUrl(originalUrl);

      const { w, h, x, y } = getOptimizedImageCoords(
        originalWidth,
        originalHeight,
        imageOverlays.length
      );
      const newOverlay: ImageOverlayData = {
        id: `img-${Date.now()}`,
        originalSrc: originalUrl,
        displaySrc: resultUrl,
        removedBgSrc: resultUrl,
        x,
        y,
        width: w,
        height: h,
        pageIndex: currentPage,
      };
      setImageOverlays((prev) => [...prev, newOverlay]);
      setSelectedImageId(newOverlay.id);
      setIsRemovingBg(false);
      setStatusMsg("배경 제거 완료");
    } catch (err) {
      console.error("배경 제거 실패:", err);
      setIsRemovingBg(false);
      setStatusMsg("배경 제거 실패");
    }
  };

  const handleUpscaleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    if (!imgFile) return;
    e.target.value = "";
    setIsUpscaling(true);
    setStatusMsg("Real-ESRGAN AI 업스케일링 중... (최대 10~30초 소요)");
    try {
      const { upscaleImage } = await import("@/lib/upscale");
      const { blob } = await upscaleImage(imgFile, {
        model: "realesrgan-x4plus",
        scale: 2,
      });
      const resultUrl = URL.createObjectURL(blob);
      trackBlobUrl(resultUrl);

      const img = new Image();
      img.onload = () => {
        const { w, h, x, y } = getOptimizedImageCoords(
          img.width,
          img.height,
          imageOverlays.length
        );
        const newOverlay: ImageOverlayData = {
          id: `img-${Date.now()}`,
          originalSrc: resultUrl,
          displaySrc: resultUrl,
          removedBgSrc: null,
          x,
          y,
          width: w,
          height: h,
          pageIndex: currentPage,
        };
        setImageOverlays((prev) => [...prev, newOverlay]);
        setSelectedImageId(newOverlay.id);
        setIsUpscaling(false);
        setStatusMsg("업스케일링 완료. 이미지가 추가되었습니다.");
      };
      img.src = resultUrl;
    } catch (err: any) {
      console.error("업스케일 실패:", err);
      setIsUpscaling(false);
      setStatusMsg(`업스케일링 실패: ${err.message}`);
    }
  };

  const handleImageUpdate = (id: string, updates: Partial<ImageOverlayData>) => {
    trackBlobUrl(updates.displaySrc);
    trackBlobUrl(updates.removedBgSrc);
    setImageOverlays((prev) =>
      prev.map((o) => (o.id === id ? { ...o, ...updates } : o))
    );
  };

  const handleImageDelete = (id: string) => {
    saveHistory(textBoxes, imageOverlays, redactions);
    setImageOverlays((prev) => prev.filter((o) => o.id !== id));
    if (selectedImageId === id) setSelectedImageId(null);
  };

  // ── AI Smart Eraser ──
  const handleOpenEraser = async () => {
    if (status !== "done" || !pdfDoc) return;
    const toastId = toast.loading("현재 PDF 페이지를 불러오는 중...");
    try {
      const page = await pdfDoc.getPage(currentPage);
      const viewport = page.getViewport({ scale: 2.0 });
      const offCanvas = document.createElement("canvas");
      offCanvas.width = viewport.width;
      offCanvas.height = viewport.height;
      const ctx = offCanvas.getContext("2d");
      if (!ctx) throw new Error("캔버스 생성 실패");
      await page.render({ canvasContext: ctx, viewport } as any).promise;
      const dataUrl = offCanvas.toDataURL("image/png");
      setEraserInitialImage(dataUrl);
      setIsEraserOpen(true);
      toast.dismiss(toastId);
    } catch (e) {
      console.error("지우개 페이지 로드 실패:", e);
      toast.error("페이지 불러오기 실패", { id: toastId });
    }
  };

  const handleApplyEraserResult = (resultDataUrl: string, patchInfo?: PatchInfo) => {
    saveHistory(textBoxes, imageOverlays, redactions);
    const canvas = canvasRef.current;
    if (!canvas) return;

    const unscaledW = canvas.width / scale;
    const unscaledH = canvas.height / scale;

    let overlayX = 0;
    let overlayY = 0;
    let overlayW = unscaledW;
    let overlayH = unscaledH;
    let displaySrc = resultDataUrl;

    if (patchInfo && patchInfo.fullW > 0 && patchInfo.fullH > 0 && patchInfo.patchDataUrl) {
      const ratioX = unscaledW / patchInfo.fullW;
      const ratioY = unscaledH / patchInfo.fullH;
      overlayX = Math.round(patchInfo.roiX * ratioX);
      overlayY = Math.round(patchInfo.roiY * ratioY);
      overlayW = Math.round(patchInfo.roiW * ratioX);
      overlayH = Math.round(patchInfo.roiH * ratioY);
      displaySrc = patchInfo.patchDataUrl;
    }

    const newOverlay: ImageOverlayData = {
      id: `img-eraser-${Date.now()}`,
      originalSrc: displaySrc,
      displaySrc,
      removedBgSrc: null,
      x: overlayX,
      y: overlayY,
      width: overlayW,
      height: overlayH,
      pageIndex: currentPage,
    };

    setImageOverlays((prev) => [...prev, newOverlay]);
    setSelectedImageId(newOverlay.id);
    setIsEraserOpen(false);
    toast.success("스마트 지우개 적용 완료. 현재 페이지에 반영되었습니다.");
  };

  const handleSignatureSave = (dataUrl: string, width: number, height: number) => {
    const maxW = 200;
    const ratio = width / height;
    const w = Math.min(width, maxW);
    const h = w / ratio;
    const newOverlay: ImageOverlayData = {
      id: `sig-${Date.now()}`,
      originalSrc: dataUrl,
      displaySrc: dataUrl,
      removedBgSrc: null,
      x: 100,
      y: 100,
      width: w,
      height: h,
      pageIndex: currentPage,
    };
    setImageOverlays((prev) => [...prev, newOverlay]);
    setSelectedImageId(newOverlay.id);
    setStatusMsg("서명이 추가되었습니다. 드래그하여 원하는 위치로 이동하세요.");
  };

  const handleAddMacroBoxes = (newBoxes: Omit<TextBox, "id">[]) => {
    saveHistory(textBoxes, imageOverlays, redactions);
    const boxesWithIds = newBoxes.map((b, i) => ({
      ...b,
      id: `macro-${Date.now()}-${i}`,
    }));
    setTextBoxes((prev) => [...prev, ...boxesWithIds]);
    setNextId((prev) => prev + boxesWithIds.length);
    toast.success("입력하신 정보가 생성되었습니다. 원하는 빈칸 위치로 드래그하세요.");
  };

  const isLoading = status === "rendering" || status === "ocr";
  const hasContent =
    textBoxes.length > 0 || imageOverlays.length > 0 || redactions.length > 0;

  return (
    <div className="flex flex-col h-full w-full max-w-full">
      <PdfToolbar
        status={status}
        statusMsg={statusMsg}
        handleRunOcr={handleRunOcr}
        handleAddText={handleAddText}
        handleAddRomanizedName={handleAddRomanizedName}
        isCorporateDoc={!!isCorporateDoc}
        isMacroFormOpen={isMacroFormOpen}
        setIsMacroFormOpen={setIsMacroFormOpen}
        handleImageUpload={handleImageUpload}
        isRemovingBg={isRemovingBg}
        handleBgRemoveUpload={handleBgRemoveUpload}
        isUpscaling={isUpscaling}
        handleUpscaleUpload={handleUpscaleUpload}
        handleOpenEraser={handleOpenEraser}
        setIsSignatureOpen={setIsSignatureOpen}
        isRedactMode={isRedactMode}
        setIsRedactMode={setIsRedactMode}
        redactColor={redactColor}
        onToggleRedact={handleToggleRedact}
        numPages={numPages}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        handleZoom={handleZoom}
        scale={scale}
        handleExport={handleExport}
        isLoading={isLoading}
        hasContent={hasContent}
      />

      {isMacroFormOpen && (
        <MacroForm
          isCorporateDoc={!!isCorporateDoc}
          isShareholderFile={!!isShareholderFile}
          isCorpOwnerFile={!!isCorpOwnerFile}
          isPersonalRepFile={!!isPersonalRepFile}
          currentPage={currentPage}
          onAddBoxes={handleAddMacroBoxes}
        />
      )}

      <div className="flex flex-1 gap-6 min-h-0 w-full overflow-hidden relative">
        {isRemovingBg && (
          <div className="w-full mb-4 bg-[#EFF6FF] dark:bg-[#172554]/30 border border-[#BFDBFE] dark:border-[#1E3A8A] text-[#1D4ED8] dark:text-[#93C5FD] px-4 py-3 rounded-lg text-xs font-semibold flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> AI로 배경을 제거하는 중입니다...
          </div>
        )}

        <PdfSidebar
          pdfDoc={pdfDoc}
          numPages={numPages}
          currentPage={currentPage}
          setCurrentPage={setCurrentPage}
          onDeletePage={handleDeletePage}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onThumbDragStart={handleThumbDragStart}
          onThumbDragOver={handleThumbDragOver}
          onThumbDrop={handleThumbDrop}
          dragTargetPage={dragTargetPage}
          dragPosition={dragPosition}
        />

        <PdfCanvas
          canvasRef={canvasRef}
          canvasWrapperRef={canvasWrapperRef}
          containerRef={containerRef}
          scale={scale}
          status={status}
          statusMsg={statusMsg}
          currentPage={currentPage}
          isRedactMode={isRedactMode}
          isDragOver={isDragOver}
          textBoxes={textBoxes}
          selectedTextId={selectedTextId}
          draggingTextId={draggingTextId}
          resizingTextId={resizingTextId}
          onSelectText={setSelectedTextId}
          onTextDragStart={handleTextDragStart}
          onTextResizeStart={handleTextResizeStart}
          onTextChange={handleTextChange}
          onTextDelete={handleDeleteBox}
          onFontSizeChange={handleFontSizeChange}
          onToggleTransparent={handleToggleTransparent}
          onFontFamilyChange={handleFontFamilyChange}
          imageOverlays={imageOverlays}
          selectedImageId={selectedImageId}
          onSelectImage={setSelectedImageId}
          onImageUpdate={handleImageUpdate}
          onImageDelete={handleImageDelete}
          onImageDragStart={() => saveHistory(textBoxes, imageOverlays, redactions)}
          redactions={redactions}
          selectedRedactionId={selectedRedactionId}
          onSelectRedaction={setSelectedRedactionId}
          onRemoveRedaction={removeRedaction}
          onUpdateRedaction={updateRedaction}
          drawingRedaction={drawingRedaction}
          redactColor={redactColor}
          onCanvasDoubleClick={handleCanvasDoubleClick}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onRedactMouseDown={handleRedactMouseDown}
          onRedactMouseMove={handleRedactMouseMove}
          onRedactMouseUp={handleRedactMouseUp}
        />

        <PdfOcrPanel
          extractedTexts={extractedTexts}
          showTextPanel={showTextPanel}
          setShowTextPanel={setShowTextPanel}
          onAddText={handleAddText}
        />
      </div>

      <SignaturePad
        isOpen={isSignatureOpen}
        onClose={() => setIsSignatureOpen(false)}
        onSave={handleSignatureSave}
      />

      {isEraserOpen && (
        <React.Suspense fallback={null}>
          <MagicEraser
            isModal={true}
            initialImageSrc={eraserInitialImage}
            initialFileName={`${file.name.replace(/\.[^/.]+$/, "")}_p${currentPage}`}
            onApplyToPdfEditor={handleApplyEraserResult}
            onClose={() => setIsEraserOpen(false)}
          />
        </React.Suspense>
      )}

      <PromptModal
        isOpen={romanizeModal}
        title="영문명 변환"
        message="영문으로 변환할 한글 이름을 입력하세요"
        placeholder="예: 홍길동"
        confirmLabel="변환"
        onConfirm={handleRomanizeConfirm}
        onCancel={() => setRomanizeModal(false)}
      />
      <ExportModal
        isOpen={exportModal}
        defaultName={exportDefaultName}
        onConfirm={handleExportConfirm}
        onCancel={() => setExportModal(false)}
      />
      <ConfirmModal
        isOpen={safeExportModal}
        title="안전 모드로 내보내기"
        message={`문서의 내부 보안 설정(권한 암호화, XFA, 손상된 구조 등)으로 인해 일반 내보내기에 실패했습니다.\n\n화면에 보이는 그대로 고화질 이미지(안전 모드)로 내보내시겠습니까?`}
        confirmLabel="안전 모드로 내보내기"
        cancelLabel="취소"
        onConfirm={handleSafeExportConfirm}
        onCancel={() => setSafeExportModal(false)}
      />
    </div>
  );
}
