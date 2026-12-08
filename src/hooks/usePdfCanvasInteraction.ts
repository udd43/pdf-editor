import React, { useState, useCallback } from "react";
import type { TextBox, ImageOverlayData, RedactionData } from "@/types/pdf";

interface UsePdfCanvasInteractionParams {
  canvasWrapperRef: React.RefObject<HTMLDivElement | null>;
  scale: number;
  currentPage: number;
  textBoxes: TextBox[];
  imageOverlays: ImageOverlayData[];
  redactions: RedactionData[];
  setTextBoxes: React.Dispatch<React.SetStateAction<TextBox[]>>;
  setSelectedTextId: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedImageId: React.Dispatch<React.SetStateAction<string | null>>;
  addRedaction: (data: Omit<RedactionData, "id">) => void;
  saveHistory: (
    tb: TextBox[],
    io: ImageOverlayData[],
    red: RedactionData[]
  ) => void;
}

/**
 * 캔버스 위 텍스트 드래그/리사이즈 및 블라인드(마스킹) 영역 드로잉 인터랙션 훅.
 */
export function usePdfCanvasInteraction({
  canvasWrapperRef,
  scale,
  currentPage,
  textBoxes,
  imageOverlays,
  redactions,
  setTextBoxes,
  setSelectedTextId,
  setSelectedImageId,
  addRedaction,
  saveHistory,
}: UsePdfCanvasInteractionParams) {
  const [draggingTextId, setDraggingTextId] = useState<string | null>(null);
  const [resizingTextId, setResizingTextId] = useState<string | null>(null);
  const [isRedactMode, setIsRedactMode] = useState(false);
  const [redactColor, setRedactColor] = useState<"black" | "white">("black");
  const [drawingRedaction, setDrawingRedaction] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  const handleToggleRedact = useCallback(
    (color: "black" | "white") => {
      if (isRedactMode && redactColor === color) {
        setIsRedactMode(false);
      } else {
        setIsRedactMode(true);
        setRedactColor(color);
      }
    },
    [isRedactMode, redactColor]
  );

  const handleTextDragStart = useCallback(
    (e: React.MouseEvent, boxId: string, startBoxX: number, startBoxY: number) => {
      e.preventDefault();
      e.stopPropagation();
      saveHistory(textBoxes, imageOverlays, redactions);
      setSelectedTextId(boxId);
      setSelectedImageId(null);
      setDraggingTextId(boxId);
      const startX = e.clientX;
      const startY = e.clientY;
      let rafId: number | null = null;

      const handleMove = (ev: MouseEvent) => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const dx = (ev.clientX - startX) / scale;
          const dy = (ev.clientY - startY) / scale;
          setTextBoxes((prev) =>
            prev.map((b) =>
              b.id === boxId ? { ...b, x: startBoxX + dx, y: startBoxY + dy } : b
            )
          );
        });
      };

      const handleUp = () => {
        if (rafId) cancelAnimationFrame(rafId);
        setDraggingTextId(null);
        window.removeEventListener("mousemove", handleMove);
        window.removeEventListener("mouseup", handleUp);
      };

      window.addEventListener("mousemove", handleMove);
      window.addEventListener("mouseup", handleUp);
    },
    [
      scale,
      setTextBoxes,
      setSelectedTextId,
      setSelectedImageId,
      saveHistory,
      textBoxes,
      imageOverlays,
      redactions,
    ]
  );

  const handleTextResizeStart = useCallback(
    (e: React.MouseEvent, boxId: string, startW: number, startH: number) => {
      e.preventDefault();
      e.stopPropagation();
      saveHistory(textBoxes, imageOverlays, redactions);
      setSelectedTextId(boxId);
      setSelectedImageId(null);
      setResizingTextId(boxId);
      const startX = e.clientX;
      const startY = e.clientY;

      const handleMove = (ev: MouseEvent) => {
        const dx = (ev.clientX - startX) / scale;
        const dy = (ev.clientY - startY) / scale;
        const newW = Math.max(20, startW + dx);
        const newH = Math.max(10, startH + dy);
        setTextBoxes((prev) =>
          prev.map((b) =>
            b.id === boxId ? { ...b, width: newW, height: newH } : b
          )
        );
      };

      const handleUp = () => {
        setResizingTextId(null);
        window.removeEventListener("mousemove", handleMove);
        window.removeEventListener("mouseup", handleUp);
      };

      window.addEventListener("mousemove", handleMove);
      window.addEventListener("mouseup", handleUp);
    },
    [
      scale,
      setTextBoxes,
      setSelectedTextId,
      setSelectedImageId,
      saveHistory,
      textBoxes,
      imageOverlays,
      redactions,
    ]
  );

  const handleRedactMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!isRedactMode) return;
      const rect = canvasWrapperRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setDrawingRedaction({ startX: x, startY: y, currentX: x, currentY: y });
    },
    [isRedactMode, canvasWrapperRef]
  );

  const handleRedactMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isRedactMode || !drawingRedaction) return;
      const rect = canvasWrapperRef.current?.getBoundingClientRect();
      if (!rect) return;
      setDrawingRedaction((prev) =>
        prev
          ? {
              ...prev,
              currentX: e.clientX - rect.left,
              currentY: e.clientY - rect.top,
            }
          : null
      );
    },
    [isRedactMode, drawingRedaction, canvasWrapperRef]
  );

  const handleRedactMouseUp = useCallback(() => {
    if (!isRedactMode || !drawingRedaction) return;
    const { startX, startY, currentX, currentY } = drawingRedaction;
    const x = Math.min(startX, currentX) / scale;
    const y = Math.min(startY, currentY) / scale;
    const w = Math.abs(currentX - startX) / scale;
    const h = Math.abs(currentY - startY) / scale;
    if (w > 5 && h > 5) {
      addRedaction({
        pageIndex: currentPage,
        x,
        y,
        width: w,
        height: h,
        color: redactColor === "white" ? "#FFFFFF" : "#111827",
      });
    }
    setDrawingRedaction(null);
  }, [
    isRedactMode,
    drawingRedaction,
    scale,
    addRedaction,
    currentPage,
    redactColor,
  ]);

  return {
    draggingTextId,
    resizingTextId,
    isRedactMode,
    setIsRedactMode,
    redactColor,
    drawingRedaction,
    handleToggleRedact,
    handleTextDragStart,
    handleTextResizeStart,
    handleRedactMouseDown,
    handleRedactMouseMove,
    handleRedactMouseUp,
  };
}
