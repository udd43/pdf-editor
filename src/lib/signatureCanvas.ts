export interface SignaturePoint {
  x: number;
  y: number;
}

export interface SignatureStroke {
  points: SignaturePoint[];
  color: string;
  width: number;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface CroppedSignature {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * 스트로크 배열에서 바운딩 박스를 계산합니다.
 */
export function computeStrokesBounds(
  strokes: SignatureStroke[],
  canvasWidth: number,
  canvasHeight: number,
  padding: number = 8
): BoundingBox | null {
  if (strokes.length === 0) return null;

  let minX = canvasWidth;
  let minY = canvasHeight;
  let maxX = 0;
  let maxY = 0;
  let hasPoint = false;

  for (const stroke of strokes) {
    for (const point of stroke.points) {
      hasPoint = true;
      minX = Math.min(minX, point.x - stroke.width);
      minY = Math.min(minY, point.y - stroke.width);
      maxX = Math.max(maxX, point.x + stroke.width);
      maxY = Math.max(maxY, point.y + stroke.width);
    }
  }

  if (!hasPoint) return null;

  const clampedMinX = Math.max(0, Math.floor(minX - padding));
  const clampedMinY = Math.max(0, Math.floor(minY - padding));
  const clampedMaxX = Math.min(canvasWidth, Math.ceil(maxX + padding));
  const clampedMaxY = Math.min(canvasHeight, Math.ceil(maxY + padding));

  const width = clampedMaxX - clampedMinX;
  const height = clampedMaxY - clampedMinY;
  if (width <= 0 || height <= 0) return null;

  return {
    minX: clampedMinX,
    minY: clampedMinY,
    maxX: clampedMaxX,
    maxY: clampedMaxY,
    width,
    height,
  };
}

/**
 * 캔버스 컨텍스트에 스트로크 배열을 렌더링합니다.
 */
export function drawStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: SignatureStroke[],
  offsetX: number = 0,
  offsetY: number = 0
): void {
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    if (stroke.points.length === 1) {
      ctx.beginPath();
      ctx.fillStyle = stroke.color;
      ctx.arc(
        stroke.points[0].x - offsetX,
        stroke.points[0].y - offsetY,
        stroke.width / 2,
        0,
        Math.PI * 2
      );
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.moveTo(stroke.points[0].x - offsetX, stroke.points[0].y - offsetY);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x - offsetX, stroke.points[i].y - offsetY);
    }
    ctx.stroke();
  }
}

/**
 * 스트로크 배열을 빈 여백 없이 투명 PNG data URL로 크롭해 반환합니다.
 */
export function exportStrokesToCroppedPng(
  strokes: SignatureStroke[],
  canvasWidth: number,
  canvasHeight: number,
  padding: number = 8
): CroppedSignature | null {
  const bounds = computeStrokesBounds(strokes, canvasWidth, canvasHeight, padding);
  if (!bounds) return null;

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = bounds.width;
  cropCanvas.height = bounds.height;
  const cropCtx = cropCanvas.getContext("2d");
  if (!cropCtx) return null;

  drawStrokesOnContext(cropCtx, strokes, bounds.minX, bounds.minY);
  return {
    dataUrl: cropCanvas.toDataURL("image/png"),
    width: bounds.width,
    height: bounds.height,
  };
}

/**
 * 캔버스 픽셀의 알파 채널 기준으로 그려진 영역만 자동 크롭해 투명 PNG로 반환합니다.
 * (텍스트 서명 모드 포함)
 */
export function exportCanvasAlphaCroppedPng(
  canvas: HTMLCanvasElement,
  padding: number = 16
): CroppedSignature | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const { width: canvasW, height: canvasH } = canvas;
  const imgData = ctx.getImageData(0, 0, canvasW, canvasH);
  const data = imgData.data;

  let minX = canvasW;
  let minY = canvasH;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < canvasH; y++) {
    for (let x = 0; x < canvasW; x++) {
      const alpha = data[(y * canvasW + x) * 4 + 3];
      if (alpha > 10) {
        found = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) return null;

  minX = Math.max(0, minX - padding);
  minY = Math.max(0, minY - padding);
  maxX = Math.min(canvasW, maxX + padding);
  maxY = Math.min(canvasH, maxY + padding);

  const cropW = maxX - minX;
  const cropH = maxY - minY;
  if (cropW <= 0 || cropH <= 0) return null;

  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cropCtx = cropCanvas.getContext("2d");
  if (!cropCtx) return null;

  cropCtx.putImageData(ctx.getImageData(minX, minY, cropW, cropH), 0, 0);
  return {
    dataUrl: cropCanvas.toDataURL("image/png"),
    width: cropW,
    height: cropH,
  };
}
