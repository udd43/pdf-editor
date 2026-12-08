import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  SignaturePoint,
  SignatureStroke,
  drawStrokesOnContext,
} from "@/lib/signatureCanvas";

interface UseSignatureDrawingOptions {
  width: number;
  height: number;
  enabled?: boolean;
  penColor: string;
  penWidth: number;
}

/**
 * 서명 캔버스 드로잉(마우스 + 터치 스크롤 방지 + 실행취소 + 초기화) 공통 훅.
 * SignatureTab과 SignaturePad에서 중복되던 로직을 하나로 통합합니다.
 */
export function useSignatureDrawing({
  width,
  height,
  enabled = true,
  penColor,
  penWidth,
}: UseSignatureDrawingOptions) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const currentStrokeRef = useRef<SignaturePoint[]>([]);

  const redrawStrokes = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);
    drawStrokesOnContext(ctx, strokes);
  }, [strokes, width, height]);

  // 모바일 터치 스크롤 방지
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const preventScroll = (e: TouchEvent) => {
      if (enabled) e.preventDefault();
    };
    canvas.addEventListener("touchstart", preventScroll, { passive: false });
    canvas.addEventListener("touchmove", preventScroll, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", preventScroll);
      canvas.removeEventListener("touchmove", preventScroll);
    };
  }, [enabled]);

  const getCanvasPoint = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ): SignaturePoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;

    if ("touches" in e) {
      const touch = e.touches[0];
      return {
        x: (touch.clientX - rect.left) * scaleX,
        y: (touch.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!enabled) return;
    e.preventDefault();
    setIsDrawing(true);
    const point = getCanvasPoint(e);
    currentStrokeRef.current = [point];

    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    ctx.fillStyle = penColor;
    ctx.arc(point.x, point.y, penWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerMove = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!enabled || !isDrawing) return;
    e.preventDefault();
    const point = getCanvasPoint(e);
    const pts = currentStrokeRef.current;
    const prevPoint = pts[pts.length - 1];
    pts.push(point);

    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !prevPoint) return;
    ctx.beginPath();
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.moveTo(prevPoint.x, prevPoint.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!enabled || !isDrawing) return;
    setIsDrawing(false);
    const completed = currentStrokeRef.current;
    if (completed.length > 0) {
      setStrokes((prev) => [
        ...prev,
        { points: [...completed], color: penColor, width: penWidth },
      ]);
      currentStrokeRef.current = [];
    }
  };

  const undo = useCallback(() => {
    setStrokes((prev) => prev.slice(0, -1));
  }, []);

  const clear = useCallback(() => {
    setStrokes([]);
    currentStrokeRef.current = [];
  }, []);

  return {
    canvasRef,
    isDrawing,
    strokes,
    redrawStrokes,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    undo,
    clear,
  };
}
