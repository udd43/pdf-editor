import React, { useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import toast from "react-hot-toast";
import { deletePdfPage, reorderPdfPages } from "@/lib/pdfUtils";
import "@/lib/pdfWorker";
import type { TextBox, ImageOverlayData } from "@/types/pdf";

interface UsePdfPageManagerParams {
  pdfBuffer: ArrayBuffer | null;
  numPages: number;
  currentPage: number;
  setPdfBuffer: React.Dispatch<React.SetStateAction<ArrayBuffer | null>>;
  setPdfDoc: React.Dispatch<React.SetStateAction<pdfjsLib.PDFDocumentProxy | null>>;
  setNumPages: React.Dispatch<React.SetStateAction<number>>;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  setTextBoxes: React.Dispatch<React.SetStateAction<TextBox[]>>;
  setImageOverlays: React.Dispatch<React.SetStateAction<ImageOverlayData[]>>;
}

/**
 * 사이드바 페이지 삭제 및 드래그 앤 드롭 순서 변경 훅.
 */
export function usePdfPageManager({
  pdfBuffer,
  numPages,
  currentPage,
  setPdfBuffer,
  setPdfDoc,
  setNumPages,
  setCurrentPage,
  setTextBoxes,
  setImageOverlays,
}: UsePdfPageManagerParams) {
  const [dragPageNumber, setDragPageNumber] = useState<number | null>(null);
  const [dragTargetPage, setDragTargetPage] = useState<number | null>(null);
  const [dragPosition, setDragPosition] = useState<"above" | "below" | null>(null);

  const handleDeletePage = useCallback(
    async (pageToDelete: number) => {
      if (!pdfBuffer || numPages <= 1) return;
      const deleteProcess = async () => {
        const newBuffer = await deletePdfPage(pdfBuffer, pageToDelete - 1);
        setPdfBuffer(newBuffer);
        const loadingTask = pdfjsLib.getDocument({ data: newBuffer });
        const pdf = await loadingTask.promise;
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
        setTextBoxes((prev) =>
          prev
            .filter((b) => b.pageIndex !== pageToDelete)
            .map((b) =>
              b.pageIndex > pageToDelete ? { ...b, pageIndex: b.pageIndex - 1 } : b
            )
        );
        setImageOverlays((prev) =>
          prev
            .filter((o) => o.pageIndex !== pageToDelete)
            .map((o) =>
              o.pageIndex > pageToDelete ? { ...o, pageIndex: o.pageIndex - 1 } : o
            )
        );
        if (currentPage >= pageToDelete) {
          setCurrentPage(Math.max(1, currentPage - 1));
        }
      };
      toast.promise(deleteProcess(), {
        loading: `${pageToDelete}페이지 삭제 중...`,
        success: `${pageToDelete}페이지가 삭제되었습니다.`,
        error: "페이지 삭제 실패",
      });
    },
    [
      pdfBuffer,
      numPages,
      currentPage,
      setPdfBuffer,
      setPdfDoc,
      setNumPages,
      setCurrentPage,
      setTextBoxes,
      setImageOverlays,
    ]
  );

  const handleThumbDragStart = useCallback(
    (e: React.DragEvent, pageNumber: number) => {
      setDragPageNumber(pageNumber);
      e.dataTransfer.effectAllowed = "move";
      const ghost = document.createElement("div");
      ghost.style.width = "1px";
      ghost.style.height = "1px";
      document.body.appendChild(ghost);
      e.dataTransfer.setDragImage(ghost, 0, 0);
      setTimeout(() => document.body.removeChild(ghost), 0);
    },
    []
  );

  const handleThumbDragOver = useCallback(
    (e: React.DragEvent, pageNumber: number) => {
      e.preventDefault();
      if (dragPageNumber === null || dragPageNumber === pageNumber) {
        setDragTargetPage(null);
        setDragPosition(null);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      const pos = e.clientY < midY ? "above" : "below";
      setDragTargetPage(pageNumber);
      setDragPosition(pos);
    },
    [dragPageNumber]
  );

  const handleThumbDrop = useCallback(
    async (e: React.DragEvent, targetPageNumber: number) => {
      e.preventDefault();
      if (
        dragPageNumber === null ||
        dragPageNumber === targetPageNumber ||
        !pdfBuffer
      ) {
        setDragPageNumber(null);
        setDragTargetPage(null);
        setDragPosition(null);
        return;
      }
      const fromIdx = dragPageNumber - 1;
      let toIdx = targetPageNumber - 1;
      if (dragPosition === "below") toIdx += 1;
      if (fromIdx < toIdx) toIdx -= 1;
      if (fromIdx === toIdx) {
        setDragPageNumber(null);
        setDragTargetPage(null);
        setDragPosition(null);
        return;
      }
      const order = Array.from({ length: numPages }, (_, i) => i);
      const [removed] = order.splice(fromIdx, 1);
      order.splice(toIdx, 0, removed);
      setDragPageNumber(null);
      setDragTargetPage(null);
      setDragPosition(null);

      const reorderProcess = async () => {
        const newBuffer = await reorderPdfPages(pdfBuffer, order);
        setPdfBuffer(newBuffer);
        const loadingTask = pdfjsLib.getDocument({ data: newBuffer });
        const pdf = await loadingTask.promise;
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
        const pageMap = new Map<number, number>();
        order.forEach((oldIdx, newIdx) => {
          pageMap.set(oldIdx + 1, newIdx + 1);
        });
        setTextBoxes((prev) =>
          prev.map((b) => ({
            ...b,
            pageIndex: pageMap.get(b.pageIndex) ?? b.pageIndex,
          }))
        );
        setImageOverlays((prev) =>
          prev.map((o) => ({
            ...o,
            pageIndex: pageMap.get(o.pageIndex) ?? o.pageIndex,
          }))
        );
        setCurrentPage(toIdx + 1);
      };
      toast.promise(reorderProcess(), {
        loading: "페이지 순서를 변경하는 중...",
        success: "페이지 순서가 변경되었습니다.",
        error: "페이지 순서 변경 실패",
      });
    },
    [
      dragPageNumber,
      dragPosition,
      pdfBuffer,
      numPages,
      setPdfBuffer,
      setPdfDoc,
      setNumPages,
      setCurrentPage,
      setTextBoxes,
      setImageOverlays,
    ]
  );

  return {
    dragTargetPage,
    dragPosition,
    handleDeletePage,
    handleThumbDragStart,
    handleThumbDragOver,
    handleThumbDrop,
  };
}
